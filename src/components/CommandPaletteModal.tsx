import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Keyboard, Maximize2, Moon, Palette, Pause, Play, Printer, RotateCcw, Search, Shuffle, Sun, Volume2, X } from 'lucide-react';
import { ThemeId, UI_THEMES, getThemeMeta } from '../themes';
import type { SoundPreset } from '../utils/soundEngine';

export interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keywords?: string;
  run: () => void;
}

interface CommandPaletteModalProps {
  themeId: ThemeId;
  isRunning: boolean;
  onToggleRun: () => void;
  onResetTimer?: () => void;
  onChangeSound?: (preset: SoundPreset) => void;
  onSelectTab: (tab: string) => void;
  onSelectTheme: (id: ThemeId) => void;
  onOpenShortcuts: () => void;
  onClose: () => void;
}

const NAV_COMMANDS = [
  { id: 'focus', label: 'Go to Focus Timer', hint: 'Alt+1', keywords: 'timer pomodoro study' },
  { id: 'vault', label: 'Go to University Vault & Exams', hint: 'Alt+2', keywords: 'exams lectures quiz memos' },
  { id: 'coach', label: 'Go to Study Coach', hint: 'Alt+3', keywords: 'ai assistant chat planner' },
  { id: 'rooms', label: 'Go to Study Rooms', hint: 'Alt+4', keywords: 'co-study live friends' },
  { id: 'compete', label: 'Go to Compete & Leaderboards', hint: 'Alt+5', keywords: 'league duel rank' },
  { id: 'feed', label: 'Go to Activity Feed', hint: 'Alt+6', keywords: 'history community' },
  { id: 'me', label: 'Go to Profile & Analytics', hint: 'Alt+7', keywords: 'settings csv stats' },
];

