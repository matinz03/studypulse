import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Moon, Palette, Shuffle, Sparkles, Sun, X } from 'lucide-react';
import { ThemeId, UI_THEMES, getThemeMeta } from '../themes';

interface ThemeSelectorModalProps {
  themeId: ThemeId;
  onSelectTheme: (id: ThemeId) => void;
  onClose: () => void;
}

type ThemeFilter = 'all' | 'light' | 'dark' | 'study';

export function ThemeSelectorModal({ themeId, onSelectTheme, onClose }: ThemeSelectorModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    if (!dialog) return;

    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, []);

  const [filter, setFilter] = useState<ThemeFilter>('all');
  const [themeQuery, setThemeQuery] = useState('');
  const currentMeta = getThemeMeta(themeId);

  const visibleThemes = useMemo(() => {
    const base =
      filter === 'light'
        ? UI_THEMES.filter((t) => t.light)
        : filter === 'dark'
          ? UI_THEMES.filter((t) => !t.light)
          : filter === 'study'
            ? UI_THEMES.filter((t) => t.category === 'study')
            : UI_THEMES;
    const q = themeQuery.trim().toLowerCase();
    return q
      ? base.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.system.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q)
        )
      : base;
  }, [filter, themeQuery]);

  function pickRandomTheme() {
    const pool = visibleThemes.length > 1 ? visibleThemes.filter((t) => t.id !== themeId) : UI_THEMES.filter((t) => t.id !== themeId);
    if (!pool.length) return;
    onSelectTheme(pool[Math.floor(Math.random() * pool.length)].id);
  }

  return (
    <dialog
      ref={dialogRef}
      className="studio-theme-dialog"
      aria-label="Select UI Theme"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="studio-panel studio-theme-content space-y-3.5"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg sp-badge flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2>Choose a theme</h2>
              <p className="text-[11px] text-[var(--sp-fg-muted)]">
                Active: <strong>{currentMeta.name}</strong> · Showing {visibleThemes.length}/{UI_THEMES.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={pickRandomTheme}
              title="Pick a random theme"
              aria-label="Pick a random theme"
              className="px-2.5 py-1.5 sp-badge text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-90"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Surprise</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTheme(currentMeta.pairId)}
              title={currentMeta.light ? 'Switch to matching Dark theme' : 'Switch to matching Light theme'}
              className="px-2.5 py-1.5 sp-badge text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-90"
            >
              {currentMeta.light ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span>{currentMeta.light ? 'Dark' : 'Light'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close theme picker"
              className="studio-icon-button"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category / Mode Filter Tabs */}
        <div className="studio-segments studio-profile-segments" role="group" aria-label="Theme category">
          {(
            [
              ['all', `All (${UI_THEMES.length})`],
              ['light', `Light (${UI_THEMES.filter((t) => t.light).length})`],
              ['dark', `Dark (${UI_THEMES.filter((t) => !t.light).length})`],
              ['study', `Study (${UI_THEMES.filter((t) => t.category === 'study').length})`],
            ] as const
          ).map(([k, label]) => {
            const active = filter === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                aria-pressed={active}
                className="focus-mode"
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <input
            type="search"
            value={themeQuery}
            onChange={(e) => setThemeQuery(e.target.value)}
            placeholder="Search themes by name or style..."
            aria-label="Search themes"
            className="w-full px-3 py-2 pr-8 rounded-xl sp-input text-xs"
          />
          {themeQuery && (
            <button
              type="button"
              onClick={() => setThemeQuery('')}
              aria-label="Clear theme search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sp-fg-muted)] hover:text-[var(--sp-fg)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Theme Grid */}
        {visibleThemes.length === 0 && (
          <div className="text-xs text-[var(--sp-fg-muted)] text-center py-6 space-y-2">
            <p>No themes match &ldquo;{themeQuery.trim()}&rdquo;.</p>
            <button
              type="button"
              onClick={() => { setThemeQuery(''); setFilter('all'); }}
              className="px-3 py-1 rounded-full sp-badge text-[11px] font-bold cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60dvh] overflow-y-auto glass-scroll pr-0.5">
          {visibleThemes.map((t) => {
            const active = t.id === themeId;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTheme(t.id)}
                aria-pressed={active}
                className={`text-left p-3 border transition cursor-pointer relative overflow-hidden ${
                  active ? 'sp-tab-active ring-1 ring-current' : 'sp-inset hover:opacity-95'
                }`}
              >
                {/* Mini Component UI Specimen Swatch */}
                <div
                  className="rounded-lg p-2.5 mb-2 border flex flex-col gap-2"
                  style={{
                    backgroundColor: t.preview.bg,
                    borderColor: t.preview.border,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1"
                      style={{
                        backgroundColor: t.preview.card,
                        borderColor: t.preview.border,
                        color: t.preview.text,
                      }}
                    >
                      {t.category === 'study' && <Sparkles className="w-2.5 h-2.5" />}
                      {t.system}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-sm"
                      style={{ backgroundColor: t.preview.accent }}
                    />
                  </div>
                  <div
                    className="rounded-md p-1.5 border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: t.preview.card,
                      borderColor: t.preview.border,
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-4 h-4 rounded-sm inline-block"
                        style={{ backgroundColor: t.preview.accent, opacity: 0.3 }}
                      />
                      <span
                        className="h-1.5 w-10 rounded-sm inline-block"
                        style={{ backgroundColor: t.preview.text, opacity: 0.45 }}
                      />
                    </div>
                    <span
                      className="text-[10px] font-extrabold px-2 py-0.5 rounded-sm"
                      style={{
                        backgroundColor: t.preview.primary,
                        color: t.preview.primaryText,
                      }}
                    >
                      Focus
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-extrabold">{t.name}</span>
                  {active && (
                    <span className="w-5 h-5 sp-btn-primary flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-[11px] opacity-80 leading-snug mt-0.5">{t.description}</p>
              </button>
            );
          })}
        </div>
      </motion.div>
    </dialog>
  );
}
