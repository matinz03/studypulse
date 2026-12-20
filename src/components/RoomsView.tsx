import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Users,
  Sparkles,
  Flame,
  X,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Trash2,
  Swords,
  Send,
  Timer,
  Lock,
  Globe,
  BellOff,
  Bell,
  Link2,
  Check,
  Eye,
  EyeOff,
  MessageSquare,
  Settings,
  RefreshCw,
  LogOut,
  UserMinus,
} from 'lucide-react';
import { FloatingEmoji, Room, RoomOccupant } from '../types';
import { ThemeId, getThemeMeta, resolveAccent } from '../themes';
import { formatClock } from './FocusView';
import { RoomTavernCanvas } from './RoomTavernCanvas';
import { SUBJECT_PALETTE_12 } from './SubjectManagerModal';

interface RoomMember {
  id: number;
  username: string;
  displayName: string;
  avatar: string;
  joinedAt: number;
}

interface RoomsViewProps {
  themeId?: ThemeId;
  rooms: Room[];
  selectedRoomId: number;
  onSelectRoom: (roomId: number) => void;
  onCreateRoom: (
    name: string,
    topic: string,
    icon: string,
    accent: string,
    opts?: { isPrivate?: boolean; passcode?: string; quietMode?: boolean }
  ) => Promise<void>;
  onUpdateRoom?: (
    roomId: number,
    patch: {
      name?: string;
      topic?: string;
      icon?: string;
      accent?: string;
      quietMode?: boolean;
      isPrivate?: boolean;
      passcode?: string;
      rotateInvite?: boolean;
    }
  ) => Promise<void>;
  onLoadRoomMembers?: (roomId: number) => Promise<RoomMember[]>;
  onRemoveRoomMember?: (roomId: number, userId: number) => Promise<void>;
  onClearRoomChat?: (roomId: number) => Promise<void>;
  onLeaveRoom?: (roomId: number) => Promise<void>;
  onDeleteRoom?: (roomId: number) => Promise<void>;
  onUnlockRoom?: (roomId: number, payload: { passcode?: string; inviteCode?: string }) => Promise<void>;
  onToggleQuietMode?: (roomId: number, quietMode: boolean) => Promise<void>;
  floatingEmojis: FloatingEmoji[];
  onSendCheer: (emoji: string) => void;
  currentUserId: number;
  isRunning: boolean;
  heroEnergy?: number;
  onJumpToFocus: () => void;
  onMatchSubject?: (subjectName: string) => void;
  onRaidStrike?: (roomId: number) => Promise<void>;
  onSendRoomChat?: (roomId: number, content: string) => Promise<void>;
  onSyncRoomTimer?: (phase: 'focus' | 'break') => void;
}

const CHEERS = ['🔥', '⚡', '👏', '☕', '🚀', '🤍'];
const ROOM_ICONS = ['💻', '🏛️', '⚡', '🔥', '🚀', '🧠'];
const ROOM_ACCENTS = SUBJECT_PALETTE_12.slice(0, 6);

function computeLiveSec(occ: RoomOccupant, nowMs: number) {
  if (occ.status !== 'studying') return occ.baseElapsedSec;
  return occ.baseElapsedSec + Math.max(0, Math.floor((nowMs - occ.startedAtMs) / 1000));
}

