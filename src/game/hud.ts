import type { QualityLevel } from './environment';
import { speedToKmh, type BikeState } from './physics';
import {
  BUILDINGS,
  CANAL,
  FIELDS,
  LANDMARKS,
  POND,
  ROADS,
  TEMPLE_HILL,
  WORLD_SIZE,
  canalCenterZ,
} from './worldData';

export interface HudCallbacks {
  onPlay: () => void;
  onResume: () => void;
  onRestart: () => void;
  onQualityChange: (q: QualityLevel) => void;
  onToggleMute: () => void;
  onToggleMap: () => void;
  onToggleHelp: () => void;
  onTogglePause: () => void;
}

export class GameHUD {
  private readonly cb: HudCallbacks;

  private loadingEl!: HTMLElement;
  private loadingFillEl!: HTMLElement;
  private loadingLabelEl!: HTMLElement;

  private titleEl!: HTMLElement;
  private hudEl!: HTMLElement;
  private pauseEl!: HTMLElement;
  private mapModalEl!: HTMLElement;
  private helpModalEl!: HTMLElement;

  private discoveryEl!: HTMLElement;
  private zoneEl!: HTMLElement;
  private camBadgeEl!: HTMLElement;
  private promptEl!: HTMLElement;
  private promptTextEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private mouseHintEl!: HTMLElement;
  private muteBtnEl!: HTMLButtonElement;
  private pauseStatsEl!: HTMLElement;
  private pauseMuteBtnEl!: HTMLButtonElement;

  private speedCanvas!: HTMLCanvasElement;
  private speedCtx!: CanvasRenderingContext2D;
  private minimapCanvas!: HTMLCanvasElement;
  private minimapCtx!: CanvasRenderingContext2D;
  private fullMapCanvas!: HTMLCanvasElement;
  private fullMapCtx!: CanvasRenderingContext2D;
  private fullMapListEl!: HTMLElement;

  private toastTimer = 0;
  private mapOpen = false;
  private helpOpen = false;
  private lastSpeedDrawn = -99;
  private lastMinimapTick = 0;

  constructor(callbacks: HudCallbacks) {
    this.cb = callbacks;
    this.bindElements();
    this.bindListeners();
  }

  private bindElements(): void {
    this.loadingEl = document.getElementById('loading-screen')!;
    this.loadingFillEl = document.getElementById('loading-fill')!;
    this.loadingLabelEl = document.getElementById('loading-label')!;

    this.titleEl = document.getElementById('title-screen')!;
    this.hudEl = document.getElementById('game-hud')!;
    this.pauseEl = document.getElementById('pause-modal')!;
    this.mapModalEl = document.getElementById('map-modal')!;
    this.helpModalEl = document.getElementById('help-modal')!;

    this.discoveryEl = document.getElementById('hud-discovery')!;
    this.zoneEl = document.getElementById('hud-zone')!;
    this.camBadgeEl = document.getElementById('hud-camera')!;
    this.promptEl = document.getElementById('interact-prompt')!;
    this.promptTextEl = document.getElementById('interact-prompt-text')!;
    this.toastEl = document.getElementById('hud-toast')!;
    this.mouseHintEl = document.getElementById('mouse-hint')!;
    this.muteBtnEl = document.getElementById('btn-mute') as HTMLButtonElement;
    this.pauseStatsEl = document.getElementById('pause-stats')!;
    this.pauseMuteBtnEl = document.getElementById('btn-pause-mute') as HTMLButtonElement;

    this.speedCanvas = document.getElementById('speedometer-canvas') as HTMLCanvasElement;
    this.speedCtx = this.speedCanvas.getContext('2d')!;
    this.minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;
    this.fullMapCanvas = document.getElementById('fullmap-canvas') as HTMLCanvasElement;
    this.fullMapCtx = this.fullMapCanvas.getContext('2d')!;
    this.fullMapListEl = document.getElementById('fullmap-landmarks')!;
  }

