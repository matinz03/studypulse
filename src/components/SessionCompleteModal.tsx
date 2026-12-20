import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Sparkles, Share2, Flame, X, Download, Coffee } from 'lucide-react';
import { Subject, TimerMode, User } from '../types';
import { ThemeId, getThemeMeta } from '../themes';
import { formatClock } from './FocusView';
import { SubcategoryInput } from './SubcategoryInput';

interface SessionCompleteModalProps {
  themeId?: ThemeId;
  user: User;
  subject: Subject;
  mode: TimerMode;
  durationSec: number;
  initialNote?: string;
  initialSubcategory: string;
  subcategoryOptions: string[];
  onSave: (payload: { note: string; subcategory: string; shareToFeed: boolean; startBreakAfter?: boolean }) => Promise<void>;
  onDiscard: () => void;
}

export function SessionCompleteModal({
  themeId = 'shadcn-dark',
  user,
  subject,
  mode,
  durationSec,
  initialNote,
  initialSubcategory,
  subcategoryOptions,
  onSave,
  onDiscard,
}: SessionCompleteModalProps) {
  const [note, setNote] = useState(initialNote || '');
  const [subcategory, setSubcategory] = useState(initialSubcategory);
  const [shareToFeed, setShareToFeed] = useState(true);
  const [saving, setSaving] = useState(false);

  const meta = getThemeMeta(themeId);
  const mins = Math.max(1, Math.round(durationSec / 60));
  const baseXp = Math.max(20, mins * 12 + 35);
  const estXp = baseXp;
  const estEnergy = Math.max(2, Math.min(20, Math.round(mins / 5)));
  const estShards = Math.max(6, Math.round(mins * 0.9 + 5));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onDiscard();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving, onDiscard]);

  useEffect(() => {
    try {
      confetti({
        disableForReducedMotion: true,
        particleCount: 65,
        spread: 65,
        origin: { y: 0.6 },
        colors: meta.mono ? ['#ffffff', '#d4d4d8', '#71717a', '#18181b'] : undefined,
      });
    } catch {
      // ignore
    }
  }, [meta.mono]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSave({ note, subcategory, shareToFeed });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAndBreak() {
    if (saving) return;
    setSaving(true);
    try {
      await onSave({ note, subcategory, shareToFeed: false, startBreakAfter: true });
    } finally {
      setSaving(false);
    }
  }

  function handleDownloadCard() {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isLight = meta.light;
    ctx.fillStyle = isLight ? '#f4f4f5' : '#09090b';
    ctx.fillRect(0, 0, 900, 500);

    ctx.fillStyle = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(24,24,27,0.86)';
    ctx.strokeStyle = isLight ? 'rgba(9,9,11,0.16)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(36, 36, 828, 428, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isLight ? '#52525b' : '#a1a1aa';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('STUDYPULSE • VERIFIED FOCUS BLOCK', 72, 88);

    ctx.fillStyle = isLight ? '#09090b' : '#fafafa';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`${subject.icon} ${subject.name}`, 72, 146);

    ctx.fillStyle = isLight ? '#52525b' : '#a1a1aa';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${user.displayName} (@${user.username}) • ${Math.max(1, user.streakDays)}d streak`, 72, 184);

    ctx.fillStyle = isLight ? '#09090b' : '#ffffff';
    ctx.font = '800 72px monospace';
    ctx.fillText(formatClock(durationSec), 72, 290);

    ctx.fillStyle = isLight ? '#18181b' : '#e4e4e7';
    ctx.font = 'bold 32px monospace';
    ctx.fillText(`+${estXp} XP`, 410, 290);

    if (note.trim()) {
      ctx.fillStyle = isLight ? '#27272a' : '#d4d4d8';
      ctx.font = 'italic 22px sans-serif';
      ctx.fillText(`"${note.trim().slice(0, 62)}"`, 72, 392);
    }

    const link = document.createElement('a');
    link.download = `studypulse-${subject.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.95 }}
        className="w-full max-w-md max-h-[calc(100dvh-32px)] overflow-y-auto liquid-dock rounded-3xl p-5 relative"
      >
        <button
          type="button"
          onClick={onDiscard}
          className="absolute top-4 right-4 p-1.5 rounded-full sp-badge text-slate-400 hover:text-white cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center mb-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full sp-badge text-xs font-bold mb-2">
            <Sparkles className="w-3.5 h-3.5" /> Focus Block Complete!
          </div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">Awesome Lock-In, {user.displayName}</h2>
        </div>

        {/* Visual Strava-style Share Card Preview */}
        <div className="rounded-2xl p-4 mb-4 sp-inset border relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl">{subject.icon}</span>
              <div>
                <div className="text-xs font-extrabold text-white">{subject.name}</div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">{mode} block</div>
              </div>
            </div>
            <div className="text-xs font-bold text-slate-300 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" /> {Math.max(1, user.streakDays)}d streak
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs text-[var(--sp-fg-muted)]">Time</div>
              <div className="font-mono-num text-xl font-extrabold text-[var(--sp-fg)]">{formatClock(durationSec)}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--sp-fg-muted)]">Reward</div>
              <div className="font-mono-num text-xl font-extrabold text-[var(--sp-fg)]">+{estXp} XP</div>
            </div>
          </div>

          <div className="mt-3 px-3 py-2 rounded-xl sp-badge text-xs font-bold flex flex-wrap items-center justify-between gap-2 border border-[var(--studio-border)]">
            <span className="text-[var(--studio-accent)]">Nightmare Spell Appraisal</span>
            <span className="font-mono-num text-[var(--sp-fg-soft)]">
              +{Math.max(1, Math.round(durationSec / 130))} Soul Frags • +{estEnergy} ⚡ • +{estShards} ✦ • {durationSec >= 1200 ? 'Memory Weave' : 'Fate Roll'}
            </span>
          </div>

          <div className="mt-3 pt-3 border-t border-[var(--studio-border)] flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--sp-fg-muted)]">Shareable card ready</span>
            <button
              type="button"
              onClick={handleDownloadCard}
              className="px-2.5 py-1 rounded-full sp-badge text-[11px] font-bold hover:opacity-90 flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" /> Download PNG
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                What did you accomplish? (optional)
              </label>
              <span className="font-mono-num text-[10px] text-[var(--sp-fg-muted)]">{note.length}/240</span>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {['Deep flow', 'Solved hard problem', 'Reviewed notes', 'Need revisit'].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setNote((prev) => (prev.trim() ? `${prev.trim()} · ${chip}`.slice(0, 240) : chip))}
                  className="px-2 py-0.5 rounded-full sp-badge text-[10px] font-bold hover:opacity-90 cursor-pointer"
                >
                  + {chip}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              maxLength={240}
              placeholder="e.g. Solved 3 dynamic programming problems cleanly..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl sp-input text-xs resize-none"
            />
          </div>

          <SubcategoryInput value={subcategory} onChange={setSubcategory} options={subcategoryOptions} disabled={saving} />

          <label className="flex items-center justify-between p-3 rounded-2xl sp-inset cursor-pointer">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Share2 className="w-4 h-4 opacity-80" />
              <span>Share card to Friends Feed</span>
            </div>
            <input
              type="checkbox"
              checked={shareToFeed}
              onChange={(e) => setShareToFeed(e.target.checked)}
              className="w-4 h-4 accent-current"
            />
          </label>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onDiscard}
              className="px-3.5 py-3 rounded-xl sp-badge text-xs font-bold cursor-pointer"
            >
              Discard
            </button>
            {mode !== 'break' && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAndBreak}
                className="px-3 py-3 rounded-xl sp-badge text-xs font-bold flex items-center gap-1 cursor-pointer hover:opacity-90"
                title="Save session & start a 5m break timer"
              >
                <Coffee className="w-3.5 h-3.5" />
                <span>+5m Break</span>
              </button>
            )}
            <motion.button
              whileTap={{ scale: 0.97 }}
              disabled={saving}
              type="submit"
              className="flex-1 py-3 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Claim Rewards & Log 🔥'}
            </motion.button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
