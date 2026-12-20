import { SubcategoryInput } from './SubcategoryInput';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  CheckCircle2,
  Plus,
  Volume2,
  Sparkles,
  Users,
  Sun,
  X,
  Target,
  PictureInPicture2,
  ListTodo,
  Trash2,
  Check,
  Clock,
  Sliders,
  Coins,
  BookOpen,
  ChevronDown,
  Cloud,
  CloudOff,
  RefreshCw,
  VolumeX,
  CloudRain,
  Waves,
  Brain,
  Coffee,
  Flame,
  SlidersHorizontal,
  Bell,
  BellOff,
  RotateCcw,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { FocusSpirit, getSpiritStage } from './FocusSpirit';
import { soundEngine } from '../utils/soundEngine';
import { SubjectManagerModal, SUBJECT_PALETTE_12 } from './SubjectManagerModal';
import { ActiveTimerState, Room, ShadowSlaveState, StudyTask, Subject, SubjectStat, TimerMode } from '../types';
import { ThemeId, getThemeMeta, resolveAccent, readableThemeColor } from '../themes';
import { SAVED_MIX_PRESETS, SoundPreset, TrackKey } from '../utils/soundEngine';

interface FocusViewProps {
  themeId?: ThemeId;
  shadowSlave?: ShadowSlaveState;
  mode: TimerMode;
  onChangeMode: (m: TimerMode) => void;
  customMins: number;
  onChangeCustomMins: (mins: number) => void;
  pomoCycleCount: number;
  isRunning: boolean;
  onToggleRun: () => void;
  elapsedSec: number;
  targetSec: number;
  onBoost5m: () => void;
  onFinishSession: () => void;
  onResetTimer?: () => void;
  subjects: Subject[];
  activeSubject: Subject;
  subcategory: string;
  subcategoryOptions: string[];
  onChangeSubcategory: (name: string) => void;
  onSelectSubject: (s: Subject) => void;
  onCreateSubject: (name: string, color: string, icon: string) => Promise<void>;
  wakeLocked: boolean;
  pipActive: boolean;
  onTogglePip: () => void;
  soundPreset: SoundPreset;
  soundVolume: number;
  onChangeSound: (p: SoundPreset) => void;
  onChangeSoundVolume: (v: number) => void;
  trackMix?: Record<TrackKey, number>;
  onChangeTrackMix?: (mix: Partial<Record<TrackKey, number>>) => void;
  onApplyMixPreset?: (key: string) => void;
  wagerCoins?: number;
  onChangeWagerCoins?: (coins: number) => void;
  userCoins?: number;
  subjectBreakdown?: SubjectStat[];
  onOpenVault: () => void;
  onOpenCoach: () => void;
  currentRoom: Room | undefined;
  onGoToRooms: () => void;
  todayMins: number;
  dailyGoalMins: number;
  focusTask: string;
  onChangeFocusTask: (v: string) => void;
  spiritSkin?: string;
  tasks: StudyTask[];
  activeTaskId: number | null;
  onSelectTask: (task: StudyTask | null) => void;
  onCreateTask: (title: string, subjectName: string, targetPomos: number) => Promise<void>;
  onToggleTaskDone: (task: StudyTask) => Promise<void>;
  onDeleteTask: (taskId: number) => Promise<void>;
  onLogManual: (mins: number, note: string, subcategory: string) => Promise<void>;
  timerSyncStatus?: 'synced' | 'syncing' | 'offline';
  remoteTimer?: ActiveTimerState | null;
  onResumeRemoteTimer?: () => Promise<void>;
  onDiscardRemoteTimer?: () => Promise<void>;
  onUpdateSubject?: (
    subjectId: number,
    payload: { name?: string; color?: string; icon?: string; cascadeSessions?: boolean }
  ) => Promise<void>;
  onReorderSubjects?: (orderedIds: number[]) => Promise<void>;
  onMergeSubjects?: (sourceId: number, targetId: number) => Promise<void>;
  onDeleteSubject?: (subjectId: number) => Promise<void>;
}

const MODES: { key: TimerMode; label: string; sub: string }[] = [
  { key: 'pomodoro', label: 'Pomodoro', sub: '25m' },
  { key: 'deep', label: 'Deep Work', sub: '50m' },
  { key: 'custom', label: 'Custom', sub: 'mins' },
  { key: 'break', label: 'Break', sub: '5m' },
  { key: 'stopwatch', label: 'Flow', sub: '∞' },
  { key: 'sprint', label: 'Sprint', sub: '1m' },
];

const SOUNDS: { key: SoundPreset; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'off', label: 'Silent', Icon: VolumeX },
  { key: 'rain', label: 'Rain', Icon: CloudRain },
  { key: 'brown', label: 'Brown', Icon: Waves },
  { key: 'binaural', label: '40Hz', Icon: Brain },
  { key: 'cafe', label: 'Café', Icon: Coffee },
  { key: 'fire', label: 'Fire', Icon: Flame },
  { key: 'library', label: 'Library', Icon: BookOpen },
];

