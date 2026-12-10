import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { MATCHMAKING_WAIT_SECONDS, STRATA } from './src/game/constants.ts';
import { getStratum, pickDisguisedOnlineOpponent, pickRandomArenaId } from './src/game/rules.ts';
import type {
  FriendEntry,
  GiftCategory,
  IncomingDuelInvite,
  OnlineCombatInput,
  OnlineMatchSnapshot,
  OnlinePlayerSummary,
} from './src/game/types.ts';
import { MatchRoom, type MatchEndPayload } from './server/matchRoom.ts';
import { SocialStore, type StoredPlayerProfile } from './server/store.ts';

interface ConnectedClient {
  ws: WebSocket;
  playerId: string;
  profile: StoredPlayerProfile;
  status: 'online' | 'queue' | 'in_match';
  activeMatchId: string | null;
  isAlive: boolean;
}

interface QueuedPlayer {
  playerId: string;
  stratumId: number;
  recentBotHandles: string[];
  timer: ReturnType<typeof setTimeout>;
}

const PORT = Number(process.env.PORT) || 3000;
const store = new SocialStore();

const clientsByPlayerId = new Map<string, ConnectedClient>();
const matchmakingQueue = new Map<string, QueuedPlayer>();
const activeMatches = new Map<string, MatchRoom>();
const pendingInvites = new Map<
  string,
  IncomingDuelInvite & {
    toPlayerId: string;
    toFriendCode?: string;
    toHandle?: string;
  }
>();

function resolveConnectedClient(
  toPlayerId?: string,
  toFriendCode?: string,
  toHandle?: string
): ConnectedClient | undefined {
  if (toPlayerId) {
    const direct = clientsByPlayerId.get(toPlayerId);
    if (direct && direct.ws.readyState === WebSocket.OPEN) return direct;
  }
  const cleanCode = (toFriendCode ?? '').trim().toUpperCase();
  const cleanHandle = (toHandle ?? '').trim().replace(/^@/, '').toUpperCase();
  for (const client of clientsByPlayerId.values()) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (cleanCode && client.profile.friendCode.toUpperCase() === cleanCode) {
      return client;
    }
    if (cleanHandle && client.profile.handle.toUpperCase() === cleanHandle) {
      return client;
    }
  }
  return undefined;
}

function pruneExpiredInvites(): void {
  const now = Date.now();
  for (const [id, inv] of pendingInvites.entries()) {
    if (now - inv.createdAt > 90_000) {
      pendingInvites.delete(id);
    }
  }
}

function sendWs(ws: WebSocket, type: string, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
  }
}

function broadcastPresence(): void {
  const onlinePlayers: OnlinePlayerSummary[] = [];
  for (const client of clientsByPlayerId.values()) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    onlinePlayers.push({
      playerId: client.playerId,
      friendCode: client.profile.friendCode,
      handle: client.profile.handle,
      rigId: client.profile.rigId,
      armorId: client.profile.armorId,
      stratumId: client.profile.stratumId,
      spireRank: client.profile.spireRank,
      status: client.status,
      appearance: client.profile.appearance,
      gender: client.profile.gender ?? 'boy',
      premadeSkin: client.profile.premadeSkin ?? 'none',
      customSkin: client.profile.customSkin,
      customSkinEquipped: Boolean(client.profile.customSkinEquipped),
    });
  }
  for (const client of clientsByPlayerId.values()) {
    sendWs(client.ws, 'presence:list', { onlinePlayers });
  }
}

function cleanupDisconnectedClient(playerId: string, ws?: WebSocket): void {
  if (!playerId) return;
  const existing = clientsByPlayerId.get(playerId);
  if (!existing) return;
  if (ws && existing.ws !== ws) return;
  leaveQueue(playerId);
  if (existing.activeMatchId) {
    const room = activeMatches.get(existing.activeMatchId);
    room?.forfeit(playerId);
  }
  clientsByPlayerId.delete(playerId);
  broadcastPresence();
}

function leaveQueue(playerId: string): void {
  const entry = matchmakingQueue.get(playerId);
  if (entry) {
    clearTimeout(entry.timer);
    matchmakingQueue.delete(playerId);
  }
  const client = clientsByPlayerId.get(playerId);
  if (client && client.status === 'queue') {
    client.status = 'online';
  }
}

