import { SubcategoryInput } from './SubcategoryInput';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  CheckCircle2,
  Plus,
  Volume2,
  ShieldCheck,
  Sparkles,
  Users,
  Sun,
  X,
  Target,
  Lock,
  Unlock,
  PictureInPicture2,
  ListTodo,
  Trash2,
  Check,
  Clock,
  Sliders,
  Coins,
  BookOpen,
  Layers,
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
} from 'lucide-react';
import { FocusSpirit, getSpiritStage } from './FocusSpirit';
import { UniversityVaultPanel } from './UniversityVaultPanel';
import type { VaultFetch } from './UniversityExamWorkspace';
import { SubjectManagerModal, SUBJECT_PALETTE_12 } from './SubjectManagerModal';
import { ActiveTimerState, Room, ShadowSlaveState, StudyTask, Subject, SubjectStat, TimerMode, UniversityData } from '../types';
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
  subjects: Subject[];
  activeSubject: Subject;
  subcategory: string;
  subcategoryOptions: string[];
  onChangeSubcategory: (name: string) => void;
  onSelectSubject: (s: Subject) => void;
  onCreateSubject: (name: string, color: string, icon: string) => Promise<void>;
  purityPct: number;
  strictMode: boolean;
  onToggleStrictMode: () => void;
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
  university?: UniversityData;
  universityFetch?: VaultFetch;
  subjectBreakdown?: SubjectStat[];
  onSyncUniversitySubjects?: () => Promise<void>;
  onReviewFlashcard?: (cardId: number, grade?: number, selectedIndex?: number) => Promise<{ isCorrect?: boolean } | void>;
  onCreateFlashcards?: (payload: {
    subjectName: string;
    courseKey: string;
    front?: string;
    back?: string;
    markdownText?: string;
  }) => Promise<void>;
  onCompleteMockExam?: (results: Array<{ cardId: number; isCorrect: boolean }>) => Promise<{
    xpEarned: number;
    coinsEarned: number;
    shardsEarned: number;
  } | void>;
  onSaveStudyNote?: (payload: {
    id?: number;
    subjectName: string;
    title: string;
    contentMd: string;
  }) => Promise<void>;
  onDeleteStudyNote?: (id: number) => Promise<void>;
  onSaveExamGoal?: (payload: {
    courseKey: string;
    subjectName: string;
    examTitle: string;
    examDate: string;
    targetHours: number;
  }) => Promise<void>;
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
  subjects,
  activeSubject,
  subcategory,
  subcategoryOptions,
  onChangeSubcategory,
  onSelectSubject,
  onCreateSubject,
  purityPct,
  strictMode,
  onToggleStrictMode,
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
  university,
  universityFetch,
  subjectBreakdown = [],
  onSyncUniversitySubjects,
  onReviewFlashcard,
  onCreateFlashcards,
  onCompleteMockExam,
  onSaveStudyNote,
  onDeleteStudyNote,
  onSaveExamGoal,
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

  // Workbench switcher: 'vault' | 'tasks' | 'both'
  const [workbenchTab, setWorkbenchTab] = useState<'vault' | 'tasks' | 'both'>('vault');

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

  return (
    <div className="focus-workspace">
      <section className="studio-panel focus-timer" aria-labelledby="focus-timer-heading">
        <div className="focus-timer-heading">
          <h2 id="focus-timer-heading">Focus timer</h2>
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
        <div className="focus-goal">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-200">
                <Target className="w-3.5 h-3.5 opacity-80" />
                <span>Daily goal</span>
              </span>
              <span className="font-mono-num text-[11px] font-extrabold text-white">
                {todayMins}m<span className="text-slate-400 font-normal">/{dailyGoalMins}m</span>
              </span>
              <span className="sp-badge px-1.5 py-0.5 rounded-full font-mono-num text-[10px] font-bold">
                {goalPct}%
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                title={
                  timerSyncStatus === 'synced'
                    ? 'Multi-device sync ready'
                    : timerSyncStatus === 'syncing'
                      ? 'Syncing timer...'
                      : 'Offline — saved locally'
                }
                className="sp-badge px-2 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 text-slate-300"
              >
                {timerSyncStatus === 'syncing' ? (
                  <RefreshCw className="w-3 h-3 animate-spin" />
                ) : timerSyncStatus === 'offline' ? (
                  <CloudOff className="w-3 h-3 text-amber-300" />
                ) : (
                  <Cloud className="w-3 h-3 text-emerald-300" />
                )}
              </span>
              {currentRoom && (
                <button
                  type="button"
                  onClick={onGoToRooms}
                  title={`Seated in ${currentRoom.name} — tap to open room`}
                  className="sp-badge px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full animate-pulse"
                    style={{ backgroundColor: themeMeta.colors.accent }}
                  />
                  <span>{currentRoom.icon}</span>
                  <span className="max-w-[96px] truncate hidden sm:inline">{currentRoom.name}</span>
                  <Users className="w-3 h-3 opacity-75" />
                  <span className="font-mono-num">{currentRoom.activeCount}</span>
                </button>
              )}
            </div>
          </div>

          <progress className="focus-progress" max={100} value={goalPct} aria-label="Daily study goal" />
        </div>

        {/* Collapsible Manual Offline Session Drawer */}
        <AnimatePresence>
          {loggingManual && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={submitManual}
              className="p-3 rounded-2xl sp-inset space-y-2 overflow-hidden"
            >
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>Log Offline {activeSubject.name} Block</span>
                <span className="font-mono-num font-bold text-white">{manualMins} mins</span>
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
              className="p-2.5 rounded-2xl sp-inset border border-white/20 flex flex-wrap items-center justify-between gap-2 overflow-hidden"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold text-white flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-sky-300" />
                  <span>
                    {remoteTimer.isRunning ? 'Active session on another device' : 'Recovered paused session'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-300 font-mono-num truncate">
                  {remoteTimer.subjectName} • {formatClock(
                    remoteTimer.isRunning
                      ? remoteTimer.accumulatedSec + Math.max(0, Math.floor((Date.now() - remoteTimer.startedAtMs) / 1000))
                      : remoteTimer.accumulatedSec
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onResumeRemoteTimer}
                  className="px-2.5 py-1 rounded-xl sp-btn-primary text-[10px] font-extrabold cursor-pointer"
                >
                  Resume Here
                </button>
                {onDiscardRemoteTimer && (
                  <button
                    type="button"
                    onClick={onDiscardRemoteTimer}
                    className="px-2.5 py-1 rounded-xl sp-badge text-[10px] font-bold cursor-pointer"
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

        {/* Custom Timer Duration Selector */}
        {mode === 'custom' && !isRunning && (
          <div className="p-2.5 rounded-2xl sp-inset space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">Custom Timer Length</span>
              <span className="font-mono-num font-extrabold text-white">{customMins} mins</span>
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
            <div className="flex items-center gap-1.5">
              {[15, 35, 45, 60, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangeCustomMins(m)}
                  className={`flex-1 py-1 rounded-lg font-mono-num text-[11px] font-bold cursor-pointer transition ${
                    customMins === m ? 'sp-tab-active' : 'sp-badge text-slate-300'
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
                      <div className="focus-dial-count" data-long={displayedSeconds >= 3600} role="timer">
                        {formatClock(displayedSeconds)}
                      </div>
                      <span className="focus-dial-state">
                        {isRunning ? 'In progress' : elapsedSec > 0 ? 'Paused' : 'Ready to start'}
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
              onClick={onToggleRun}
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
          </div>
          <div className="focus-details">
            <h3>Session details</h3>
            <label className="focus-field-label" htmlFor="focus-intention">Intention</label>
            <input
              type="text"
              maxLength={100}
              id="focus-intention"
              name="focus-intention"
              autoComplete="off"
              placeholder="What are you focusing on?"
              value={focusTask}
              onChange={(e) => onChangeFocusTask(e.target.value)}
              className="focus-intention sp-input"
            />
            <div className="focus-field-label">Subject</div>
            {/* Compact Subject Selector Row (Progressive Disclosure for >4 subjects) */}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Subject">
              {visibleSubjects.map((sub) => {
                const selected = activeSubject?.id === sub.id;
                return (
                  <motion.button
                    key={sub.id}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => onSelectSubject(sub)}
                    aria-pressed={selected}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer border ${
                      selected ? 'sp-tab-active font-bold' : 'sp-inset text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <span>{sub.icon}</span>
                    <span className="max-w-[130px] truncate">{sub.name}</span>
                  </motion.button>
                );
              })}
              {subjects.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllSubjects((v) => !v)}
                  className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold sp-badge text-slate-300 hover:text-white flex items-center gap-0.5 cursor-pointer"
                >
                  <span>{showAllSubjects ? 'Less' : `+${hiddenSubjectCount} more`}</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${showAllSubjects ? 'rotate-180' : ''}`} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setAddingSubject((v) => !v)}
                className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold sp-badge text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                {addingSubject ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                <span>{addingSubject ? 'Cancel' : 'Subject'}</span>
              </button>
              {onDeleteSubject && (
                <button
                  type="button"
                  onClick={() => setManageSubjects(true)}
                  className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold sp-badge text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                  title="Rename, recolor, reorder, or merge subjects"
                >
                  <SlidersHorizontal className="w-3 h-3" />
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
                          className={`w-5 h-5 rounded-full border border-white/25 cursor-pointer ${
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
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full sp-badge font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 opacity-80" />
                  Purity {purityPct}%
                </span>
                <button
                  type="button"
                  onClick={onToggleStrictMode}
                  aria-pressed={strictMode}
                  title={
                    strictMode
                      ? 'Strict Lock: 1.25x XP boost, penalizes app-switching even with PiP'
                      : 'Multi-App PiP: Use external apps freely with PiP without Purity penalty'
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold cursor-pointer border transition ${
                    strictMode ? 'sp-btn-primary' : 'sp-badge hover:opacity-90'
                  }`}
                >
                  {strictMode ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  <span>{strictMode ? 'Strict 1.25x' : 'Multi-App'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="sp-badge px-2 py-1 rounded-full text-[10px] font-mono-num font-bold inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 opacity-80" /> {(pomoCycleCount % 4) + 1}/4
                </span>
                {mode === 'stopwatch' && (
                  <span className="sp-badge px-2 py-1 rounded-full text-[10px] font-mono-num font-bold inline-flex items-center gap-1">
                    <Coffee className="w-3 h-3 opacity-80" /> +{Math.max(1, Math.floor(elapsedSec / 300))}m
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
                    title="High-Stakes Focus Wager: earn 2x Coins + 15 Shards at >=90% Purity"
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer border transition disabled:opacity-50 ${
                      wagerCoins > 0 ? 'sp-btn-primary' : 'sp-badge hover:opacity-90'
                    }`}
                  >
                    <Coins className="w-3 h-3" />
                    <span>{wagerCoins > 0 ? `Wager ${wagerCoins}` : 'Wager'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onTogglePip}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer border transition ${
                    pipActive ? 'sp-tab-active' : 'sp-badge hover:opacity-90'
                  }`}
                >
                  <PictureInPicture2 className="w-3 h-3" />
                  <span>{pipActive ? 'Floating' : 'Float'}</span>
                </button>
                {wakeLocked ? (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full sp-badge font-medium">
                    <Sun className="w-3 h-3" /> Awake
                  </span>
                ) : (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full sp-badge text-slate-400">
                    <Sparkles className="w-3 h-3" /> {stage.label}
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
                <span className="px-2 py-0.5 rounded-full spell-shimmer border border-amber-400/35 font-mono-num font-bold text-amber-200">
                  [{shadowSlave.trueName}]
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 items-center">
                <div>
                  <div className="flex justify-between text-[9px] text-slate-400 mb-0.5">
                    <span>Core Fragments</span>
                    <span className="font-mono-num text-white font-bold">
                      {shadowSlave.soulFragments}/1,000
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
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
                  <div className="flex justify-between text-[9px] text-slate-400 mb-0.5">
                    <span>Soul Essence</span>
                    <span className="font-mono-num text-sky-300 font-bold">
                      ⚡ {shadowSlave.soulEssence}/{shadowSlave.maxSoulEssence}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-400 transition-all"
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
                    className="px-1.5 py-0.5 rounded bg-white/5 border border-white/15 text-slate-200 font-bold"
                  >
                    [{attr.name}]
                  </span>
                ))}
                <span
                  title={`${shadowSlave.flaw.desc} — ${shadowSlave.flaw.studyRule}`}
                  className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/40 text-rose-200 font-bold"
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
            <span className="font-mono-num text-[10px] text-slate-400 w-7 text-right">
              {Math.round(soundVolume * 100)}%
            </span>
            {onChangeTrackMix && (
              <button
                type="button"
                onClick={() => setShowMixer((v) => !v)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 cursor-pointer border ${
                  showMixer || soundPreset === 'mix' ? 'sp-tab-active' : 'sp-badge'
                }`}
              >
                <Sliders className="w-3 h-3" />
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
                className={`py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer border min-w-0 ${
                  active ? 'sp-tab-active font-bold' : 'sp-inset text-slate-400 hover:text-slate-200'
                }`}
              >
                <SIcon className="w-3.5 h-3.5 shrink-0" />
                <div className="text-[9.5px] font-semibold truncate max-w-full">{s.label}</div>
              </motion.button>
            );
          })}
        </div>

        {showMixer && onChangeTrackMix && trackMix && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            {onApplyMixPreset && (
              <div className="flex flex-wrap gap-1.5">
                {SAVED_MIX_PRESETS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => onApplyMixPreset(p.key)}
                    className="px-2.5 py-1 rounded-full sp-badge text-[10px] font-bold cursor-pointer hover:opacity-90"
                  >
                    {p.icon} {p.label}
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SOUNDS.filter((s) => s.key !== 'off').map((s) => {
                const tk = s.key as TrackKey;
                const val = trackMix[tk] || 0;
                const SIcon = s.Icon;
                return (
                  <div key={tk} className="p-2 rounded-xl sp-inset space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-slate-200 truncate inline-flex items-center gap-1">
                        <SIcon className="w-3 h-3" /> {s.label}
                      </span>
                      <span className="font-mono-num text-slate-400">{Math.round(val * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={val}
                      aria-label={`Mix ${s.label}`}
                      onChange={(e) => onChangeTrackMix({ [tk]: Number(e.target.value) })}
                      className="w-full h-1 accent-current cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 3. SEGMENTED FOCUS WORKBENCH (University Vault vs. Study Task Queue) */}
      <div className="studio-panel focus-workbench-tabs" role="group" aria-label="Study tools">
        <button
          type="button"
          onClick={() => setWorkbenchTab('vault')}
          aria-pressed={workbenchTab === 'vault'}
          className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
            workbenchTab === 'vault' ? 'sp-tab-active text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">University vault</span>
          {university && (
            <span className="px-1.5 py-0.5 rounded-full sp-badge text-[9.5px] font-mono-num">
              {university.dueCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setWorkbenchTab('tasks')}
          aria-pressed={workbenchTab === 'tasks'}
          className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
            workbenchTab === 'tasks' ? 'sp-tab-active text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <ListTodo className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Tasks</span>
          <span className="px-1.5 py-0.5 rounded-full sp-badge text-[9.5px] font-mono-num">
            {pendingTaskCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setWorkbenchTab('both')}
          aria-pressed={workbenchTab === 'both'}
          className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
            workbenchTab === 'both' ? 'sp-tab-active text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Both</span>
        </button>
      </div>

      {/* Study Task Queue & Planner (Shown when 'tasks' or 'both' is active) */}
      {(workbenchTab === 'tasks' || workbenchTab === 'both') && (
        <div className="glass-card rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <ListTodo className="w-3.5 h-3.5 opacity-80" />
              Study Task Queue
            </span>
            <button
              type="button"
              onClick={() => setAddingTask((v) => !v)}
              className="px-2.5 py-1 rounded-full sp-badge text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              {addingTask ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              <span>{addingTask ? 'Close' : 'Add Task'}</span>
            </button>
          </div>

          <AnimatePresence>
            {addingTask && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={submitTask}
                className="space-y-2 pb-1 overflow-hidden"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    maxLength={90}
                    placeholder="New task (e.g. Ch. 5 Practice Set)"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl sp-input text-xs"
                  />
                  <select
                    value={newTaskPomos}
                    onChange={(e) => setNewTaskPomos(Number(e.target.value))}
                    className="px-2 py-2 rounded-xl sp-input text-xs font-mono-num"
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
                    className="px-3 py-2 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer"
                  >
                    {savingTask ? '...' : 'Add'}
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {tasks.slice(0, 6).map((task) => {
              const pinned = activeTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-2xl border transition ${
                    pinned ? 'sp-tab-active' : 'sp-inset border-white/8'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleTaskDone(task)}
                    aria-label={task.done ? 'Mark incomplete' : 'Mark complete'}
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition ${
                      task.done ? 'sp-btn-primary' : 'border-white/25 hover:border-white/50'
                    }`}
                  >
                    {task.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectTask(pinned ? null : task)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div
                      className={`text-xs font-semibold truncate ${
                        task.done ? 'line-through text-slate-500' : 'text-white'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono-num truncate">
                      {task.subjectName} • {task.completedPomos}/{task.targetPomos} 🍅
                      {pinned ? ' • Pinned' : ''}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label="Delete task"
                    className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* University Vault & Active Learning Hub (Shown when 'vault' or 'both' is active) */}
      {(workbenchTab === 'vault' || workbenchTab === 'both') &&
        university &&
        onSyncUniversitySubjects &&
        onReviewFlashcard &&
        onCreateFlashcards &&
        onSaveStudyNote &&
        onDeleteStudyNote &&
        onSaveExamGoal && (
          <UniversityVaultPanel
            university={university}
            apiFetch={universityFetch}
            subjectBreakdown={subjectBreakdown}
            coins={userCoins}
            onSyncSubjects={onSyncUniversitySubjects}
            onReviewCard={onReviewFlashcard}
            onCreateFlashcards={onCreateFlashcards}
            onCompleteMockExam={onCompleteMockExam}
            onSaveNote={onSaveStudyNote}
            onDeleteNote={onDeleteStudyNote}
            onSaveExamGoal={onSaveExamGoal}
          />
        )}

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
