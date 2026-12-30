import * as THREE from 'three';
import type { CameraModeId } from '../types/config';
import type { VehicleTelemetry } from '../physics/VehiclePhysics';

export class CameraRig {
  private mode: CameraModeId = 'chase';
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();
  private readonly smoothPos = new THREE.Vector3();
  private readonly smoothLook = new THREE.Vector3();

  private orbitAngle = 0.65;
  private orbitPitch = 0.24;
  private orbitDistance = 7.4;
  private trauma = 0;
  private smoothedYaw = 0;
  private isPointerDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private readonly onPointerDown = (e: PointerEvent) => {
    if (this.mode !== 'cinematic' || e.target !== this.domElement) return;
    this.isPointerDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private readonly onPointerMove = (e: PointerEvent) => {
    if (!this.isPointerDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.orbitAngle -= dx * 0.006;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.004, 0.08, 0.82);
  };

  private readonly onPointerUp = () => {
    this.isPointerDragging = false;
  };

  private readonly onWheel = (e: WheelEvent) => {
    if (this.mode !== 'cinematic' || e.target !== this.domElement) return;
    this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + e.deltaY * 0.004, 4.2, 14.5);
  };

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly domElement: HTMLElement,
  ) {
    domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    domElement.addEventListener('wheel', this.onWheel, { passive: true });
  }

  getMode(): CameraModeId {
    return this.mode;
  }

  setMode(mode: CameraModeId): void {
    this.mode = mode;
  }

  cycleMode(): CameraModeId {
    const order: CameraModeId[] = ['chase', 'bumper', 'hood', 'cinematic'];
    const idx = (order.indexOf(this.mode) + 1) % order.length;
    this.mode = order[idx];
    return this.mode;
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  snapTo(tel: VehicleTelemetry): void {
    this.smoothedYaw = tel.renderHeading;
    this.computeTargets(tel, 0, true);
    this.smoothPos.copy(this.desiredPos);
    this.smoothLook.copy(this.desiredLook);
    this.camera.position.copy(this.smoothPos);
    this.camera.lookAt(this.smoothLook);
  }

  update(dt: number, tel: VehicleTelemetry, elapsed: number, reducedMotion: boolean): void {
    this.trauma = Math.max(0, this.trauma - dt * 2.6);

    // Smooth yaw follow driven by interpolated renderHeading (zero stutter!)
    let yawDiff = tel.renderHeading - this.smoothedYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    const yawRate = tel.drifting ? 5.2 : 8.5;
    this.smoothedYaw += yawDiff * (1 - Math.exp(-yawRate * dt));

    if (this.mode === 'cinematic' && !this.isPointerDragging && !reducedMotion) {
      this.orbitAngle += dt * 0.24;
    }

    this.computeTargets(tel, dt, false);

    // Exponential frame-rate-independent damping (eliminates FPS-dependent camera wobble!)
    const posAlpha = this.mode === 'bumper' || this.mode === 'hood' ? 1.0 : 1 - Math.exp(-13.5 * dt);
    const lookAlpha = this.mode === 'bumper' || this.mode === 'hood' ? 1.0 : 1 - Math.exp(-16.0 * dt);
    this.smoothPos.lerp(this.desiredPos, posAlpha);
    this.smoothLook.lerp(this.desiredLook, lookAlpha);

    let shakeX = 0;
    let shakeY = 0;
    if (!reducedMotion && this.trauma > 0.005) {
      const mag = this.trauma * this.trauma * 0.16;
      shakeX = Math.sin(elapsed * 42.0) * mag;
      shakeY = Math.cos(elapsed * 48.0) * mag;
    }

    this.camera.position.set(
      this.smoothPos.x + shakeX,
      Math.max(0.35, this.smoothPos.y + shakeY),
      this.smoothPos.z,
    );
    this.camera.lookAt(this.smoothLook);

    const speedRatio = THREE.MathUtils.clamp(tel.speedKmh / 290, 0, 1);
    const baseFov =
      this.mode === 'cinematic' ? 40 : this.mode === 'bumper' ? 60 : this.mode === 'hood' ? 56 : 50;
    const targetFov = baseFov + speedRatio * 12 + (tel.nitroActive ? 5.0 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-7 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  private computeTargets(tel: VehicleTelemetry, _dt: number, snap: boolean): void {
    const pos = tel.renderPosition;
    const yaw = snap ? tel.renderHeading : this.smoothedYaw;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const sinH = Math.sin(tel.renderHeading);
    const cosH = Math.cos(tel.renderHeading);

    if (this.mode === 'chase') {
      const speedPull = THREE.MathUtils.clamp(tel.speedKmh / 260, 0, 1) * 0.95;
      const nitroPull = tel.nitroActive ? 0.5 : 0;
      const dist = 6.45 + speedPull + nitroPull;
      const height = 2.05 + speedPull * 0.18;
      this.desiredPos.set(
        pos.x - sinY * dist,
        pos.y + height,
        pos.z - cosY * dist,
      );
      this.desiredLook.set(
        pos.x + sinH * 4.5,
        pos.y + 0.85,
        pos.z + cosH * 4.5,
      );
    } else if (this.mode === 'bumper') {
      this.desiredPos.set(
        pos.x + sinH * 2.48,
        pos.y + 0.52 + tel.bodyHeave,
        pos.z + cosH * 2.48,
      );
      this.desiredLook.set(
        pos.x + sinH * 24,
        pos.y + 0.45,
        pos.z + cosH * 24,
      );
    } else if (this.mode === 'hood') {
      this.desiredPos.set(
        pos.x + sinH * 0.35,
        pos.y + 1.2 + tel.bodyHeave,
        pos.z + cosH * 0.35,
      );
      this.desiredLook.set(
        pos.x + sinH * 26,
        pos.y + 0.7,
        pos.z + cosH * 26,
      );
    } else {
      const horiz = Math.cos(this.orbitPitch) * this.orbitDistance;
      const vert = Math.sin(this.orbitPitch) * this.orbitDistance;
      const a = tel.renderHeading + this.orbitAngle;
      this.desiredPos.set(
        pos.x + Math.sin(a) * horiz,
        Math.max(0.55, pos.y + vert),
        pos.z + Math.cos(a) * horiz,
      );
      this.desiredLook.set(pos.x, pos.y + 0.72, pos.z);
    }
  }

  dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
  }
}
