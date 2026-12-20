import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AudioLines, ArrowRight, Download, Eye, EyeOff, Palette } from 'lucide-react';
import { User } from '../types';
import { ThemeId, getThemeMeta } from '../themes';

interface AuthScreenProps {
  onSuccess: (token: string, user: User) => void;
  themeId: ThemeId;
  onOpenThemeModal: () => void;
}

const AVATARS = ['🚀', '🔥', '⚡', '🦀', '🧠', '🦊', '🎧', '🌙'];
const COLORS = ['#FAFAFA', '#D4D4D8', '#A1A1AA', '#71717A', '#18181B'];

export function AuthScreen({ onSuccess, themeId, onOpenThemeModal }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [avatar, setAvatar] = useState('🚀');
  const [themeColor, setThemeColor] = useState('#FAFAFA');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [capsLockOn, setCapsLockOn] = useState(false);

  const themeMeta = getThemeMeta(themeId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { username, password }
          : { username, displayName: displayName || username, password, avatar, themeColor };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({} as { error?: string; token?: string; user?: User }));
      if (!res.ok) throw new Error(data.error || `Authentication failed (${res.status})`);
      if (!data.token || !data.user) throw new Error('Unexpected server response. Please try again.');
      onSuccess(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="studio-auth">
      <header className="studio-auth-header">
        <div className="studio-brand">
          <span className="studio-mark"><AudioLines aria-hidden="true" /></span>
          <span>StudyPulse</span>
          <span className="studio-version-badge">v3</span>
        </div>
        <button
          type="button"
          onClick={onOpenThemeModal}
          aria-label="Select theme"
          className="studio-icon-button"
          title={themeMeta.name}
        >
          <Palette size={17} aria-hidden="true" />
        </button>
      </header>

      <div className="studio-auth-layout">
        <div className="studio-auth-art">
          <div>
            <p>Find your focus.</p>
            <span>Study on your own or join a live room.</span>
          </div>
        </div>

        <section className="studio-auth-form" aria-labelledby="auth-heading">
          <h1 id="auth-heading">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          {/* Segmented Mode Switcher */}
          <div className="studio-auth-modes" role="group" aria-label="Account action">
            {(['login', 'register'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                aria-pressed={mode === tab}
                onClick={() => {
                  setMode(tab);
                  setError('');
                }}
                className="focus-mode"
              >
                {tab === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="studio-form-grid">
            <div>
              <label htmlFor="auth-username">Username</label>
              <div className="relative">
                <input
                  id="auth-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  spellCheck={false}
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="e.g. alex_focus"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl sp-input text-sm transition"
                />
                {username && (
                  <button
                    type="button"
                    aria-label="Clear username"
                    onClick={() => setUsername('')}
                    className="absolute inset-y-0 right-1 my-auto w-8 h-8 rounded-lg grid place-items-center text-[var(--sp-fg-muted)] hover:text-[var(--sp-fg)] cursor-pointer text-sm"
                  >
                    ×
                  </button>
                )}
              </div>
              {mode === 'register' && username.length > 0 && !/^[a-zA-Z0-9_.-]{3,32}$/.test(username.trim()) && (
                <p className="mt-1 text-[11px] text-amber-400">
                  Use 3–32 letters, numbers, underscores, dots, or hyphens.
                </p>
              )}
            </div>

            <AnimatePresence initial={false}>
              {mode === 'register' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="space-y-3.5 overflow-hidden"
                >
                  <div>
                    <label htmlFor="auth-display-name">Display Name</label>
                    <input
                      id="auth-display-name"
                      name="displayName"
                      type="text"
                      autoComplete="nickname"
                      placeholder="How friends see you"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl sp-input text-sm transition"
                    />
                  </div>

                  <div>
                    <p className="studio-form-legend">Avatar and ring color</p>
                    <div className="studio-avatar-options" role="group" aria-label="Avatar">
                      {AVATARS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setAvatar(em)}
                          aria-label={`Avatar ${em}`}
                          aria-pressed={avatar === em}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg transition cursor-pointer ${
                            avatar === em ? 'sp-tab-active scale-105' : 'sp-inset hover:border-[var(--sp-fg-muted)]'
                          }`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                    <div className="studio-color-options" role="group" aria-label="Ring color">
                      {COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setThemeColor(c)}
                          aria-label={`Ring color ${c}`}
                          aria-pressed={themeColor === c}
                          className={`w-6 h-6 rounded-md border border-[var(--studio-border)] transition cursor-pointer ${
                            themeColor === c ? 'ring-2 ring-[var(--sp-fg)] ring-offset-2 ring-offset-[var(--studio-bg)] scale-105' : 'opacity-70'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <label htmlFor="auth-password">Password</label>
              <div className="relative">
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={4}
                  maxLength={256}
                  placeholder="At least 4 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={(e) => setCapsLockOn(e.getModifierState('CapsLock'))}
                  onKeyDown={(e) => setCapsLockOn(e.getModifierState('CapsLock'))}
                  onBlur={() => setCapsLockOn(false)}
                  className="w-full px-3.5 py-2.5 pr-12 rounded-xl sp-input text-sm transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-1 my-auto w-10 h-10 rounded-lg grid place-items-center text-[var(--sp-fg-muted)] hover:text-[var(--sp-fg)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
              {capsLockOn && (
                <p className="mt-1 text-[11px] font-bold text-amber-400" role="status">
                  Caps Lock is on
                </p>
              )}
              {mode === 'register' && password.length > 0 && (() => {
                const score =
                  (password.length >= 6 ? 1 : 0) +
                  (password.length >= 10 ? 1 : 0) +
                  (/[A-Z]/.test(password) && /[a-z]/.test(password) ? 1 : 0) +
                  (/[\d\W]/.test(password) ? 1 : 0);
                const meta = [
                  { label: 'Weak', color: '#f43f5e', pct: 25 },
                  { label: 'Fair', color: '#f59e0b', pct: 50 },
                  { label: 'Good', color: '#0ea5e9', pct: 75 },
                  { label: 'Strong', color: '#10b981', pct: 100 },
                ][Math.max(0, Math.min(3, score - 1))];
                return (
                  <div className="mt-1.5 space-y-1">
                    <div className="h-1.5 rounded-full bg-[var(--studio-border)] overflow-hidden">
                      <div className="h-full rounded-full transition-all" style={{ width: `${meta.pct}%`, backgroundColor: meta.color }} />
                    </div>
                    <div className="flex justify-between text-[11px] text-[var(--sp-fg-muted)]">
                      <span>Password strength</span>
                      <span className="font-bold" style={{ color: meta.color }}>{meta.label}</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {error && (
              <div className="studio-auth-error" role="alert">
                {error}
              </div>
            )}

            <motion.button
              whileTap={{ scale: 0.98 }}
              disabled={loading}
              type="submit"
              className="focus-action-primary studio-auth-submit"
            >
              {loading ? 'Connecting…' : mode === 'login' ? 'Sign in' : 'Create account'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </motion.button>
          </form>
          <a className="studio-android-download" href="/android/">
            <Download size={16} aria-hidden="true" />
            Download for Android
          </a>
        </section>
      </div>
    </main>
  );
}
