import * as THREE from 'three';
import { createRng } from './rng';

export interface ProceduralTextures {
  dirtRoad: THREE.CanvasTexture;
  dirtBump: THREE.CanvasTexture;
  plasterWall: THREE.CanvasTexture;
  roofTiles: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  signWelcome: THREE.CanvasTexture;
  signTea: THREE.CanvasTexture;
  signKirana: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function createDirtRoadTextures(anisotropy: number): {
  color: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const rng = createRng(101);
  const [c, ctx] = makeCanvas(512, 512);
  const [bc, bctx] = makeCanvas(256, 256);

  // Base warm North Indian dusty earth gradient across road width (U = 0..1)
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, '#78844c'); // grassy edge shoulder
  grad.addColorStop(0.09, '#9f8558');
  grad.addColorStop(0.2, '#b99665');
  grad.addColorStop(0.32, '#9e7a4d'); // left wheel track
  grad.addColorStop(0.45, '#c2a070'); // center dusty ridge
  grad.addColorStop(0.55, '#c4a272');
  grad.addColorStop(0.68, '#9d794c'); // right wheel track
  grad.addColorStop(0.8, '#b89464');
  grad.addColorStop(0.91, '#9d8356');
  grad.addColorStop(1.0, '#78844c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Bump base
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  // Subtle depressions along wheel ruts
  bctx.fillStyle = '#5e5e5e';
  bctx.fillRect(70, 0, 28, 256);
  bctx.fillRect(158, 0, 28, 256);

  // Longitudinal subtle track streaks
  for (let i = 0; i < 160; i++) {
    const x = 40 + rng() * 432;
    const w = 1 + rng() * 4;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(235, 212, 168, 0.14)' : 'rgba(110, 78, 44, 0.14)';
    ctx.fillRect(x, 0, w, 512);
  }

  // Soil speckles and small pebbles
  for (let i = 0; i < 2400; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 0.7 + rng() * 2.2;
    const light = rng() > 0.48;
    ctx.fillStyle = light ? 'rgba(236, 214, 174, 0.25)' : 'rgba(92, 68, 42, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    if (i % 3 === 0) {
      bctx.fillStyle = light ? 'rgba(215,215,215,0.28)' : 'rgba(55,55,55,0.28)';
      bctx.fillRect(x * 0.5, y * 0.5, r, r);
    }
  }

  return {
    color: finalizeTexture(c, anisotropy, true, 1, 1),
    bump: finalizeTexture(bc, anisotropy, false, 1, 1),
  };
}

function createPlasterWallTexture(anisotropy: number): THREE.CanvasTexture {
  const rng = createRng(202);
  const [c, ctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#ede4d2';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle limewash mottling
  for (let i = 0; i < 900; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const w = 4 + rng() * 14;
    const h = 3 + rng() * 10;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,238,0.14)' : 'rgba(165,140,108,0.12)';
    ctx.fillRect(x, y, w, h);
  }

  // Lower damp earth / brick skirting band
  const skirt = ctx.createLinearGradient(0, 190, 0, 256);
  skirt.addColorStop(0, 'rgba(154, 108, 72, 0)');
  skirt.addColorStop(1, 'rgba(138, 88, 56, 0.45)');
  ctx.fillStyle = skirt;
  ctx.fillRect(0, 190, 256, 66);

  return finalizeTexture(c, anisotropy, true, 1, 1);
}

function createRoofTilesTexture(anisotropy: number): THREE.CanvasTexture {
  const rng = createRng(303);
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#a44a2d';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 12;
  const cols = 10;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const offset = (r % 2) * (colW * 0.5);
      const x = (col * colW + offset) % 256;
      const y = r * rowH;
      const shade = Math.floor((rng() - 0.5) * 28);
      ctx.fillStyle = `rgb(${168 + shade}, ${76 + Math.floor(shade * 0.5)}, ${46 + Math.floor(shade * 0.35)})`;
      ctx.fillRect(x, y, colW - 1.5, rowH - 2);
      ctx.fillStyle = 'rgba(52, 20, 10, 0.32)';
      ctx.fillRect(x, y + rowH - 3, colW, 3);
    }
  }

  return finalizeTexture(c, anisotropy, true, 2, 2);
}

function createWaterNormalTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  const rng = createRng(404);
  for (let i = 0; i < 420; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const rx = 6 + rng() * 22;
    const ry = 2 + rng() * 5;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(210,210,210,0.22)' : 'rgba(65,65,65,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, anisotropy, false, 6, 6);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(12, 16, 10, 0.58)');
  grad.addColorStop(0.55, 'rgba(12, 16, 10, 0.28)');
  grad.addColorStop(1, 'rgba(12, 16, 10, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createSignTexture(
  anisotropy: number,
  bgHex: string,
  borderHex: string,
  title: string,
  sub: string,
  textHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 476, 124);

  ctx.fillStyle = textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.fillText(title, 256, 64);

  ctx.fillStyle = accentHex;
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(sub, 256, 114);

  const tex = finalizeTexture(c, anisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const dirt = createDirtRoadTextures(aniso);
  const plasterWall = createPlasterWallTexture(aniso);
  const roofTiles = createRoofTilesTexture(aniso);
  const waterNormal = createWaterNormalTexture(aniso);
  const contactShadow = createContactShadowTexture();

  const signWelcome = createSignTexture(
    aniso,
    '#f6ecd4',
    '#b84c27',
    'SUNDARPUR',
    'सुन्दरपुर  ·  WELCOME',
    '#2a1a10',
    '#b84c27'
  );
  const signTea = createSignTexture(
    aniso,
    '#1c4d3e',
    '#e4a83b',
    'RAMU CHAI TAPRI',
    'गरम चाय  ·  समोसा',
    '#fff6dc',
    '#f2c14e'
  );
  const signKirana = createSignTexture(
    aniso,
    '#f5e8cc',
    '#28627a',
    'SUNDARPUR KIRANA',
    'किराना  ·  अनाज भंडार',
    '#1d3544',
    '#b84c27'
  );

  const all = [
    dirt.color,
    dirt.bump,
    plasterWall,
    roofTiles,
    waterNormal,
    contactShadow,
    signWelcome,
    signTea,
    signKirana,
  ];

  return {
    dirtRoad: dirt.color,
    dirtBump: dirt.bump,
    plasterWall,
    roofTiles,
    waterNormal,
    contactShadow,
    signWelcome,
    signTea,
    signKirana,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
