export interface DrivingInputState {
  throttle: number;
  brake: number;
  steer: number; // -1 left, +1 right
  handbrake: boolean;
  nitro: boolean;
}

export interface InputActions {
  onCycleCamera: () => void;
  onToggleHeadlights: () => void;
  onReset: () => void;
  onToggleGraphicsLab: () => void;
  onToggleRouteMap: () => void;
  onTogglePause: () => void;
  onSelectBiomeIndex: (index: number) => void;
  onSelectHandlingIndex: (index: number) => void;
  onUserGesture: () => void;
}

export class InputController {
  readonly state: DrivingInputState = {
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
    nitro: false,
  };

  private readonly keys = new Set<string>();
  private touchThrottle = 0;
  private touchBrake = 0;
  private touchSteer = 0;
  private touchDrift = false;
  private touchNitro = false;
  private smoothSteer = 0;

  private readonly onKeyDown = (e: KeyboardEvent) => {
    // Only ignore keyboard driving when typing into an actual text field (NEVER block after clicking sliders/checkboxes!)
    if (
      e.target instanceof HTMLInputElement &&
      (e.target.type === 'text' || e.target.type === 'search' || e.target.type === 'email')
    ) {
      return;
    }

    this.actions.onUserGesture();
    const code = e.code;
    const key = e.key.toLowerCase();

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (code === 'KeyC' || key === 'c') this.actions.onCycleCamera();
      else if (code === 'KeyL' || key === 'l') this.actions.onToggleHeadlights();
      else if (code === 'KeyR' || key === 'r') this.actions.onReset();
      else if (code === 'KeyG' || key === 'g') this.actions.onToggleGraphicsLab();
      else if (code === 'KeyM' || key === 'm') this.actions.onToggleRouteMap();
      else if (code === 'Escape' || code === 'KeyP') this.actions.onTogglePause();
      else if (code === 'Digit1') this.actions.onSelectBiomeIndex(0);
      else if (code === 'Digit2') this.actions.onSelectBiomeIndex(1);
      else if (code === 'Digit3') this.actions.onSelectBiomeIndex(2);
      else if (code === 'Digit4') this.actions.onSelectHandlingIndex(0);
      else if (code === 'Digit5') this.actions.onSelectHandlingIndex(1);
      else if (code === 'Digit6') this.actions.onSelectHandlingIndex(2);
    }

    this.keys.add(code);
    if (key === 'w') this.keys.add('KeyW');
    else if (key === 's') this.keys.add('KeyS');
    else if (key === 'a') this.keys.add('KeyA');
    else if (key === 'd') this.keys.add('KeyD');
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    this.keys.delete(e.code);
    if (key === 'w') this.keys.delete('KeyW');
    else if (key === 's') this.keys.delete('KeyS');
    else if (key === 'a') this.keys.delete('KeyA');
    else if (key === 'd') this.keys.delete('KeyD');
  };

  private readonly onBlur = () => {
    this.keys.clear();
    this.touchThrottle = 0;
    this.touchBrake = 0;
    this.touchSteer = 0;
    this.touchDrift = false;
    this.touchNitro = false;
  };

  private readonly onCanvasPointerDown = () => {
    // Release focus from any HUD button/slider when interacting with the game canvas
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  private readonly touchCleanups: Array<() => void> = [];

  constructor(private readonly actions: InputActions) {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.querySelector('#game-canvas')?.addEventListener('pointerdown', this.onCanvasPointerDown);
    this.bindTouchControls();
  }

  private bindTouchControls(): void {
    const bindHold = (selector: string, setter: (active: boolean) => void) => {
      const el = document.querySelector<HTMLElement>(selector);
      if (!el) return;

      const startHold = (e: Event) => {
        e.preventDefault();
        this.actions.onUserGesture();
        if (e instanceof PointerEvent) {
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic or unsupported capture
          }
        }
        el.classList.add('active');
        setter(true);
      };

      const endHold = () => {
        el.classList.remove('active');
        setter(false);
      };

      el.addEventListener('pointerdown', startHold, { passive: false });
      el.addEventListener('pointerup', endHold);
      el.addEventListener('pointercancel', endHold);
      el.addEventListener('lostpointercapture', endHold);
      el.addEventListener('contextmenu', (e) => e.preventDefault());

      this.touchCleanups.push(() => {
        el.removeEventListener('pointerdown', startHold);
        el.removeEventListener('pointerup', endHold);
        el.removeEventListener('pointercancel', endHold);
        el.removeEventListener('lostpointercapture', endHold);
      });
    };

    bindHold('#touch-left', (on) => {
      this.touchSteer = on ? -1 : this.touchSteer < 0 ? 0 : this.touchSteer;
    });
    bindHold('#touch-right', (on) => {
      this.touchSteer = on ? 1 : this.touchSteer > 0 ? 0 : this.touchSteer;
    });
    bindHold('#touch-gas', (on) => {
      this.touchThrottle = on ? 1 : 0;
    });
    bindHold('#touch-brake', (on) => {
      this.touchBrake = on ? 1 : 0;
    });
    bindHold('#touch-drift', (on) => {
      this.touchDrift = on;
    });
    bindHold('#touch-nitro', (on) => {
      this.touchNitro = on;
    });
  }

  update(dt: number): DrivingInputState {
    const keyThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const keyBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const rawSteer = right - left + this.touchSteer;
    const targetSteer = Math.max(-1, Math.min(1, rawSteer));

    const rate = targetSteer !== 0 ? 9.5 : 13.5;
    this.smoothSteer += (targetSteer - this.smoothSteer) * Math.min(1, dt * rate);
    if (Math.abs(this.smoothSteer) < 0.005 && targetSteer === 0) this.smoothSteer = 0;

    this.state.throttle = Math.max(keyThrottle, this.touchThrottle);
    this.state.brake = Math.max(keyBrake, this.touchBrake);
    this.state.steer = this.smoothSteer;
    this.state.handbrake = this.keys.has('Space') || this.touchDrift;
    this.state.nitro = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchNitro;
    return this.state;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.querySelector('#game-canvas')?.removeEventListener('pointerdown', this.onCanvasPointerDown);
    for (const cleanup of this.touchCleanups) cleanup();
  }
}
