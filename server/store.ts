import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_APPEARANCE,
  RIG_DEFINITIONS,
  STRATA,
} from '../src/game/constants.ts';
import { getGiftCatalogItem } from '../src/game/rules.ts';
import type {
  ArmorId,
  CustomSkinDesign,
  FighterAppearance,
  FighterGender,
  FriendEntry,
  GiftCategory,
  GiftPayload,
  PhysicsTuning,
  PremadeSkinId,
  RigId,
  TacticalRelicId,
} from '../src/game/types.ts';

export interface StoredPlayerProfile {
  playerId: string;
  friendCode: string;
  handle: string;
  rigId: RigId;
  armorId: ArmorId;
  gender?: FighterGender;
  premadeSkin?: PremadeSkinId;
  customSkin?: CustomSkinDesign;
  customSkinEquipped?: boolean;
  stratumId: number;
  spireRank: number;
  tuning: PhysicsTuning;
  appearance: FighterAppearance;
  cyberLimbTier: 0 | 1 | 2 | 3;
  scarsCount: number;
  cloakEquipped?: boolean;
  equippedRelic?: TacticalRelicId;
  updatedAt: number;
}

interface SocialStoreState {
  profiles: Record<string, StoredPlayerProfile>;
  friendsByPlayer: Record<string, string[]>;
  pendingGiftsByPlayer: Record<string, GiftPayload[]>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'spire-social.json');

function sanitizeHandle(raw: unknown): string {
  const cleaned =
    typeof raw === 'string'
      ? raw.toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 14)
      : '';
  return cleaned.length >= 2 ? cleaned : 'ROOKIE_01';
}

function sanitizeCode(raw: unknown): string {
  const cleaned =
    typeof raw === 'string'
      ? raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12)
      : '';
  return cleaned.length >= 4 ? cleaned : '';
}

function sanitizeRig(raw: unknown): RigId {
  return typeof raw === 'string' && raw in RIG_DEFINITIONS
    ? (raw as RigId)
    : 'striker';
}

