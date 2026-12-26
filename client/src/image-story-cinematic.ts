import type { StorySoundtrack } from './audio-manager';

export type Framing = readonly [x: number, y: number, scale: number];
export type DetailKind = 'light' | 'liquid' | 'heat' | 'smoke' | 'bubbles' | 'sparks' | 'debris' | 'cracks' | 'alarm' | 'radar';
export type ShotDetail = readonly [kind: DetailKind, x: number, y: number, radius: number, delay?: number];
type ShotTrail = Readonly<{
  kind: 'liquid' | 'energy';
  points: readonly (readonly [x: number, y: number])[];
  delay?: number;
}>;
export type ShotDirection = Readonly<{
  from: Framing;
  to: Framing;
  cameraBeats?: readonly (readonly [progress: number, framing: Framing])[];
  blackHoldSeconds?: number;
  details?: readonly ShotDetail[];
  trails?: readonly ShotTrail[];
  subtitle?: readonly [start: number, end: number];
  cut?: 'hard' | 'dissolve';
  fadeToBlack?: boolean;
  fit?: 'contain';
}>;

/** A small overlay moves in image coordinates with the crop. The still itself stays intact. */
export class ShotEffects {
  readonly canvas = document.createElement('canvas');
  private readonly ctx?: CanvasRenderingContext2D;
  private readonly glows = new Map<string, HTMLCanvasElement>();
  private lastFrame = -1;

  constructor() {
    this.canvas.className = 'image-story-effects';
    this.canvas.width = 480;
    this.canvas.height = 270;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d') ?? undefined;
  }

  reset(): void { this.lastFrame = -1; }

  draw(details: readonly ShotDetail[], seconds: number, trails: readonly ShotTrail[] = []): void {
    const frame = Math.floor(seconds * 24);
    const ctx = this.ctx;
    if (!ctx || frame === this.lastFrame) return;
    this.lastFrame = frame;
    const { width, height } = this.canvas;
    ctx.clearRect(0, 0, width, height);
    for (const [kind, x, y, radius, delay = 0] of details) {
      const t = seconds - delay;
      if (t < 0) continue;
      const cx = x * width, cy = y * height, r = radius * width;
      switch (kind) {
        case 'light': case 'heat': {
          const swell = .48 + .25 * Math.sin(t * (kind === 'heat' ? 7 : 3.1));
          this.glow(cx, cy, r, r * .47, kind === 'heat' ? '#ff3819' : '#42beff', swell);
          break;
        }
        case 'alarm': {
          const angle = t * Math.PI * 1.7;
          const pulse = .5 + .5 * Math.cos(angle);
          const warmup = Math.min(t * 5, 1);
          this.glow(cx, cy, r * 1.7, r * .75, '#ff2614', (.10 + .24 * pulse) * warmup);
          const reflection = cx + Math.sin(angle) * r * .69;
          this.glow(reflection, cy, r * (.19 + .28 * pulse), r * .49, '#ffe2a0', .48 * pulse * warmup);
          break;
        }
        case 'radar': {
          const angle = t * Math.PI * .95;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.transform(1, 0, -.33, .75, 0, 0);
          ctx.fillStyle = '#ff6657';
          for (let trail = 0; trail < 5; trail++) {
            ctx.globalAlpha = (5 - trail) * .055;
            const edge = angle - trail * .16;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, r, edge - .16, edge);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
          break;
        }
        case 'liquid': {
          // Small highlights rise within the glass and fade before reaching the rim.
          for (let n = 0; n < 7; n++) {
            const age = (t * (.38 + n % 3 * .09) + n * .23) % 1;
            const px = cx + r * ((n * .618 % 1 - .5) * 1.25 + .1 * Math.sin(age * 7 + n));
            const py = cy + r * (.65 - 1.3 * age);
            const size = Math.max(.75, r * (.075 + n % 3 * .027));
            this.glow(px, py, size, size, '#ffebff', Math.sin(age * Math.PI) * .62);
          }
          this.glow(cx, cy + r * .45, r * .9, r * .4, '#ffc3ff', .12 + .07 * Math.sin(t * 4));
          break;
        }
        case 'smoke': case 'bubbles': {
          for (let n = 0; n < 9; n++) {
            const age = (t * (kind === 'smoke' ? .46 : .77) + n * .193) % 1;
            const plumeX = cx + Math.sin(age * 5 + n * 2.3) * r * (.15 + age * .57);
            const plumeY = cy - r * age * 1.17;
            const size = kind === 'smoke' ? r * (.19 + age * .52) : r * (.048 + n % 4 * .021);
            this.glow(plumeX, plumeY, size, size * .72, kind === 'smoke' ? '#a9aabb' : '#ffc47e',
              Math.sin(age * Math.PI) * (kind === 'smoke' ? .15 : .52));
          }
          break;
        }
        case 'cracks': {
          ctx.strokeStyle = '#ff6741';
          ctx.globalAlpha = Math.min(.48, t * .64);
          ctx.lineWidth = .82;
          ctx.beginPath();
          for (let n = 0; n < 6; n++) {
            const direction = n * 1.37 + .29;
            ctx.moveTo(cx, cy);
            for (let j = 1; j <= 4; j++) {
              const length = r * j * .25 * Math.min(t, 1);
              const angle = direction + .21 * Math.sin(j * 3 + n);
              ctx.lineTo(cx + length * Math.cos(angle), cy + length * Math.sin(angle) * .4);
            }
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
        default:
          for (let n = 0; n < 14; n++) {
            const age = (t * .79 + n * .149) % 1;
            const angle = n * 2.399;
            const px = cx + Math.cos(angle) * r * age;
            const py = cy + Math.sin(angle) * r * age * .48 + age * age * r * .67;
            const size = (n % 3 + 1) * (kind === 'debris' ? 1.45 : .84);
            this.glow(px, py, size * 2.3, size, kind === 'debris' ? '#d2ac95' : '#ffbb59',
              Math.sin(Math.PI * age) * .78);
          }
      }
    }
    for (const {kind, points, delay = 0} of trails) {
      const t = seconds - delay;
      if (t < 0 || points.length < 2) continue;
      const liquid = kind === 'liquid';
      const segments = points.length - 1;
      // Let highlights travel along the illustrated stream or fissure.
      for (let n = 0; n < (liquid ? 4 : 2); n++) {
        const phase = (t * (liquid ? 1.8 : .66) + n * .24) % 1;
        const segment = Math.floor(phase * segments);
        const mix = phase * segments - segment;
        const [x0, y0] = points[segment]!;
        const [x1, y1] = points[segment + 1]!;
        const x = (x0 + (x1 - x0) * mix) * width;
        const y = (y0 + (y1 - y0) * mix) * height;
        const opacity = Math.sin(Math.PI * phase) * Math.min(1, t * 5);
        this.glow(x, y, liquid ? 3.2 : 7, liquid ? 2 : 4, liquid ? '#ffd489' : '#ff3819', opacity * .76);
        this.glow(x, y, liquid ? 1.6 : 2.8, 1.4, '#fff2cf', opacity * .57);
      }
    }
  }

  private glow(x: number, y: number, rx: number, ry: number, color: string, opacity: number): void {
    const ctx = this.ctx!;
    let sprite = this.glows.get(color);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = 32;
      const texture = sprite.getContext('2d')!;
      const gradient = texture.createRadialGradient(16, 16, 0, 16, 16, 16);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, color + '00');
      texture.fillStyle = gradient;
      texture.fillRect(0, 0, 32, 32);
      this.glows.set(color, sprite);
    }
    ctx.globalAlpha = opacity;
    ctx.drawImage(sprite, x - rx, y - ry, rx * 2, ry * 2);
    ctx.globalAlpha = 1;
  }
}