export function RoomsView({
  themeId = 'shadcn-dark',
  rooms,
  selectedRoomId,
  onSelectRoom,
  onCreateRoom,
  onUpdateRoom,
  onLoadRoomMembers,
  onRemoveRoomMember,
  onClearRoomChat,
  onLeaveRoom,
  onDeleteRoom,
  onUnlockRoom,
  onToggleQuietMode,
  floatingEmojis,
  onSendCheer,
  currentUserId,
  isRunning,
  heroEnergy = 0,
  onJumpToFocus,
  onMatchSubject,
  onRaidStrike,
  onSendRoomChat,
  onSyncRoomTimer,
}: RoomsViewProps) {
  const [nowMs, setNowMs] = useState(Date.now());
  const [creating, setCreating] = useState(false);
  const [showAllGrid, setShowAllGrid] = useState(() => window.matchMedia('(min-width: 960px)').matches);
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [icon, setIcon] = useState('🚀');
  const [accent, setAccent] = useState('#38BDF8');
  const [isPrivateRoom, setIsPrivateRoom] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [showCreatePass, setShowCreatePass] = useState(false);
  const [quietModeCreate, setQuietModeCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [roomSearch, setRoomSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState<'all' | 'active' | 'private'>('all');
  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [strikingRaid, setStrikingRaid] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [unlockModalRoom, setUnlockModalRoom] = useState<Room | null>(null);
  const [unlockPasscode, setUnlockPasscode] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [manageRoom, setManageRoom] = useState<Room | null>(null);
  const [editName, setEditName] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [editIcon, setEditIcon] = useState('🚀');
  const [editAccent, setEditAccent] = useState('#38BDF8');
  const [editPrivate, setEditPrivate] = useState(false);
  const [editPasscode, setEditPasscode] = useState('');
  const [showEditPass, setShowEditPass] = useState(false);
  const [editQuiet, setEditQuiet] = useState(false);
  const [manageBusy, setManageBusy] = useState(false);
  const [manageError, setManageError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const roomSearchRef = useRef<HTMLInputElement>(null);
  const [copiedRoomInfo, setCopiedRoomInfo] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (manageRoom && !manageBusy) { setManageRoom(null); return; }
        if (unlockModalRoom && !unlockBusy) { setUnlockModalRoom(null); return; }
      }
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        roomSearchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [manageRoom, manageBusy, unlockModalRoom, unlockBusy]);
  const railRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ down: boolean; startX: number; scrollLeft: number; dragged: boolean }>({
    down: false,
    startX: 0,
    scrollLeft: 0,
    dragged: false,
  });

  const themeMeta = getThemeMeta(themeId);

  useEffect(() => {
    const t = window.setInterval(() => {
      if (!document.hidden) setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const el = railRef.current;
    if (!el || showAllGrid) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [showAllGrid, rooms.length]);

  useEffect(() => {
    if (showAllGrid || !railRef.current) return;
    const target = railRef.current.querySelector<HTMLElement>(`[data-room-id="${selectedRoomId}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [selectedRoomId, rooms.length, showAllGrid]);

  function scrollRail(dir: -1 | 1) {
    railRef.current?.scrollBy({ left: dir * 240, behavior: 'smooth' });
  }

  const currentRoom = rooms.find((r) => r.id === selectedRoomId) || rooms[0];

  async function submitRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    if (isPrivateRoom && passcode.trim().length < 3) {
      setCreateError('Passcode must be at least 3 characters.');
      return;
    }
    setBusy(true);
    setCreateError(null);
    try {
      await onCreateRoom(name.trim(), topic.trim() || 'Open focus desk', icon, accent, {
        isPrivate: isPrivateRoom,
        passcode: isPrivateRoom ? passcode.trim() : undefined,
        quietMode: quietModeCreate,
      });
      setName('');
      setTopic('');
      setPasscode('');
      setIsPrivateRoom(false);
      setQuietModeCreate(false);
      setCreating(false);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create room');
    } finally {
      setBusy(false);
    }
  }

  function handleRoomCardSelect(room: Room) {
    if (room.locked) {
      setUnlockModalRoom(room);
      setUnlockPasscode('');
      setUnlockError(null);
      return;
    }
    onSelectRoom(room.id);
  }

  async function submitUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!unlockModalRoom || !onUnlockRoom || !unlockPasscode.trim() || unlockBusy) return;
    setUnlockBusy(true);
    setUnlockError(null);
    try {
      await onUnlockRoom(unlockModalRoom.id, { passcode: unlockPasscode.trim() });
      setUnlockModalRoom(null);
      setUnlockPasscode('');
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Incorrect passcode');
    } finally {
      setUnlockBusy(false);
    }
  }

  async function handleCopyInvite() {
    if (!currentRoom?.inviteCode) return;
    const url = `${window.location.origin}/?invite=${currentRoom.inviteCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      window.prompt('Copy this invite link:', url);
    }
  }

  async function handleDelete(roomId: number) {
    if (!onDeleteRoom || deletingId !== null || rooms.length <= 1) return;
    setDeletingId(roomId);
    try {
      await onDeleteRoom(roomId);
      setConfirmDeleteId(null);
      if (manageRoom?.id === roomId) setManageRoom(null);
    } finally {
      setDeletingId(null);
    }
  }

  async function openManageModal(room: Room) {
    setManageRoom(room);
    setEditName(room.name);
    setEditTopic(room.topic);
    setEditIcon(room.icon);
    setEditAccent(room.accent);
    setEditPrivate(Boolean(room.isPrivate));
    setEditPasscode('');
    setShowEditPass(false);
    setEditQuiet(Boolean(room.quietMode));
    setManageError(null);
    setConfirmDeleteId(null);
    setConfirmClearChat(false);
    setMembers([]);
    if (onLoadRoomMembers && room.createdBy === currentUserId) {
      setMembersLoading(true);
      try {
        setMembers(await onLoadRoomMembers(room.id));
      } catch { /* ignore member load error */ }
      finally { setMembersLoading(false); }
    }
  }

  async function submitManage(e: React.FormEvent) {
    e.preventDefault();
    if (!manageRoom || !onUpdateRoom || manageBusy) return;
    if (!editName.trim()) { setManageError('Room name cannot be empty.'); return; }
    if (editPrivate && !manageRoom.isPrivate && editPasscode.trim().length < 3) {
      setManageError('Passcode must be at least 3 characters when switching to private.');
      return;
    }
    if (editPrivate && editPasscode.trim() && editPasscode.trim().length < 3) {
      setManageError('New passcode must be at least 3 characters.');
      return;
    }
    setManageBusy(true);
    setManageError(null);
    try {
      await onUpdateRoom(manageRoom.id, {
        name: editName.trim(),
        topic: editTopic.trim() || 'Open co-study room',
        icon: editIcon,
        accent: editAccent,
        quietMode: editQuiet,
        isPrivate: editPrivate,
        ...(editPrivate && editPasscode.trim() ? { passcode: editPasscode.trim() } : {}),
      });
      setManageRoom(null);
    } catch (err) {
      setManageError(err instanceof Error ? err.message : 'Unable to save room changes');
    } finally {
      setManageBusy(false);
    }
  }

  async function handleRotateInvite() {
    if (!manageRoom || !onUpdateRoom || manageBusy) return;
    setManageBusy(true);
    setManageError(null);
    try {
      await onUpdateRoom(manageRoom.id, { rotateInvite: true });
    } catch (err) {
      setManageError(err instanceof Error ? err.message : 'Unable to rotate invite link');
    } finally {
      setManageBusy(false);
    }
  }

  async function handleClearChat() {
    if (!manageRoom || !onClearRoomChat || manageBusy) return;
    setManageBusy(true);
    setManageError(null);
    try {
      await onClearRoomChat(manageRoom.id);
      setConfirmClearChat(false);
    } catch (err) {
      setManageError(err instanceof Error ? err.message : 'Unable to clear chat');
    } finally {
      setManageBusy(false);
    }
  }

  async function handleKickMember(userId: number) {
    if (!manageRoom || !onRemoveRoomMember || manageBusy) return;
    setManageBusy(true);
    try {
      await onRemoveRoomMember(manageRoom.id, userId);
      setMembers(curr => curr.filter(m => m.id !== userId));
    } catch (err) {
      setManageError(err instanceof Error ? err.message : 'Unable to remove member');
    } finally {
      setManageBusy(false);
    }
  }

  async function submitChat(e: React.FormEvent) {
    e.preventDefault();
    if (!currentRoom || !onSendRoomChat || !chatText.trim() || sendingChat) return;
    setSendingChat(true);
    setChatError(null);
    try {
      await onSendRoomChat(currentRoom.id, chatText.trim());
      setChatText('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send message');
    } finally {
      setSendingChat(false);
    }
  }

  async function triggerRaidStrike() {
    if (!currentRoom || !onRaidStrike || strikingRaid) return;
    setStrikingRaid(true);
    try {
      await onRaidStrike(currentRoom.id);
    } finally {
      setStrikingRaid(false);
    }
  }

  const cycleSec = Math.floor(nowMs / 1000) % 1800;
  const syncPhase: 'focus' | 'break' = cycleSec < 1500 ? 'focus' : 'break';
  const syncRemaining = syncPhase === 'focus' ? 1500 - cycleSec : 1800 - cycleSec;

  return (
    <div className="space-y-4">
      {/* Room Selector Rail Header & Desktop Controls */}
      <div className="studio-section-heading">
        <h2>Browse rooms</h2>
        <div className="flex items-center gap-1.5">
          {!showAllGrid && (
            <>
              <button
                type="button"
                aria-label="Scroll rooms left"
                onClick={() => scrollRail(-1)}
                className="w-7 h-7 rounded-full sp-badge text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Scroll rooms right"
                onClick={() => scrollRail(1)}
                className="w-7 h-7 rounded-full sp-badge text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowAllGrid((v) => !v)}
            aria-pressed={showAllGrid}
            className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition ${
              showAllGrid ? 'sp-tab-active' : 'sp-badge hover:opacity-90'
            }`}
          >
            <LayoutGrid className="w-3 h-3" />
            <span>Grid view</span>
          </button>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="px-3 py-1.5 rounded-full sp-btn-primary text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            {creating ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{creating ? 'Close' : 'New Room'}</span>
          </button>
        </div>
      </div>

      {/* Room Creator Drawer */}
      <AnimatePresence>
        {creating && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={submitRoom}
            className="glass-card rounded-2xl p-4 space-y-3 overflow-hidden"
          >
            <input
              type="text"
              required
              maxLength={40}
              placeholder="Room name (e.g. Midnight LeetCode)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl sp-input text-xs"
            />
            <input
              type="text"
              maxLength={55}
              placeholder="Focus topic (optional)"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl sp-input text-xs"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {ROOM_ICONS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setIcon(em)}
                    className={`w-8 h-8 rounded-lg text-base cursor-pointer ${
                      icon === em ? 'sp-tab-active' : 'opacity-65'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {ROOM_ACCENTS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAccent(c)}
                    className={`w-5 h-5 rounded-full border border-[var(--studio-border)] cursor-pointer ${
                      accent === c ? 'ring-2 ring-white scale-110' : 'opacity-70'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl sp-inset">
              <button
                type="button"
                onClick={() => {
                  setIsPrivateRoom(false);
                  setCreateError(null);
                }}
                className={`py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                  !isPrivateRoom ? 'sp-tab-active text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Globe className="w-3.5 h-3.5" /> Public
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPrivateRoom(true);
                  setCreateError(null);
                }}
                className={`py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                  isPrivateRoom ? 'sp-tab-active text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Lock className="w-3.5 h-3.5" /> Private
              </button>
            </div>

            {isPrivateRoom && (
              <div className="relative">
                <input
                  type={showCreatePass ? 'text' : 'password'}
                  required
                  minLength={3}
                  maxLength={32}
                  placeholder="Room passcode (3+ chars)"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 rounded-xl sp-input text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePass((v) => !v)}
                  aria-label={showCreatePass ? 'Hide passcode' : 'Show passcode'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showCreatePass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}

            <label className="flex items-center justify-between p-2.5 rounded-xl sp-inset text-xs cursor-pointer">
              <span className="flex items-center gap-2 font-semibold text-slate-200">
                <BellOff className="w-3.5 h-3.5 text-slate-400" />
                <span>Quiet Mode (pause chat during 25m focus)</span>
              </span>
              <input
                type="checkbox"
                checked={quietModeCreate}
                onChange={(e) => setQuietModeCreate(e.target.checked)}
                className="w-4 h-4 accent-current"
              />
            </label>

            {createError && (
              <p className="text-[11px] font-bold px-2.5 py-1.5 rounded-xl sp-danger-pill">{createError}</p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer"
            >
              {busy ? 'Opening Room...' : 'Launch Room'}
            </button>
          </motion.form>
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center gap-2 mb-2.5">
        <input
          ref={roomSearchRef}
          type="search"
          value={roomSearch}
          onChange={(e) => setRoomSearch(e.target.value)}
          placeholder="Filter rooms by name or topic... ( / )"
          aria-label="Filter study rooms"
          className="flex-1 min-w-[160px] px-3 py-2 rounded-xl sp-input text-xs"
        />
        <div className="flex items-center gap-1" role="group" aria-label="Room filter">
          {(['all', 'active', 'private'] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={roomFilter === k}
              onClick={() => setRoomFilter(k)}
              className={`px-2.5 py-1.5 min-h-[34px] rounded-xl text-xs font-bold capitalize cursor-pointer border ${
                roomFilter === k ? 'sp-tab-active' : 'sp-inset text-[var(--sp-fg-soft)]'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
        {rooms.some((r) => r.activeCount > 0) && (
          <button
            type="button"
            onClick={() => {
              const busiest = [...rooms].sort((a, b) => b.activeCount - a.activeCount)[0];
              if (busiest) handleRoomCardSelect(busiest);
            }}
            className="px-2.5 py-1.5 min-h-[34px] rounded-xl sp-badge text-xs font-bold cursor-pointer shrink-0"
          >
            Most active
          </button>
        )}
        <span className="text-[11px] font-mono-num text-[var(--sp-fg-muted)] ml-auto">
          {rooms.filter((r) => {
            if (roomFilter === 'active' && r.activeCount === 0) return false;
            if (roomFilter === 'private' && !r.isPrivate) return false;
            const q = roomSearch.trim().toLowerCase();
            return !q || r.name.toLowerCase().includes(q) || (r.topic || '').toLowerCase().includes(q);
          }).length}/{rooms.length} rooms
        </span>
      </div>

      {/* Scrollable / Draggable Room Cards Rail OR Full Wrap Grid */}
      <div
        ref={railRef}
        onMouseDown={(e) => {
          if (showAllGrid || !railRef.current) return;
          dragRef.current = {
            down: true,
            startX: e.pageX - railRef.current.offsetLeft,
            scrollLeft: railRef.current.scrollLeft,
            dragged: false,
          };
        }}
        onMouseMove={(e) => {
          if (showAllGrid || !dragRef.current.down || !railRef.current) return;
          const x = e.pageX - railRef.current.offsetLeft;
          const dx = x - dragRef.current.startX;
          if (Math.abs(dx) > 5) dragRef.current.dragged = true;
          railRef.current.scrollLeft = dragRef.current.scrollLeft - dx;
        }}
        onMouseUp={() => {
          dragRef.current.down = false;
        }}
        onMouseLeave={() => {
          dragRef.current.down = false;
        }}
        className={
          showAllGrid
            ? 'studio-room-grid'
            : 'flex gap-2.5 overflow-x-auto glass-scroll pb-2 cursor-grab active:cursor-grabbing select-none'
        }
      >
        {rooms.filter((r) => {
          if (roomFilter === 'active' && r.activeCount === 0) return false;
          if (roomFilter === 'private' && !r.isPrivate) return false;
          const q = roomSearch.trim().toLowerCase();
          return !q || r.name.toLowerCase().includes(q) || (r.topic || '').toLowerCase().includes(q);
        }).length === 0 && (
          <div className="text-xs text-[var(--sp-fg-muted)] py-3 text-center w-full space-y-2">
            <p>No rooms match this filter.</p>
            <button
              type="button"
              onClick={() => {
                setRoomSearch('');
                setRoomFilter('all');
              }}
              className="px-3 py-1.5 rounded-xl sp-badge text-xs font-bold cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        )}
        {rooms
          .filter((r) => {
            if (roomFilter === 'active' && r.activeCount === 0) return false;
            if (roomFilter === 'private' && !r.isPrivate) return false;
            const q = roomSearch.trim().toLowerCase();
            return !q || r.name.toLowerCase().includes(q) || (r.topic || '').toLowerCase().includes(q);
          })
          .map((room) => {
          const active = room.id === currentRoom?.id;
          return (
            <motion.div
              key={room.id}
              data-room-id={room.id}
              className={`studio-room-card ${showAllGrid ? '' : 'studio-room-card-rail'} glass-card ${active ? 'studio-room-card-active' : ''}`}
            >
              <button
                type="button"
                className="studio-room-select"
                aria-label={`${room.name}, ${room.locked ? 'passcode protected, ' : ''}${room.activeCount} live`}
                aria-pressed={active}
                onClick={() => {
                  if (dragRef.current.dragged) {
                    dragRef.current.dragged = false;
                    return;
                  }
                  handleRoomCardSelect(room);
                }}
              />
              <div className="flex items-center justify-between gap-1.5 mb-2">
                <span className="w-8 h-8 rounded-xl sp-inset flex items-center justify-center text-base shrink-0">
                  {room.icon}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {room.isPrivate && (
                    <span
                      title={room.locked ? 'Locked private room' : 'Unlocked private room'}
                      className="w-7 h-7 rounded-full sp-badge flex items-center justify-center text-slate-300"
                    >
                      <Lock className="w-3 h-3" />
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full sp-badge text-[11px] font-bold flex items-center gap-1">
                    <span
                      className="w-1.5 h-1.5 rounded-full animate-pulse"
                      style={{ backgroundColor: themeMeta.colors.accent }}
                    />
                    {room.activeCount} live
                  </span>
                  {onUpdateRoom && room.createdBy === currentUserId && (
                    <button
                      type="button"
                      aria-label={`Manage room ${room.name}`}
                      title="Manage room"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openManageModal(room);
                      }}
                      className="relative z-[1] w-9 h-9 rounded-full sp-badge hover:opacity-90 flex items-center justify-center cursor-pointer transition"
                    >
                      <Settings className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="text-sm font-bold text-white truncate flex items-center gap-1">
                <span className="truncate">{room.name}</span>
                {room.quietMode && <BellOff className="w-3 h-3 text-slate-400 shrink-0" />}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {room.locked ? 'Passcode protected' : room.topic}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Live Room Arena */}
      {currentRoom && (
        <div className="glass-card rounded-3xl p-4 relative overflow-hidden">
          {/* Floating Emoji Cheer Overlay */}
          <div className="pointer-events-none absolute inset-x-0 bottom-16 top-4 overflow-hidden z-20">
            <AnimatePresence>
              {floatingEmojis
                .filter((fe) => fe.id)
                .map((fe) => (
                  <motion.div
                    key={fe.id}
                    initial={{ opacity: 0, y: 80, scale: 0.6 }}
                    animate={{ opacity: [0, 1, 1, 0], y: -180, scale: [0.8, 1.35, 1.1] }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 2.3, ease: 'easeOut' }}
                    style={{ left: `${fe.xOffset}%` }}
                    className="absolute bottom-0 flex flex-col items-center"
                  >
                    <span className="text-3xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]">{fe.emoji}</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full sp-badge">
                      {fe.sender}
                    </span>
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>

          <div className="studio-current-room-header relative z-10">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-xl">{currentRoom.icon}</span>
              <div className="min-w-0">
                <h2>{currentRoom.name}</h2>
                <p className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5">
                  <Users className="w-3 h-3" />
                  <span>{currentRoom.totalCount} seated</span>
                  <span>•</span>
                  <span className="font-semibold text-white">{currentRoom.activeCount} studying</span>
                </p>
              </div>
            </div>

            <div className="studio-current-room-actions">
              <button
                type="button"
                onClick={async () => {
                  const text = `${currentRoom.icon} ${currentRoom.name} — ${currentRoom.activeCount} studying / ${currentRoom.totalCount} seated${currentRoom.inviteCode ? ` · ${window.location.origin}/?invite=${currentRoom.inviteCode}` : ''}`;
                  try {
                    await navigator.clipboard.writeText(text);
                    setCopiedRoomInfo(true);
                    window.setTimeout(() => setCopiedRoomInfo(false), 1600);
                  } catch { /* ignore */ }
                }}
                title="Copy room summary"
                aria-label="Copy room summary"
                className="h-9 px-2.5 rounded-xl sp-badge text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-90 transition"
              >
                {copiedRoomInfo ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <span>Info</span>}
              </button>
              {currentRoom.inviteCode && (
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  title="Copy shareable room invite link"
                  className="h-9 px-2.5 rounded-xl sp-badge text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:text-white transition"
                >
                  {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{copiedInvite ? 'Copied' : 'Invite'}</span>
                </button>
              )}
              {onToggleQuietMode && (!currentRoom.createdBy || currentRoom.createdBy === currentUserId) && (
                <button
                  type="button"
                  onClick={() => onToggleQuietMode(currentRoom.id, !currentRoom.quietMode)}
                  aria-label="Quiet mode"
                  aria-pressed={currentRoom.quietMode}
                  title="Toggle quiet mode during focus blocks"
                  className={`h-9 px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition ${
                    currentRoom.quietMode ? 'sp-tab-active text-white' : 'sp-badge text-slate-300 hover:text-white'
                  }`}
                >
                  {currentRoom.quietMode ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{currentRoom.quietMode ? 'Quiet' : 'Open'}</span>
                </button>
              )}
              {onUpdateRoom && currentRoom.createdBy === currentUserId && (
                <button
                  type="button"
                  aria-label="Manage current room"
                  title="Edit room, privacy, members & danger zone"
                  onClick={() => void openManageModal(currentRoom)}
                  className="h-9 px-2.5 rounded-xl sp-badge text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-90 transition"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Manage</span>
                </button>
              )}
              {onLeaveRoom && currentRoom.isPrivate && currentRoom.createdBy !== currentUserId && (
                <button
                  type="button"
                  aria-label="Leave private room"
                  title="Leave this private room"
                  onClick={() => void onLeaveRoom(currentRoom.id)}
                  className="h-9 px-2.5 rounded-xl sp-badge text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:border-rose-400/60 hover:text-rose-400 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Leave</span>
                </button>
              )}
              {!isRunning && (
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={onJumpToFocus}
                  className="focus-action-primary"
                >
                  <Flame className="w-3.5 h-3.5" aria-hidden="true" /> Open timer
                </motion.button>
              )}
            </div>
          </div>

          {/* Live Pixel Study Tavern Canvas */}
          <RoomTavernCanvas
            occupants={currentRoom.occupants}
            currentUserId={currentUserId}
            themeId={themeId}
          />

          {/* Synchronized Group Pomodoro Clock + Co-Op Weekly Raid Boss */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3 relative z-10">
            <div className="rounded-2xl p-3 sp-inset border border-[var(--studio-border)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Timer className="w-3 h-3" /> Synced Room Clock
                </div>
                <div className="text-xs font-extrabold text-white mt-0.5 flex items-center gap-1.5">
                  <span>{syncPhase === 'focus' ? '🔥 25m Focus' : '☕ 5m Break'}</span>
                  <span className="font-mono-num text-sm">{formatClock(syncRemaining)}</span>
                </div>
              </div>
              {onSyncRoomTimer && (
                <button
                  type="button"
                  onClick={() => onSyncRoomTimer(syncPhase)}
                  className="px-2.5 py-1.5 rounded-xl sp-btn-primary text-[10px] font-extrabold shrink-0 cursor-pointer"
                >
                  Join Sync
                </button>
              )}
            </div>

            {currentRoom.raid && (
              <div className="rounded-2xl p-3 sp-inset border border-rose-500/35 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-rose-500 truncate">
                    🌑 Active Nightmare Gate Siege
                  </div>
                  {onRaidStrike && (
                    <button
                      type="button"
                      disabled={strikingRaid || heroEnergy < 1 || currentRoom.raid.bossHp <= 0}
                      onClick={triggerRaidStrike}
                      className="px-2.5 py-1 rounded-xl sp-btn-primary text-[10px] font-extrabold shrink-0 flex items-center gap-1 cursor-pointer disabled:opacity-45 whitespace-nowrap"
                    >
                      <Swords className="w-3 h-3" />
                      <span>{currentRoom.raid.bossHp <= 0 ? 'Sealed!' : 'Strike (1⚡)'}</span>
                    </button>
                  )}
                </div>
                <div className="text-xs font-extrabold text-white truncate">
                  {currentRoom.raid.bossIcon} {currentRoom.raid.bossName}
                </div>
                <div className="h-2 rounded-full bg-[var(--studio-border)] overflow-hidden border border-[var(--studio-border)]">
                  <div
                    className="h-full rounded-full transition-all bg-gradient-to-r from-rose-600 via-rose-500 to-amber-400"
                    style={{
                      width: `${Math.max(0, Math.round((currentRoom.raid.bossHp / Math.max(1, currentRoom.raid.bossMaxHp)) * 100))}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400">
                  <span>{currentRoom.raid.bossHp}/{currentRoom.raid.bossMaxHp} HP</span>
                  <span>
                    {currentRoom.raid.contributors[0]
                      ? `Vanguard: ${currentRoom.raid.contributors[0].avatar} ${currentRoom.raid.contributors[0].damage} DMG`
                      : 'Deep focus weakens the Nightmare Gate'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Desk Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 relative z-10">
            {currentRoom.occupants.length === 0 ? (
              <div className="col-span-full rounded-2xl p-6 sp-inset text-center">
                <p className="text-xs font-bold text-slate-300">
                  No Sleepers anchored in this Citadel yet. Start a focus session to claim the first sanctuary desk!
                </p>
              </div>
            ) : (
              currentRoom.occupants.map((occ) => {
                const liveSec = computeLiveSec(occ, nowMs);
                const isMe = occ.userId === currentUserId;
                const occAccent = resolveAccent(occ.subjectColor, themeId);

                return (
                  <motion.div
                    key={`${occ.userId}-${occ.username}`}
                    layout
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={`rounded-2xl p-3 border flex flex-col items-center text-center relative ${
                      isMe ? 'sp-tab-active' : 'sp-inset'
                    }`}
                  >
                    {isMe && (
                      <span className="absolute top-2 right-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full sp-badge">
                        You
                      </span>
                    )}

                    <div className="relative my-1">
                      {occ.status === 'studying' && (
                        <span
                          className="absolute -inset-1 rounded-full border-2 animate-pulse-ring"
                          style={{ borderColor: themeMeta.colors.accent }}
                        />
                      )}
                      <div
                        className="w-12 h-12 rounded-full sp-inset border-2 flex items-center justify-center text-2xl relative z-10"
                        style={{
                          borderColor:
                            occ.status === 'studying'
                              ? themeMeta.colors.accent
                              : occ.status === 'break'
                                ? themeMeta.colors.accent2
                                : undefined,
                        }}
                      >
                        {occ.avatar}
                      </div>
                    </div>

                    <div className="text-xs font-bold text-white truncate max-w-full mt-1">
                      {occ.displayName}
                    </div>

                    {!isMe && onMatchSubject ? (
                      <button
                        type="button"
                        onClick={() => onMatchSubject(occ.subjectName)}
                        title="Study same subject"
                        className="mt-1 px-2 py-0.5 rounded-full sp-badge text-[10px] font-semibold truncate max-w-full cursor-pointer hover:opacity-90 transition"
                      >
                        {occ.subjectName}
                      </button>
                    ) : (
                      <div className="mt-1 px-2 py-0.5 rounded-full sp-badge text-[10px] font-semibold truncate max-w-full">
                        {occ.subjectName}
                      </div>
                    )}

                    {occ.taskTitle && (
                      <div className="mt-1 text-[10px] text-slate-300/90 truncate max-w-full px-1">
                        🎯 {occ.taskTitle}
                      </div>
                    )}

                    <div className="mt-2 font-mono-num text-xs font-bold flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${occ.status === 'studying' ? 'animate-pulse' : 'opacity-50'}`}
                        style={{ backgroundColor: occAccent }}
                      />
                      <span className={occ.status === 'studying' ? 'text-white' : 'text-slate-400'}>
                        {occ.status === 'break' ? `Break ${formatClock(liveSec)}` : occ.status === 'idle' ? 'Ready' : formatClock(liveSec)}
                      </span>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>

          {/* Floating Emoji Cheer Dock & Room Break Lounge Chat (Quiet Mode aware) */}
          {currentRoom.quietMode && syncPhase === 'focus' ? (
            <div className="mt-4 p-4 rounded-2xl sp-inset border border-[var(--studio-border)] text-center space-y-1.5 relative z-10">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full sp-badge text-[11px] font-bold text-slate-200">
                <BellOff className="w-3.5 h-3.5" />
                <span>Silent Sanctuary Active</span>
              </div>
              <p className="text-[11px] text-[var(--sp-fg-muted)]">
                Chat &amp; emoji cheers reopen in <span className="font-mono-num font-bold text-[var(--sp-fg)]">{formatClock(syncRemaining)}</span> on the 5m break.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-4 pt-3 border-t border-[var(--studio-border)] relative z-10">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    Send Silent Room Cheer
                  </span>
                  <span className="text-[11px] text-[var(--sp-fg-muted)]">Live WebSocket</span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {CHEERS.map((emoji) => (
                    <motion.button
                      key={emoji}
                      whileTap={{ scale: 0.82 }}
                      whileHover={{ scale: 1.08 }}
                      type="button"
                      aria-label={`Send ${emoji} cheer`}
                      onClick={() => onSendCheer(emoji)}
                      className="py-2 rounded-xl sp-badge hover:opacity-90 text-lg cursor-pointer"
                    >
                      {emoji}
                    </motion.button>
                  ))}
                </div>
              </div>

              {onSendRoomChat && (
                <div className="mt-4 pt-3 border-t border-[var(--studio-border)] relative z-10 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 opacity-80" /> Room Lounge Chat
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {syncPhase === 'focus' ? 'Focus phase — keep notes brief' : 'Break phase — chat open!'}
                    </span>
                  </div>
                  {(currentRoom.messages || []).length > 0 && (
                    <div className="max-h-28 overflow-y-auto space-y-1 pr-1" role="log" aria-live="polite" aria-label="Room lounge messages">
                      {(currentRoom.messages || []).slice(-6).map((m) => {
                        const minsAgo = Math.max(0, Math.floor((nowMs - m.createdAt) / 60_000));
                        const age = minsAgo < 1 ? 'now' : minsAgo < 60 ? `${minsAgo}m` : `${Math.floor(minsAgo / 60)}h`;
                        return (
                          <div key={m.id} className="text-[11px] flex items-baseline gap-1.5">
                            <span className="font-bold text-white shrink-0">
                              {m.avatar} {m.displayName}:
                            </span>
                            <span className="text-slate-300 break-words flex-1 min-w-0">{m.content}</span>
                            <span className="text-[10px] font-mono-num text-[var(--sp-fg-muted)] shrink-0">{age}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {chatError && (
                    <p className="text-[10px] font-bold px-2.5 py-1 rounded-xl sp-warning-pill">{chatError}</p>
                  )}
                  <form onSubmit={submitChat} className="space-y-1">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        maxLength={240}
                        placeholder="Share a goal or break check-in..."
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        className="flex-1 px-3 py-1.5 rounded-xl sp-input text-xs"
                      />
                      <button
                        type="submit"
                        disabled={sendingChat || !chatText.trim()}
                        className="px-3 py-1.5 rounded-xl sp-btn-primary text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45"
                      >
                        <Send className="w-3 h-3" /> Send
                      </button>
                    </div>
                    {chatText.length > 0 && (
                      <div className="text-right font-mono-num text-[10px] text-[var(--sp-fg-muted)]">
                        {chatText.length}/240
                      </div>
                    )}
                  </form>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Private Room Passcode Gate Modal */}
      {createPortal(
        <AnimatePresence>
          {unlockModalRoom && (
            <div
              className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
              role="dialog"
              aria-modal="true"
              aria-label="Unlock Private Room"
            >
              <motion.form
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                onSubmit={submitUnlock}
                className="glass-card w-full max-w-sm rounded-3xl p-5 space-y-3"
              >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-9 h-9 rounded-xl sp-badge flex items-center justify-center">
                    <Lock className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">{unlockModalRoom.name}</h3>
                    <p className="text-[11px] text-slate-400">Private Study Sanctuary</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUnlockModalRoom(null)}
                  className="w-8 h-8 rounded-xl sp-badge flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="password"
                required
                autoFocus
                placeholder="Enter room passcode..."
                value={unlockPasscode}
                onChange={(e) => setUnlockPasscode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl sp-input text-xs"
              />
              {unlockError && (
                <p className="text-[11px] font-bold px-2.5 py-1.5 rounded-xl sp-danger-pill">{unlockError}</p>
              )}
              <button
                type="submit"
                disabled={unlockBusy || !unlockPasscode.trim()}
                className="w-full py-2.5 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer disabled:opacity-45"
              >
                {unlockBusy ? 'Verifying...' : 'Unlock Room'}
              </button>
            </motion.form>
          </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Manage Room Modal */}
      {createPortal(
        <AnimatePresence>
          {manageRoom && (
            <div
              className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
              role="dialog"
              aria-modal="true"
              aria-label="Manage Room"
              onClick={() => !manageBusy && setManageRoom(null)}
            >
              <motion.form
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                onClick={(e) => e.stopPropagation()}
                onSubmit={submitManage}
                className="glass-card w-full max-w-md max-h-[90vh] overflow-y-auto overscroll-contain rounded-3xl p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-9 h-9 rounded-xl sp-badge flex items-center justify-center text-lg">{editIcon}</span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-[var(--sp-fg)] truncate">Manage Room</h3>
                      <p className="text-[11px] text-[var(--sp-fg-muted)] truncate">{manageRoom.name}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setManageRoom(null)}
                    className="w-8 h-8 rounded-xl sp-badge flex items-center justify-center cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  <label className="block space-y-1 text-[11px] font-bold text-[var(--sp-fg-soft)]">
                    <span>Room name</span>
                    <input
                      type="text"
                      maxLength={42}
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl sp-input text-xs"
                    />
                  </label>
                  <label className="block space-y-1 text-[11px] font-bold text-[var(--sp-fg-soft)]">
                    <span>Topic / description</span>
                    <input
                      type="text"
                      maxLength={60}
                      value={editTopic}
                      onChange={(e) => setEditTopic(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl sp-input text-xs"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1">
                      {ROOM_ICONS.map((ic) => (
                        <button
                          key={ic}
                          type="button"
                          onClick={() => setEditIcon(ic)}
                          className={`w-8 h-8 rounded-xl text-sm flex items-center justify-center cursor-pointer border ${
                            editIcon === ic ? 'sp-tab-active' : 'sp-badge'
                          }`}
                        >
                          {ic}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      {ROOM_ACCENTS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Color ${c}`}
                          onClick={() => setEditAccent(c)}
                          style={{ backgroundColor: c }}
                          className={`w-5 h-5 rounded-full cursor-pointer border-2 ${
                            editAccent === c ? 'border-white scale-110' : 'border-transparent opacity-75'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditQuiet((v) => !v)}
                      aria-pressed={editQuiet}
                      className={`py-2 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                        editQuiet ? 'sp-tab-active' : 'sp-badge'
                      }`}
                    >
                      {editQuiet ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                      <span>{editQuiet ? 'Quiet Mode ON' : 'Quiet Mode OFF'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditPrivate((v) => !v)}
                      aria-pressed={editPrivate}
                      className={`py-2 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                        editPrivate ? 'sp-tab-active' : 'sp-badge'
                      }`}
                    >
                      {editPrivate ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                      <span>{editPrivate ? 'Private Room' : 'Public Room'}</span>
                    </button>
                  </div>

                  {editPrivate && (
                    <div className="relative">
                      <input
                        type={showEditPass ? 'text' : 'password'}
                        placeholder={manageRoom.isPrivate ? 'New passcode (leave blank to keep)' : 'Set passcode (min 3 chars)'}
                        value={editPasscode}
                        onChange={(e) => setEditPasscode(e.target.value)}
                        className="w-full px-3 py-2 pr-9 rounded-xl sp-input text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--sp-fg-muted)] cursor-pointer"
                        aria-label={showEditPass ? 'Hide passcode' : 'Show passcode'}
                      >
                        {showEditPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}
                </div>

                {manageError && (
                  <p className="text-[11px] font-bold px-2.5 py-1.5 rounded-xl sp-danger-pill">{manageError}</p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={manageBusy}
                    className="flex-1 py-2.5 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer disabled:opacity-45"
                  >
                    {manageBusy ? 'Saving...' : 'Save Changes'}
                  </button>
                  {manageRoom.inviteCode && (
                    <button
                      type="button"
                      disabled={manageBusy}
                      onClick={() => void handleRotateInvite()}
                      title="Invalidate old invite URL and generate a new one"
                      className="h-9 px-3 rounded-xl sp-badge text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Rotate Invite</span>
                    </button>
                  )}
                </div>

                {onLoadRoomMembers && (
                  <div className="pt-3 border-t border-[var(--studio-border)] space-y-2">
                    <div className="text-[11px] font-bold text-[var(--sp-fg-soft)] flex items-center justify-between">
                      <span>Members ({members.length})</span>
                      {membersLoading && <span className="font-normal text-[var(--sp-fg-muted)]">Loading...</span>}
                    </div>
                    {members.length === 0 && !membersLoading && (
                      <p className="text-[11px] text-[var(--sp-fg-muted)]">No members recorded yet.</p>
                    )}
                    <div className="max-h-32 overflow-y-auto space-y-1.5">
                      {members.map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl sp-inset text-xs">
                          <span className="truncate">
                            {m.avatar} <strong>{m.displayName}</strong>{' '}
                            <span className="text-[var(--sp-fg-muted)]">@{m.username}</span>
                          </span>
                          {m.id === manageRoom.createdBy ? (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full sp-badge">Owner</span>
                          ) : onRemoveRoomMember && (
                            <button
                              type="button"
                              disabled={manageBusy}
                              onClick={() => void handleKickMember(m.id)}
                              className="p-1 rounded-lg sp-badge hover:text-rose-400 cursor-pointer"
                              aria-label={`Remove ${m.displayName}`}
                              title="Remove member"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-[var(--studio-border)] space-y-2">
                  <div className="text-[11px] font-bold text-rose-400">Danger Zone</div>
                  <div className="flex flex-wrap gap-2">
                    {onClearRoomChat && (
                      confirmClearChat ? (
                        <button
                          type="button"
                          disabled={manageBusy}
                          onClick={() => void handleClearChat()}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Confirm Clear Chat
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={manageBusy}
                          onClick={() => setConfirmClearChat(true)}
                          className="px-3 py-1.5 rounded-xl sp-badge hover:text-rose-400 text-[11px] font-bold cursor-pointer"
                        >
                          Clear Chat
                        </button>
                      )
                    )}
                    {rooms.length > 1 && onDeleteRoom && (
                      confirmDeleteId === manageRoom.id ? (
                        <button
                          type="button"
                          disabled={deletingId === manageRoom.id}
                          onClick={() => void handleDelete(manageRoom.id)}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Confirm Delete</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={manageBusy}
                          onClick={() => setConfirmDeleteId(manageRoom.id)}
                          className="px-3 py-1.5 rounded-xl sp-badge hover:text-rose-400 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Room</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              </motion.form>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
