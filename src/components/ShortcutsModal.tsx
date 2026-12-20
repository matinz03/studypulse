import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Keyboard, Printer, X } from 'lucide-react';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUT_GROUPS: { title: string; items: { keys: string[]; label: string }[] }[] = [
  {
    title: 'Global',
    items: [
      { keys: ['Ctrl / ⌘', 'K'], label: 'Open Command Palette (quick jump & themes)' },
      { keys: ['?'], label: 'Open Keyboard Shortcuts' },
      { keys: ['Esc'], label: 'Close open dialog or menu' },
      { keys: ['Alt', '1–7'], label: 'Switch tabs (Focus, Vault, Coach, Rooms, Compete, Feed, Profile)' },
    ],
  },
  {
    title: 'Focus Timer',
    items: [
      { keys: ['Space'], label: 'Start or pause timer (on Focus tab)' },
      { keys: ['Z'], label: 'Toggle Zen distraction-free mode' },
    ],
  },
  {
    title: 'University Exams & Coach',
    items: [
      { keys: ['←', '→'], label: 'Previous / next question' },
      { keys: ['A–D / 1–4'], label: 'Select answer option' },
      { keys: ['F'], label: 'Flag or unflag current question for review' },
      { keys: ['Ctrl / ⌘', 'Enter'], label: 'Send message to Study Coach' },
    ],
  },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const visibleGroups = SHORTCUT_GROUPS.map((g) => ({
    ...g,
    items: q ? g.items.filter((i) => i.label.toLowerCase().includes(q) || i.keys.join(' ').toLowerCase().includes(q)) : g.items,
  })).filter((g) => g.items.length > 0);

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

  return (
    <dialog
      ref={dialogRef}
      className="studio-theme-dialog"
      aria-label="Keyboard shortcuts"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.96 }}
        className="studio-panel studio-theme-content space-y-4 max-w-md"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg sp-badge flex items-center justify-center shrink-0">
              <Keyboard className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2>Keyboard shortcuts</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Print shortcuts"
              title="Print cheat sheet"
              className="studio-icon-button"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shortcuts"
              className="studio-icon-button"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter shortcuts..."
          aria-label="Filter shortcuts"
          className="w-full px-3 py-2 rounded-xl sp-input text-xs"
        />

        <div className="space-y-4">
          {visibleGroups.length === 0 && (
            <p className="text-xs text-[var(--sp-fg-muted)] text-center py-4">
              No shortcuts match &ldquo;{query.trim()}&rdquo;.
            </p>
          )}
          {visibleGroups.map((group) => (
            <section key={group.title} className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--sp-fg-muted)]">
                {group.title}
              </h3>
              <ul className="space-y-1.5">
                {group.items.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-center justify-between gap-3 py-2 px-3 rounded-xl sp-inset text-xs"
                  >
                    <span className="text-[var(--sp-fg)]">{item.label}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-2 py-0.5 rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface)] font-mono-num text-[11px] font-bold text-[var(--sp-fg)]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </motion.div>
    </dialog>
  );
}