export class SocialStore {
  private state: SocialStoreState = {
    profiles: {},
    friendsByPlayer: {},
    pendingGiftsByPlayer: {},
  };

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(STORE_PATH)) return;
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<SocialStoreState>;
      this.state = {
        profiles: parsed.profiles ?? {},
        friendsByPlayer: parsed.friendsByPlayer ?? {},
        pendingGiftsByPlayer: parsed.pendingGiftsByPlayer ?? {},
      };
    } catch {
      // Start fresh if store is unreadable
    }
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
      fs.renameSync(tmp, STORE_PATH);
    } catch {
      // Ignore write failures in read-only edge envs
    }
  }

  public upsertProfile(input: Partial<StoredPlayerProfile>): StoredPlayerProfile | null {
    const playerId =
      typeof input.playerId === 'string'
        ? input.playerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
        : '';
    const friendCode = sanitizeCode(input.friendCode);
    if (!playerId || !friendCode) return null;

    const existing = this.state.profiles[playerId];
    const profile: StoredPlayerProfile = {
      playerId,
      friendCode: existing?.friendCode || friendCode,
      handle: sanitizeHandle(input.handle),
      rigId: sanitizeRig(input.rigId),
      armorId: (input.armorId as ArmorId) || 'none',
      stratumId: Math.max(1, Math.min(STRATA.length, Math.round(Number(input.stratumId) || 1))),
      spireRank: Math.max(1, Math.min(25000, Math.round(Number(input.spireRank) || 24800))),
      tuning: {
        centerOfGravity: Math.max(0, Math.min(100, Number(input.tuning?.centerOfGravity ?? 45))),
        limbMass: Math.max(0, Math.min(100, Number(input.tuning?.limbMass ?? 45))),
        dashImpulse: Math.max(0, Math.min(100, Number(input.tuning?.dashImpulse ?? 60))),
      },
      appearance: {
        chassisColor:
          typeof input.appearance?.chassisColor === 'string'
            ? input.appearance.chassisColor.slice(0, 16)
            : DEFAULT_APPEARANCE.chassisColor,
        accentColor:
          typeof input.appearance?.accentColor === 'string'
            ? input.appearance.accentColor.slice(0, 16)
            : DEFAULT_APPEARANCE.accentColor,
        headgear: input.appearance?.headgear ?? 'none',
        backGear: input.appearance?.backGear ?? 'none',
        aura: input.appearance?.aura ?? 'none',
        armorSkin: input.appearance?.armorSkin ?? 'none',
        hairStyle: input.appearance?.hairStyle ?? 'none',
        faceGear: input.appearance?.faceGear ?? 'none',
        pet: input.appearance?.pet ?? 'none',
        weaponFx: input.appearance?.weaponFx ?? 'none',
      },
      cyberLimbTier: Math.max(
        0,
        Math.min(3, Math.round(Number(input.cyberLimbTier) || 0))
      ) as 0 | 1 | 2 | 3,
      scarsCount: Math.max(0, Math.min(999, Math.round(Number(input.scarsCount) || 0))),
      cloakEquipped: Boolean(input.cloakEquipped || input.equippedRelic === 'cloak'),
      equippedRelic:
        typeof input.equippedRelic === 'string'
          ? (input.equippedRelic as TacticalRelicId)
          : input.cloakEquipped
          ? 'cloak'
          : 'none',
      gender: input.gender === 'girl' ? 'girl' : 'boy',
      premadeSkin: (input.premadeSkin as PremadeSkinId) || 'none',
      customSkin: input.customSkin,
      customSkinEquipped: Boolean(input.customSkinEquipped),
      updatedAt: Date.now(),
    };

    this.state.profiles[playerId] = profile;
    this.persist();
    return profile;
  }

  public getProfile(playerId: string): StoredPlayerProfile | null {
    return this.state.profiles[playerId] ?? null;
  }

  public findProfileByCodeOrHandle(query: string): StoredPlayerProfile | null {
    const clean = query.trim().replace(/^@/, '').toUpperCase();
    if (!clean) return null;
    const all = Object.values(this.state.profiles);
    const byCode = all.find((p) => p.friendCode.toUpperCase() === clean);
    if (byCode) return byCode;
    const byId = all.find((p) => p.playerId.toUpperCase() === clean);
    if (byId) return byId;
    const byHandle = all.find((p) => p.handle.toUpperCase() === clean);
    return byHandle ?? null;
  }

  public syncFriendsFromClient(playerId: string, clientFriends: FriendEntry[]): void {
    const current = new Set(this.state.friendsByPlayer[playerId] ?? []);
    for (const f of clientFriends) {
      if (f && typeof f.playerId === 'string' && f.playerId !== playerId) {
        current.add(f.playerId);
        if (!this.state.profiles[f.playerId] && f.friendCode && f.handle) {
          this.upsertProfile({
            playerId: f.playerId,
            friendCode: f.friendCode,
            handle: f.handle,
            rigId: f.rigId,
            armorId: f.armorId,
            spireRank: f.spireRank,
          });
        }
      }
    }
    this.state.friendsByPlayer[playerId] = Array.from(current);
    this.persist();
  }

  public addFriend(
    playerId: string,
    targetQuery: string,
    mutual = true
  ): { ok: boolean; friend?: FriendEntry; reason?: string } {
    const target = this.findProfileByCodeOrHandle(targetQuery);
    if (!target) {
      return {
        ok: false,
        reason: 'Player not found. Ask them to open the game once so their Friend Code registers.',
      };
    }
    if (target.playerId === playerId) {
      return { ok: false, reason: 'You cannot add yourself as a friend.' };
    }

    const listA = new Set(this.state.friendsByPlayer[playerId] ?? []);
    listA.add(target.playerId);
    this.state.friendsByPlayer[playerId] = Array.from(listA);

    if (mutual) {
      const listB = new Set(this.state.friendsByPlayer[target.playerId] ?? []);
      listB.add(playerId);
      this.state.friendsByPlayer[target.playerId] = Array.from(listB);
    }

    this.persist();
    return {
      ok: true,
      friend: this.toFriendEntry(target),
    };
  }

  public removeFriend(playerId: string, friendPlayerId: string): void {
    const list = this.state.friendsByPlayer[playerId];
    if (!list) return;
    this.state.friendsByPlayer[playerId] = list.filter((id) => id !== friendPlayerId);
    this.persist();
  }

  public getFriends(playerId: string): FriendEntry[] {
    const ids = this.state.friendsByPlayer[playerId] ?? [];
    const out: FriendEntry[] = [];
    for (const id of ids) {
      const prof = this.state.profiles[id];
      if (prof) {
        out.push(this.toFriendEntry(prof));
      }
    }
    return out;
  }

  public toFriendEntry(p: StoredPlayerProfile): FriendEntry {
    return {
      playerId: p.playerId,
      friendCode: p.friendCode,
      handle: p.handle,
      rigId: p.rigId,
      armorId: p.armorId,
      spireRank: p.spireRank,
      addedAt: p.updatedAt,
      gender: p.gender ?? 'boy',
      appearance: p.appearance,
      premadeSkin: p.premadeSkin ?? 'none',
      customSkin: p.customSkin,
      customSkinEquipped: Boolean(p.customSkinEquipped),
    };
  }

  public createGift(params: {
    fromPlayerId: string;
    toPlayerId: string;
    category: GiftCategory;
    itemId: string;
  }): { ok: boolean; gift?: GiftPayload; reason?: string } {
    const sender = this.state.profiles[params.fromPlayerId];
    const recipient = this.state.profiles[params.toPlayerId];
    if (!sender) {
      return { ok: false, reason: 'Sender profile not synced yet.' };
    }
    if (!recipient) {
      return { ok: false, reason: 'Recipient friend profile not found.' };
    }
    if (sender.playerId === recipient.playerId) {
      return { ok: false, reason: 'Cannot gift an item to yourself.' };
    }
    const item = getGiftCatalogItem(params.category, params.itemId);
    if (!item) {
      return { ok: false, reason: 'Selected item cannot be gifted.' };
    }

    const gift: GiftPayload = {
      id: `gift_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      fromPlayerId: sender.playerId,
      fromHandle: sender.handle,
      fromFriendCode: sender.friendCode,
      toPlayerId: recipient.playerId,
      category: params.category,
      itemId: params.itemId,
      itemName: item.itemName,
      cost: item.cost,
      createdAt: Date.now(),
    };

    const inbox = this.state.pendingGiftsByPlayer[recipient.playerId] ?? [];
    inbox.push(gift);
    this.state.pendingGiftsByPlayer[recipient.playerId] = inbox;
    this.persist();
    return { ok: true, gift };
  }

  public createGiftBatch(params: {
    fromPlayerId: string;
    toPlayerId: string;
    items: { category: GiftCategory; itemId: string }[];
  }): { ok: boolean; gifts?: GiftPayload[]; reason?: string } {
    const sender = this.state.profiles[params.fromPlayerId];
    const recipient = this.state.profiles[params.toPlayerId];
    if (!sender) {
      return { ok: false, reason: 'Sender profile not synced yet.' };
    }
    if (!recipient) {
      return { ok: false, reason: 'Recipient friend profile not found.' };
    }
    if (sender.playerId === recipient.playerId) {
      return { ok: false, reason: 'Cannot gift items to yourself.' };
    }
    if (!Array.isArray(params.items) || params.items.length === 0) {
      return { ok: false, reason: 'Select at least one gift item.' };
    }

    const now = Date.now();
    const created: GiftPayload[] = [];
    for (const entry of params.items.slice(0, 32)) {
      const resolved = getGiftCatalogItem(entry.category, entry.itemId);
      if (!resolved) {
        return { ok: false, reason: 'One or more selected items cannot be gifted.' };
      }
      created.push({
        id: `gift_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        fromPlayerId: sender.playerId,
        fromHandle: sender.handle,
        fromFriendCode: sender.friendCode,
        toPlayerId: recipient.playerId,
        category: entry.category,
        itemId: entry.itemId,
        itemName: resolved.itemName,
        cost: resolved.cost,
        createdAt: now,
      });
    }

    const inbox = this.state.pendingGiftsByPlayer[recipient.playerId] ?? [];
    inbox.push(...created);
    this.state.pendingGiftsByPlayer[recipient.playerId] = inbox;
    this.persist();
    return { ok: true, gifts: created };
  }

  public getPendingGifts(playerId: string): GiftPayload[] {
    return [...(this.state.pendingGiftsByPlayer[playerId] ?? [])];
  }

  public ackGifts(playerId: string, giftIds: string[]): void {
    const inbox = this.state.pendingGiftsByPlayer[playerId];
    if (!inbox || inbox.length === 0) return;
    const ackSet = new Set(giftIds);
    this.state.pendingGiftsByPlayer[playerId] = inbox.filter(
      (g) => !ackSet.has(g.id)
    );
    this.persist();
  }
}
