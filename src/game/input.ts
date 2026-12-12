import type { BikeInput } from './physics';

export interface InputCallbacks {
  onInteract: () => void;
  onCameraToggle: () => void;
  onMapToggle: () => void;
  onHelpToggle: () => void;
  onPauseToggle: () => void;
  onReset: () => void;
  onBell: () => void;
  onStartShortcut: () => void;
  onMouseMove: (dx: number, dy: number) => void;
  onPointerLockChange: (locked: boolean) => void;
}

const PREVENT_SCROLL_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

export class InputManager {
  private readonly keys = new Set<string>();
  private readonly canvas: HTMLCanvasElement;
  private readonly cb: InputCallbacks;
  private isDragging = false;
  private lastX = 0;
  private lastY = 0;
  private pointerLocked = false;
  private intentionalUnlock = false;
  private active = false;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.cb = callbacks;
    this.bind();
  }

  setGameplayActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.clearKeys();
    }
  }

  isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  requestPointerLock(): void {
    try {
      if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
        const res = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Pointer lock may be unavailable in restricted iframes — fallback drag look works seamlessly
          });
        }
      }
    } catch {
      // Ignore safely
    }
  }

  exitPointerLock(): void {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        this.intentionalUnlock = true;
        document.exitPointerLock();
      }
    } catch {
      // Ignore safely
    }
  }

  clearKeys(): void {
    this.keys.clear();
    this.isDragging = false;
  }

  getBikeInput(): BikeInput {
    return {
      forward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      backward: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      handbrake: this.keys.has('Space'),
    };
  }

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (PREVENT_SCROLL_CODES.has(e.code)) {
      e.preventDefault();
    }

    if (!this.active && (e.code === 'Enter' || e.code === 'Space') && document.body.dataset.state === 'title') {
      e.preventDefault();
      this.cb.onStartShortcut();
      return;
    }

    if (e.repeat) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (document.body.dataset.state === 'playing' || document.body.dataset.state === 'paused') {
        e.preventDefault();
        this.cb.onPauseToggle();
      }
      return;
    }

    if (!this.active) return;

    this.keys.add(e.code);

    switch (e.code) {
      case 'KeyE':
        this.cb.onInteract();
        break;
      case 'KeyC':
        this.cb.onCameraToggle();
        break;
      case 'KeyM':
        this.cb.onMapToggle();
        break;
      case 'KeyH':
        this.cb.onHelpToggle();
        break;
      case 'KeyR':
        this.cb.onReset();
        break;
      case 'KeyB':
        this.cb.onBell();
        break;
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readonly onMouseDown = (e: MouseEvent) => {
    if (!this.active) return;
    if (e.button === 0) {
      this.isDragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.requestPointerLock();
    }
  };

  private readonly onMouseUp = () => {
    this.isDragging = false;
  };

  private readonly onMouseMove = (e: MouseEvent) => {
    if (!this.active) return;
    if (this.pointerLocked) {
      this.cb.onMouseMove(e.movementX || 0, e.movementY || 0);
    } else if (this.isDragging) {
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.cb.onMouseMove(dx * 1.4, dy * 1.4);
    }
  };

  private readonly onPointerLockChanged = () => {
    const locked = document.pointerLockElement === this.canvas;
    const wasLocked = this.pointerLocked;
    this.pointerLocked = locked;
    this.cb.onPointerLockChange(locked);
    if (this.intentionalUnlock) {
      this.intentionalUnlock = false;
      return;
    }
    // If user pressed Escape to exit pointer lock during gameplay, open pause overlay cleanly
    if (wasLocked && !locked && document.body.dataset.state === 'playing') {
      this.cb.onPauseToggle();
    }
  };

  private readonly onWindowBlur = () => {
    this.clearKeys();
  };

  private readonly onVisibilityChange = () => {
    if (document.hidden) {
      this.clearKeys();
    }
  };

  private bind(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChanged);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChanged);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }
}