function startHumanMatch(
  c1: ConnectedClient,
  c2: ConnectedClient,
  stratumId: number,
  isFriendDuel: boolean
): void {
  leaveQueue(c1.playerId);
  leaveQueue(c2.playerId);

  const matchId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  c1.status = 'in_match';
  c2.status = 'in_match';
  c1.activeMatchId = matchId;
  c2.activeMatchId = matchId;

  let initialized = false;

  const room = new MatchRoom({
    matchId,
    stratumId,
    player1: c1.profile,
    player2: c2.profile,
    onBroadcastState: (snapP1: OnlineMatchSnapshot, snapP2: OnlineMatchSnapshot) => {
      const p1Client = clientsByPlayerId.get(c1.playerId);
      const p2Client = clientsByPlayerId.get(c2.playerId);
      if (!initialized) {
        initialized = true;
        if (p1Client) {
          sendWs(p1Client.ws, 'match:start', {
            matchId,
            stratumId: room.stratum.id,
            youPlayerId: c1.playerId,
            opponent: snapP1.fighters[1],
            isFriendDuel,
            initialState: snapP1,
          });
        }
        if (p2Client) {
          sendWs(p2Client.ws, 'match:start', {
            matchId,
            stratumId: room.stratum.id,
            youPlayerId: c2.playerId,
            opponent: snapP2.fighters[0],
            isFriendDuel,
            initialState: snapP2,
          });
        }
      } else {
        if (p1Client) sendWs(p1Client.ws, 'match:state', { state: snapP1 });
        if (p2Client) sendWs(p2Client.ws, 'match:state', { state: snapP2 });
      }
    },
    onMatchEnded: (result: MatchEndPayload) => {
      activeMatches.delete(matchId);
      for (const pid of [c1.playerId, c2.playerId]) {
        const cl = clientsByPlayerId.get(pid);
        if (cl) {
          if (cl.activeMatchId === matchId) cl.activeMatchId = null;
          cl.status = 'online';
          sendWs(cl.ws, 'match:ended', result);
        }
      }
      broadcastPresence();
    },
  });

  activeMatches.set(matchId, room);
  broadcastPresence();
  room.start();
}

