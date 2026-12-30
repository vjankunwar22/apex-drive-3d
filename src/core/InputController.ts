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
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    this.actions.onUserGesture();
    const code = e.code;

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
      if (code === 'KeyC') this.actions.onCycleCamera();
      else if (code === 'KeyL') this.actions.onToggleHeadlights();
      else if (code === 'KeyR') this.actions.onReset();
      else if (code === 'KeyG') this.actions.onToggleGraphicsLab();
      else if (code === 'KeyM') this.actions.onToggleRouteMap();
      else if (code === 'Escape' || code === 'KeyP') this.actions.onTogglePause();
      else if (code === 'Digit1') this.actions.onSelectBiomeIndex(0);
      else if (code === 'Digit2') this.actions.onSelectBiomeIndex(1);
      else if (code === 'Digit3') this.actions.onSelectBiomeIndex(2);
      else if (code === 'Digit4') this.actions.onSelectHandlingIndex(0);
      else if (code === 'Digit5') this.actions.onSelectHandlingIndex(1);
      else if (code === 'Digit6') this.actions.onSelectHandlingIndex(2);
    }

    this.keys.add(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readonly onBlur = () => {
    this.keys.clear();
    this.touchThrottle = 0;
    this.touchBrake = 0;
    this.touchSteer = 0;
    this.touchDrift = false;
    this.touchNitro = false;
  };

  private readonly touchCleanups: Array<() => void> = [];

  constructor(private readonly actions: InputActions) {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.bindTouchControls();
  }

  private bindTouchControls(): void {
    const bindHold = (selector: string, setter: (active: boolean) => void) => {
      const el = document.querySelector<HTMLElement>(selector);
      if (!el) return;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        this.actions.onUserGesture();
        el.setPointerCapture(e.pointerId);
        el.classList.add('active');
        setter(true);
      };
      const up = () => {
        el.classList.remove('active');
        setter(false);
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      this.touchCleanups.push(() => {
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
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

    // Smooth steering response with crisp return-to-center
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
    for (const cleanup of this.touchCleanups) cleanup();
  }
}
