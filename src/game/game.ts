import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createAnimalManager, type AnimalManager } from './animals';
import { AudioManager } from './audio';
import { CameraController } from './camera';
import { CollisionWorld } from './collision';
import { createEnvironment, type EnvironmentSystem, type QualityLevel } from './environment';
import { GameHUD } from './hud';
import { InputManager } from './input';
import { createInitialBikeState, speedToKmh, stepBicyclePhysics, type BikeState } from './physics';
import { createPlayerRig, type PlayerRig } from './player';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import { buildWorld, type WorldHandles, type WorldInteractable } from './worldBuilder';
import { LANDMARKS, PLAYER_SPAWN, getRideHeight } from './worldData';

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SundarpurGame {
  private readonly mountEl: HTMLElement;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly camController: CameraController;
  private readonly collision: CollisionWorld;
  private readonly textures: ProceduralTextures;
  private readonly world: WorldHandles;
  private readonly worldInteractables: WorldInteractable[];
  private readonly env: EnvironmentSystem;
  private readonly animals: AnimalManager;
  private readonly playerRig: PlayerRig;
  private readonly input: InputManager;
  private readonly hud: GameHUD;
  private readonly audio: AudioManager;
  private readonly envMapTexture: THREE.Texture | null;

  private quality: QualityLevel = 'medium';
  private mode: 'title' | 'playing' | 'paused' = 'title';
  private bike: BikeState;
  private discovered = new Set<string>();
  private distanceMeters = 0;
  private currentPromptTarget: {
    label: string;
    message: string;
    landmarkId?: string;
    isAnimal?: boolean;
  } | null = null;

  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private disposed = false;

  constructor(mountEl: HTMLElement) {
    this.mountEl = mountEl;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new AudioManager();

    this.hud = new GameHUD({
      onPlay: () => this.startGame(true),
      onResume: () => this.resumeGame(),
      onRestart: () => this.restartGame(),
      onQualityChange: (q) => this.applyQuality(q),
      onToggleMute: () => {
        this.audio.unlock();
        const muted = this.audio.toggleMute();
        this.hud.setMuteUI(muted);
      },
      onToggleMap: () => this.toggleMap(),
      onToggleHelp: () => this.toggleHelp(),
      onTogglePause: () => this.togglePause(),
    });

    this.hud.setLoadingProgress(15, 'Initializing 3D renderer...');

    // Renderer configured for crisp daylight PBR + safe software-WebGL fallback
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.setAttribute('data-testid', 'game-canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.mountEl.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // Scene, Fog & Studio Environment Reflection Map
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcce2dc);
    this.scene.fog = new THREE.FogExp2(0xd2e4d8, 0.0022);

    let envTex: THREE.Texture | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = envTex;
      pmrem.dispose();
    } catch {
      envTex = null;
    }
    this.envMapTexture = envTex;

    // Warm sunlit key light + cool sky/earth HemisphereLight fill
    const hemi = new THREE.HemisphereLight(0x8bc5f0, 0x625e38, 0.78);
    hemi.position.set(0, 80, 0);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xffefc8, 2.05);
    this.sunLight.position.set(65, 88, -72);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hud.setLoadingProgress(38, 'Generating procedural countryside textures...');
    this.textures = createProceduralTextures(this.renderer);

    this.hud.setLoadingProgress(62, 'Sculpting Sundarpur village, pond & roads...');
    this.collision = new CollisionWorld();
    const builtWorld = buildWorld(this.textures, this.collision, !this.isSoftwareGl);
    this.world = builtWorld.handles;
    this.worldInteractables = builtWorld.interactables;
    this.scene.add(this.world.root);

    this.hud.setLoadingProgress(78, 'Planting mustard fields, crops & shade trees...');
    this.env = createEnvironment(this.collision, this.quality);
    this.scene.add(this.env.root);

    this.hud.setLoadingProgress(90, 'Populating village animals & bicycle...');
    this.animals = createAnimalManager(this.textures);
    this.scene.add(this.animals.root);

    this.playerRig = createPlayerRig(this.textures);
    this.scene.add(this.playerRig.root);

    this.bike = createInitialBikeState();
    this.playerRig.sync(this.bike, 0);

    this.camController = new CameraController(window.innerWidth / Math.max(1, window.innerHeight));
    this.camController.update(this.bike, 0.016, 0, 'title', this.collision);

    this.input = new InputManager(canvas, {
      onInteract: () => this.triggerInteract(),
      onCameraToggle: () => {
        const name = this.camController.cyclePreset();
        this.hud.setCameraPreset(name);
        this.hud.showToast(`Camera: ${name} View`, 1.8);
      },
      onMapToggle: () => this.toggleMap(),
      onHelpToggle: () => this.toggleHelp(),
      onPauseToggle: () => this.togglePause(),
      onReset: () => this.resetBicyclePosition(),
      onBell: () => {
        this.audio.playBell();
        this.hud.showToast('Tring-tring! Bicycle bell', 1.4);
      },
      onStartShortcut: () => {
        if (this.mode === 'title') this.startGame(false);
      },
      onMouseMove: (dx, dy) => {
        if (this.mode === 'playing' && !this.hud.isMapOpen() && !this.hud.isHelpOpen()) {
          this.camController.addMouseDelta(dx, dy);
        }
      },
      onPointerLockChange: (locked) => {
        this.hud.setPointerLocked(locked);
      },
    });

    window.addEventListener('resize', this.onResize);

    // Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camController.camera);
    }

    this.applyQuality(this.quality);
    this.hud.setMuteUI(false);
    this.hud.setCameraPreset(this.camController.getPresetName());
    this.hud.updateDiscoveryCount(this.discovered, 'Village Entrance');
    this.hud.setLoadingProgress(100, 'Welcome to Sundarpur');

    // Support ?autostart=1 for immediate gameplay entry
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.hud.hideLoading();
      this.startGame(false);
    } else {
      this.hud.setGameState('title');
      window.setTimeout(() => this.hud.hideLoading(), 220);
    }

    this.lastTime = performance.now();
    this.loop();
  }

  private applyQuality(q: QualityLevel): void {
    this.quality = q;
    this.hud.setQualityUI(q);
    this.env.setQuality(q);

    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else {
      const pr = q === 'low' ? 1.0 : q === 'medium' ? Math.min(window.devicePixelRatio, 1.25) : Math.min(window.devicePixelRatio, 1.6);
      this.renderer.setPixelRatio(pr);
      const useShadows = q !== 'low';
      this.renderer.shadowMap.enabled = useShadows;
      this.sunLight.castShadow = useShadows;
    }

    const fogDensity = q === 'low' ? 0.0034 : q === 'medium' ? 0.0025 : 0.0021;
    (this.scene.fog as THREE.FogExp2).density = fogDensity;
    this.camController.camera.far = q === 'low' ? 580 : q === 'medium' ? 760 : 900;
    this.camController.camera.updateProjectionMatrix();
  }

  private startGame(requestLock: boolean): void {
    this.audio.unlock();
    this.audio.setActive(true);
    this.mode = 'playing';
    this.hud.setGameState('playing');
    this.hud.setMapOpen(false);
    this.hud.setHelpOpen(false);
    this.input.clearKeys();
    this.input.setGameplayActive(true);
    this.camController.resetBehindPlayer(this.bike);
    this.hud.showToast('Explore Sundarpur — Follow the dirt road past Kamal Talab', 4.0);
    if (requestLock) {
      this.input.requestPointerLock();
    }
  }

  private resumeGame(): void {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.hud.setGameState('playing');
    this.hud.setHelpOpen(false);
    this.input.clearKeys();
    this.input.setGameplayActive(true);
    this.audio.setActive(true);
  }

  private togglePause(): void {
    if (this.mode === 'title') return;
    if (this.hud.isMapOpen()) {
      this.hud.setMapOpen(false);
      return;
    }
    if (this.hud.isHelpOpen() && this.mode === 'playing') {
      this.hud.setHelpOpen(false);
      return;
    }

    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.input.setGameplayActive(false);
      this.input.exitPointerLock();
      this.audio.setActive(false);
      this.hud.updatePauseStats(this.discovered.size, LANDMARKS.length, this.distanceMeters / 1000);
      this.hud.setGameState('paused');
    } else {
      this.resumeGame();
    }
  }

  private restartGame(): void {
    this.bike = createInitialBikeState();
    this.discovered.clear();
    this.distanceMeters = 0;
    this.playerRig.sync(this.bike, this.elapsed);
    this.camController.resetBehindPlayer(this.bike);
    this.hud.updateDiscoveryCount(this.discovered, 'Village Entrance');
    this.hud.setInteractPrompt(null);
    this.mode = 'playing';
    this.hud.setGameState('playing');
    this.hud.setMapOpen(false);
    this.hud.setHelpOpen(false);
    this.input.clearKeys();
    this.input.setGameplayActive(true);
    this.audio.setActive(true);
    this.hud.showToast('Ride restarted at Sundarpur Entrance', 2.5);
  }

  private resetBicyclePosition(): void {
    if (this.mode !== 'playing') return;
    // Safely return to nearest road spawn point if stuck
    this.bike = {
      ...createInitialBikeState(),
      x: PLAYER_SPAWN.x,
      z: PLAYER_SPAWN.z,
      y: getRideHeight(PLAYER_SPAWN.x, PLAYER_SPAWN.z),
      heading: PLAYER_SPAWN.heading,
    };
    this.playerRig.sync(this.bike, this.elapsed);
    this.camController.resetBehindPlayer(this.bike);
    this.hud.showToast('Bicycle reset safely onto Sundarpur main road', 2.4);
  }

  private toggleMap(): void {
    if (this.mode !== 'playing') return;
    const next = !this.hud.isMapOpen();
    if (next) this.input.exitPointerLock();
    this.hud.setMapOpen(next, this.bike, this.discovered);
  }

  private toggleHelp(): void {
    const next = !this.hud.isHelpOpen();
    if (next) this.input.exitPointerLock();
    this.hud.setHelpOpen(next);
  }

  private markDiscovered(landmarkId: string): void {
    if (this.discovered.has(landmarkId)) return;
    const lm = LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm) return;
    this.discovered.add(landmarkId);
    this.audio.playDiscovery();
    this.hud.updateDiscoveryCount(this.discovered, lm.name);
    if (this.discovered.size === LANDMARKS.length) {
      this.hud.showToast(`All ${LANDMARKS.length} Sundarpur landmarks discovered! Keep riding freely.`, 5.0);
    } else {
      this.hud.showToast(`Discovered (${this.discovered.size}/${LANDMARKS.length}): ${lm.name} — ${lm.subtitle}`, 4.2);
    }
  }

  private triggerInteract(): void {
    if (this.mode !== 'playing' || !this.currentPromptTarget) return;
    this.audio.unlock();
    this.audio.playInteract();
    this.hud.showToast(this.currentPromptTarget.message, 4.2);
    if (this.currentPromptTarget.landmarkId) {
      this.markDiscovered(this.currentPromptTarget.landmarkId);
    }
  }

  private updateProximityAndZone(): void {
    // Auto-discover landmarks when entering their discovery radius
    let nearestZone = 'Open Countryside';
    let nearestZoneDist = Infinity;

    for (let i = 0; i < LANDMARKS.length; i++) {
      const lm = LANDMARKS[i];
      const d = Math.hypot(this.bike.x - lm.x, this.bike.z - lm.z);
      if (d < lm.discoverRadius) {
        this.markDiscovered(lm.id);
      }
      if (d < 52 && d < nearestZoneDist) {
        nearestZoneDist = d;
        nearestZone = lm.name;
      }
    }
    this.hud.updateDiscoveryCount(this.discovered, nearestZone);

    // Check interactive objects & nearby animals for [E] prompt
    let bestDist = Infinity;
    let bestTarget: typeof this.currentPromptTarget = null;

    for (let i = 0; i < this.worldInteractables.length; i++) {
      const it = this.worldInteractables[i];
      const d = Math.hypot(this.bike.x - it.x, this.bike.z - it.z);
      if (d <= it.radius && d < bestDist) {
        bestDist = d;
        bestTarget = {
          label: it.label,
          message: it.message,
          landmarkId: it.landmarkId,
        };
      }
    }

    const nearAnimal = this.animals.findNearest(this.bike.x, this.bike.z, 6.8);
    if (nearAnimal && nearAnimal.dist < bestDist) {
      bestTarget = {
        label: nearAnimal.label,
        message: nearAnimal.message,
        isAnimal: true,
      };
    }

    this.currentPromptTarget = bestTarget;
    this.hud.setInteractPrompt(bestTarget ? bestTarget.label : null);
  }

  private readonly onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camController.resize(w, h);
    this.renderer.setSize(w, h);
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(this.loop, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 6);
        return;
      }
      this.frameId = window.setTimeout(this.loop, 90);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  }

  private readonly loop = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.mode !== 'paused') {
      this.elapsed += dt;

      if (this.mode === 'playing' && !this.hud.isMapOpen() && !this.hud.isHelpOpen()) {
        const prevX = this.bike.x;
        const prevZ = this.bike.z;
        const bikeInput = this.input.getBikeInput();
        this.bike = stepBicyclePhysics(this.bike, bikeInput, dt, this.collision);
        this.distanceMeters += Math.hypot(this.bike.x - prevX, this.bike.z - prevZ);
        this.updateProximityAndZone();
        this.audio.update(dt, this.bike.speed);
      }

      this.playerRig.sync(this.bike, this.elapsed);
      this.world.update(dt, this.elapsed);
      this.env.update(dt, this.elapsed);
      this.animals.update(dt, this.elapsed, this.bike.x, this.bike.z);
      this.camController.update(this.bike, dt, this.elapsed, this.mode, this.collision);

      // Keep shadow frustum centered around rider (when shadows enabled)
      if (this.sunLight.castShadow) {
        const snapX = Math.round(this.bike.x / 4) * 4;
        const snapZ = Math.round(this.bike.z / 4) * 4;
        this.sunLight.target.position.set(snapX, 0, snapZ);
        this.sunLight.position.set(snapX + 65, 88, snapZ - 72);
      }

      // Keep sky dome centered on camera
      this.world.skyMesh.position.copy(this.camController.camera.position);

      if (this.mode === 'playing') {
        this.hud.tick(dt, this.elapsed, this.bike, this.discovered);
      }

      // Expose clean state attributes on <body> for automated verification
      document.body.dataset.speed = String(Math.round(speedToKmh(this.bike.speed)));
      document.body.dataset.discovered = String(this.discovered.size);
      document.body.dataset.pos = `${this.bike.x.toFixed(1)},${this.bike.z.toFixed(1)}`;
    }

    this.renderer.render(this.scene, this.camController.camera);
    this.scheduleNextFrame();
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    this.input.dispose();
    this.audio.dispose();
    this.world.dispose();
    this.env.dispose();
    this.animals.dispose();
    this.playerRig.dispose();
    this.textures.dispose();
    this.envMapTexture?.dispose();
    this.renderer.dispose();
  }
}
