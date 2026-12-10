import React, { useState } from 'react';
import {
  ARMOR_DEFINITIONS,
  MATCHMAKING_WAIT_SECONDS,
  RIG_DEFINITIONS,
  STRATA,
} from '../game/constants';
import {
  decodeChallengeDNA,
  encodeChallengeDNA,
  getStratum,
  isSelfChallengeGhost,
} from '../game/rules';
import type {
  FriendEntry,
  IncomingDuelInvite,
  OnlinePlayerSummary,
  PlayerSaveData,
  RivalFighter,
} from '../game/types';
import { copyTextReliable } from '../utils/clipboard';
import { FighterAvatar } from './FighterAvatar';

interface SocialModalProps {
  initialTab: 'quickmatch' | 'friends';
  save: PlayerSaveData;
  isConnected: boolean;
  isMatchActive?: boolean;
  onlinePlayers: OnlinePlayerSummary[];
  isSearchingMatch: boolean;
  searchSecondsLeft: number;
  incomingInvites: IncomingDuelInvite[];
  statusMessage: string | null;
  onClose: () => void;
  onStartQuickMatch: () => void;
  onCancelQuickMatch: () => void;
  onAddFriend: (query: string) => Promise<{ ok: boolean; reason?: string }>;
  onRemoveFriend: (playerId: string) => void;
  onChallengeFriend: (
    target: { playerId: string; friendCode?: string; handle: string },
    stratumId?: number
  ) => void;
  onFightOfflineFriendGhost: (friend: FriendEntry, stratumId?: number) => void;
  onRespondInvite: (inviteId: string, accepted: boolean) => void;
  onOpenArmoryForGift: (friendPlayerId: string) => void;
  onLaunchFightUrl: (ghost: RivalFighter) => void;
}

