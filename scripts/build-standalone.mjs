import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const entryFile = path.resolve(rootDir, 'src/game/entry.ts');
const outHtml = path.resolve(rootDir, 'index.html');

const result = await esbuild.build({
  entryPoints: [entryFile],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  write: false,
  legalComments: 'none',
});

const bundledJs = result.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sundarpur — Village Ride</title>
  <meta name="description" content="Open-world 3D Indian countryside bicycle exploration game built procedurally with Three.js in a single offline HTML file." />
  <meta property="og:title" content="Sundarpur — Village Ride" />
  <meta property="og:description" content="Open-world 3D Indian countryside bicycle exploration game built procedurally with Three.js in a single offline HTML file." />
  <meta property="og:type" content="website" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #87b9e0;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #fdf6e4;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }
    #viewport {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }
    .hidden { display: none !important; }

    /* Loading Screen */
    #loading-screen {
      position: fixed;
      inset: 0;
      z-index: 50;
      background: #172118;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
    }
    .loading-title {
      font-size: 28px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #f4d37e;
    }
    .loading-track {
      width: 280px;
      height: 6px;
      background: rgba(255, 245, 214, 0.14);
      border-radius: 3px;
      overflow: hidden;
    }
    #loading-fill {
      width: 12%;
      height: 100%;
      background: #e9a93b;
      transition: width 180ms ease;
    }
    #loading-label {
      font-size: 13px;
      color: rgba(246, 234, 206, 0.78);
    }

    /* Title Screen Overlay (Asymmetric left-third lockup over live 3D village vista) */
    #title-screen {
      position: fixed;
      inset: 0;
      z-index: 30;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 36px 44px 26px;
      background: linear-gradient(90deg, rgba(16, 24, 17, 0.76) 0%, rgba(16, 24, 17, 0.36) 44%, rgba(16, 24, 17, 0.04) 78%);
    }
    .title-lockup {
      max-width: 460px;
      margin-top: auto;
      margin-bottom: auto;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .title-svg {
      width: 100%;
      max-width: 410px;
      height: auto;
      display: block;
    }
    .title-actions {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }
    .btn-primary {
      appearance: none;
      border: 1px solid #f4cc6c;
      background: #d87a28;
      color: #fffaf0;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 0.05em;
      padding: 13px 34px;
      border-radius: 8px;
      cursor: pointer;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.32);
      transition: transform 140ms ease, background 140ms ease;
    }
    .btn-primary:hover { background: #e38632; transform: translateY(-1px); }
    .btn-primary:active { transform: translateY(0); }
    .btn-primary:focus-visible, .btn-secondary:focus-visible, .icon-btn:focus-visible, .q-btn:focus-visible {
      outline: 2px solid #f8d878;
      outline-offset: 2px;
    }

    .btn-secondary {
      appearance: none;
      border: 1px solid rgba(244, 214, 138, 0.42);
      background: rgba(20, 26, 20, 0.82);
      color: #f9eed4;
      font-size: 14px;
      font-weight: 600;
      padding: 11px 18px;
      border-radius: 8px;
      cursor: pointer;
      transition: background 140ms ease, border-color 140ms ease;
    }
    .btn-secondary:hover { background: rgba(34, 44, 33, 0.92); border-color: rgba(244, 214, 138, 0.78); }

    .quality-row {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13px;
      color: rgba(248, 236, 208, 0.84);
    }
    .quality-group {
      display: inline-flex;
      background: rgba(16, 21, 16, 0.78);
      border: 1px solid rgba(236, 204, 128, 0.32);
      border-radius: 7px;
      padding: 3px;
      gap: 3px;
    }
    .q-btn {
      appearance: none;
      border: none;
      background: transparent;
      color: rgba(245, 233, 204, 0.78);
      font-size: 12px;
      font-weight: 600;
      padding: 5px 11px;
      border-radius: 5px;
      cursor: pointer;
    }
    .q-btn.active {
      background: #d87a28;
      color: #fffaf0;
    }
    .title-hint {
      font-size: 13px;
      color: rgba(252, 244, 224, 0.88);
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.75);
      letter-spacing: 0.02em;
    }

    /* Active Gameplay HUD (pointer-events: none wrapper, >= 85% viewport unobstructed) */
    #game-hud {
      position: fixed;
      inset: 0;
      z-index: 20;
      pointer-events: none;
    }
    .hud-top-left {
      position: absolute;
      top: 18px;
      left: 20px;
      background: rgba(18, 23, 18, 0.82);
      border: 1px solid rgba(235, 198, 114, 0.38);
      border-radius: 8px;
      padding: 10px 15px;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
    }
    .hud-village {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #f6d578;
      line-height: 1.15;
    }
    #hud-zone {
      font-size: 12px;
      color: #eef4e8;
      margin-top: 2px;
    }
    #hud-discovery {
      font-size: 12px;
      color: rgba(242, 226, 186, 0.82);
      font-variant-numeric: tabular-nums;
      margin-top: 3px;
    }

    .hud-top-right {
      position: absolute;
      top: 18px;
      right: 20px;
      display: flex;
      align-items: center;
      gap: 8px;
      pointer-events: auto;
    }
    .hud-meta {
      background: rgba(18, 23, 18, 0.82);
      border: 1px solid rgba(235, 198, 114, 0.34);
      border-radius: 8px;
      padding: 7px 12px;
      font-size: 12px;
      color: #f4e8ca;
      display: flex;
      align-items: center;
      gap: 10px;
      pointer-events: none;
    }
    .hud-sep { color: rgba(244, 212, 140, 0.45); }
    .icon-btn {
      width: 36px;
      height: 36px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 8px;
      border: 1px solid rgba(235, 198, 114, 0.4);
      background: rgba(18, 23, 18, 0.84);
      color: #f9eed4;
      cursor: pointer;
      transition: background 140ms ease, border-color 140ms ease;
    }
    .icon-btn:hover { background: rgba(36, 46, 35, 0.94); border-color: #f4cc6c; }
    .icon-btn[data-muted="true"] { color: #e27d60; border-color: rgba(226, 125, 96, 0.6); }

    /* Top-Center Toast Notification */
    #hud-toast {
      position: absolute;
      top: 22px;
      left: 50%;
      transform: translateX(-50%);
      max-width: min(560px, 86vw);
      background: rgba(19, 25, 19, 0.9);
      border: 1px solid rgba(240, 200, 108, 0.65);
      border-radius: 8px;
      padding: 10px 18px;
      font-size: 14px;
      font-weight: 600;
      color: #fff6e0;
      text-align: center;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
    }

    /* Bottom-Left Speedometer */
    .hud-bottom-left {
      position: absolute;
      left: 20px;
      bottom: 18px;
    }
    #speedometer-canvas {
      display: block;
      width: 152px;
      height: 152px;
    }

    /* Bottom-Right Circular Minimap */
    .hud-bottom-right {
      position: absolute;
      right: 20px;
      bottom: 18px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    #minimap-canvas {
      display: block;
      width: 168px;
      height: 168px;
    }
    .minimap-caption {
      font-size: 11px;
      color: rgba(250, 240, 214, 0.85);
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
    }

    /* Bottom-Center Prompt & Subtle Mouse Hint */
    .hud-bottom-center {
      position: absolute;
      left: 50%;
      bottom: 18px;
      transform: translateX(-50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }
    #interact-prompt {
      background: rgba(20, 27, 20, 0.9);
      border: 1px solid #f2c45a;
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 14px;
      font-weight: 600;
      color: #fff7e2;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.32);
    }
    #mouse-hint {
      font-size: 12px;
      color: rgba(252, 244, 224, 0.88);
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
      white-space: nowrap;
    }

    /* Focused Modals (Pause, Expanded Map, Controls Help) */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 40;
      background: rgba(11, 16, 12, 0.74);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .modal-card {
      width: min(460px, 94vw);
      background: #182019;
      border: 1px solid rgba(238, 198, 112, 0.48);
      border-radius: 12px;
      padding: 26px 28px;
      box-shadow: 0 16px 42px rgba(0, 0, 0, 0.5);
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .modal-card.wide {
      width: min(760px, 95vw);
    }
    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid rgba(238, 198, 112, 0.2);
      padding-bottom: 12px;
    }
    .modal-title {
      font-size: 20px;
      font-weight: 700;
      letter-spacing: 0.06em;
      color: #f6d578;
    }
    .modal-stats {
      font-size: 13px;
      color: rgba(246, 234, 206, 0.85);
      font-variant-numeric: tabular-nums;
    }
    .modal-btn-col {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .modal-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    /* Expanded Map Layout */
    .map-layout {
      display: grid;
      grid-template-columns: 1fr 240px;
      gap: 18px;
      align-items: start;
    }
    @media (max-width: 720px) {
      .map-layout { grid-template-columns: 1fr; }
    }
    #fullmap-canvas {
      width: 100%;
      max-width: 440px;
      height: auto;
      border-radius: 8px;
      border: 2px solid rgba(232, 193, 108, 0.55);
      display: block;
    }
    .map-sidebar {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .map-legend {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 10px;
      font-size: 12px;
      color: #e9dfc4;
    }
    .leg-item { display: flex; align-items: center; gap: 6px; }
    .leg-swatch { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
    .lm-list { display: flex; flex-direction: column; gap: 8px; }
    .lm-row {
      display: grid;
      grid-template-columns: 18px 1fr;
      gap: 2px 6px;
      font-size: 12px;
      padding: 6px 8px;
      border-radius: 6px;
      background: rgba(255, 245, 220, 0.05);
    }
    .lm-row.done { background: rgba(110, 224, 126, 0.12); }
    .lm-mark { color: #f4c542; font-weight: 700; }
    .lm-row.done .lm-mark { color: #6ee07e; }
    .lm-name { font-weight: 600; color: #fff6e0; }
    .lm-sub { grid-column: 2; color: rgba(240, 228, 198, 0.7); font-size: 11px; }

    /* Controls Table */
    .controls-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px 18px;
      font-size: 13px;
    }
    @media (max-width: 600px) {
      .controls-grid { grid-template-columns: 1fr; }
    }
    .ctrl-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 6px 0;
      border-bottom: 1px solid rgba(255, 244, 214, 0.08);
    }
    .ctrl-key {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-weight: 700;
      color: #f6d578;
      white-space: nowrap;
    }
    .ctrl-act { color: #efe5cc; text-align: right; }
  </style>
</head>
<body data-state="title">
  <div id="viewport"></div>

  <!-- Staged Loading Screen -->
  <div id="loading-screen" role="status" aria-live="polite">
    <div class="loading-title">SUNDARPUR</div>
    <div class="loading-track"><div id="loading-fill"></div></div>
    <div id="loading-label">Preparing countryside...</div>
  </div>

  <!-- Title Screen Overlay -->
  <div id="title-screen" class="hidden">
    <div></div>
    <div class="title-lockup">
      <svg class="title-svg" viewBox="0 0 420 132" xmlns="http://www.w3.org/2000/svg" aria-label="Sundarpur — Village Ride">
        <defs>
          <linearGradient id="sunArc" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#f6c851" />
            <stop offset="100%" stop-color="#e37c2d" />
          </linearGradient>
        </defs>
        <path d="M 18 32 Q 70 6 122 32" fill="none" stroke="url(#sunArc)" stroke-width="3" stroke-linecap="round" />
        <circle cx="70" cy="24" r="6" fill="#f6c851" />
        <text x="16" y="84" fill="#fff8e6" font-size="52" font-weight="800" letter-spacing="5" font-family="system-ui, -apple-system, sans-serif">SUNDARPUR</text>
        <line x1="18" y1="98" x2="296" y2="98" stroke="#e9a93b" stroke-width="2" />
        <text x="18" y="120" fill="#f4d586" font-size="18" font-weight="600" letter-spacing="4" font-family="system-ui, -apple-system, sans-serif">VILLAGE RIDE · UTTAR PRADESH</text>
      </svg>

      <div class="title-actions">
        <button id="btn-play" class="btn-primary" data-start="true" type="button">Play Ride</button>
      </div>

      <div class="quality-row">
        <span>Graphics</span>
        <div class="quality-group" role="group" aria-label="Graphics quality">
          <button type="button" class="q-btn" data-quality="low">Low</button>
          <button type="button" class="q-btn active" data-quality="medium">Medium</button>
          <button type="button" class="q-btn" data-quality="high">High</button>
        </div>
      </div>
    </div>

    <div class="title-hint">WASD / Arrows Ride · Shift Sprint · Space Brake · Mouse Look · E Interact · B Bell · M Map · Esc Pause</div>
  </div>

  <!-- Active Gameplay HUD -->
  <div id="game-hud" class="hidden">
    <div class="hud-top-left">
      <div class="hud-village">SUNDARPUR</div>
      <div id="hud-zone">Village Entrance</div>
      <div id="hud-discovery">Explore Sundarpur · 0/5 Discovered</div>
    </div>

    <div class="hud-top-right">
      <div class="hud-meta">
        <span>Sunny Afternoon</span>
        <span class="hud-sep">·</span>
        <span id="hud-camera">Cam: Standard [C]</span>
      </div>
      <button id="btn-mute" class="icon-btn" type="button" tabindex="-1" aria-label="Mute audio" title="Mute / Unmute">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
      </button>
      <button id="btn-map" class="icon-btn" type="button" tabindex="-1" aria-label="Open village map" title="Map (M)">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>
      </button>
      <button id="btn-help" class="icon-btn" type="button" tabindex="-1" aria-label="Controls help" title="Controls (H)">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      </button>
      <button id="btn-pause" class="icon-btn" type="button" tabindex="-1" aria-label="Pause game" title="Pause (P / Esc)">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
      </button>
    </div>

    <div id="hud-toast" class="hidden" role="status" aria-live="polite"></div>

    <div class="hud-bottom-left">
      <canvas id="speedometer-canvas" width="152" height="152" aria-label="Bicycle speedometer"></canvas>
    </div>

    <div class="hud-bottom-center">
      <div id="interact-prompt" class="hidden"><span id="interact-prompt-text">Press E — Interact</span></div>
      <div id="mouse-hint">Click road to look with mouse · Drag to orbit · Esc to pause</div>
    </div>

    <div class="hud-bottom-right">
      <canvas id="minimap-canvas" width="168" height="168" aria-label="Village minimap"></canvas>
      <div class="minimap-caption">Map [M]</div>
    </div>
  </div>

  <!-- Pause Overlay -->
  <div id="pause-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-label="Game paused">
    <div class="modal-card">
      <div class="modal-header">
        <div class="modal-title">PAUSED</div>
      </div>
      <div id="pause-stats" class="modal-stats">Landmarks: 0/5 · Distance Ridden: 0.00 km</div>
      <div class="modal-btn-col">
        <button id="btn-resume" class="btn-primary" type="button">Resume Ride</button>
        <button id="btn-restart" class="btn-secondary" type="button">Restart Ride</button>
        <button id="btn-pause-help" class="btn-secondary" type="button">Controls Reference</button>
      </div>
      <div class="modal-row">
        <div class="quality-row">
          <span>Quality</span>
          <div class="quality-group" role="group" aria-label="Pause graphics quality">
            <button type="button" class="q-btn" data-quality="low">Low</button>
            <button type="button" class="q-btn active" data-quality="medium">Medium</button>
            <button type="button" class="q-btn" data-quality="high">High</button>
          </div>
        </div>
        <button id="btn-pause-mute" class="btn-secondary" type="button">Sound: On</button>
      </div>
    </div>
  </div>

  <!-- Expanded Map Modal -->
  <div id="map-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-label="Sundarpur village map">
    <div class="modal-card wide">
      <div class="modal-header">
        <div class="modal-title">SUNDARPUR VILLAGE MAP</div>
        <button id="btn-close-map" class="btn-secondary" type="button">Close [M]</button>
      </div>
      <div class="map-layout">
        <canvas id="fullmap-canvas" width="440" height="440"></canvas>
        <div class="map-sidebar">
          <div class="map-legend">
            <span class="leg-item"><span class="leg-swatch" style="background:#d7b57c"></span>Dirt Road</span>
            <span class="leg-item"><span class="leg-swatch" style="background:#359bb5"></span>Pond / Canal</span>
            <span class="leg-item"><span class="leg-swatch" style="background:#ecc634"></span>Mustard Field</span>
            <span class="leg-item"><span class="leg-swatch" style="background:#b95a38"></span>Village Homes</span>
            <span class="leg-item"><span class="leg-swatch" style="background:#f4c542"></span>Undiscovered</span>
            <span class="leg-item"><span class="leg-swatch" style="background:#6ee07e"></span>Discovered</span>
          </div>
          <div id="fullmap-landmarks" class="lm-list"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- Controls Help Modal -->
  <div id="help-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-label="Controls help">
    <div class="modal-card wide">
      <div class="modal-header">
        <div class="modal-title">CONTROLS</div>
        <button id="btn-close-help" class="btn-secondary" type="button">Close [H]</button>
      </div>
      <div class="controls-grid">
        <div class="ctrl-item"><span class="ctrl-key">W / ↑</span><span class="ctrl-act">Pedal forward</span></div>
        <div class="ctrl-item"><span class="ctrl-key">S / ↓</span><span class="ctrl-act">Brake · Reverse at stop</span></div>
        <div class="ctrl-item"><span class="ctrl-key">A / ←</span><span class="ctrl-act">Steer left</span></div>
        <div class="ctrl-item"><span class="ctrl-key">D / →</span><span class="ctrl-act">Steer right</span></div>
        <div class="ctrl-item"><span class="ctrl-key">Mouse</span><span class="ctrl-act">Rotate camera (click or drag)</span></div>
        <div class="ctrl-item"><span class="ctrl-key">Shift</span><span class="ctrl-act">Sprint pedaling boost</span></div>
        <div class="ctrl-item"><span class="ctrl-key">Space</span><span class="ctrl-act">Quick handbrake</span></div>
        <div class="ctrl-item"><span class="ctrl-key">E</span><span class="ctrl-act">Interact with animal or landmark</span></div>
        <div class="ctrl-item"><span class="ctrl-key">B</span><span class="ctrl-act">Ring bicycle bell</span></div>
        <div class="ctrl-item"><span class="ctrl-key">C</span><span class="ctrl-act">Cycle camera view</span></div>
        <div class="ctrl-item"><span class="ctrl-key">M</span><span class="ctrl-act">Expand / collapse map</span></div>
        <div class="ctrl-item"><span class="ctrl-key">H</span><span class="ctrl-act">Toggle controls help</span></div>
        <div class="ctrl-item"><span class="ctrl-key">P / Esc</span><span class="ctrl-act">Pause / release mouse</span></div>
        <div class="ctrl-item"><span class="ctrl-key">R</span><span class="ctrl-act">Reset bicycle safely to road</span></div>
      </div>
    </div>
  </div>

  <script>${bundledJs}</script>
</body>
</html>
`;

fs.writeFileSync(outHtml, html, 'utf8');
const bytes = fs.statSync(outHtml).size;
console.log(`Built standalone index.html: ${bytes} bytes (${(bytes / 1024).toFixed(1)} KB, ${(bytes / (1024 * 1024)).toFixed(3)} MB)`);
