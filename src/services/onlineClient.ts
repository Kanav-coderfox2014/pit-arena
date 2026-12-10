import type {
  FriendEntry,
  GiftCartItem,
  GiftCategory,
  GiftPayload,
  IncomingDuelInvite,
  OnlineCombatInput,
  OnlineFighterSnapshot,
  OnlineMatchSnapshot,
  OnlinePlayerSummary,
  PlayerSaveData,
  RivalFighter,
} from '../game/types';

export interface OnlineClientHandlers {
  onConnectionChange?: (connected: boolean) => void;
  onPresenceList?: (players: OnlinePlayerSummary[]) => void;
  onFriendsUpdated?: (friends: FriendEntry[]) => void;
  onGiftsReceived?: (gifts: GiftPayload[]) => void;
  onInviteReceived?: (invite: IncomingDuelInvite) => void;
  onInviteSent?: (toHandle: string, inviteId: string) => void;
  onInviteDeclined?: (fromHandle: string) => void;
  onInviteError?: (message: string) => void;
  onMatchmakingQueued?: (timeoutMs: number, queuedAt: number) => void;
  onMatchmakingBotReady?: (opponent: RivalFighter) => void;
  onOnlineMatchStart?: (payload: {
    matchId: string;
    stratumId: number;
    youPlayerId: string;
    opponent: OnlineFighterSnapshot;
    isFriendDuel: boolean;
    initialState: OnlineMatchSnapshot;
  }) => void;
  onOnlineMatchState?: (state: OnlineMatchSnapshot) => void;
  onOnlineMatchEnded?: (payload: {
    matchId: string;
    winnerPlayerId: string;
    loserPlayerId: string;
    koMethod: 'strike' | 'kick' | 'hazard' | 'parry_counter' | 'timeout';
    durationSec: number;
    fighters: [OnlineFighterSnapshot, OnlineFighterSnapshot];
  }) => void;
}

function buildProfilePayload(save: PlayerSaveData) {
  const effectiveRelic =
    save.equippedRelic && save.equippedRelic !== 'none'
      ? save.equippedRelic
      : save.hasInvisibilityCloak && save.cloakEquipped
      ? 'cloak'
      : 'none';
  return {
    playerId: save.playerId,
    friendCode: save.friendCode,
    handle: save.handle,
    rigId: save.rigId,
    armorId: save.armorId,
    stratumId: save.currentStratum,
    spireRank: save.spireRank,
    tuning: save.tuning,
    appearance: save.appearance,
    gender: save.gender ?? 'boy',
    premadeSkin: save.premadeSkin ?? 'none',
    customSkin: save.customSkin,
    customSkinEquipped: Boolean(save.customSkinEquipped),
    cyberLimbTier: save.lineage.cyberLimbTier,
    scarsCount: save.lineage.scarsCount,
    cloakEquipped: effectiveRelic === 'cloak',
    equippedRelic: effectiveRelic,
  };
}