export const SocialModal: React.FC<SocialModalProps> = ({
  initialTab,
  save,
  isConnected,
  isMatchActive = false,
  onlinePlayers,
  isSearchingMatch,
  searchSecondsLeft,
  incomingInvites,
  statusMessage,
  onClose,
  onStartQuickMatch,
  onCancelQuickMatch,
  onAddFriend,
  onRemoveFriend,
  onChallengeFriend,
  onFightOfflineFriendGhost,
  onRespondInvite,
  onOpenArmoryForGift,
  onLaunchFightUrl,
}) => {
  const [tab, setTab] = useState<'quickmatch' | 'friends'>(initialTab);
  const [selectedArenaId, setSelectedArenaId] = useState<number>(save.currentStratum || 1);
  const [arenaSearch, setArenaSearch] = useState('');
  const [friendQuery, setFriendQuery] = useState('');
  const [friendFeedback, setFriendFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [addingFriend, setAddingFriend] = useState(false);
  const [fightUrlInput, setFightUrlInput] = useState('');
  const [fightUrlError, setFightUrlError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedFightUrl, setCopiedFightUrl] = useState(false);

  const fightMeUrl = `${window.location.origin}${window.location.pathname}?fight=${encodeChallengeDNA(save)}`;

  const onlineByPlayerId = new Map<string, OnlinePlayerSummary>();
  const onlineByFriendCode = new Map<string, OnlinePlayerSummary>();
  const onlineByHandle = new Map<string, OnlinePlayerSummary>();
  for (const p of onlinePlayers) {
    onlineByPlayerId.set(p.playerId, p);
    if (p.friendCode) {
      onlineByFriendCode.set(p.friendCode.toUpperCase(), p);
    }
    if (p.handle) {
      onlineByHandle.set(p.handle.replace(/^@/, '').toUpperCase(), p);
    }
  }

  const friendIds = new Set(save.friends.map((f) => f.playerId));
  const friendCodes = new Set(
    save.friends.map((f) => f.friendCode.toUpperCase()).filter(Boolean)
  );
  const friendHandles = new Set(
    save.friends.map((f) => f.handle.replace(/^@/, '').toUpperCase()).filter(Boolean)
  );
  const otherOnlinePlayers = onlinePlayers.filter(
    (p) =>
      p.playerId !== save.playerId &&
      !friendIds.has(p.playerId) &&
      !friendCodes.has(p.friendCode.toUpperCase()) &&
      !friendHandles.has(p.handle.replace(/^@/, '').toUpperCase())
  );
  const otherOnlineCount = onlinePlayers.filter((p) => p.playerId !== save.playerId).length;

  const handleCopyCode = async () => {
    await copyTextReliable(save.friendCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyFightUrl = async () => {
    await copyTextReliable(fightMeUrl);
    setCopiedFightUrl(true);
    setTimeout(() => setCopiedFightUrl(false), 2000);
  };

  const handleAddFriendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = friendQuery.trim();
    if (!q) {
      setFriendFeedback({ ok: false, text: 'Enter a Friend Code or Callsign.' });
      return;
    }

    setAddingFriend(true);
    setFriendFeedback(null);

    // If user pasted a Fight Me URL, extract friend code or handle if present
    let resolvedQuery = q;
    const ghost = decodeChallengeDNA(q);
    if (ghost) {
      resolvedQuery = ghost.friendCode || ghost.playerId || ghost.handle;
    }

    const res = await onAddFriend(resolvedQuery);
    setAddingFriend(false);
    if (res.ok) {
      setFriendQuery('');
      setFriendFeedback({ ok: true, text: 'Friend saved to your roster!' });
    } else {
      setFriendFeedback({ ok: false, text: res.reason ?? 'Player not found.' });
    }
  };

  const handleLaunchFightSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFightUrlError(null);
    const ghost = decodeChallengeDNA(fightUrlInput);
    if (!ghost) {
      setFightUrlError('Invalid Fight Me URL or challenge code.');
      return;
    }
    if (isSelfChallengeGhost(save, ghost)) {
      setFightUrlError('That is your own Fight Me URL — paste a friend’s link to fight their build.');
      return;
    }
    onLaunchFightUrl(ghost);
  };

  const renderFriendRow = (friend: FriendEntry) => {
    const live =
      onlineByPlayerId.get(friend.playerId) ??
      onlineByFriendCode.get(friend.friendCode.toUpperCase()) ??
      onlineByHandle.get(friend.handle.replace(/^@/, '').toUpperCase());
    const isOnline = Boolean(live);
    const inMatch = live?.status === 'in_match';
    const rigName = RIG_DEFINITIONS[live?.rigId ?? friend.rigId]?.name ?? friend.rigId;
    const armorName =
      ARMOR_DEFINITIONS[live?.armorId ?? friend.armorId]?.name ?? 'Unplated Frame';

    return (
      <div
        key={friend.playerId}
        className="bg-[#0B0D11] border border-white/10 rounded p-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <FighterAvatar
            handle={live?.handle ?? friend.handle}
            gender={live?.gender ?? friend.gender ?? 'boy'}
            armorId={live?.armorId ?? friend.armorId}
            appearance={live?.appearance ?? friend.appearance}
            premadeSkin={live?.premadeSkin ?? friend.premadeSkin ?? 'none'}
            customSkin={live?.customSkin ?? friend.customSkin}
            customSkinEquipped={live?.customSkinEquipped ?? friend.customSkinEquipped ?? false}
            isOnline={isOnline}
            size={46}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-xs shrink-0 ${
                  inMatch
                    ? 'bg-amber-400'
                    : isOnline
                    ? 'bg-emerald-400'
                    : 'bg-slate-600'
                }`}
                aria-hidden="true"
              />
              <span className="font-display font-bold text-lg text-slate-100 truncate">
                {live?.handle ?? friend.handle}
              </span>
              <span className="text-[11px] font-mono-tabular text-slate-400">
                {friend.friendCode}
              </span>
              <span
                className={`text-[10px] font-mono-tabular font-bold uppercase ${
                  inMatch
                    ? 'text-amber-400'
                    : isOnline
                    ? 'text-emerald-400'
                    : 'text-slate-500'
                }`}
              >
                {inMatch ? 'In Match' : isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 font-mono-tabular">
              {rigName} · {armorName} · Rank #{(live?.spireRank ?? friend.spireRank).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isOnline ? (
            <button
              type="button"
              disabled={inMatch || isMatchActive}
              onClick={() =>
                onChallengeFriend(
                  {
                    playerId: live!.playerId,
                    friendCode: live!.friendCode || friend.friendCode,
                    handle: live!.handle || friend.handle,
                  },
                  selectedArenaId === 0 ? undefined : selectedArenaId
                )
              }
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:bg-[#1C222E] disabled:text-slate-500 text-[#0B0D11] text-xs font-bold rounded cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              {inMatch ? 'In Match' : '1v1 Me'}
            </button>
          ) : (
            <button
              type="button"
              disabled={isMatchActive}
              title="Friend is offline — duel their AI Ghost copy right now"
              onClick={() =>
                onFightOfflineFriendGhost(
                  friend,
                  selectedArenaId === 0 ? undefined : selectedArenaId
                )
              }
              className="px-3 py-1.5 bg-[#1C222E] hover:bg-[#273042] disabled:opacity-50 border border-sky-400/45 text-sky-300 text-xs font-bold rounded cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              1v1 Ghost
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenArmoryForGift(friend.playerId)}
            className="px-2.5 py-1.5 bg-[#161B25] hover:bg-[#1E2533] border border-white/15 text-xs font-semibold text-sky-300 rounded cursor-pointer whitespace-nowrap"
          >
            Gift
          </button>
          <button
            type="button"
            aria-label={`Remove friend ${friend.handle}`}
            onClick={() => onRemoveFriend(friend.playerId)}
            className="px-2 py-1.5 text-xs text-slate-500 hover:text-rose-400 cursor-pointer"
          >
            Remove
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-[#07090D]/85 animate-spire-backdrop">
      <div className="w-full max-w-3xl max-h-full flex flex-col bg-[#131720] border border-white/15 rounded-md shadow-2xl overflow-hidden animate-spire-modal">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <div className="text-xs font-mono-tabular text-slate-400 flex items-center gap-2">
              <span
                className={`inline-block w-2 h-2 rounded-xs ${
                  isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span>
                {isConnected ? 'Arena Network Connected' : 'Connecting to Arena...'} ·{' '}
                {otherOnlineCount} Other Fighter{otherOnlineCount === 1 ? '' : 's'} Online
              </span>
            </div>
            <h2 className="font-display font-extrabold text-3xl tracking-wide text-slate-100">
              ONLINE 1V1 & FRIENDS
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Online & Friends"
            className="px-3.5 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-200 rounded cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 px-6 py-2.5 bg-[#0E1118] border-b border-white/10">
          <button
            type="button"
            onClick={() => setTab('quickmatch')}
            className={`px-4 py-1.5 text-xs font-semibold rounded border cursor-pointer whitespace-nowrap ${
              tab === 'quickmatch'
                ? 'bg-amber-500 border-amber-400 text-[#0B0D11]'
                : 'bg-[#161B25] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            Online 1v1 Quick Match
          </button>
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`px-4 py-1.5 text-xs font-semibold rounded border cursor-pointer whitespace-nowrap ${
              tab === 'friends'
                ? 'bg-amber-500 border-amber-400 text-[#0B0D11]'
                : 'bg-[#161B25] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            Friends ({save.friends.length})
            {incomingInvites.length > 0 ? ` · ${incomingInvites.length} Invite!` : ''}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {isMatchActive && (
            <div className="bg-[#0B0D11] border border-emerald-500/40 rounded px-3.5 py-2 text-xs text-emerald-300 font-mono-tabular">
              Live Match Running in Background — Inspecting All Friends ({save.friends.length})
            </div>
          )}

          {statusMessage && (
            <div className="bg-[#0B0D11] border border-sky-500/40 rounded px-3.5 py-2 text-xs text-sky-300 font-mono-tabular">
              {statusMessage}
            </div>
          )}

          {/* Incoming 1v1 Invites */}
          {incomingInvites.length > 0 && (
            <div className="space-y-2">
              {incomingInvites.map((inv) => {
                const inviteArena = getStratum(inv.stratumId ?? inv.fromStratumId);
                return (
                  <div
                    key={inv.inviteId}
                    className="bg-[#181E2B] border border-amber-500/50 rounded p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-mono-tabular text-amber-400 font-bold">
                        1V1 ME CHALLENGE RECEIVED
                      </div>
                      <div className="text-sm font-semibold text-slate-100">
                        {inv.fromHandle} ({inv.fromFriendCode}) wants a live 1v1 duel!
                      </div>
                      <div className="text-xs font-mono-tabular text-sky-300 mt-0.5">
                        Arena: {inv.stratumName || inviteArena.name} · {inviteArena.mapLayout.heightTiers} Floors ({inviteArena.hazardLabel})
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRespondInvite(inv.inviteId, true)}
                        className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-bold rounded cursor-pointer"
                      >
                        Accept 1v1
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondInvite(inv.inviteId, false)}
                        className="px-3 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-300 rounded cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'quickmatch' ? (
            <div key="quickmatch" className="space-y-5 animate-spire-panel">
              {/* Quick Match Card */}
              <div className="bg-[#0B0D11] border border-white/15 rounded p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="font-display font-bold text-2xl text-slate-100">
                      RANDOM ONLINE 1V1 MATCHMAKING
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 max-w-lg leading-relaxed">
                      Enter the global Arena queue to fight another online player in real time.
                      Random Online 1v1 automatically chooses the arena for you and waits up to {MATCHMAKING_WAIT_SECONDS} seconds for a live challenger.
                    </p>
                  </div>
                  <div className="text-right font-mono-tabular">
                    <div className="text-[11px] text-slate-400">Arena Mode</div>
                    <div className="text-sm font-bold text-amber-400">
                      Auto-Picked Random
                    </div>
                  </div>
                </div>

                {isSearchingMatch ? (
                  <div className="bg-[#131720] border border-amber-500/40 rounded p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-amber-300">
                        Searching for Online Challenger...
                      </span>
                      <span
                        data-testid="matchmaking-countdown"
                        className="font-display font-extrabold text-3xl text-amber-400 tabular-nums"
                      >
                        {searchSecondsLeft}s
                      </span>
                    </div>
                    <div className="h-2 bg-[#090B10] rounded-xs overflow-hidden border border-white/10">
                      <div
                        className="h-full bg-amber-500 transition-all duration-300"
                        style={{
                          width: `${Math.max(
                            5,
                            ((MATCHMAKING_WAIT_SECONDS - searchSecondsLeft) /
                              MATCHMAKING_WAIT_SECONDS) *
                              100
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Matching with players searching in Iron Spire...</span>
                      <button
                        type="button"
                        onClick={onCancelQuickMatch}
                        className="px-3 py-1 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-slate-200 rounded cursor-pointer"
                      >
                        Cancel Search
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onStartQuickMatch}
                    disabled={!isConnected}
                    className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#0B0D11] font-display font-extrabold text-2xl tracking-wide rounded cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    {isConnected
                      ? 'Find Random Online Opponent (1v1)'
                      : 'Connecting to Arena Network...'}
                  </button>
                )}
              </div>

              {/* Fight Me URL Section (Share + Paste & Fight) */}
              <div className="bg-[#0B0D11] border border-white/10 rounded p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                      "Fight Me" Snapshot URL (Offline Ghost Duel)
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Share your URL so friends can fight an offline AI copy of your build anytime, or use Friends → 1v1 Me to fight live.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyFightUrl}
                    className="px-3 py-1.5 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-xs font-semibold rounded cursor-pointer whitespace-nowrap"
                  >
                    {copiedFightUrl ? 'URL Copied!' : 'Copy My Fight Me URL'}
                  </button>
                </div>

                <input
                  type="text"
                  readOnly
                  aria-label="Your Fight Me URL"
                  value={fightMeUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full bg-[#131720] border border-white/10 rounded px-3 py-1.5 text-[11px] font-mono-tabular text-slate-300 select-all"
                />

                <form onSubmit={handleLaunchFightSubmit} className="flex flex-wrap gap-2 pt-1">
                  <input
                    type="text"
                    value={fightUrlInput}
                    onChange={(e) => setFightUrlInput(e.target.value)}
                    placeholder="Paste a friend's Fight Me URL or challenge code..."
                    aria-label="Paste Fight Me URL"
                    className="flex-1 min-w-[220px] bg-[#131720] border border-white/15 rounded px-3 py-1.5 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-100 rounded cursor-pointer whitespace-nowrap"
                  >
                    Fight URL Ghost
                  </button>
                </form>
                {fightUrlError && (
                  <div className="text-xs text-rose-400 font-mono-tabular">{fightUrlError}</div>
                )}
              </div>
            </div>
          ) : (
            <div key="friends" className="space-y-5 animate-spire-panel">
              {/* Your Friend Code & Share Bar */}
              <div className="bg-[#0B0D11] border border-white/15 rounded p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono-tabular text-slate-400">
                    Your Saved Identity · {save.handle}
                  </div>
                  <div className="font-display font-bold text-2xl text-amber-400 tracking-wider">
                    {save.friendCode}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="px-3.5 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-100 rounded cursor-pointer whitespace-nowrap"
                  >
                    {copiedCode ? 'Friend Code Copied!' : 'Copy Friend Code'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyFightUrl}
                    className="px-3.5 py-1.5 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-xs font-semibold rounded cursor-pointer whitespace-nowrap"
                  >
                    {copiedFightUrl ? 'Fight Me URL Copied!' : 'Copy Fight Me URL'}
                  </button>
                </div>
              </div>

              {/* Add Friend Form */}
              <form
                onSubmit={handleAddFriendSubmit}
                className="bg-[#0B0D11] border border-white/10 rounded p-4 space-y-2.5"
              >
                <label
                  htmlFor="add-friend-input"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Add & Save a Friend (Enter Friend Code, Callsign, or Fight Me URL)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="add-friend-input"
                    type="text"
                    value={friendQuery}
                    onChange={(e) => setFriendQuery(e.target.value)}
                    placeholder="e.g. IRON-7K2P or ROOKIE_01"
                    className="flex-1 min-w-[200px] bg-[#131720] border border-white/15 rounded px-3 py-2 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={addingFriend}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#0B0D11] text-xs font-bold rounded cursor-pointer whitespace-nowrap"
                  >
                    {addingFriend ? 'Adding...' : 'Add Friend'}
                  </button>
                </div>
                {friendFeedback && (
                  <div
                    className={`text-xs font-mono-tabular ${
                      friendFeedback.ok ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {friendFeedback.text}
                  </div>
                )}
              </form>

              {/* Challenge Arena Selector for 1v1 Me Requests */}
              <div className="bg-[#0B0D11] border border-white/15 rounded p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-slate-200 font-semibold">
                      Pick Arena Map for 1v1 Me Challenges ({STRATA.length} Arenas)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Choose which arena background &amp; layout you want when challenging a friend or online player.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={arenaSearch}
                      onChange={(e) => setArenaSearch(e.target.value)}
                      placeholder="Filter 50 arenas..."
                      aria-label="Filter 50 arenas"
                      className="w-36 bg-[#131720] border border-white/15 rounded px-2.5 py-1 text-[11px] font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-400"
                    />
                    <span className="text-xs font-mono-tabular text-amber-400 font-semibold">
                      {selectedArenaId === 0
                        ? 'Random Arena'
                        : `${getStratum(selectedArenaId).name}`}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                  <button
                    type="button"
                    onClick={() => setSelectedArenaId(0)}
                    className={`p-2 rounded border text-left cursor-pointer transition-colors ${
                      selectedArenaId === 0
                        ? 'bg-amber-500/15 border-amber-400 text-amber-300'
                        : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-bold">Random Arena</div>
                    <div className="text-[10px] font-mono-tabular text-slate-400">
                      Auto-pick 1–{STRATA.length}
                    </div>
                  </button>

                  {STRATA.filter((s) => {
                    const q = arenaSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      s.name.toLowerCase().includes(q) ||
                      String(s.id).includes(q)
                    );
                  }).map((s) => {
                    const active = selectedArenaId === s.id;
                    const isSaved = save.savedArenas.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedArenaId(s.id)}
                        style={{
                          backgroundImage: `linear-gradient(135deg, ${s.bgTopHex}, ${s.bgBottomHex})`,
                        }}
                        className={`p-2 rounded border text-left cursor-pointer transition-colors ${
                          active
                            ? 'border-amber-400 ring-1 ring-amber-400/50'
                            : 'border-white/10 hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-[10px] font-mono-tabular font-bold"
                            style={{ color: s.accentHex }}
                          >
                            {String(s.id).padStart(2, '0')} · {s.mapLayout.heightTiers}F
                          </span>
                          {isSaved && (
                            <span className="text-[9px] font-mono-tabular text-amber-300 font-bold">
                              ★ Saved
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-slate-100 truncate">
                          {s.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Saved Friends Roster */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-slate-300 font-semibold">
                    Saved Friends ({save.friends.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Ask any online friend for a live 1v1 duel
                  </span>
                </div>

                {save.friends.length === 0 ? (
                  <div className="bg-[#0B0D11] border border-white/10 rounded p-4 text-xs text-slate-400">
                    No friends saved yet. Share your Friend Code ({save.friendCode}) or add an online player below!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {save.friends.map((f) => renderFriendRow(f))}
                  </div>
                )}
              </div>

              {/* Online Players Directory */}
              {otherOnlinePlayers.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <div>
                    <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-slate-300 font-semibold">
                      Online Fighters Right Now ({otherOnlinePlayers.length})
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Real players currently connected to Iron Spire in other tabs or devices. Click 1v1 Me to send them a live duel request.
                    </p>
                  </div>
                  <div className="space-y-2">
                    {otherOnlinePlayers.map((p) => (
                      <div
                        key={p.playerId}
                        className="bg-[#0B0D11] border border-white/10 rounded p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FighterAvatar
                            handle={p.handle}
                            gender={p.gender ?? 'boy'}
                            armorId={p.armorId}
                            appearance={p.appearance}
                            premadeSkin={p.premadeSkin ?? 'none'}
                            customSkin={p.customSkin}
                            customSkinEquipped={p.customSkinEquipped ?? false}
                            isOnline
                            size={44}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-xs bg-emerald-400 shrink-0" />
                              <span className="font-display font-bold text-lg text-slate-100 truncate">
                                {p.handle}
                              </span>
                              <span className="text-[11px] font-mono-tabular text-slate-400">
                                {p.friendCode}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono-tabular">
                              {RIG_DEFINITIONS[p.rigId]?.name} · Rank #{p.spireRank.toLocaleString()}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onAddFriend(p.friendCode)}
                            className="px-3 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-100 rounded cursor-pointer whitespace-nowrap"
                          >
                            + Add Friend
                          </button>
                          <button
                            type="button"
                            disabled={p.status === 'in_match' || isMatchActive}
                            onClick={() =>
                              onChallengeFriend(
                                {
                                  playerId: p.playerId,
                                  friendCode: p.friendCode,
                                  handle: p.handle,
                                },
                                selectedArenaId === 0 ? undefined : selectedArenaId
                              )
                            }
                            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#0B0D11] text-xs font-bold rounded cursor-pointer whitespace-nowrap"
                          >
                            1v1 Me
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
