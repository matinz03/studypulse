import { ThemeId, UiThemeMeta, getThemeMeta } from '../themes';
import { TimerMode } from '../types';
import pipWindowStyles from './pipWindow.css?raw';
import {
  BIOME_PALETTES,
  COMPANION_SPRITES,
  HERO_SPRITES,
  PROP_SPRITES,
  drawPixelMatrix,
} from '../game/pixelSprites';

export type PipFocusStateKey =
  | 'resting'
  | 'break'
  | 'paused'
  | 'distracted'
  | 'spark'
  | 'locked'
  | 'flow'
  | 'apex';

export interface PipFocusStateInfo {
  key: PipFocusStateKey;
  label: string;
  shortLabel: string;
  tier: number;
  glowColor: string;
}

export interface PipTimerState {
  clockText: string;
  subjectName: string;
  subcategory?: string;
  subjectColor: string;
  taskTitle: string;
  modeLabel: string;
  isRunning: boolean;
  progress: number;
  purityPct: number;
  timerMode: TimerMode;
  elapsedSec: number;
  themeId: ThemeId;
  heroClass: string;
  companionSpriteKey: string | null;
  heroLevel: number;
  focusFever: boolean;
  biomeKey: string;
  activeTaskId?: number | null;
  pendingTasksCount?: number;
  roomPeersCount?: number;
  roomName?: string;
  toastText?: string | null;
}

export interface PipActions {
  onToggleRun: () => void;
  onBoost5m: () => void;
  onFinish: () => void;
  onCompleteTask?: () => void | Promise<void>;
}

interface DocumentPictureInPictureApi {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
}

const DEFAULT_STATE: PipTimerState = {
  clockText: '25:00',
  subjectName: 'Deep Focus',
  subjectColor: '#10B981',
  taskTitle: '',
  modeLabel: 'Pomodoro',
  isRunning: false,
  progress: 0,
  purityPct: 100,
  timerMode: 'pomodoro',
  elapsedSec: 0,
  themeId: 'sage-dark',
  heroClass: 'hero_scholar',
  companionSpriteKey: null,
  heroLevel: 1,
  focusFever: false,
  biomeKey: 'moss_library',
  activeTaskId: null,
  pendingTasksCount: 0,
  roomPeersCount: 0,
  roomName: '',
  toastText: null,
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim();
  if (!clean.startsWith('#')) {
    return hex;
  }
  const body = clean.slice(1);
  const full =
    body.length === 3
      ? body
          .split('')
          .map((c) => c + c)
          .join('')
      : body.slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) {
    return `rgba(255,255,255,${alpha})`;
  }
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getPipFocusState(s: PipTimerState, meta?: UiThemeMeta): PipFocusStateInfo {
  const theme = meta || getThemeMeta(s.themeId);
  const accent = theme.colors.accent || s.subjectColor || '#38bdf8';
  const accent2 = theme.colors.accent2 || '#34d399';

  if (s.timerMode === 'break') {
    return {
      key: 'break',
      label: 'Break Recharge',
      shortLabel: 'BREAK',
      tier: 0,
      glowColor: '#22d3ee',
    };
  }
  if (!s.isRunning) {
    if (s.elapsedSec > 0) {
      return {
        key: 'paused',
        label: 'Session Paused',
        shortLabel: 'PAUSED',
        tier: 0,
        glowColor: '#94a3b8',
      };
    }
    return {
      key: 'resting',
      label: 'Campfire Idle',
      shortLabel: 'CAMPFIRE',
      tier: 0,
      glowColor: '#fb923c',
    };
  }
  if (s.purityPct < 80) {
    return {
      key: 'distracted',
      label: 'Focus Shaken!',
      shortLabel: 'SHAKEN',
      tier: 1,
      glowColor: '#f43f5e',
    };
  }
  if (s.focusFever || s.elapsedSec >= 2700) {
    return {
      key: 'apex',
      label: s.focusFever ? 'Focus Fever Apex' : 'Lv.4 Apex Flow',
      shortLabel: s.focusFever ? 'FEVER APEX' : 'LV.4 APEX',
      tier: 4,
      glowColor: '#fbbf24',
    };
  }
  if (s.elapsedSec >= 1500) {
    return {
      key: 'flow',
      label: 'Lv.3 Deep Flow',
      shortLabel: 'LV.3 FLOW',
      tier: 3,
      glowColor: accent2,
    };
  }
  if (s.elapsedSec >= 600) {
    return {
      key: 'locked',
      label: 'Lv.2 Locked In',
      shortLabel: 'LV.2 LOCKED',
      tier: 2,
      glowColor: accent,
    };
  }
  return {
    key: 'spark',
    label: 'Lv.1 Spark',
    shortLabel: 'LV.1 SPARK',
    tier: 1,
    glowColor: accent,
  };
}