async function createApp(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, onlineCount: clientsByPlayerId.size });
  });

  app.post('/api/friends/sync', (req, res) => {
    const body = req.body as {
      profile?: Partial<StoredPlayerProfile>;
      clientFriends?: FriendEntry[];
    };
    if (!body?.profile) {
      res.status(400).json({ ok: false, reason: 'Missing profile' });
      return;
    }
    const saved = store.upsertProfile(body.profile);
    if (!saved) {
      res.status(400).json({ ok: false, reason: 'Invalid playerId or friendCode' });
      return;
    }
    if (Array.isArray(body.clientFriends)) {
      store.syncFriendsFromClient(saved.playerId, body.clientFriends);
    }

    const activeClient = clientsByPlayerId.get(saved.playerId);
    if (activeClient) {
      activeClient.profile = saved;
      broadcastPresence();
    }

    res.json({
      ok: true,
      profile: saved,
      friends: store.getFriends(saved.playerId),
      pendingGifts: store.getPendingGifts(saved.playerId),
    });
  });

  app.post('/api/friends/add', (req, res) => {
    const body = req.body as {
      playerId?: string;
      targetQuery?: string;
      profile?: Partial<StoredPlayerProfile>;
    };
    if (body?.profile) {
      store.upsertProfile(body.profile);
    }
    if (!body?.playerId || !body?.targetQuery) {
      res.status(400).json({ ok: false, reason: 'Enter a valid Friend Code or Callsign.' });
      return;
    }
    const result = store.addFriend(body.playerId, body.targetQuery, true);
    if (!result.ok || !result.friend) {
      res.status(404).json({ ok: false, reason: result.reason ?? 'Friend not found' });
      return;
    }

    // If the added friend is online, notify them of updated friends list
    const targetClient = clientsByPlayerId.get(result.friend.playerId);
    if (targetClient) {
      sendWs(targetClient.ws, 'friends:updated', {
        friends: store.getFriends(result.friend.playerId),
      });
    }

    res.json({
      ok: true,
      friend: result.friend,
      friends: store.getFriends(body.playerId),
    });
  });

  app.post('/api/friends/remove', (req, res) => {
    const body = req.body as { playerId?: string; friendPlayerId?: string };
    if (!body?.playerId || !body?.friendPlayerId) {
      res.status(400).json({ ok: false, reason: 'Missing parameters' });
      return;
    }
    store.removeFriend(body.playerId, body.friendPlayerId);
    res.json({ ok: true, friends: store.getFriends(body.playerId) });
  });

  app.post('/api/gifts/send', (req, res) => {
    const body = req.body as {
      fromPlayerId?: string;
      toPlayerId?: string;
      category?: GiftCategory;
      itemId?: string;
      senderProfile?: Partial<StoredPlayerProfile>;
    };
    if (body?.senderProfile) {
      store.upsertProfile(body.senderProfile);
    }
    if (!body?.fromPlayerId || !body?.toPlayerId || !body?.category || !body?.itemId) {
      res.status(400).json({ ok: false, reason: 'Missing gift details' });
      return;
    }
    const result = store.createGift({
      fromPlayerId: body.fromPlayerId,
      toPlayerId: body.toPlayerId,
      category: body.category,
      itemId: body.itemId,
    });
    if (!result.ok || !result.gift) {
      res.status(400).json({ ok: false, reason: result.reason ?? 'Gift failed' });
      return;
    }

    const recipientClient = clientsByPlayerId.get(result.gift.toPlayerId);
    if (recipientClient) {
      sendWs(recipientClient.ws, 'gift:received', {
        gifts: [result.gift],
      });
    }

    res.json({ ok: true, gift: result.gift });
  });

  app.post('/api/gifts/send-batch', (req, res) => {
    const body = req.body as {
      fromPlayerId?: string;
      toPlayerId?: string;
      items?: { category: GiftCategory; itemId: string }[];
      senderProfile?: Partial<StoredPlayerProfile>;
    };
    if (body?.senderProfile) {
      store.upsertProfile(body.senderProfile);
    }
    if (!body?.fromPlayerId || !body?.toPlayerId || !Array.isArray(body?.items) || body.items.length === 0) {
      res.status(400).json({ ok: false, reason: 'Missing gift bundle details' });
      return;
    }
    const result = store.createGiftBatch({
      fromPlayerId: body.fromPlayerId,
      toPlayerId: body.toPlayerId,
      items: body.items,
    });
    if (!result.ok || !result.gifts) {
      res.status(400).json({ ok: false, reason: result.reason ?? 'Gift bundle failed' });
      return;
    }

    const recipientClient = clientsByPlayerId.get(body.toPlayerId);
    if (recipientClient) {
      sendWs(recipientClient.ws, 'gift:received', {
        gifts: result.gifts,
      });
    }

    res.json({ ok: true, gifts: result.gifts });
  });

  app.post('/api/gifts/ack', (req, res) => {
    const body = req.body as { playerId?: string; giftIds?: string[] };
    if (!body?.playerId || !Array.isArray(body.giftIds)) {
      res.status(400).json({ ok: false });
      return;
    }
    store.ackGifts(body.playerId, body.giftIds);
    res.json({ ok: true });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // 8-second heartbeat so powered-off / sleeping computers are marked offline immediately
  const heartbeatInterval = setInterval(() => {
    for (const [playerId, client] of Array.from(clientsByPlayerId.entries())) {
      if (client.ws.readyState !== WebSocket.OPEN || !client.isAlive) {
        try {
          client.ws.terminate();
        } catch {
          // Ignore
        }
        cleanupDisconnectedClient(playerId, client.ws);
        continue;
      }
      client.isAlive = false;
      try {
        client.ws.ping();
      } catch {
        cleanupDisconnectedClient(playerId, client.ws);
      }
    }
  }, 8000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (ws) => {
    let boundPlayerId = '';

    ws.on('pong', () => {
      if (!boundPlayerId) return;
      const cl = clientsByPlayerId.get(boundPlayerId);
      if (cl && cl.ws === ws) {
        cl.isAlive = true;
      }
    });

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
      } catch {
        return;
      }

      const type = msg.type;
      const payload = msg.payload ?? {};

      if (type === 'client:bye') {
        cleanupDisconnectedClient(boundPlayerId, ws);
        try {
          ws.close();
        } catch {
          // Ignore
        }
        return;
      }

      if (type === 'client:hello') {
        const profileInput = payload.profile as Partial<StoredPlayerProfile> | undefined;
        if (!profileInput) return;
        const saved = store.upsertProfile(profileInput);
        if (!saved) return;

        const prevClient = clientsByPlayerId.get(saved.playerId);
        if (prevClient && prevClient.ws !== ws) {
          try {
            prevClient.ws.close();
          } catch {
            // Ignore
          }
        }

        boundPlayerId = saved.playerId;
        const clientFriends = payload.clientFriends as FriendEntry[] | undefined;
        if (Array.isArray(clientFriends)) {
          store.syncFriendsFromClient(saved.playerId, clientFriends);
        }

        clientsByPlayerId.set(saved.playerId, {
          ws,
          playerId: saved.playerId,
          profile: saved,
          status: 'online',
          activeMatchId: null,
          isAlive: true,
        });

        sendWs(ws, 'friends:updated', {
          friends: store.getFriends(saved.playerId),
        });
        const pendingGifts = store.getPendingGifts(saved.playerId);
        if (pendingGifts.length > 0) {
          sendWs(ws, 'gift:received', { gifts: pendingGifts });
        }
        pruneExpiredInvites();
        for (const inv of pendingInvites.values()) {
          const matchesTarget =
            inv.toPlayerId === saved.playerId ||
            (inv.toFriendCode &&
              inv.toFriendCode.toUpperCase() === saved.friendCode.toUpperCase()) ||
            (inv.toHandle &&
              inv.toHandle.toUpperCase() === saved.handle.toUpperCase());
          if (matchesTarget && inv.fromPlayerId !== saved.playerId) {
            inv.toPlayerId = saved.playerId;
            sendWs(ws, 'invite:received', { invite: inv });
          }
        }
        broadcastPresence();
        return;
      }

      if (!boundPlayerId) return;
      const client = clientsByPlayerId.get(boundPlayerId);
      if (!client) return;

      if (type === 'profile:update') {
        const saved = store.upsertProfile(payload.profile as Partial<StoredPlayerProfile>);
        if (saved) {
          client.profile = saved;
          broadcastPresence();
        }
        return;
      }

      if (type === 'matchmaking:join') {
        if (client.activeMatchId) return;
        leaveQueue(client.playerId);

        // Random Online 1v1 automatically chooses an arena (1..7)
        const randomArenaId = pickRandomArenaId();
        const recentBotHandles = Array.isArray(payload.recentBotHandles)
          ? (payload.recentBotHandles as string[])
          : [];

        // Check if another live online player is waiting in the queue
        let matchedOther: QueuedPlayer | null = null;
        for (const entry of matchmakingQueue.values()) {
          const candidate = clientsByPlayerId.get(entry.playerId);
          if (
            entry.playerId !== client.playerId &&
            candidate &&
            candidate.ws.readyState === WebSocket.OPEN &&
            candidate.isAlive
          ) {
            matchedOther = entry;
            break;
          }
        }

        if (matchedOther) {
          const otherClient = clientsByPlayerId.get(matchedOther.playerId);
          if (otherClient && otherClient.ws.readyState === WebSocket.OPEN) {
            startHumanMatch(otherClient, client, pickRandomArenaId(), false);
            return;
          }
        }

        // Wait up to 10 seconds for another online player before launching disguised opponent
        client.status = 'queue';
        const queuedAt = Date.now();
        const timeoutMs = MATCHMAKING_WAIT_SECONDS * 1000;
        const timer = setTimeout(() => {
          const stillQueued = matchmakingQueue.get(client.playerId);
          if (!stillQueued) return;
          matchmakingQueue.delete(client.playerId);
          const cl = clientsByPlayerId.get(client.playerId);
          if (!cl || cl.ws.readyState !== WebSocket.OPEN) return;
          cl.status = 'online';
          const opponent = pickDisguisedOnlineOpponent(
            stillQueued.stratumId,
            [...stillQueued.recentBotHandles, cl.profile.handle]
          );
          sendWs(cl.ws, 'matchmaking:bot_ready', { opponent });
          broadcastPresence();
        }, timeoutMs);

        matchmakingQueue.set(client.playerId, {
          playerId: client.playerId,
          stratumId: randomArenaId,
          recentBotHandles,
          timer,
        });
        sendWs(client.ws, 'matchmaking:queued', { timeoutMs, queuedAt });
        broadcastPresence();
        return;
      }

      if (type === 'matchmaking:leave') {
        leaveQueue(client.playerId);
        broadcastPresence();
        return;
      }

      if (type === 'invite:send') {
        pruneExpiredInvites();
        const toPlayerId = String(payload.toPlayerId ?? '');
        const toFriendCode =
          typeof payload.toFriendCode === 'string' ? payload.toFriendCode : undefined;
        const toHandle =
          typeof payload.toHandle === 'string' ? payload.toHandle : undefined;

        const target = resolveConnectedClient(toPlayerId, toFriendCode, toHandle);
        if (
          toPlayerId === client.playerId ||
          (target && target.playerId === client.playerId)
        ) {
          sendWs(client.ws, 'invite:error', {
            message: 'You cannot challenge yourself.',
          });
          return;
        }
        if (!target || target.ws.readyState !== WebSocket.OPEN) {
          const stale = toPlayerId ? clientsByPlayerId.get(toPlayerId) : undefined;
          if (stale && stale.ws.readyState !== WebSocket.OPEN) {
            cleanupDisconnectedClient(toPlayerId, stale.ws);
          }
          sendWs(client.ws, 'invite:error', {
            message: 'Friend is offline right now — use 1v1 Ghost or wait for them to connect.',
          });
          return;
        }
        if (target.status === 'in_match') {
          sendWs(client.ws, 'invite:error', {
            message: `${target.profile.handle} is currently in a match.`,
          });
          return;
        }
        if (client.status === 'in_match') {
          sendWs(client.ws, 'invite:error', {
            message: 'Finish your current match before challenging a friend.',
          });
          return;
        }

        const rawArena = Number(payload.stratumId);
        const chosenArenaId =
          rawArena >= 1 && rawArena <= STRATA.length
            ? Math.round(rawArena)
            : pickRandomArenaId();
        const chosenArenaName = getStratum(chosenArenaId).name;

        const invite: IncomingDuelInvite & {
          toPlayerId: string;
          toFriendCode?: string;
          toHandle?: string;
        } = {
          inviteId: `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          fromPlayerId: client.playerId,
          fromHandle: client.profile.handle,
          fromFriendCode: client.profile.friendCode,
          fromRigId: client.profile.rigId,
          fromStratumId: client.profile.stratumId,
          fromRank: client.profile.spireRank,
          stratumId: chosenArenaId,
          stratumName: chosenArenaName,
          toPlayerId: target.playerId,
          toFriendCode: target.profile.friendCode,
          toHandle: target.profile.handle,
          createdAt: Date.now(),
        };
        pendingInvites.set(invite.inviteId, invite);
        sendWs(target.ws, 'invite:received', { invite });
        sendWs(client.ws, 'invite:sent', {
          toHandle: target.profile.handle,
          inviteId: invite.inviteId,
        });
        return;
      }

      if (type === 'invite:respond') {
        const inviteId = String(payload.inviteId ?? '');
        const accepted = Boolean(payload.accepted);
        const invite = pendingInvites.get(inviteId);
        if (!invite || invite.toPlayerId !== client.playerId) return;
        pendingInvites.delete(inviteId);

        const challenger = clientsByPlayerId.get(invite.fromPlayerId);
        if (!accepted) {
          if (challenger) {
            sendWs(challenger.ws, 'invite:declined', {
              fromHandle: client.profile.handle,
            });
          }
          return;
        }

        if (!challenger || challenger.status === 'in_match' || client.status === 'in_match') {
          sendWs(client.ws, 'invite:error', {
            message: 'Challenger is no longer available.',
          });
          return;
        }

        startHumanMatch(
          challenger,
          client,
          invite.stratumId ?? challenger.profile.stratumId,
          true
        );
        return;
      }

      if (type === 'match:input') {
        const matchId = String(payload.matchId ?? '');
        const room = activeMatches.get(matchId);
        if (!room || !payload.input) return;
        room.applyInput(client.playerId, payload.input as OnlineCombatInput);
        return;
      }

      if (type === 'match:forfeit') {
        const matchId = String(payload.matchId ?? '');
        const room = activeMatches.get(matchId);
        if (room && room.hasPlayer(client.playerId)) {
          room.forfeit(client.playerId);
        }
      }
    });

    ws.on('close', () => {
      cleanupDisconnectedClient(boundPlayerId, ws);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Iron Spire server running at http://0.0.0.0:${PORT}`);
  });
}

createApp();