export function CommandPaletteModal({
  themeId,
  isRunning,
  onToggleRun,
  onResetTimer,
  onChangeSound,
  onSelectTab,
  onSelectTheme,
  onOpenShortcuts,
  onClose,
}: CommandPaletteModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'All' | 'Actions' | 'Navigation' | 'Sounds' | 'Themes'>('All');
  const [activeIdx, setActiveIdx] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('studypulse_cmd_recent') || '[]');
      return Array.isArray(saved) ? saved.filter((x) => typeof x === 'string').slice(0, 4) : [];
    } catch { return []; }
  });
  const currentMeta = getThemeMeta(themeId);

  function rememberAndRun(item: CommandItem) {
    try {
      const next = [item.id, ...recentIds.filter((id) => id !== item.id)].slice(0, 4);
      setRecentIds(next);
      localStorage.setItem('studypulse_cmd_recent', JSON.stringify(next));
    } catch { /* ignore */ }
    item.run();
  }

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    if (!dialog) return;
    dialog.showModal();
    inputRef.current?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, []);

  const items = useMemo<CommandItem[]>(() => {
    const actions: CommandItem[] = [
      {
        id: 'action-timer',
        group: 'Actions',
        label: isRunning ? 'Pause Focus Timer' : 'Start Focus Timer',
        hint: 'Space',
        keywords: 'play stop resume focus',
        run: () => {
          onToggleRun();
          onClose();
        },
      },
      {
        id: 'action-theme-pair',
        group: 'Actions',
        label: currentMeta.light ? 'Switch to matching Dark theme' : 'Switch to matching Light theme',
        hint: currentMeta.name,
        keywords: 'dark light mode toggle appearance',
        run: () => {
          onSelectTheme(currentMeta.pairId);
          onClose();
        },
      },
      {
        id: 'action-random-theme',
        group: 'Actions',
        label: 'Switch to Random Theme',
        keywords: 'surprise shuffle color palette',
        run: () => {
          const pool = UI_THEMES.filter((t) => t.id !== themeId);
          if (pool.length) onSelectTheme(pool[Math.floor(Math.random() * pool.length)].id);
          onClose();
        },
      },
      {
        id: 'action-fullscreen',
        group: 'Actions',
        label: document.fullscreenElement ? 'Exit Fullscreen' : 'Enter Fullscreen',
        keywords: 'zen expand focus screen maximize',
        run: () => {
          if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
          else void document.documentElement.requestFullscreen?.().catch(() => {});
          onClose();
        },
      },
      {
        id: 'action-print',
        group: 'Actions',
        label: 'Print Current View',
        keywords: 'pdf export paper memo quiz',
        run: () => {
          onClose();
          window.setTimeout(() => window.print(), 100);
        },
      },
      {
        id: 'action-shortcuts',
        group: 'Actions',
        label: 'View Keyboard Shortcuts',
        hint: '?',
        keywords: 'keys help hotkeys',
        run: () => {
          onClose();
          onOpenShortcuts();
        },
      },
      ...NAV_COMMANDS.map((nav) => ({
        id: `nav-${nav.id}`,
        group: 'Navigation',
        label: nav.label,
        hint: nav.hint,
        keywords: nav.keywords,
        run: () => {
          onSelectTab(nav.id);
          onClose();
        },
      })),
      ...(onResetTimer
        ? [{
            id: 'action-reset',
            group: 'Actions',
            label: 'Reset Focus Timer',
            keywords: 'restart clear stop zero',
            run: () => {
              onResetTimer();
              onClose();
            },
          }]
        : []),
      ...(onChangeSound
        ? ([
            ['off', 'Silent'],
            ['rain', 'Rain'],
            ['brown', 'Brown Noise'],
            ['cafe', 'Café Ambience'],
            ['fire', 'Fireplace'],
            ['library', 'Quiet Library'],
          ] as [SoundPreset, string][]).map(([preset, label]) => ({
            id: `sound-${preset}`,
            group: 'Sounds',
            label: `Soundscape: ${label}`,
            keywords: 'audio noise focus music ambient',
            run: () => {
              onChangeSound(preset);
              onClose();
            },
          }))
        : []),
      ...UI_THEMES.map((t) => ({
        id: `theme-${t.id}`,
        group: 'Themes',
        label: `Theme: ${t.name}`,
        hint: t.light ? 'Light' : 'Dark',
        keywords: `${t.system} ${t.description} color`,
        run: () => {
          onSelectTheme(t.id);
          onClose();
        },
      })),
    ];

    const filteredByGroup = groupFilter === 'All' ? actions : actions.filter((item) => item.group === groupFilter);
    const q = query.trim().toLowerCase();
    if (!q) {
      if (groupFilter === 'All' && recentIds.length > 0) {
        const recentSet = new Set(recentIds);
        const recents = recentIds.map((id) => filteredByGroup.find((i) => i.id === id)).filter(Boolean) as CommandItem[];
        const rest = filteredByGroup.filter((i) => !recentSet.has(i.id));
        return [...recents.map((r) => ({ ...r, group: 'Recent', hint: r.hint || 'Recent' })), ...rest];
      }
      return filteredByGroup;
    }
    return filteredByGroup.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.keywords && item.keywords.toLowerCase().includes(q)) ||
        (item.hint && item.hint.toLowerCase().includes(q))
    );
  }, [query, groupFilter, recentIds, themeId, isRunning, currentMeta, onToggleRun, onResetTimer, onChangeSound, onSelectTab, onSelectTheme, onOpenShortcuts, onClose]);

  const safeIdx = Math.min(activeIdx, Math.max(0, items.length - 1));

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (items.length) setActiveIdx((i) => (i + 1) % items.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (items.length) setActiveIdx((i) => (i - 1 + items.length) % items.length);
    } else if (event.key === 'Enter' && items[safeIdx]) {
      event.preventDefault();
      rememberAndRun(items[safeIdx]);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="studio-theme-dialog"
      aria-label="Command palette"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.97 }}
        className="studio-panel studio-theme-content space-y-3 max-w-lg"
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl sp-inset border border-[var(--studio-border)]">
          <Search className="w-4 h-4 text-[var(--sp-fg-muted)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Jump to page, action, or theme..."
            aria-label="Search commands"
            className="flex-1 min-w-0 bg-transparent border-0 outline-none text-sm text-[var(--sp-fg)] placeholder:text-[var(--sp-fg-muted)]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="w-7 h-7 rounded-lg sp-badge flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Command category">
          {(['All', 'Actions', 'Navigation', 'Sounds', 'Themes'] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={groupFilter === g}
              onClick={() => { setGroupFilter(g); setActiveIdx(0); }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition ${
                groupFilter === g ? 'sp-tab-active' : 'sp-badge hover:opacity-90'
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="max-h-[50dvh] overflow-y-auto glass-scroll space-y-1 pr-0.5" role="listbox" aria-label="Commands">
          {items.length === 0 ? (
            <div className="text-xs text-[var(--sp-fg-muted)] text-center py-6 space-y-2">
              <p>No commands match &ldquo;{query.trim()}&rdquo;.</p>
              <button
                type="button"
                onClick={() => { setQuery(''); setGroupFilter('All'); setActiveIdx(0); }}
                className="px-3 py-1 rounded-full sp-badge text-[11px] font-bold cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === safeIdx;
              const Icon =
                item.id === 'action-timer'
                  ? isRunning
                    ? Pause
                    : Play
                  : item.id === 'action-fullscreen'
                    ? Maximize2
                    : item.id === 'action-theme-pair'
                      ? currentMeta.light
                        ? Moon
                        : Sun
                      : item.id === 'action-shortcuts'
                        ? Keyboard
                        : item.id === 'action-random-theme'
                          ? Shuffle
                          : item.id === 'action-print'
                            ? Printer
                            : item.id === 'action-reset'
                              ? RotateCcw
                              : item.group === 'Sounds'
                                ? Volume2
                                : item.group === 'Themes'
                                  ? Palette
                                  : ArrowRight;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => rememberAndRun(item)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-xs transition cursor-pointer border ${
                    active ? 'sp-tab-active font-bold' : 'border-transparent hover:bg-[var(--studio-hover)] text-[var(--sp-fg)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.hint && (
                    <span className="px-1.5 py-0.5 rounded-md border border-[var(--studio-border)] text-[10px] font-mono-num text-[var(--sp-fg-muted)] shrink-0">
                      {item.hint}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-[var(--sp-fg-muted)] pt-1 border-t border-[var(--studio-border)]">
          <span>↑↓ Navigate · Enter Run · Esc Close</span>
          <span aria-live="polite" className="font-mono-num">{items.length} commands</span>
        </div>
      </motion.div>
    </dialog>
  );
}