function pipStatus(state: PipTimerState, focus: PipFocusStateInfo) {
  if (!state.isRunning) return state.elapsedSec > 0 ? 'Paused' : 'Ready';
  if (state.timerMode === 'break') return 'On break';
  if (focus.key === 'distracted') return 'Focus shaken';
  return focus.tier <= 1 ? 'Focusing' : focus.label;
}

function pipSubject(state: PipTimerState) {
  return state.subcategory ? `${state.subjectName} · ${state.subcategory}` : state.subjectName;
}

function pipPalette(meta: UiThemeMeta) {
  return {
    muted: hexToRgba(meta.preview.text, meta.light ? 0.8 : 0.76),
    border: hexToRgba(meta.preview.text, meta.light ? 0.24 : 0.22),
    track: hexToRgba(meta.preview.text, meta.light ? 0.17 : 0.18),
    accent: meta.preview.primary,
    onAccent: meta.preview.primaryText,
  };
}

function resolveHeroSprite(heroClass: string) {
  return HERO_SPRITES[heroClass] || HERO_SPRITES.hero_scholar;
}

function renderPipCharacterBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: PipTimerState,
  tick: number,
  meta: UiThemeMeta,
  focus: PipFocusStateInfo
) {
  const isLight = meta.light;
  const biome = BIOME_PALETTES[s.biomeKey] || BIOME_PALETTES.moss_library;

  // Base theme canvas fill
  ctx.fillStyle = meta.preview.bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid
  const gridStep = Math.max(14, Math.round(h / 10));
  ctx.strokeStyle = isLight ? hexToRgba(meta.preview.text, 0.045) : hexToRgba('#ffffff', 0.04);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = gridStep; gx < w; gx += gridStep) {
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, h);
  }
  for (let gy = gridStep; gy < h; gy += gridStep) {
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(w, gy + 0.5);
  }
  ctx.stroke();

  const heroSprite = resolveHeroSprite(s.heroClass);
  const frameIdx = focus.key === 'paused' ? 0 : Math.floor(tick / 3) % 2;
  const heroMatrix = heroSprite.frames[frameIdx];
  const heroCols = heroMatrix[0]?.length || 12;
  const heroRows = heroMatrix.length || 12;
  const heroScale = Math.max(1, Math.floor(Math.min(w / (heroCols + 13), h / (heroRows * 1.45))));
  const heroW = heroCols * heroScale;
  const heroH = heroRows * heroScale;

  const floorY = Math.round(h * 0.78);
  const stageCenterX = Math.round(w * (s.companionSpriteKey ? 0.48 : 0.57));
  const shakeX = focus.key === 'distracted' ? ((tick % 2) * 2 - 1) * 2 : 0;
  let floatY = 0;
  if (focus.key === 'flow') {
    floatY = Math.round(Math.sin(tick * 0.45) * 3) - 2;
  } else if (focus.key === 'apex') {
    floatY = Math.round(Math.sin(tick * 0.55) * 3) - 5;
  } else if (focus.key === 'spark' || focus.key === 'locked') {
    floatY = frameIdx === 1 ? -2 : 0;
  }

  const heroX = Math.round(stageCenterX - heroW / 2) + shakeX;
  const heroY = floorY - heroH + floatY;

  // Stage spotlight radial behind character
  const glowRadius = Math.round(h * (focus.key === 'apex' ? 0.85 : focus.key === 'flow' ? 0.72 : 0.6));
  const stageGlow = ctx.createRadialGradient(
    stageCenterX,
    floorY - heroH * 0.5,
    4,
    stageCenterX,
    floorY - heroH * 0.5,
    glowRadius
  );
  const baseGlowAlpha = isLight ? 0.24 : 0.32;
  stageGlow.addColorStop(
    0,
    hexToRgba(focus.glowColor, focus.key === 'paused' ? 0.08 : baseGlowAlpha + focus.tier * 0.04)
  );
  stageGlow.addColorStop(0.55, hexToRgba(meta.colors.accent, isLight ? 0.08 : 0.12));
  stageGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = stageGlow;
  ctx.fillRect(0, 0, w, h);

  // Energy pillar beam behind hero during Flow / Apex
  if (focus.key === 'flow' || focus.key === 'apex') {
    const beamW = heroW * (focus.key === 'apex' ? 1.55 : 1.15);
    const beamGrad = ctx.createLinearGradient(stageCenterX, 0, stageCenterX, floorY);
    beamGrad.addColorStop(0, 'transparent');
    beamGrad.addColorStop(0.45, hexToRgba(focus.glowColor, focus.key === 'apex' ? 0.24 : 0.14));
    beamGrad.addColorStop(1, hexToRgba(meta.colors.accent, 0.22));
    ctx.fillStyle = beamGrad;
    ctx.fillRect(Math.round(stageCenterX - beamW / 2), 0, Math.round(beamW), floorY);
  }

  // Pixel floor strip with subtle biome flavor blended into active UI theme
  const floorHeight = h - floorY;
  ctx.fillStyle = isLight ? hexToRgba(meta.preview.text, 0.055) : hexToRgba(biome.floorA, 0.7);
  ctx.fillRect(0, floorY, w, floorHeight);

  const tileW = heroScale * 4;
  ctx.fillStyle = isLight ? hexToRgba(meta.colors.accent, 0.07) : hexToRgba(biome.floorB, 0.55);
  for (let tx = 0; tx < w; tx += tileW * 2) {
    ctx.fillRect(tx, floorY, tileW, Math.min(8, floorHeight));
    ctx.fillRect(tx + tileW, floorY + 8, tileW, Math.max(0, floorHeight - 8));
  }

  // Crisp horizon hairline illuminated around character
  const lineGrad = ctx.createLinearGradient(0, floorY, w, floorY);
  lineGrad.addColorStop(0, meta.preview.border);
  lineGrad.addColorStop(0.65, hexToRgba(focus.glowColor, 0.45));
  lineGrad.addColorStop(0.85, hexToRgba(focus.glowColor, 0.85));
  lineGrad.addColorStop(1, meta.preview.border);
  ctx.fillStyle = lineGrad;
  ctx.fillRect(0, floorY, w, 2);

  // Rune rings / aura floor plate under hero during active focus tiers
  if (focus.tier >= 2) {
    ctx.save();
    ctx.strokeStyle = hexToRgba(focus.glowColor, focus.key === 'apex' ? 0.85 : 0.58);
    ctx.lineWidth = focus.key === 'apex' ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.ellipse(stageCenterX, floorY + 2, heroW * 0.72, Math.max(4, heroScale * 1.4), 0, 0, Math.PI * 2);
    ctx.stroke();
    if (focus.tier >= 3) {
      ctx.strokeStyle = hexToRgba(meta.colors.accent2, 0.5);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(stageCenterX, floorY + 2, heroW * 0.96, Math.max(6, heroScale * 2.1), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Campfire beside hero during resting / break states
  if (focus.key === 'resting' || focus.key === 'break') {
    const campScale = Math.max(1, Math.floor(heroScale * 0.7));
    const campSprite = PROP_SPRITES.campfire;
    const campFrame = campSprite.frames[Math.floor(tick / 3) % 2];
    const campW = (campFrame[0]?.length || 12) * campScale;
    const campH = campFrame.length * campScale;
    const campX = Math.max(2, heroX - campW - heroScale);
    const campY = floorY - campH + 1;

    const firePulse = 24 + (tick % 4) * 3;
    const fireGlow = ctx.createRadialGradient(
      campX + campW / 2,
      campY + campH * 0.45,
      2,
      campX + campW / 2,
      campY + campH * 0.45,
      firePulse
    );
    fireGlow.addColorStop(0, hexToRgba(focus.key === 'break' ? '#22d3ee' : '#fb923c', 0.42));
    fireGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = fireGlow;
    ctx.fillRect(campX - firePulse, campY - firePulse, campW + firePulse * 2, campH + firePulse * 2);

    drawPixelMatrix(ctx, campFrame, campSprite.palette, campX, campY, campScale);
  }

  // Soft elliptical shadow beneath hero
  const shadowShrink = Math.max(0.55, 1 - Math.abs(floatY) * 0.05);
  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(0, 0, 0, 0.44)';
  ctx.beginPath();
  ctx.ellipse(
    stageCenterX + shakeX,
    floorY + 2,
    (heroW * 0.44) * shadowShrink,
    Math.max(3, heroScale * 0.85 * shadowShrink),
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Hero character sprite
  if (focus.key === 'paused') {
    ctx.save();
    ctx.globalAlpha = 0.72;
    drawPixelMatrix(ctx, heroMatrix, heroSprite.palette, heroX, heroY, heroScale);
    ctx.restore();
  } else {
    drawPixelMatrix(ctx, heroMatrix, heroSprite.palette, heroX, heroY, heroScale);
  }

  // Equipped Companion sprite next to hero
  if (s.companionSpriteKey && COMPANION_SPRITES[s.companionSpriteKey]) {
    const compSprite = COMPANION_SPRITES[s.companionSpriteKey];
    const compScale = Math.max(1, Math.floor(heroScale * 0.68));
    const compMatrix = compSprite.frames[Math.floor((tick + 1) / 3) % 2];
    const compCols = compMatrix[0]?.length || 8;
    const compRows = compMatrix.length || 8;
    const compW = compCols * compScale;
    const compH = compRows * compScale;
    const compBob = focus.key === 'paused' ? 0 : Math.round(Math.sin(tick * 0.55 + 1.2) * 2);
    const compX = Math.min(w - compW - 8, heroX + heroW + Math.max(4, Math.round(heroScale * 0.8)));
    const compY = floorY - compH - Math.max(2, Math.round(heroScale * 1.4)) + compBob;

    ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(compX + compW / 2, floorY + 2, compW * 0.36, Math.max(2, compScale * 0.6), 0, 0, Math.PI * 2);
    ctx.fill();

    drawPixelMatrix(ctx, compMatrix, compSprite.palette, compX, compY, compScale);
  }

  // State-specific pixel VFX overlay (sparks, crown, Zzz, or ! warning)
  const px = Math.max(2, Math.round(heroScale * 0.7));
  if (focus.key === 'paused') {
    const drift = tick % 10;
    ctx.fillStyle = hexToRgba(meta.preview.text, 0.7);
    ctx.font = `800 ${Math.max(10, heroScale * 2)}px monospace`;
    ctx.fillText('z', heroX + heroW - 4, heroY - 4 - drift);
    ctx.fillText('Z', heroX + heroW + 6, heroY - 12 - ((drift + 5) % 10));
  } else if (focus.key === 'distracted') {
    const bounce = tick % 2 === 0 ? -3 : 0;
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(stageCenterX - px, heroY - heroScale * 3 + bounce, px * 2, px * 3);
    ctx.fillRect(stageCenterX - px, heroY - heroScale + bounce, px * 2, px);
  } else {
    const count =
      focus.key === 'apex' ? 10 : focus.key === 'flow' ? 7 : focus.key === 'locked' ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const phase = (tick * 0.45 + i * 2.1) % 12;
      const offsetX = Math.sin(i * 2.3 + tick * 0.25) * (heroW * 0.68);
      const particleX = Math.round(stageCenterX + offsetX);
      const particleY = Math.round(floorY - 6 - (phase / 12) * (heroH + heroScale * 4));
      ctx.fillStyle =
        focus.key === 'apex'
          ? i % 2 === 0
            ? '#fbbf24'
            : meta.colors.accent
          : focus.key === 'resting'
            ? i % 2 === 0
              ? '#fb923c'
              : '#fde047'
            : focus.key === 'break'
              ? '#22d3ee'
              : i % 2 === 0
                ? focus.glowColor
                : meta.colors.accent2;
      ctx.globalAlpha = Math.max(0.18, 1 - phase / 12);
      ctx.fillRect(particleX, particleY, px, px);
    }
    ctx.globalAlpha = 1;

    // Apex golden crown pixel glint above hero
    if (focus.key === 'apex') {
      const crownY = heroY - px * 3;
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(stageCenterX - px * 2, crownY, px, px);
      ctx.fillRect(stageCenterX, crownY - px, px, px * 2);
      ctx.fillRect(stageCenterX + px * 2, crownY, px, px);
      ctx.fillRect(stageCenterX - px * 2, crownY + px, px * 5, px);
    }
  }

}

export function renderCanvasHudToContext(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: PipTimerState,
  tick: number
) {
  const meta = getThemeMeta(s.themeId);
  const focus = getPipFocusState(s, meta);
  const palette = pipPalette(meta);
  const pad = Math.round(w * 0.055);
  const artworkW = Math.round(w * 0.28);
  const artworkH = Math.round(h * 0.53);
  const artworkX = w - pad - artworkW;
  const artworkY = Math.round(h * 0.22);
  const columnWidth = artworkX - pad * 1.8;
  const panelY = Math.round(h * .22);
  const panelH = Math.round(h * .53);
  const font = 'system-ui, sans-serif';

  ctx.save();
  ctx.fillStyle = meta.preview.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = hexToRgba(meta.preview.text, .07);
  ctx.beginPath();
  ctx.roundRect(pad * .6, panelY, w - pad * 1.2, panelH, 13);
  ctx.fill();

  ctx.save();
  ctx.translate(artworkX, artworkY);
  ctx.beginPath();
  ctx.roundRect(0, 0, artworkW, artworkH, 10);
  ctx.clip();
  renderPipCharacterBackdrop(ctx, artworkW, artworkH, s, tick, meta, focus);
  ctx.restore();

  ctx.strokeStyle = palette.border;
  ctx.beginPath();
  ctx.roundRect(artworkX, artworkY, artworkW, artworkH, 10);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `650 ${Math.round(h * 0.058)}px ${font}`;
  ctx.fillStyle = palette.muted;
  ctx.fillText(s.modeLabel, pad, Math.round(h * 0.12), w * 0.4);
  ctx.fillStyle = meta.preview.text;
  ctx.textAlign = 'right';
  ctx.fillText(pipStatus(s, focus), w - pad, Math.round(h * 0.12), w * 0.45);

  ctx.textAlign = 'left';
  ctx.font = `750 ${Math.round(h * 0.074)}px ${font}`;
  ctx.fillText(pipSubject(s), pad, Math.round(h * 0.32), columnWidth);
  ctx.font = `650 ${Math.round(h * (s.clockText.length > 5 ? 0.22 : 0.29))}px ui-monospace, monospace`;
  ctx.fillText(s.clockText, pad, Math.round(h * 0.52), columnWidth);
  ctx.fillStyle = palette.muted;
  ctx.font = `600 ${Math.round(h * 0.054)}px ${font}`;
  if (s.taskTitle) ctx.fillText(s.taskTitle, pad, Math.round(h * 0.70), columnWidth);
  ctx.fillText(`${s.purityPct}% purity`, pad, Math.round(h * 0.83), w * 0.3);
  const message = s.toastText || (s.roomPeersCount ? `${s.roomPeersCount} studying in room` : '');
  ctx.textAlign = 'right';
  ctx.fillText(message, w - pad, Math.round(h * 0.83), w * 0.61);

  const barY = Math.round(h * 0.91);
  const barW = w - pad * 2;
  const barH = Math.max(3, Math.round(h * 0.025));
  ctx.fillStyle = palette.track;
  ctx.beginPath();
  ctx.roundRect(pad, barY, barW, barH, barH / 2);
  ctx.fill();

  const progress = Math.min(1, Math.max(0, s.progress));
  if (progress > 0) {
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.roundRect(pad, barY, barW * progress, barH, barH / 2);
    ctx.fill();
  }
  ctx.restore();
}

class FloatingPipEngine {
  private docPipWin: Window | null = null;
  private docPipRaf: number | null = null;
  private docPipLastDraw = 0;
  private videoEl: HTMLVideoElement | null = null;
  private canvasEl: HTMLCanvasElement | null = null;
  private videoTimerId: number | null = null;
  private stream: MediaStream | null = null;
  private opening = false;
  private activeKind: 'none' | 'doc' | 'video' = 'none';
  private animTick = 0;
  private latestState: PipTimerState = { ...DEFAULT_STATE };
  private actions: PipActions = {
    onToggleRun: () => {},
    onBoost5m: () => {},
    onFinish: () => {},
  };
  private listeners = new Set<(active: boolean) => void>();

  isSupported() {
    if (typeof window === 'undefined') return false;
    const hasDocPip = 'documentPictureInPicture' in window;
    const hasVideoPip =
      typeof document !== 'undefined' &&
      'pictureInPictureEnabled' in document &&
      Boolean((document as Document).pictureInPictureEnabled);
    return hasDocPip || hasVideoPip;
  }

  isActive() {
    return this.activeKind !== 'none';
  }

  getLatestState(): PipTimerState {
    return { ...this.latestState };
  }

  getFocusState(): PipFocusStateInfo {
    return getPipFocusState(this.latestState);
  }

  renderCompositePreview(
    canvas: HTMLCanvasElement,
    overrideState?: Partial<PipTimerState>,
    tick = 4
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const merged: PipTimerState = { ...this.latestState, ...overrideState };
    renderCanvasHudToContext(ctx, canvas.width, canvas.height, merged, tick);
  }

  onChange(cb: (active: boolean) => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit() {
    const active = this.isActive();
    for (const cb of this.listeners) cb(active);
  }

  setActions(actions: PipActions) {
    this.actions = actions;
    this.bindMediaSessionHandlers();
  }

  updateState(next: Partial<PipTimerState>) {
    this.latestState = { ...this.latestState, ...next };
    if (this.activeKind === 'doc') {
      this.renderDocPip(true);
    } else if (this.activeKind === 'video') {
      this.renderCanvasHud();
    }
    this.updateMediaSessionMetadata();
  }

  async toggle(actions: PipActions): Promise<boolean> {
    this.setActions(actions);
    if (this.isActive()) {
      await this.close();
      return false;
    }
    return this.open();
  }

  async open(): Promise<boolean> {
    if (typeof window === 'undefined' || this.opening) return false;
    this.opening = true;
    try {
      return await this.openWindow();
    } finally {
      this.opening = false;
    }
  }

  private async openWindow(): Promise<boolean> {
    const docPip = (window as unknown as { documentPictureInPicture?: DocumentPictureInPictureApi })
      .documentPictureInPicture;

    if (docPip?.requestWindow) {
      try {
        const win = await docPip.requestWindow({ width: 392, height: 244 });
        this.docPipWin = win;
        this.activeKind = 'doc';
        this.setupDocPipDom(win);
        this.renderDocPip(true);
        this.startDocPipLoop(win);
        win.addEventListener('resize', () => this.drawDocPipBackdrop());
        win.addEventListener('pagehide', () => {
          if (this.docPipWin !== win) return;
          this.stopDocPipLoop();
          this.docPipWin = null;
          this.activeKind = 'none';
          this.emit();
        }, { once: true });
        this.emit();
        return true;
      } catch {
        this.stopDocPipLoop();
        this.docPipWin?.close();
        this.docPipWin = null;
        this.activeKind = 'none';
      }
    }

    try {
      if (!this.canvasEl) {
        this.canvasEl = document.createElement('canvas');
        this.canvasEl.width = 480;
        this.canvasEl.height = 240;
      }
      this.renderCanvasHud();
      if (!this.videoEl) {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.style.position = 'fixed';
        video.style.width = '1px';
        video.style.height = '1px';
        video.style.opacity = '0.001';
        video.style.pointerEvents = 'none';
        video.addEventListener('leavepictureinpicture', () => {
          this.releaseVideo();
          this.activeKind = 'none';
          this.emit();
        }, { once: true });
        document.body.appendChild(video);
        this.videoEl = video;
      }
      if (!this.stream && 'captureStream' in this.canvasEl) {
        this.stream = this.canvasEl.captureStream(5);
        this.videoEl.srcObject = this.stream;
      }
      await this.videoEl.play();
      if ('requestPictureInPicture' in this.videoEl) {
        await this.videoEl.requestPictureInPicture();
        this.activeKind = 'video';
        this.startVideoLoop();
        this.emit();
        return true;
      }
    } catch {
      this.activeKind = 'none';
      this.emit();
    }
    this.releaseVideo();
    return false;
  }

  async close() {
    this.stopDocPipLoop();
    this.stopVideoLoop();
    const win = this.docPipWin;
    this.docPipWin = null;
    win?.close();
    if (this.videoEl && document.pictureInPictureElement === this.videoEl) {
      try {
        await document.exitPictureInPicture();
      } catch {
        // ignore
      }
    }
    this.releaseVideo();
    this.activeKind = 'none';
    this.emit();
  }

  private releaseVideo() {
    this.stopVideoLoop();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl.remove();
      this.videoEl = null;
    }
  }

  private startDocPipLoop(win: Window) {
    this.stopDocPipLoop();
    this.docPipLastDraw = 0;
    const step = (now: number) => {
      if (!this.docPipWin || this.activeKind !== 'doc') return;
      if (now - this.docPipLastDraw >= 140) {
        this.docPipLastDraw = now;
        if (!win.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          this.animTick += 1;
          this.drawDocPipBackdrop();
        }
      }
      this.docPipRaf = win.requestAnimationFrame(step);
    };
    this.docPipRaf = win.requestAnimationFrame(step);
  }

  private stopDocPipLoop() {
    if (this.docPipRaf !== null && this.docPipWin) {
      try {
        this.docPipWin.cancelAnimationFrame(this.docPipRaf);
      } catch {
        // ignore
      }
    }
    this.docPipRaf = null;
  }

  private startVideoLoop() {
    this.stopVideoLoop();
    this.videoTimerId = window.setInterval(() => {
      if (this.activeKind !== 'video') {
        this.stopVideoLoop();
        return;
      }
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.animTick += 1;
        this.renderCanvasHud();
      }
    }, 220);
  }

  private stopVideoLoop() {
    if (this.videoTimerId !== null) {
      window.clearInterval(this.videoTimerId);
      this.videoTimerId = null;
    }
  }

  private setupDocPipDom(win: Window) {
    const doc = win.document;
    doc.title = 'StudyPulse · Floating timer';
    doc.documentElement.lang = document.documentElement.lang || 'en';
    const styles = doc.createElement('style');
    styles.textContent = pipWindowStyles;
    doc.head.append(styles);
    doc.body.innerHTML = `
      <main class="pip">
        <header class="pip-header">
          <span id="sp-mode" class="pip-mode"></span>
          <span id="sp-status" class="pip-status"></span>
        </header>
        <div class="pip-main">
          <div class="pip-reading">
            <div id="sp-subject" class="pip-subject"></div>
            <div id="sp-clock" class="pip-clock" role="timer"></div>
            <div id="sp-task" class="pip-task" hidden></div>
          </div>
          <div class="pip-scene">
            <canvas id="sp-bg" aria-hidden="true"></canvas>
          </div>
        </div>
        <div class="pip-footer">
          <div class="pip-meta">
            <span id="sp-purity" class="pip-purity"></span>
            <span id="sp-room" class="pip-room" hidden></span>
            <span id="sp-toast" class="pip-toast" role="status" hidden></span>
          </div>
          <progress id="sp-progress" class="pip-progress" max="1" value="0" aria-label="Timer progress"></progress>
          <div class="pip-controls" role="group" aria-label="Timer controls">
          <button type="button" id="sp-toggle" class="pip-primary">Start</button>
          <button type="button" id="sp-boost" aria-label="Add 5 minutes">+5m</button>
          <button type="button" id="sp-task-done" aria-label="Complete current study task" hidden>Done</button>
          <button type="button" id="sp-finish" title="Review and save in StudyPulse">Finish</button>
          </div>
        </div>
      </main>
    `;
    doc.getElementById('sp-toggle')?.addEventListener('click', () => this.actions.onToggleRun());
    doc.getElementById('sp-boost')?.addEventListener('click', () => this.actions.onBoost5m());
    doc.getElementById('sp-finish')?.addEventListener('click', () => {
      this.actions.onFinish();
      window.focus();
    });
    const taskButton = doc.querySelector<HTMLButtonElement>('#sp-task-done');
    taskButton?.addEventListener('click', async () => {
      taskButton.disabled = true;
      try {
        await this.actions.onCompleteTask?.();
      } catch {
        const toast = doc.getElementById('sp-toast');
        if (toast) {
          toast.hidden = false;
          toast.textContent = 'Could not complete task';
        }
      } finally {
        taskButton.disabled = false;
      }
    });
  }

  private applyDocPipTheme(doc: Document, meta: UiThemeMeta, focus: PipFocusStateInfo) {
    const root = doc.documentElement.style;
    const palette = pipPalette(meta);
    root.colorScheme = meta.light ? 'light' : 'dark';
    root.setProperty('--pip-bg', meta.preview.bg);
    root.setProperty('--pip-surface', `color-mix(in srgb, ${meta.preview.bg} 93%, ${meta.preview.text})`);
    root.setProperty('--pip-hover', `color-mix(in srgb, ${meta.preview.bg} 85%, ${meta.preview.text})`);
    root.setProperty('--pip-border', palette.border);
    root.setProperty('--pip-control-border', hexToRgba(meta.preview.text, meta.light ? 0.58 : 0.48));
    root.setProperty('--pip-accent', palette.accent);
    root.setProperty('--pip-on-accent', palette.onAccent);
    root.setProperty('--pip-ink', meta.preview.text);
    root.setProperty('--pip-muted', palette.muted);
    root.setProperty('--pip-track', palette.track);
    root.setProperty('--pip-status-color', focus.glowColor);
  }

  private drawDocPipBackdrop() {
    const win = this.docPipWin;
    if (!win) return;
    const canvas = win.document.getElementById('sp-bg') as HTMLCanvasElement | null;
    if (!canvas) return;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, win.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const meta = getThemeMeta(this.latestState.themeId);
    const focus = getPipFocusState(this.latestState, meta);
    renderPipCharacterBackdrop(ctx, w, h, this.latestState, this.animTick, meta, focus);
    ctx.restore();
  }

  private renderDocPip(redrawBackdrop = false) {
    const doc = this.docPipWin?.document;
    if (!doc) return;
    const s = this.latestState;
    const meta = getThemeMeta(s.themeId);
    const focus = getPipFocusState(s, meta);
    this.applyDocPipTheme(doc, meta, focus);

    const setText = (id: string, text: string, optional = false) => {
      const element = doc.getElementById(id);
      if (!element) return;
      if (element.textContent !== text) element.textContent = text;
      if (optional) {
        element.hidden = !text;
        element.title = text;
      }
    };

    setText('sp-mode', s.modeLabel);
    setText('sp-status', pipStatus(s, focus));
    setText('sp-subject', pipSubject(s));
    setText('sp-clock', s.clockText);
    setText('sp-task', s.taskTitle, true);
    setText('sp-purity', `${s.purityPct}% purity`);
    setText('sp-room', !s.toastText && s.roomPeersCount ? `${s.roomPeersCount} studying in room` : '', true);
    setText('sp-toast', s.toastText || '', true);
    doc.getElementById('sp-subject')?.setAttribute('title', pipSubject(s));
    const art = doc.querySelector<HTMLElement>('.pip-scene');
    if (art) art.title = `Hero Lv. ${s.heroLevel} · ${focus.label}`;
    const clock = doc.getElementById('sp-clock');
    if (clock) clock.dataset.long = String(s.clockText.length > 5);

    const progress = doc.querySelector<HTMLProgressElement>('#sp-progress');
    if (progress) progress.value = Math.min(1, Math.max(0, s.progress));

    setText('sp-toggle', s.isRunning ? 'Pause' : s.elapsedSec > 0 ? 'Resume' : 'Start');
    const finish = doc.querySelector<HTMLButtonElement>('#sp-finish');
    if (finish) finish.disabled = s.elapsedSec < 5;
    const taskDone = doc.querySelector<HTMLButtonElement>('#sp-task-done');
    if (taskDone) taskDone.hidden = !s.activeTaskId || !this.actions.onCompleteTask;

    if (redrawBackdrop) this.drawDocPipBackdrop();
  }

  private renderCanvasHud() {
    const canvas = this.canvasEl;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderCanvasHudToContext(ctx, canvas.width, canvas.height, this.latestState, this.animTick);
  }

  private updateMediaSessionMetadata() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const s = this.latestState;
      const focus = getPipFocusState(s);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${s.clockText} • ${s.subjectName}`,
        artist: s.taskTitle || `${focus.label} (${s.modeLabel})`,
        album: `Purity ${s.purityPct}% · Lv.${Math.max(1, s.heroLevel)}`,
      });
      navigator.mediaSession.playbackState = s.isRunning ? 'playing' : 'paused';
    } catch {
      // ignore unsupported MediaMetadata environments
    }
  }

  private bindMediaSessionHandlers() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        if (!this.latestState.isRunning) this.actions.onToggleRun();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (this.latestState.isRunning) this.actions.onToggleRun();
      });
      navigator.mediaSession.setActionHandler('seekforward', () => {
        this.actions.onBoost5m();
      });
    } catch {
      // ignore unsupported actions
    }
  }
}

export const pipEngine = new FloatingPipEngine();
if (typeof window !== 'undefined') {
  (window as unknown as { __spPipEngine?: FloatingPipEngine }).__spPipEngine = pipEngine;
}