export function shotTransform(direction: ShotDirection, progress: number): string {
  let from = direction.from;
  let to = direction.to;
  let start = 0;
  let end = 1;
  if (direction.cameraBeats) {
    for (const [beat, framing] of direction.cameraBeats) {
      if (progress < beat) {
        end = beat;
        to = framing;
        break;
      }
      start = beat;
      from = framing;
    }
  }
  progress = (progress - start) / (end - start);
  const p = progress * progress * (3 - 2 * progress);
  const scale = from[2] + (to[2] - from[2]) * p;
  const x = from[0] + (to[0] - from[0]) * p;
  const y = from[1] + (to[1] - from[1]) * p;
  const limit = (scale - 1) * 50;
  return `translate(${Math.max(-limit, Math.min(limit, (50 - x) * scale))}%, ${Math.max(-limit, Math.min(limit, (50 - y) * scale))}%) scale(${scale})`;
}

/** Web Audio is the clock in audible playback. Captions-only playback shares the same elapsed interface. */
export class ImageStoryPlayback {
  private elapsed = 0;
  private sampledAt?: number;
  private playing = false;
  private paused = false;
  private frozenSince?: number;
  private readonly events = new AbortController();

  constructor(private readonly soundtrack?: StorySoundtrack, private readonly suspended = () => false) {
    document.addEventListener('visibilitychange', this.visibilityChanged, { signal: this.events.signal });
  }

  advance(now: number): number {
    if (this.paused || document.hidden || this.suspended()) {
      this.sampledAt = undefined;
      return this.elapsed;
    }
    const delta = this.sampledAt === undefined ? 0 : Math.max(0, now - this.sampledAt);
    this.sampledAt = now;
    if (this.playing) {
      const position = this.soundtrack?.position();
      if (position !== undefined) {
        if (position > this.elapsed) this.frozenSince = undefined;
        else this.frozenSince ??= now;
        if (this.frozenSince === undefined || now - this.frozenSince < 2000) return this.elapsed = position;
      }
      this.frozenSince = undefined;
      this.soundtrack?.stop();
      this.playing = false;
    }
    this.elapsed += delta;
    this.playing = this.soundtrack?.play(this.elapsed) ?? false;
    return this.elapsed;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.visibilityChanged();
  }

  dispose(): void {
    this.events.abort();
    this.soundtrack?.dispose();
  }

  private visibilityChanged = (): void => {
    if (this.paused || document.hidden) {
      this.elapsed = this.soundtrack?.position() ?? this.elapsed;
      this.soundtrack?.stop();
      this.playing = false;
    }
    this.sampledAt = undefined;
    this.frozenSince = undefined;
  };
}