const SUBJECT_EMOJIS = ['📚', '💻', '🧠', '📐', '🦀', '⚡', '🎨', '🔬'];
const SUBJECT_COLORS = SUBJECT_PALETTE_12.slice(0, 8);

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FocusView({
  themeId = 'shadcn-dark',
  shadowSlave,
  mode,
  onChangeMode,
  customMins,
  onChangeCustomMins,
  pomoCycleCount,
  isRunning,
  onToggleRun,
  elapsedSec,
  targetSec,
  onBoost5m,
  onFinishSession,
  onResetTimer,
  subjects,
  activeSubject,
  subcategory,
  subcategoryOptions,
  onChangeSubcategory,
  onSelectSubject,
  onCreateSubject,
  wakeLocked,
  pipActive,
  onTogglePip,
  soundPreset,
  soundVolume,
  onChangeSound,
  onChangeSoundVolume,
  trackMix,
  onChangeTrackMix,
  onApplyMixPreset,
  wagerCoins = 0,
  onChangeWagerCoins,
  userCoins = 0,
  subjectBreakdown = [],
  onOpenVault,
  onOpenCoach,
  currentRoom,
  onGoToRooms,
  todayMins,
  dailyGoalMins,
  focusTask,
  onChangeFocusTask,
  spiritSkin = 'default',
  tasks,
  activeTaskId,
  onSelectTask,
  onCreateTask,
  onToggleTaskDone,
  onDeleteTask,
  onLogManual,
  timerSyncStatus = 'synced',
  remoteTimer,
  onResumeRemoteTimer,
  onDiscardRemoteTimer,
  onUpdateSubject,
  onReorderSubjects,
  onMergeSubjects,
  onDeleteSubject,
}: FocusViewProps) {
  const [addingSubject, setAddingSubject] = useState(false);
  const [manageSubjects, setManageSubjects] = useState(false);
  const [showAllSubjects, setShowAllSubjects] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubIcon, setNewSubIcon] = useState('📚');
  const [newSubColor, setNewSubColor] = useState('#FAFAFA');
  const [savingSub, setSavingSub] = useState(false);

  const [loggingManual, setLoggingManual] = useState(false);
  const [manualMins, setManualMins] = useState(30);
  const [manualNote, setManualNote] = useState('');
  const [manualCategoryDraft, setManualCategoryDraft] = useState<{ subjectId: number; name: string }>();
  const manualSubcategory = manualCategoryDraft?.subjectId === activeSubject.id ? manualCategoryDraft.name : '';
  const [savingManual, setSavingManual] = useState(false);

  const [addingTask, setAddingTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPomos, setNewTaskPomos] = useState(2);
  const [savingTask, setSavingTask] = useState(false);
  const [showMixer, setShowMixer] = useState(false);


  const themeMeta = getThemeMeta(themeId);
  const resolvedSubAccent = resolveAccent(activeSubject?.color, themeId);

  const isStopwatch = mode === 'stopwatch';
  const displayedSeconds = isStopwatch ? elapsedSec : Math.max(0, targetSec - elapsedSec);
  const progress = isStopwatch
    ? Math.min(1, (elapsedSec % 3600) / 3600)
    : targetSec > 0
      ? Math.min(1, elapsedSec / targetSec)
      : 0;

  const radius = 108;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);
  const angleRad = progress * 2 * Math.PI - Math.PI / 2;
  const dotX = 124 + radius * Math.cos(angleRad);
  const dotY = 124 + radius * Math.sin(angleRad);

  const stage = getSpiritStage(elapsedSec, spiritSkin, themeId);

  async function submitSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!newSubName.trim() || savingSub) return;
    setSavingSub(true);
    try {
      await onCreateSubject(newSubName.trim(), newSubColor, newSubIcon);
      setNewSubName('');
      setAddingSubject(false);
    } finally {
      setSavingSub(false);
    }
  }

  async function submitTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim() || savingTask) return;
    setSavingTask(true);
    try {
      await onCreateTask(newTaskTitle.trim(), activeSubject.name, newTaskPomos);
      setNewTaskTitle('');
      setAddingTask(false);
    } finally {
      setSavingTask(false);
    }
  }

  async function submitManual(e: React.FormEvent) {
    e.preventDefault();
    if (savingManual) return;
    setSavingManual(true);
    try {
      await onLogManual(manualMins, manualNote, manualSubcategory);
      setManualNote('');
      setLoggingManual(false);
    } finally {
      setSavingManual(false);
    }
  }

  const goalPct = Math.min(100, Math.round((todayMins / Math.max(1, dailyGoalMins)) * 100));
  const pendingTaskCount = tasks.filter((t) => !t.done).length;

  // Ensure active subject is always visible in the compact subject strip
  const visibleSubjects = showAllSubjects
    ? subjects
    : subjects.slice(0, 4).some((s) => s.id === activeSubject?.id)
      ? subjects.slice(0, 4)
      : [activeSubject, ...subjects.filter((s) => s.id !== activeSubject?.id).slice(0, 3)].filter(Boolean);
  const hiddenSubjectCount = Math.max(0, subjects.length - visibleSubjects.length);

  const [sfxMuted, setSfxMuted] = useState(() => soundEngine.isSfxMuted());
  const [zenMode, setZenMode] = useState(false);
  const [autoStopSound, setAutoStopSound] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [taskFilter, setTaskFilter] = useState<'all' | 'open' | 'done'>('all');
  const [taskSearch, setTaskSearch] = useState('');
  const [savedSoundBeforeMute, setSavedSoundBeforeMute] = useState<SoundPreset | null>(null);
  const doneTaskCount = tasks.filter((t) => t.done).length;
  const remainingPomosTotal = tasks
    .filter((t) => !t.done)
    .reduce((sum, t) => sum + Math.max(0, t.targetPomos - t.completedPomos), 0);
  const progressPct =
    mode !== 'stopwatch' && targetSec > 0 ? Math.min(100, Math.round((elapsedSec / targetSec) * 100)) : null;
  const filteredTasks = tasks.filter((t) => {
    if (taskFilter === 'open' && t.done) return false;
    if (taskFilter === 'done' && !t.done) return false;
    const q = taskSearch.trim().toLowerCase();
    return !q || t.title.toLowerCase().includes(q) || t.subjectName.toLowerCase().includes(q);
  });
  const INTENTION_TEMPLATES = ['Read chapter', 'Solve past exams', 'Review notes', 'Write summary'] as const;
  const remainingGoalMins = Math.max(0, dailyGoalMins - todayMins);
  const currentCycle = (pomoCycleCount % 4) + 1;
  const QUICK_PRESETS = [15, 25, 45, 60, 90] as const;
  const activeSubjectMins = subjectBreakdown?.find(
    (s) => s.name.toLowerCase() === activeSubject?.name?.toLowerCase()
  )?.minutes ?? 0;
  const etaLabel =
    isRunning && mode !== 'stopwatch' && targetSec > elapsedSec
      ? `Ends at ${new Date(Date.now() + (targetSec - elapsedSec) * 1000).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`
      : '';

  function toggleSfxMuted() {
    const next = !sfxMuted;
    soundEngine.setSfxMuted(next);
    setSfxMuted(next);
    if (!next) soundEngine.playCompletionChime();
  }

  function handlePrimaryToggle() {
    if (isRunning && autoStopSound && soundPreset !== 'off') {
      soundEngine.stop();
    } else if (!isRunning && autoStopSound && soundPreset !== 'off') {
      soundEngine.setPreset(soundPreset, soundVolume);
    }
    onToggleRun();
  }

  function handleResetClick() {
    if (!onResetTimer || elapsedSec === 0) return;
    if (elapsedSec >= 15 && !confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 3000);
      return;
    }
    setConfirmReset(false);
    if (autoStopSound && soundPreset !== 'off') soundEngine.stop();
    onResetTimer();
  }

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.closest('[role="dialog"]'))) return;
      if (event.key.toLowerCase() === 'z') {
        event.preventDefault();
        setZenMode((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={`focus-workspace${zenMode ? ' zen-focus-mode' : ''}`}>
      <section className="studio-panel focus-timer" aria-labelledby="focus-timer-heading">
        <div className="focus-timer-heading">
          <h2 id="focus-timer-heading">Focus timer</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZenMode((v) => !v)}
              aria-pressed={zenMode}
              title={zenMode ? 'Exit Zen mode (Z)' : 'Zen distraction-free mode (Z)'}
              className="studio-text-button"
            >
              {zenMode ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
              <span className="hidden sm:inline">{zenMode ? 'Exit Zen' : 'Zen'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!loggingManual) setManualCategoryDraft({ subjectId: activeSubject.id, name: subcategory });
                setLoggingManual(!loggingManual);
              }}
              className="studio-text-button"
              aria-expanded={loggingManual}
            >
              <Clock size={15} aria-hidden="true" /> Log time
            </button>
          </div>
        </div>
        <div className="focus-goal">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--sp-fg-soft)]">
                <Target className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                <span>Daily goal</span>
              </span>
              <span className="font-mono-num text-xs font-extrabold text-[var(--sp-fg)]">
                {todayMins}m<span className="text-[var(--sp-fg-muted)] font-normal">/{dailyGoalMins}m</span>
              </span>
              <span className="sp-badge px-2 py-0.5 rounded-full font-mono-num text-xs font-bold">
                {goalPct}%
              </span>
              <span className="text-xs text-[var(--sp-fg-muted)] font-mono-num hidden sm:inline">
                {remainingGoalMins === 0 ? 'Goal hit!' : `${remainingGoalMins}m left`}
              </span>
              <span
                className="sp-badge px-2 py-0.5 rounded-full font-mono-num text-xs font-bold"
                title="Pomodoro cycle progress (4 sessions per set)"
              >
                Cycle {currentCycle}/4
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span
                title={
                  timerSyncStatus === 'synced'
                    ? 'Multi-device sync ready'
                    : timerSyncStatus === 'syncing'
                      ? 'Syncing timer...'
                      : 'Offline — saved locally'
                }
                aria-label={
                  timerSyncStatus === 'synced'
                    ? 'Multi-device sync ready'
                    : timerSyncStatus === 'syncing'
                      ? 'Syncing timer'
                      : 'Offline — saved locally'
                }
                className="sp-badge px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 text-[var(--sp-fg-soft)]"
              >
                {timerSyncStatus === 'syncing' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : timerSyncStatus === 'offline' ? (
                  <CloudOff className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                )}
              </span>
              {currentRoom && (
                <button
                  type="button"
                  onClick={onGoToRooms}
                  title={`Seated in ${currentRoom.name} — tap to open room`}
                  className="sp-badge px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full animate-pulse"
                    style={{ backgroundColor: themeMeta.colors.accent }}
                    aria-hidden="true"
                  />
                  <span aria-hidden="true">{currentRoom.icon}</span>
                  <span className="max-w-[110px] truncate hidden sm:inline">{currentRoom.name}</span>
                  <Users className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
                  <span className="font-mono-num">{currentRoom.activeCount}</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative">
            <progress className="focus-progress w-full" max={100} value={goalPct} aria-label="Daily study goal" />
            <div className="pointer-events-none absolute inset-0 flex justify-evenly" aria-hidden="true">
              <span className="h-full w-px bg-[var(--studio-bg)] opacity-55" />
              <span className="h-full w-px bg-[var(--studio-bg)] opacity-55" />
              <span className="h-full w-px bg-[var(--studio-bg)] opacity-55" />
            </div>
          </div>
        </div>

        {/* Collapsible Manual Offline Session Drawer */}
        <AnimatePresence>
          {loggingManual && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={submitManual}
              className="p-4 rounded-2xl sp-inset space-y-3 overflow-hidden"
            >
              <div className="flex items-center justify-between text-xs text-[var(--sp-fg-soft)]">
                <span>Log Offline {activeSubject.name} Block</span>
                <span className="font-mono-num font-bold text-[var(--sp-fg)]">{manualMins} mins</span>
              </div>
              <input
                type="range"
                aria-label="Minutes to log"
                min={5}
                max={180}
                step={5}
                value={manualMins}
                onChange={(e) => setManualMins(Number(e.target.value))}
                className="w-full accent-current"
              />
              <div className="flex flex-wrap gap-1.5">
                {[15, 25, 45, 60, 90].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setManualMins(m)}
                    className={`px-2.5 py-1 rounded-full font-mono-num text-xs font-bold cursor-pointer border ${
                      manualMins === m ? 'sp-tab-active' : 'sp-badge'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
              <SubcategoryInput
                value={manualSubcategory}
                options={subcategoryOptions}
                onChange={(name) => setManualCategoryDraft({ subjectId: activeSubject.id, name })}
                disabled={savingManual}
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={120}
                  aria-label="Study log note"
                  placeholder="Optional note (e.g. textbook reading)"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  className="min-w-0 flex-1 px-3 py-1.5 rounded-xl sp-input text-xs"
                />
                <button
                  type="submit"
                  disabled={savingManual}
                  className="px-3.5 py-1.5 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer"
                >
                  {savingManual ? '...' : 'Save'}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Cross-Device Handoff / Crash Recovery Banner */}
        <AnimatePresence>
          {remoteTimer && !isRunning && onResumeRemoteTimer && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="p-3 rounded-2xl sp-inset border border-[var(--studio-border)] flex flex-wrap items-center justify-between gap-2 overflow-hidden"
            >
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[var(--sp-fg)] flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                  <span>
                    {remoteTimer.isRunning ? 'Active session on another device' : 'Recovered paused session'}
                  </span>
                </div>
                <div className="text-xs text-[var(--sp-fg-muted)] font-mono-num truncate">
                  {remoteTimer.subjectName} • {formatClock(
                    remoteTimer.isRunning
                      ? remoteTimer.accumulatedSec + Math.max(0, Math.floor((Date.now() - remoteTimer.startedAtMs) / 1000))
                      : remoteTimer.accumulatedSec
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onResumeRemoteTimer}
                  className="px-3 py-1.5 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer"
                >
                  Resume Here
                </button>
                {onDiscardRemoteTimer && (
                  <button
                    type="button"
                    onClick={onDiscardRemoteTimer}
                    className="px-3 py-1.5 rounded-xl sp-badge text-xs font-bold cursor-pointer"
                  >
                    Discard
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Single-Row Segmented Timer Mode Bar */}
        <div className="focus-modes" aria-label="Timer mode" role="group">
          {MODES.map((m) => {
            const active = mode === m.key;
            const subLabel = m.key === 'custom' ? `${customMins}m` : m.sub;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => onChangeMode(m.key)}
                aria-pressed={active}
                className="focus-mode"
              >
                <span>{m.label}</span>
                <small>{subLabel}</small>
              </button>
            );
          })}
        </div>

        {/* One-Tap Quick Focus Duration Presets */}
        {!isRunning && elapsedSec === 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick duration presets">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--sp-fg-muted)] mr-1">
              Quick
            </span>
            {QUICK_PRESETS.map((mins) => {
              const active = mode === 'custom' && customMins === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    if (mode !== 'custom') onChangeMode('custom');
                    onChangeCustomMins(mins);
                  }}
                  className={`px-2.5 py-1 min-h-[32px] rounded-full font-mono-num text-xs font-bold cursor-pointer border transition ${
                    active ? 'sp-tab-active' : 'sp-inset text-[var(--sp-fg-soft)] hover:text-[var(--sp-fg)]'
                  }`}
                >
                  {mins}m
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onChangeMode('break')}
              className="px-2.5 py-1 min-h-[32px] rounded-full text-xs font-bold cursor-pointer sp-badge hover:opacity-90 ml-auto inline-flex items-center gap-1"
            >
              <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
              <span>5m Break</span>
            </button>
          </div>
        )}

        {/* Custom Timer Duration Selector */}
        {mode === 'custom' && !isRunning && (
          <div className="p-3.5 rounded-2xl sp-inset space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--sp-fg-soft)]">Custom Timer Length</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Decrease custom timer by 5 minutes"
                  onClick={() => onChangeCustomMins(Math.max(5, customMins - 5))}
                  className="w-7 h-7 rounded-lg sp-badge font-mono-num text-xs font-bold cursor-pointer"
                >
                  −
                </button>
                <span className="font-mono-num font-extrabold text-[var(--sp-fg)] min-w-[58px] text-center">{customMins} mins</span>
                <button
                  type="button"
                  aria-label="Increase custom timer by 5 minutes"
                  onClick={() => onChangeCustomMins(Math.min(180, customMins + 5))}
                  className="w-7 h-7 rounded-lg sp-badge font-mono-num text-xs font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
            <input
              type="range"
              aria-label="Custom timer duration in minutes"
              min={5}
              max={180}
              step={5}
              value={customMins}
              onChange={(e) => onChangeCustomMins(Number(e.target.value))}
              className="w-full accent-current"
            />
            <div className="flex items-center gap-2">
              {[15, 35, 45, 60, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangeCustomMins(m)}
                  className={`flex-1 py-1.5 rounded-lg font-mono-num text-xs font-bold cursor-pointer transition ${
                    customMins === m ? 'sp-tab-active' : 'sp-badge text-[var(--sp-fg-soft)]'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="focus-stage">
          {/* Aspect-Themed Chronometer SVG Timer Ring */}
          {(() => {
            const asp = shadowSlave?.aspect;
            const ringAccent = asp?.primaryColor || 'var(--studio-accent)';
            const ringAccent2 = asp?.secondaryColor || 'var(--studio-accent)';
            const ringStyle = asp?.ringStyle || 'default';
            const gradId = `ringGrad-${themeId}-${asp?.id || 'base'}`;

            return (
              <div className="focus-dial-wrap">
                <div className="focus-dial">
                  <svg viewBox="0 0 248 248" aria-hidden="true" className="focus-dial-face">
                    <defs>
                      <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={ringAccent} />
                        <stop offset="55%" stopColor={ringAccent2} />
                        <stop offset="100%" stopColor={ringAccent} />
                      </linearGradient>
                      <filter id="glowRing" x="-25%" y="-25%" width="150%" height="150%">
                        <feGaussianBlur stdDeviation="3" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>

                    {/* Outer Aspect Ring Motif */}
                    <circle
                      cx="124"
                      cy="124"
                      r="119"
                      stroke={ringAccent}
                      strokeOpacity={isRunning ? 0.55 : 0.25}
                      strokeWidth={ringStyle === 'black_sun' || ringStyle === 'fate_strings' ? '1.5' : '1'}
                      strokeDasharray={ringStyle === 'fate_strings' ? '6 4' : ringStyle === 'mirror_shards' ? '3 6' : undefined}
                      fill="none"
                    />
                    <circle cx="124" cy="124" r={radius} stroke={themeMeta.colors.track} strokeWidth="10" fill="none" />

                    {/* Aspect Signature Inner Geometry */}
                    {ringStyle === 'black_sun' && (
                      <circle
                        cx="124"
                        cy="124"
                        r="94"
                        stroke={ringAccent}
                        strokeOpacity="0.45"
                        strokeWidth="1.5"
                        strokeDasharray="4 5"
                        fill="none"
                      />
                    )}
                    {(ringStyle === 'fate_strings' || ringStyle === 'mirror_shards') && (
                      <polygon
                        points="124,18 230,124 124,230 18,124"
                        stroke={ringAccent}
                        strokeOpacity="0.24"
                        strokeWidth="1"
                        fill="none"
                      />
                    )}

                    {Array.from({ length: 60 }).map((_, idx) => {
                      const major = idx % 5 === 0;
                      const deg = idx * 6;
                      return (
                        <line
                          key={idx}
                          x1="124"
                          y1={major ? 14 : 17}
                          x2="124"
                          y2={21}
                          stroke={major ? ringAccent : themeMeta.colors.track}
                          strokeOpacity={major ? 0.65 : 0.75}
                          strokeWidth={major ? 1.5 : 1}
                          transform={`rotate(${deg} 124 124)`}
                        />
                      );
                    })}

                    <circle
                      cx="124"
                      cy="124"
                      r={radius}
                      stroke={`url(#${gradId})`}
                      strokeWidth="9"
                      strokeLinecap="round"
                      fill="none"
                      filter="url(#glowRing)"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 124 124)"
                      style={{ transition: 'stroke-dashoffset 0.35s linear' }}
                    />

                    {progress > 0.005 && (
                      <circle
                        cx={dotX}
                        cy={dotY}
                        r="6"
                        fill={themeMeta.light ? '#ffffff' : '#09090b'}
                        stroke={ringAccent}
                        strokeWidth="3"
                        filter="url(#glowRing)"
                      />
                    )}
                  </svg>

                  <div className="absolute inset-0 flex items-center justify-center">
                    <div
                      className="focus-dial-core"
                      style={
                        asp
                          ? {
                              boxShadow: `inset 0 0 28px ${ringAccent}28, 0 0 18px ${ringAccent}22`,
                              borderColor: `${ringAccent}44`,
                            }
                          : undefined
                      }
                    >
                      <FocusSpirit
                        elapsedSec={elapsedSec}
                        isRunning={isRunning}
                        accentColor={asp ? ringAccent : resolvedSubAccent}
                        spiritSkin={spiritSkin}
                        themeId={themeId}
                      />
                      <div
                        className="focus-dial-count cursor-pointer select-none"
                        data-long={displayedSeconds >= 3600}
                        role="timer"
                        title="Double-click to start or pause timer"
                        onDoubleClick={onToggleRun}
                      >
                        {formatClock(displayedSeconds)}
                      </div>
                      <span className="focus-dial-state">
                        {isRunning
                          ? [etaLabel || 'In progress', progressPct !== null ? `${progressPct}%` : ''].filter(Boolean).join(' · ')
                          : elapsedSec > 0
                            ? `Paused${progressPct !== null ? ` · ${progressPct}%` : ''}`
                            : 'Ready to start'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
          <div className="focus-actions">
            <motion.button
              whileTap={{ scale: 0.93 }}
              type="button"
              onClick={onBoost5m}
              title="Add +5m focus boost"
              className="focus-action-secondary"
            >
              +5m
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.94 }}
              whileHover={{ scale: 1.01 }}
              type="button"
              onClick={handlePrimaryToggle}
              className="focus-action-primary"
            >
              {isRunning ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{isRunning ? 'Pause' : elapsedSec > 0 ? 'Resume' : 'Start Focus'}</span>
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.93 }}
              type="button"
              disabled={elapsedSec < 5}
              onClick={onFinishSession}
              className="focus-action-secondary"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Finish</span>
            </motion.button>

            {onResetTimer && elapsedSec > 0 && (
              <motion.button
                whileTap={{ scale: 0.93 }}
                type="button"
                onClick={handleResetClick}
                title={confirmReset ? 'Click again to reset timer' : 'Reset timer'}
                className="focus-action-secondary col-span-2"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{confirmReset ? 'Confirm Reset?' : 'Reset'}</span>
              </motion.button>
            )}
          </div>
          <div className="focus-details">
            <h3>Session details</h3>
            <label className="focus-field-label" htmlFor="focus-intention">Intention</label>
            <div className="relative">
              <input
                type="text"
                maxLength={100}
                id="focus-intention"
                name="focus-intention"
                autoComplete="off"
                placeholder="What are you focusing on?"
                value={focusTask}
                onChange={(e) => onChangeFocusTask(e.target.value)}
                className="focus-intention sp-input pr-9"
              />
              {focusTask && (
                <button
                  type="button"
                  onClick={() => onChangeFocusTask('')}
                  aria-label="Clear focus intention"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md sp-badge grid place-items-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            {!focusTask.trim() && (
              <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Intention templates">
                {INTENTION_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => onChangeFocusTask(tpl)}
                    className="px-2.5 py-1 rounded-full sp-badge text-[11px] font-semibold cursor-pointer hover:opacity-90"
                  >
                    + {tpl}
                  </button>
                ))}
              </div>
            )}
            <div className="focus-field-label flex items-center justify-between gap-2">
              <span>Subject</span>
              {activeSubjectMins > 0 && (
                <span className="font-mono-num text-[11px] font-bold text-[var(--studio-accent)]">
                  {activeSubjectMins}m logged
                </span>
              )}
            </div>
            {/* Compact Subject Selector Row (Progressive Disclosure for >4 subjects) */}
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Subject">
              {visibleSubjects.map((sub) => {
                const selected = activeSubject?.id === sub.id;
                return (
                  <motion.button
                    key={sub.id}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => onSelectSubject(sub)}
                    aria-pressed={selected}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border ${
                      selected ? 'sp-tab-active font-bold' : 'sp-inset text-[var(--sp-fg-soft)] hover:border-[var(--studio-accent)]'
                    }`}
                  >
                    <span aria-hidden="true">{sub.icon}</span>
                    <span className="max-w-[140px] truncate">{sub.name}</span>
                  </motion.button>
                );
              })}
              {subjects.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllSubjects((v) => !v)}
                  className="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold sp-badge text-[var(--sp-fg-soft)] hover:text-[var(--sp-fg)] flex items-center gap-1 cursor-pointer"
                >
                  <span>{showAllSubjects ? 'Less' : `+${hiddenSubjectCount} more`}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllSubjects ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setAddingSubject((v) => !v)}
                className="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold sp-badge text-[var(--sp-fg-soft)] hover:text-[var(--sp-fg)] flex items-center gap-1 cursor-pointer"
              >
                {addingSubject ? <X className="w-3.5 h-3.5" aria-hidden="true" /> : <Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{addingSubject ? 'Cancel' : 'Subject'}</span>
              </button>
              {onDeleteSubject && (
                <button
                  type="button"
                  onClick={() => setManageSubjects(true)}
                  className="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold sp-badge text-[var(--sp-fg-soft)] hover:text-[var(--sp-fg)] flex items-center gap-1 cursor-pointer"
                  title="Rename, recolor, reorder, or merge subjects"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Manage</span>
                </button>
              )}
            </div>

            {/* Inline Subject Creator */}
            <AnimatePresence>
              {addingSubject && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  onSubmit={submitSubject}
                  className="p-3 rounded-2xl sp-inset space-y-2 overflow-hidden"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={28}
                      aria-label="New subject name"
                      placeholder="New subject (e.g. Organic Chem)"
                      value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      className="min-w-0 flex-1 px-3 py-1.5 rounded-xl sp-input text-xs"
                    />
                    <button
                      type="submit"
                      disabled={savingSub}
                      className="px-3.5 py-1.5 rounded-xl sp-btn-primary text-xs font-bold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {SUBJECT_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setNewSubIcon(em)}
                          aria-label={`Subject icon ${em}`}
                          aria-pressed={newSubIcon === em}
                          className={`w-7 h-7 rounded-lg text-sm cursor-pointer ${
                            newSubIcon === em ? 'sp-tab-active' : 'opacity-65'
                          }`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {SUBJECT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewSubColor(c)}
                          aria-label={`Subject color ${c}`}
                          aria-pressed={newSubColor === c}
                          className={`w-5 h-5 rounded-full border border-[var(--studio-border)] cursor-pointer ${
                            newSubColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            <SubcategoryInput
              value={subcategory}
              options={subcategoryOptions}
              onChange={onChangeSubcategory}
              disabled={isRunning || elapsedSec > 0}
            />

            {/* Balanced Dial Telemetry Strip */}
            <div className="focus-options">
              <div className="flex flex-wrap items-center gap-2">
                <span className="sp-badge px-2.5 py-1.5 rounded-full text-xs font-mono-num font-bold inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 opacity-80" aria-hidden="true" /> {(pomoCycleCount % 4) + 1}/4
                </span>
                {mode === 'stopwatch' && (
                  <span className="sp-badge px-2.5 py-1.5 rounded-full text-xs font-mono-num font-bold inline-flex items-center gap-1.5">
                    <Coffee className="w-3.5 h-3.5 opacity-80" aria-hidden="true" /> +{Math.max(1, Math.floor(elapsedSec / 300))}m
                  </span>
                )}
                {onChangeWagerCoins && (
                  <button
                    type="button"
                    disabled={isRunning || elapsedSec > 0}
                    onClick={() => {
                      const next = wagerCoins === 0 ? 15 : wagerCoins === 15 ? 30 : 0;
                      if (next <= userCoins || next === 0) onChangeWagerCoins(next);
                      else onChangeWagerCoins(0);
                    }}
                    title="High-Stakes Focus Wager: earn 2x Coins + 15 Shards on completion"
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border transition disabled:opacity-50 ${
                      wagerCoins > 0 ? 'sp-btn-primary' : 'sp-badge hover:opacity-90'
                    }`}
                  >
                    <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{wagerCoins > 0 ? `Wager ${wagerCoins}` : 'Wager'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onTogglePip}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border transition ${
                    pipActive ? 'sp-tab-active' : 'sp-badge hover:opacity-90'
                  }`}
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{pipActive ? 'Floating' : 'Float'}</span>
                </button>
                {wakeLocked ? (
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full sp-badge text-xs font-medium">
                    <Sun className="w-3.5 h-3.5" aria-hidden="true" /> Awake
                  </span>
                ) : (
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full sp-badge text-xs text-[var(--sp-fg-muted)]">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> {stage.label}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
        {shadowSlave && (
          <details className="focus-runes">
            <summary>Quest progress <ChevronDown size={14} aria-hidden="true" /></summary>
            <div
              className="w-full p-3 rounded-2xl sp-inset runic-card space-y-2 text-[10px]"
              style={{ borderColor: `${shadowSlave.aspect.primaryColor}45` }}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-extrabold text-white flex items-center gap-1.5">
                  <span>{shadowSlave.aspect.icon}</span>
                  <span style={{ color: readableThemeColor(shadowSlave.aspect.primaryColor) }}>[{shadowSlave.aspect.name}]</span>
                  <span className="text-slate-400 font-semibold">
                    • {shadowSlave.rank} {shadowSlave.coreClass.name}
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-full spell-shimmer border border-[var(--studio-border)] font-mono-num font-bold text-[var(--studio-accent)]">
                  [{shadowSlave.trueName}]
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 items-center">
                <div>
                  <div className="flex justify-between text-[11px] text-[var(--sp-fg-muted)] mb-0.5">
                    <span>Core Fragments</span>
                    <span className="font-mono-num text-[var(--sp-fg)] font-bold">
                      {shadowSlave.soulFragments}/1,000
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--studio-border)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, (shadowSlave.soulFragments / 1000) * 100)}%`,
                        backgroundColor: shadowSlave.aspect.primaryColor,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-[var(--sp-fg-muted)] mb-0.5">
                    <span>Soul Essence</span>
                    <span className="font-mono-num text-sky-500 font-bold">
                      ⚡ {shadowSlave.soulEssence}/{shadowSlave.maxSoulEssence}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--studio-border)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all"
                      style={{
                        width: `${Math.min(100, (shadowSlave.soulEssence / Math.max(1, shadowSlave.maxSoulEssence)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                {shadowSlave.attributes.map((attr) => (
                  <span
                    key={attr.id}
                    title={`${attr.desc} (×${attr.studyFragmentMult} Study Frags)`}
                    className="px-2 py-0.5 rounded bg-[var(--studio-raised)] border border-[var(--studio-border)] text-[var(--sp-fg-soft)] font-bold"
                  >
                    [{attr.name}]
                  </span>
                ))}
                <span
                  title={`${shadowSlave.flaw.desc} — ${shadowSlave.flaw.studyRule}`}
                  className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-rose-500 font-bold"
                >
                  Flaw: [{shadowSlave.flaw.name}]
                </span>
              </div>
            </div>
          </details>
        )}
      </section>

      {/* 2. COMPACT FOCUS SOUNDSCAPE BAR + COLLAPSIBLE 6-TRACK MIXER */}
      <div className="studio-panel focus-sounds">
        <div className="focus-sounds-heading">
          <div className="flex items-center gap-2">
            <h2><Volume2 size={16} aria-hidden="true" /> Soundscape</h2>
            {soundPreset !== 'off' && (
              <span className="sp-badge px-2 py-0.5 rounded-full text-[11px] font-bold">
                {SOUNDS.find((s) => s.key === soundPreset)?.label || 'Mix'}
              </span>
            )}
            {soundPreset !== 'off' && (
              <div className="flex items-end gap-0.5 h-3">
                {[0, 1, 2, 3].map((bar) => (
                  <motion.span
                    key={bar}
                    animate={{ height: ['35%', '100%', '45%'] }}
                    transition={{ duration: 0.7 + bar * 0.15, repeat: Infinity, ease: 'easeInOut' }}
                    className="w-1 rounded-full"
                    style={{ backgroundColor: themeMeta.colors.accent }}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (soundPreset !== 'off') {
                  setSavedSoundBeforeMute(soundPreset);
                  onChangeSound('off');
                } else {
                  onChangeSound(savedSoundBeforeMute || 'rain');
                }
              }}
              aria-label={soundPreset === 'off' ? 'Restore ambient sound' : 'Mute ambient sound'}
              title={soundPreset === 'off' ? 'Unmute ambient sound' : 'Mute ambient sound'}
              className="w-8 h-8 rounded-full sp-badge grid place-items-center cursor-pointer shrink-0"
            >
              {soundPreset === 'off' ? <VolumeX className="w-3.5 h-3.5" aria-hidden="true" /> : <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />}
            </button>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={soundVolume}
              onChange={(e) => onChangeSoundVolume(Number(e.target.value))}
              aria-label="Soundscape volume"
              className="w-20 sm:w-24 h-1.5 accent-current cursor-pointer"
            />
            <span className="font-mono-num text-xs text-[var(--sp-fg-muted)] w-9 text-right">
              {Math.round(soundVolume * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setAutoStopSound((v) => !v)}
              aria-pressed={autoStopSound}
              aria-label={autoStopSound ? 'Disable audio sync with timer' : 'Sync audio with timer'}
              title="Automatically pause ambient audio when the timer stops"
              className={`px-2.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer border ${
                autoStopSound ? 'sp-tab-active' : 'sp-inset text-[var(--sp-fg-muted)]'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Sync</span>
            </button>
            <button
              type="button"
              onClick={toggleSfxMuted}
              aria-pressed={!sfxMuted}
              title={sfxMuted ? 'Unmute completion chime' : 'Mute completion chime (click to mute)'}
              aria-label={sfxMuted ? 'Unmute completion chime' : 'Mute completion chime'}
              className={`px-2.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer border ${
                sfxMuted ? 'sp-inset text-[var(--sp-fg-muted)]' : 'sp-badge text-[var(--sp-fg)]'
              }`}
            >
              {sfxMuted ? <BellOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Bell className="w-3.5 h-3.5" aria-hidden="true" />}
              <span className="hidden sm:inline">{sfxMuted ? 'Muted' : 'Chime'}</span>
            </button>
            {onChangeTrackMix && (
              <button
                type="button"
                onClick={() => setShowMixer((v) => !v)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                  showMixer || soundPreset === 'mix' ? 'sp-tab-active' : 'sp-badge'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mixer</span>
              </button>
            )}
          </div>
        </div>

        <div className="focus-sound-grid">
          {SOUNDS.map((s) => {
            const active = soundPreset === s.key;
            const SIcon = s.Icon;
            return (
              <motion.button
                key={s.key}
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={() => onChangeSound(s.key)}
                aria-pressed={active}
                className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 transition cursor-pointer border min-w-0 ${
                  active ? 'sp-tab-active font-bold' : 'sp-inset text-[var(--sp-fg-soft)] hover:text-[var(--sp-fg)]'
                }`}
              >
                <SIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <div className="text-xs font-semibold truncate max-w-full">{s.label}</div>
              </motion.button>
            );
          })}
        </div>

        {showMixer && onChangeTrackMix && trackMix && (
          <div className="pt-3 border-t border-[var(--studio-border)] space-y-3">
            {onApplyMixPreset && (
              <div className="flex flex-wrap gap-2">
                {SAVED_MIX_PRESETS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => onApplyMixPreset(p.key)}
                    className="px-3 py-1.5 rounded-full sp-badge text-xs font-bold cursor-pointer hover:opacity-90"
                  >
                    {p.icon} {p.label}
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {SOUNDS.filter((s) => s.key !== 'off').map((s) => {
                const tk = s.key as TrackKey;
                const val = trackMix[tk] || 0;
                const SIcon = s.Icon;
                return (
                  <div key={tk} className="p-2.5 rounded-xl sp-inset space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--sp-fg)] truncate inline-flex items-center gap-1.5">
                        <SIcon className="w-3.5 h-3.5" aria-hidden="true" /> {s.label}
                      </span>
                      <span className="font-mono-num text-[var(--sp-fg-muted)]">{Math.round(val * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={val}
                      aria-label={`Mix ${s.label}`}
                      onChange={(e) => onChangeTrackMix({ [tk]: Number(e.target.value) })}
                      className="w-full h-1.5 accent-current cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="studio-panel focus-study-links" role="group" aria-label="Study tools">
        <button type="button" onClick={onOpenVault}><BookOpen size={18} aria-hidden="true" />
          <span><strong>University Vault</strong><small>Lectures, exams and notes</small></span>
        </button>
        <button type="button" onClick={onOpenCoach}><Sparkles size={18} aria-hidden="true" />
          <span><strong>Study Coach</strong><small>Questions and study plans</small></span>
        </button>
      </div>

        <section className="studio-panel p-5 space-y-4" aria-labelledby="task-queue-heading">
          <div className="flex items-center justify-between gap-2">
            <h2 id="task-queue-heading" className="text-xs font-extrabold uppercase tracking-wider text-[var(--sp-fg-soft)] flex items-center gap-2 flex-wrap">
              <ListTodo className="w-4 h-4 opacity-80" aria-hidden="true" />
              <span>Study Task Queue · {pendingTaskCount} open</span>
              {remainingPomosTotal > 0 && (
                <span className="sp-badge px-2 py-0.5 rounded-full font-mono-num text-[11px] font-bold normal-case">
                  {remainingPomosTotal} 🍅 left
                </span>
              )}
            </h2>
            <div className="flex items-center gap-1.5">
              {doneTaskCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    tasks.filter((t) => t.done).forEach((t) => void onDeleteTask(t.id));
                  }}
                  className="px-2.5 py-1.5 min-h-[36px] rounded-full sp-inset border border-[var(--studio-border)] text-xs font-bold text-[var(--sp-fg-muted)] hover:text-rose-500 cursor-pointer"
                >
                  Clear done ({doneTaskCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => setAddingTask((v) => !v)}
                className="px-3 py-1.5 min-h-[36px] rounded-full sp-badge text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {addingTask ? <X className="w-3.5 h-3.5" aria-hidden="true" /> : <Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{addingTask ? 'Close' : 'Add Task'}</span>
              </button>
            </div>
          </div>

          {tasks.length > 2 && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Filter tasks..."
                aria-label="Filter study tasks"
                className="flex-1 min-w-[140px] px-3 py-1.5 rounded-xl sp-input text-xs"
              />
              <div className="flex items-center gap-1" role="group" aria-label="Task status filter">
                {(['all', 'open', 'done'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={taskFilter === f}
                    onClick={() => setTaskFilter(f)}
                    className={`px-2.5 py-1 rounded-xl text-xs font-bold capitalize cursor-pointer border ${
                      taskFilter === f ? 'sp-tab-active' : 'sp-inset text-[var(--sp-fg-soft)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          )}

          <AnimatePresence>
            {addingTask && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={submitTask}
                className="space-y-2 pb-1 overflow-hidden"
              >
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    required
                    maxLength={90}
                    aria-label="New study task"
                    placeholder="New task (e.g. Ch. 5 Practice Set)"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    className="flex-1 min-w-[180px] px-3 py-2.5 rounded-xl sp-input text-sm"
                  />
                  <select
                    aria-label="Estimated pomodoros"
                    value={newTaskPomos}
                    onChange={(e) => setNewTaskPomos(Number(e.target.value))}
                    className="px-2.5 py-2.5 rounded-xl sp-input text-xs font-mono-num"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}🍅
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={savingTask}
                    className="px-4 py-2.5 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer"
                  >
                    {savingTask ? '...' : 'Add'}
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredTasks.length === 0 && tasks.length > 0 && (
              <p className="text-xs text-[var(--sp-fg-muted)] sm:col-span-2 py-2 text-center">
                No tasks match this filter.
              </p>
            )}
            {filteredTasks.slice(0, 12).map((task) => {
              const pinned = activeTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className={`flex items-center justify-between gap-2.5 p-3 rounded-2xl border transition ${
                    pinned ? 'sp-tab-active' : 'sp-inset border-[var(--studio-border)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleTaskDone(task)}
                    aria-label={task.done ? 'Mark incomplete' : 'Mark complete'}
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition ${
                      task.done ? 'sp-btn-primary' : 'border-[var(--studio-border)] hover:border-[var(--studio-accent)]'
                    }`}
                  >
                    {task.done && <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectTask(pinned ? null : task)}
                    className="flex-1 text-left min-w-0 cursor-pointer py-1"
                  >
                    <div
                      className={`text-sm font-semibold truncate ${
                        task.done ? 'line-through text-[var(--sp-fg-muted)]' : 'text-[var(--sp-fg)]'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="text-xs text-[var(--sp-fg-muted)] font-mono-num truncate">
                      {task.subjectName} • {task.completedPomos}/{task.targetPomos} 🍅
                      {pinned ? ' • Pinned' : ''}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const matchedSub = subjects.find(
                        (s) => s.name.toLowerCase() === task.subjectName.toLowerCase()
                      );
                      if (matchedSub && matchedSub.id !== activeSubject.id) onSelectSubject(matchedSub);
                      onSelectTask(pinned ? null : task);
                    }}
                    aria-label={pinned ? 'Unpin task' : `Focus on ${task.title}`}
                    title={pinned ? 'Unpin from focus' : 'Focus on this task'}
                    className={`w-9 h-9 flex items-center justify-center rounded-xl cursor-pointer shrink-0 transition ${
                      pinned ? 'sp-tab-active' : 'sp-badge text-[var(--sp-fg-soft)] hover:text-[var(--sp-fg)]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label="Delete task"
                    className="w-9 h-9 flex items-center justify-center rounded-xl text-[var(--sp-fg-muted)] hover:text-rose-400 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

      <AnimatePresence>
        {manageSubjects && onDeleteSubject && (
          <SubjectManagerModal
            themeId={themeId}
            subjects={subjects}
            subjectBreakdown={subjectBreakdown}
            onClose={() => setManageSubjects(false)}
            onUpdateSubject={onUpdateSubject}
            onReorderSubjects={onReorderSubjects}
            onMergeSubjects={onMergeSubjects}
            onDeleteSubject={onDeleteSubject}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