  private bindListeners(): void {
    const playBtn = document.getElementById('btn-play') as HTMLButtonElement;
    playBtn.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onPlay();
    });

    const resumeBtn = document.getElementById('btn-resume') as HTMLButtonElement;
    resumeBtn.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onResume();
    });

    const restartBtn = document.getElementById('btn-restart') as HTMLButtonElement;
    restartBtn.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onRestart();
    });

    const pauseHelpBtn = document.getElementById('btn-pause-help') as HTMLButtonElement;
    pauseHelpBtn.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onToggleHelp();
    });

    this.pauseMuteBtnEl.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onToggleMute();
    });

    this.muteBtnEl.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onToggleMute();
    });

    document.getElementById('btn-map')!.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onToggleMap();
    });

    document.getElementById('btn-help')!.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onToggleHelp();
    });

    document.getElementById('btn-pause')!.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onTogglePause();
    });

    document.getElementById('btn-close-map')!.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onToggleMap();
    });

    document.getElementById('btn-close-help')!.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.cb.onToggleHelp();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const el = e.currentTarget as HTMLButtonElement;
        el.blur();
        const q = el.dataset.quality as QualityLevel;
        this.cb.onQualityChange(q);
      });
    });
  }

  setLoadingProgress(pct: number, label: string): void {
    this.loadingFillEl.style.width = `${Math.round(pct)}%`;
    this.loadingLabelEl.textContent = label;
  }

  hideLoading(): void {
    this.loadingEl.classList.add('hidden');
  }

  setGameState(state: 'title' | 'playing' | 'paused'): void {
    document.body.dataset.state = state;
    this.titleEl.classList.toggle('hidden', state !== 'title');
    this.hudEl.classList.toggle('hidden', state === 'title');
    this.pauseEl.classList.toggle('hidden', state !== 'paused');
    if (state !== 'playing') {
      this.setMapOpen(false);
    }
  }

  setQualityUI(q: QualityLevel): void {
    document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach((btn) => {
      const active = btn.dataset.quality === q;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  setMuteUI(muted: boolean): void {
    this.muteBtnEl.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
    this.muteBtnEl.dataset.muted = muted ? 'true' : 'false';
    this.pauseMuteBtnEl.textContent = muted ? 'Sound: Off' : 'Sound: On';
  }

  setPointerLocked(locked: boolean): void {
    this.mouseHintEl.textContent = locked
      ? 'Mouse locked · Esc to release & pause'
      : 'Click road to look with mouse · Drag to orbit · Esc to pause';
  }

  setCameraPreset(name: string): void {
    this.camBadgeEl.textContent = `Cam: ${name} [C]`;
  }

  setMapOpen(open: boolean, bike?: BikeState, discovered?: Set<string>): void {
    this.mapOpen = open;
    this.mapModalEl.classList.toggle('hidden', !open);
    if (open) {
      this.helpOpen = false;
      this.helpModalEl.classList.add('hidden');
      if (bike && discovered) {
        this.drawMap(this.fullMapCtx, this.fullMapCanvas.width, this.fullMapCanvas.height, bike, discovered, true);
        this.renderLandmarkChecklist(discovered);
      }
    }
  }

  isMapOpen(): boolean {
    return this.mapOpen;
  }

  setHelpOpen(open: boolean): void {
    this.helpOpen = open;
    this.helpModalEl.classList.toggle('hidden', !open);
    if (open) {
      this.mapOpen = false;
      this.mapModalEl.classList.add('hidden');
    }
  }

  isHelpOpen(): boolean {
    return this.helpOpen;
  }

  showToast(message: string, duration = 3.8): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    this.toastTimer = duration;
  }

  setInteractPrompt(label: string | null): void {
    if (!label) {
      this.promptEl.classList.add('hidden');
    } else {
      this.promptTextEl.textContent = `Press E — ${label}`;
      this.promptEl.classList.remove('hidden');
    }
  }

  updatePauseStats(discoveredCount: number, totalLandmarks: number, distanceKm: number): void {
    this.pauseStatsEl.textContent = `Landmarks: ${discoveredCount}/${totalLandmarks}  ·  Distance Ridden: ${distanceKm.toFixed(2)} km`;
  }

  updateDiscoveryCount(discovered: Set<string>, zoneName: string): void {
    this.discoveryEl.textContent = `Explore Sundarpur · ${discovered.size}/${LANDMARKS.length} Discovered`;
    this.zoneEl.textContent = zoneName;
  }

  private renderLandmarkChecklist(discovered: Set<string>): void {
    this.fullMapListEl.innerHTML = LANDMARKS.map((lm) => {
      const done = discovered.has(lm.id);
      return `<div class="lm-row ${done ? 'done' : ''}">
        <span class="lm-mark">${done ? '✓' : '○'}</span>
        <span class="lm-name">${lm.name}</span>
        <span class="lm-sub">${lm.subtitle}</span>
      </div>`;
    }).join('');
  }

  tick(dt: number, elapsed: number, bike: BikeState, discovered: Set<string>): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastEl.classList.add('hidden');
      }
    }

    const kmh = speedToKmh(bike.speed);
    if (Math.abs(kmh - this.lastSpeedDrawn) > 0.15 || bike.isBraking) {
      this.drawSpeedometer(kmh, bike);
      this.lastSpeedDrawn = kmh;
    }

    if (elapsed - this.lastMinimapTick > 0.08) {
      this.lastMinimapTick = elapsed;
      this.drawMap(this.minimapCtx, this.minimapCanvas.width, this.minimapCanvas.height, bike, discovered, false);
      if (this.mapOpen) {
        this.drawMap(this.fullMapCtx, this.fullMapCanvas.width, this.fullMapCanvas.height, bike, discovered, true);
      }
    }
  }

  private drawSpeedometer(kmh: number, bike: BikeState): void {
    const ctx = this.speedCtx;
    const w = this.speedCanvas.width;
    const h = this.speedCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.54;
    const r = w * 0.41;

    ctx.clearRect(0, 0, w, h);

    // Warm dark earthen dial disc
    ctx.beginPath();
    ctx.arc(cx, cy, r + 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20, 24, 19, 0.86)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(232, 193, 108, 0.55)';
    ctx.stroke();

    const startAng = Math.PI * 0.82;
    const endAng = Math.PI * 2.18;
    const maxKmh = 40;
    const ratio = Math.min(1, kmh / maxKmh);
    const valAng = startAng + (endAng - startAng) * ratio;

    // Track arc
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, startAng, endAng);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.14)';
    ctx.stroke();

    // Active speed progress arc
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, startAng, valAng);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = bike.isBraking ? '#e05a3a' : kmh > 28 ? '#f4b93e' : '#76c46a';
    ctx.stroke();

    // Tick marks (0, 10, 20, 30, 40 km/h)
    ctx.fillStyle = 'rgba(246, 236, 209, 0.78)';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let v = 0; v <= maxKmh; v += 10) {
      const a = startAng + (endAng - startAng) * (v / maxKmh);
      const tx = cx + Math.cos(a) * (r - 20);
      const ty = cy + Math.sin(a) * (r - 20);
      ctx.fillText(String(v), tx, ty);
    }

    // Needle
    const nx = cx + Math.cos(valAng) * (r - 15);
    const ny = cy + Math.sin(valAng) * (r - 15);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(nx, ny);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#f8d26b';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#f8d26b';
    ctx.fill();

    // Crisp numeric readout cleanly separated below pivot
    ctx.fillStyle = '#fdf6e4';
    ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(String(Math.round(kmh)), cx, cy + 25);

    ctx.fillStyle = 'rgba(240, 224, 184, 0.8)';
    ctx.font = '600 9px system-ui, sans-serif';
    const sub = bike.isBraking ? 'BRAKE' : bike.isReversing ? 'REV · KM/H' : 'KM/H · CYCLE';
    ctx.fillText(sub, cx, cy + 43);
  }

  private drawMap(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    bike: BikeState,
    discovered: Set<string>,
    isFull: boolean
  ): void {
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.min(w, h) * 0.48;

    ctx.save();
    if (!isFull) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();
    }

    // Countryside terrain background
    ctx.fillStyle = '#385432';
    ctx.fillRect(0, 0, w, h);

    // World-to-map transform (North is UP: -Z -> -Y; +X -> +X)
    const scale = isFull ? (Math.min(w, h) - 36) / (WORLD_SIZE * 0.72) : radius / 150;
    const originX = isFull ? 0 : bike.x;
    const originZ = isFull ? -10 : bike.z;

    const toMap = (wx: number, wz: number): [number, number] => [
      cx + (wx - originX) * scale,
      cy + (wz - originZ) * scale,
    ];

    // 1. Crop fields (mustard yellow, wheat gold, lush green)
    for (const f of FIELDS) {
      const [mx, my] = toMap(f.x, f.z);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(-f.rotY);
      ctx.fillStyle =
        f.crop === 'mustard'
          ? 'rgba(236, 198, 52, 0.78)'
          : f.crop === 'wheat'
            ? 'rgba(196, 174, 82, 0.72)'
            : 'rgba(84, 152, 68, 0.72)';
      ctx.fillRect((-f.w * scale) * 0.5, (-f.d * scale) * 0.5, f.w * scale, f.d * scale);
      ctx.restore();
    }

    // 2. Irrigation canal
    ctx.beginPath();
    for (let x = -300; x <= 300; x += 20) {
      const [mx, my] = toMap(x, canalCenterZ(x));
      if (x === -300) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.strokeStyle = '#3b98b2';
    ctx.lineWidth = Math.max(3, CANAL.width * scale);
    ctx.stroke();

    // 3. Village Pond (Kamal Talab)
    const [px, py] = toMap(POND.x, POND.z);
    ctx.beginPath();
    ctx.ellipse(px, py, POND.rx * scale, POND.rz * scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#359bb5';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#8ec7d4';
    ctx.stroke();

    // 4. Actual Dirt Roads
    for (const r of ROADS) {
      ctx.beginPath();
      r.points.forEach((pt, idx) => {
        const [mx, my] = toMap(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.strokeStyle = r.isMain ? '#d7b57c' : '#b89867';
      ctx.lineWidth = Math.max(2, r.width * scale * 0.95);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // 5. Village Buildings
    ctx.fillStyle = '#b95a38';
    for (const b of BUILDINGS) {
      const [bx, by] = toMap(b.x, b.z);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(-b.rotY);
      const bw = Math.max(3, b.w * scale);
      const bd = Math.max(3, b.d * scale);
      ctx.fillRect(-bw * 0.5, -bd * 0.5, bw, bd);
      ctx.restore();
    }

    // 6. Hilltop Temple-Fort footprint
    const [tx, ty] = toMap(TEMPLE_HILL.x, TEMPLE_HILL.z);
    ctx.fillStyle = '#e89b44';
    ctx.beginPath();
    ctx.arc(tx, ty, Math.max(5, 11 * scale), 0, Math.PI * 2);
    ctx.fill();

    // 7. Landmark discovery markers
    for (const lm of LANDMARKS) {
      const [lx, ly] = toMap(lm.x, lm.z);
      const isDisc = discovered.has(lm.id);
      ctx.beginPath();
      ctx.arc(lx, ly, isFull ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fillStyle = isDisc ? '#6ee07e' : '#f4c542';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#182018';
      ctx.stroke();

      if (isFull) {
        ctx.fillStyle = '#fff8e7';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lm.name, lx, ly - 9);
      }
    }

    // 8. Player Directional Arrow
    const [plx, ply] = toMap(bike.x, bike.z);
    ctx.save();
    ctx.translate(plx, ply);
    // heading = 0 faces -Z (map UP = -Y); +heading turns left (CCW) => canvas rotate(-heading)
    ctx.rotate(-bike.heading);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fillStyle = '#fff5d6';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#181c16';
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Circular bezel & North indicator on compact minimap
    if (!isFull) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(232, 193, 108, 0.72)';
      ctx.stroke();

      // North badge at top rim
      ctx.fillStyle = 'rgba(20, 24, 19, 0.92)';
      ctx.beginPath();
      ctx.arc(cx, cy - radius + 1, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 193, 108, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#f6d475';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', cx, cy - radius + 1.5);
    }
  }
}