export class OnlineClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private latestSave: PlayerSaveData;
  private handlers: OnlineClientHandlers;
  private pendingQueue: { type: string; payload: unknown }[] = [];
  private boundPageHide: () => void;
  private boundPageShow: () => void;

  constructor(initialSave: PlayerSaveData, handlers: OnlineClientHandlers) {
    this.latestSave = initialSave;
    this.handlers = handlers;

    this.boundPageHide = () => {
      this.disconnectGracefully();
    };
    this.boundPageShow = () => {
      if (!this.disposed) {
        this.connect();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.boundPageHide);
      window.addEventListener('beforeunload', this.boundPageHide);
      window.addEventListener('pageshow', this.boundPageShow);
    }
  }

  public updateHandlers(handlers: OnlineClientHandlers): void {
    this.handlers = handlers;
  }

  public connect(): void {
    if (this.disposed) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.handlers.onConnectionChange?.(true);
        this.send('client:hello', {
          profile: buildProfilePayload(this.latestSave),
          clientFriends: this.latestSave.friends,
        });
        if (this.pendingQueue.length > 0) {
          const queued = [...this.pendingQueue];
          this.pendingQueue = [];
          for (const item of queued) {
            this.send(item.type, item.payload);
          }
        }
      };

      ws.onmessage = (event) => {
        let msg: { type?: string; payload?: Record<string, unknown> };
        try {
          msg = JSON.parse(String(event.data)) as {
            type?: string;
            payload?: Record<string, unknown>;
          };
        } catch {
          return;
        }
        this.dispatchMessage(msg.type ?? '', msg.payload ?? {});
      };

      ws.onclose = () => {
        this.ws = null;
        this.handlers.onConnectionChange?.(false);
        if (!this.disposed) {
          if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => this.connect(), 2200);
        }
      };

      ws.onerror = () => {
        // Closed handler handles reconnect cleanly
      };
    } catch {
      if (!this.disposed) {
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 3000);
      }
    }
  }

  private disconnectGracefully(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'client:bye', payload: {} }));
        }
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }

  public destroy(): void {
    this.disposed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.boundPageHide);
      window.removeEventListener('beforeunload', this.boundPageHide);
      window.removeEventListener('pageshow', this.boundPageShow);
    }
    this.disconnectGracefully();
  }

  public syncProfile(save: PlayerSaveData): void {
    this.latestSave = save;
    this.send('profile:update', {
      profile: buildProfilePayload(save),
    });
  }

  public joinMatchmaking(stratumId: number, recentBotHandles: string[]): void {
    this.send('matchmaking:join', { stratumId, recentBotHandles });
  }

  public leaveMatchmaking(): void {
    this.send('matchmaking:leave', {});
  }

  public sendDuelInvite(
    target:
      | string
      | { playerId: string; friendCode?: string; handle?: string },
    stratumId?: number
  ): void {
    const payload =
      typeof target === 'string'
        ? { toPlayerId: target, stratumId }
        : {
            toPlayerId: target.playerId,
            toFriendCode: target.friendCode,
            toHandle: target.handle,
            stratumId,
          };
    this.sendOrQueue('invite:send', payload);
  }

  public respondToInvite(inviteId: string, accepted: boolean): void {
    this.sendOrQueue('invite:respond', { inviteId, accepted });
  }

  public sendCombatInput(matchId: string, input: OnlineCombatInput): void {
    this.send('match:input', { matchId, input });
  }

  public forfeitMatch(matchId: string): void {
    this.send('match:forfeit', { matchId });
  }

  private sendOrQueue(type: string, payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, payload }));
    } else {
      this.pendingQueue.push({ type, payload });
      this.connect();
    }
  }

  private send(type: string, payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, payload }));
    }
  }

  private dispatchMessage(type: string, payload: Record<string, unknown>): void {
    if (type === 'presence:list') {
      this.handlers.onPresenceList?.(
        (payload.onlinePlayers as OnlinePlayerSummary[]) ?? []
      );
    } else if (type === 'friends:updated') {
      this.handlers.onFriendsUpdated?.((payload.friends as FriendEntry[]) ?? []);
    } else if (type === 'gift:received') {
      this.handlers.onGiftsReceived?.((payload.gifts as GiftPayload[]) ?? []);
    } else if (type === 'invite:received' && payload.invite) {
      this.handlers.onInviteReceived?.(payload.invite as IncomingDuelInvite);
    } else if (type === 'invite:sent') {
      this.handlers.onInviteSent?.(
        String(payload.toHandle ?? ''),
        String(payload.inviteId ?? '')
      );
    } else if (type === 'invite:declined') {
      this.handlers.onInviteDeclined?.(String(payload.fromHandle ?? ''));
    } else if (type === 'invite:error') {
      this.handlers.onInviteError?.(String(payload.message ?? 'Invite failed'));
    } else if (type === 'matchmaking:queued') {
      this.handlers.onMatchmakingQueued?.(
        Number(payload.timeoutMs ?? 10000),
        Number(payload.queuedAt ?? Date.now())
      );
    } else if (type === 'matchmaking:bot_ready' && payload.opponent) {
      this.handlers.onMatchmakingBotReady?.(payload.opponent as RivalFighter);
    } else if (type === 'match:start') {
      this.handlers.onOnlineMatchStart?.(
        payload as unknown as Parameters<
          NonNullable<OnlineClientHandlers['onOnlineMatchStart']>
        >[0]
      );
    } else if (type === 'match:state' && payload.state) {
      this.handlers.onOnlineMatchState?.(payload.state as OnlineMatchSnapshot);
    } else if (type === 'match:ended') {
      this.handlers.onOnlineMatchEnded?.(
        payload as unknown as Parameters<
          NonNullable<OnlineClientHandlers['onOnlineMatchEnded']>
        >[0]
      );
    }
  }

  public async syncWithServer(save: PlayerSaveData): Promise<{
    friends: FriendEntry[];
    pendingGifts: GiftPayload[];
  } | null> {
    try {
      const res = await fetch('/api/friends/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: buildProfilePayload(save),
          clientFriends: save.friends,
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        ok: boolean;
        friends?: FriendEntry[];
        pendingGifts?: GiftPayload[];
      };
      return {
        friends: data.friends ?? [],
        pendingGifts: data.pendingGifts ?? [],
      };
    } catch {
      return null;
    }
  }

  public async addFriendByQuery(
    save: PlayerSaveData,
    targetQuery: string
  ): Promise<{ ok: boolean; friend?: FriendEntry; friends?: FriendEntry[]; reason?: string }> {
    try {
      const res = await fetch('/api/friends/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: save.playerId,
          targetQuery,
          profile: buildProfilePayload(save),
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        friend?: FriendEntry;
        friends?: FriendEntry[];
        reason?: string;
      };
      return data;
    } catch {
      return { ok: false, reason: 'Could not reach server.' };
    }
  }

  public async sendGiftBatch(params: {
    save: PlayerSaveData;
    toPlayerId: string;
    items: Pick<GiftCartItem, 'category' | 'itemId'>[];
  }): Promise<{ ok: boolean; gifts?: GiftPayload[]; reason?: string }> {
    try {
      const res = await fetch('/api/gifts/send-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromPlayerId: params.save.playerId,
          toPlayerId: params.toPlayerId,
          items: params.items,
          senderProfile: buildProfilePayload(params.save),
        }),
      });
      return (await res.json()) as {
        ok: boolean;
        gifts?: GiftPayload[];
        reason?: string;
      };
    } catch {
      return { ok: false, reason: 'Could not reach server.' };
    }
  }

  public async removeFriend(
    playerId: string,
    friendPlayerId: string
  ): Promise<FriendEntry[] | null> {
    try {
      const res = await fetch('/api/friends/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, friendPlayerId }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { friends?: FriendEntry[] };
      return data.friends ?? null;
    } catch {
      return null;
    }
  }

  public async sendGift(params: {
    save: PlayerSaveData;
    toPlayerId: string;
    category: GiftCategory;
    itemId: string;
  }): Promise<{ ok: boolean; gift?: GiftPayload; reason?: string }> {
    try {
      const res = await fetch('/api/gifts/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromPlayerId: params.save.playerId,
          toPlayerId: params.toPlayerId,
          category: params.category,
          itemId: params.itemId,
          senderProfile: buildProfilePayload(params.save),
        }),
      });
      return (await res.json()) as {
        ok: boolean;
        gift?: GiftPayload;
        reason?: string;
      };
    } catch {
      return { ok: false, reason: 'Could not reach server.' };
    }
  }

  public async ackGifts(playerId: string, giftIds: string[]): Promise<void> {
    if (giftIds.length === 0) return;
    try {
      await fetch('/api/gifts/ack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, giftIds }),
      });
    } catch {
      // Ignore
    }
  }
}
