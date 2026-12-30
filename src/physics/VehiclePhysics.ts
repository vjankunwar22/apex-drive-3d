import * as THREE from 'three';
import { TrackSpline } from '../core/TrackSpline';
import type { DrivingInputState } from '../core/InputController';
import type { HandlingPreset } from '../types/config';

export interface VehicleTelemetry {
  position: THREE.Vector3;
  renderPosition: THREE.Vector3; // Smoothly interpolated between physics ticks (zero 60/120Hz stutter!)
  velocity: THREE.Vector3;
  heading: number;
  renderHeading: number;
  speedMs: number;
  speedKmh: number;
  forwardSpeed: number;
  lateralSpeed: number;
  steerAngle: number;
  wheelSpinAngle: number;
  rpm: number;
  gear: number;
  nitro: number;
  nitroActive: boolean;
  braking: boolean;
  drifting: boolean;
  driftAngleDeg: number;
  slipRatio: number;
  bodyPitch: number;
  bodyRoll: number;
  bodyHeave: number;
  surface: 'asphalt' | 'puddle' | 'kerb' | 'shoulder';
  wetnessFactor: number;
  lap: number;
  checkpointIndex: number;
  lapTime: number;
  bestLapTime: number | null;
  driftScore: number;
  activeDriftPoints: number;
  driftMultiplier: number;
  wrongWay: boolean;
}

export interface VehicleEvents {
  gearShifted: boolean;
  backfireIntensity: number;
  impactIntensity: number;
  impactPoint: THREE.Vector3;
  checkpointPassed: boolean;
  lapCompleted: boolean;
}

const GEAR_SPEED_THRESHOLDS = [0, 56, 102, 152, 206, 260, 360];

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Smooth, interpolated fixed-timestep (60Hz) vehicle dynamics engine.
 * - Eliminates micro-stutter on both 60Hz & 120Hz displays via sub-tick render interpolation
 * - Smooth tangential wall-gliding (zero violent pinball bounce jitter)
 * - Progressive speed-sensitive steering + gentle drift stability assist
 */
export class VehiclePhysics {
  readonly telemetry: VehicleTelemetry;
  readonly events: VehicleEvents = {
    gearShifted: false,
    backfireIntensity: 0,
    impactIntensity: 0,
    impactPoint: new THREE.Vector3(),
    checkpointPassed: false,
    lapCompleted: false,
  };

  private readonly prevPosition = new THREE.Vector3();
  private prevHeading = 0;

  private angularVelocity = 0;
  private pitchVel = 0;
  private rollVel = 0;
  private heaveVel = 0;
  private prevForwardSpeed = 0;
  private prevGear = 1;
  private prevThrottle = 0;
  private driftHoldTimer = 0;
  private accumulator = 0;
  private readonly fixedDt = 1 / 60;
  private nextCheckpoint = 1;
  private checkpointsHitThisLap = 0;

  constructor(private readonly track: TrackSpline) {
    const start = track.getStartTransform();
    this.prevPosition.copy(start.position);
    this.prevHeading = start.heading;
    this.telemetry = {
      position: start.position.clone(),
      renderPosition: start.position.clone(),
      velocity: new THREE.Vector3(),
      heading: start.heading,
      renderHeading: start.heading,
      speedMs: 0,
      speedKmh: 0,
      forwardSpeed: 0,
      lateralSpeed: 0,
      steerAngle: 0,
      wheelSpinAngle: 0,
      rpm: 1150,
      gear: 1,
      nitro: 0.72,
      nitroActive: false,
      braking: false,
      drifting: false,
      driftAngleDeg: 0,
      slipRatio: 0,
      bodyPitch: 0,
      bodyRoll: 0,
      bodyHeave: 0,
      surface: 'asphalt',
      wetnessFactor: 0.4,
      lap: 1,
      checkpointIndex: 0,
      lapTime: 0,
      bestLapTime: null,
      driftScore: 0,
      activeDriftPoints: 0,
      driftMultiplier: 1,
      wrongWay: false,
    };
  }

  reset(keepBestLap = true): void {
    const start = this.track.getStartTransform();
    const best = keepBestLap ? this.telemetry.bestLapTime : null;
    this.telemetry.position.copy(start.position);
    this.telemetry.renderPosition.copy(start.position);
    this.prevPosition.copy(start.position);
    this.telemetry.velocity.set(0, 0, 0);
    this.telemetry.heading = start.heading;
    this.telemetry.renderHeading = start.heading;
    this.prevHeading = start.heading;
    this.telemetry.speedMs = 0;
    this.telemetry.speedKmh = 0;
    this.telemetry.forwardSpeed = 0;
    this.telemetry.lateralSpeed = 0;
    this.telemetry.steerAngle = 0;
    this.telemetry.rpm = 1150;
    this.telemetry.gear = 1;
    this.telemetry.nitro = 0.75;
    this.telemetry.nitroActive = false;
    this.telemetry.braking = false;
    this.telemetry.drifting = false;
    this.telemetry.driftAngleDeg = 0;
    this.telemetry.slipRatio = 0;
    this.telemetry.bodyPitch = 0;
    this.telemetry.bodyRoll = 0;
    this.telemetry.bodyHeave = 0;
    this.telemetry.lap = 1;
    this.telemetry.checkpointIndex = 0;
    this.telemetry.lapTime = 0;
    this.telemetry.bestLapTime = best;
    this.telemetry.driftScore = 0;
    this.telemetry.activeDriftPoints = 0;
    this.telemetry.driftMultiplier = 1;
    this.telemetry.wrongWay = false;

    this.angularVelocity = 0;
    this.pitchVel = 0;
    this.rollVel = 0;
    this.heaveVel = 0;
    this.prevForwardSpeed = 0;
    this.prevGear = 1;
    this.driftHoldTimer = 0;
    this.accumulator = 0;
    this.nextCheckpoint = 1;
    this.checkpointsHitThisLap = 0;
  }

  teleportTo(position: THREE.Vector3, heading: number): void {
    this.telemetry.position.copy(position);
    this.telemetry.renderPosition.copy(position);
    this.prevPosition.copy(position);
    this.telemetry.heading = heading;
    this.telemetry.renderHeading = heading;
    this.prevHeading = heading;
    this.telemetry.velocity.set(0, 0, 0);
    this.telemetry.speedMs = 0;
    this.telemetry.speedKmh = 0;
    this.telemetry.forwardSpeed = 0;
    this.telemetry.lateralSpeed = 0;
    this.telemetry.steerAngle = 0;
    this.telemetry.drifting = false;
    this.telemetry.driftAngleDeg = 0;
    this.telemetry.slipRatio = 0;
    this.telemetry.bodyPitch = 0;
    this.telemetry.bodyRoll = 0;
    this.telemetry.bodyHeave = 0;
    this.angularVelocity = 0;
    this.pitchVel = 0;
    this.rollVel = 0;
    this.heaveVel = 0;
    this.prevForwardSpeed = 0;
    this.accumulator = 0;
  }

  setShowcaseState(tOnTrack: number, speedKmh: number, driftSlipDeg = 0): void {
    const sample = this.track.getSampleAtT(tOnTrack);
    const heading = Math.atan2(sample.tangent.x, sample.tangent.z);
    const slipRad = THREE.MathUtils.degToRad(driftSlipDeg);
    const speedMs = speedKmh / 3.6;
    this.telemetry.position.copy(sample.position);
    this.telemetry.renderPosition.copy(sample.position);
    this.prevPosition.copy(sample.position);
    this.telemetry.heading = heading + slipRad;
    this.telemetry.renderHeading = heading + slipRad;
    this.prevHeading = heading + slipRad;
    this.telemetry.velocity.set(sample.tangent.x * speedMs, 0, sample.tangent.z * speedMs);
    this.telemetry.speedMs = speedMs;
    this.telemetry.speedKmh = speedKmh;
    this.telemetry.forwardSpeed = speedMs * Math.cos(slipRad);
    this.telemetry.lateralSpeed = -speedMs * Math.sin(slipRad);
    this.telemetry.drifting = Math.abs(driftSlipDeg) > 8;
    this.telemetry.driftAngleDeg = Math.abs(driftSlipDeg);
    this.telemetry.slipRatio = THREE.MathUtils.clamp(Math.abs(driftSlipDeg) / 30, 0, 1);
    this.telemetry.rpm = 6800;
    this.telemetry.gear = speedKmh > 140 ? 4 : 3;
    this.telemetry.nitro = 0.85;
    this.telemetry.nitroActive = speedKmh > 170;
    this.telemetry.steerAngle = THREE.MathUtils.clamp(-slipRad * 0.7, -0.45, 0.45);
  }

  step(
    deltaSeconds: number,
    input: DrivingInputState,
    handling: HandlingPreset,
    globalWetness: number,
  ): void {
    this.events.gearShifted = false;
    this.events.backfireIntensity = 0;
    this.events.impactIntensity = 0;
    this.events.checkpointPassed = false;
    this.events.lapCompleted = false;

    // Clamp huge tab-switch deltas cleanly without dropping sub-frame precision
    this.accumulator += Math.min(deltaSeconds, 0.06);
    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < 4) {
      this.prevPosition.copy(this.telemetry.position);
      this.prevHeading = this.telemetry.heading;
      this.stepFixed(this.fixedDt, input, handling, globalWetness);
      this.accumulator -= this.fixedDt;
      steps++;
    }

    // Sub-tick interpolation for silky-smooth rendering at ANY display refresh rate (60Hz/90Hz/120Hz/144Hz)!
    const alpha = THREE.MathUtils.clamp(this.accumulator / this.fixedDt, 0, 1);
    this.telemetry.renderPosition.lerpVectors(this.prevPosition, this.telemetry.position, alpha);
    this.telemetry.renderHeading = lerpAngle(this.prevHeading, this.telemetry.heading, alpha);
  }

  private stepFixed(
    dt: number,
    input: DrivingInputState,
    handling: HandlingPreset,
    globalWetness: number,
  ): void {
    const tel = this.telemetry;
    tel.lapTime += dt;

    const sinH = Math.sin(tel.heading);
    const cosH = Math.cos(tel.heading);
    const fwdX = sinH;
    const fwdZ = cosH;
    const rightX = -cosH;
    const rightZ = sinH;

    let forwardSpeed = tel.velocity.x * fwdX + tel.velocity.z * fwdZ;
    let lateralSpeed = tel.velocity.x * rightX + tel.velocity.z * rightZ;

    const trackInfo = this.track.queryPoint(tel.position.x, tel.position.z, globalWetness);
    tel.surface = trackInfo.surface;
    tel.wetnessFactor = trackInfo.wetnessFactor;

    const dirDot = fwdX * trackInfo.tangent.x + fwdZ * trackInfo.tangent.z;
    tel.wrongWay = tel.speedKmh > 18 && dirDot < -0.35;

    let surfaceGrip = 1.0;
    let surfaceDrag = 0.0;
    if (trackInfo.surface === 'puddle') {
      surfaceGrip = 0.88;
      surfaceDrag = 0.08;
    } else if (trackInfo.surface === 'kerb') {
      surfaceGrip = 0.94;
      surfaceDrag = 0.05;
    } else if (trackInfo.surface === 'shoulder') {
      surfaceGrip = 0.78;
      surfaceDrag = 0.55;
    }

    // Nitro boost
    const canNitro = input.nitro && tel.nitro > 0.02 && input.throttle > 0.1 && forwardSpeed > 3;
    tel.nitroActive = canNitro;
    if (canNitro) {
      tel.nitro = Math.max(0, tel.nitro - dt * 0.28);
    } else {
      tel.nitro = Math.min(1, tel.nitro + dt * 0.05);
    }

    // Longitudinal forces
    const maxSpeedMs = (handling.maxSpeedKmh / 3.6) * (canNitro ? 1.14 : 1.0);
    const speedRatio = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / maxSpeedMs, 0, 1.2);
    const torqueFalloff = Math.max(0.2, 1.0 - speedRatio * 0.62);

    let accel = 0;
    let braking = false;
    if (input.throttle > 0) {
      const nitroBoost = canNitro ? handling.nitroMultiplier : 1.0;
      accel += input.throttle * handling.engineForce * torqueFalloff * nitroBoost;
    }

    if (input.brake > 0) {
      if (forwardSpeed > 1.2) {
        accel -= input.brake * handling.brakeForce;
        braking = true;
      } else {
        accel -= input.brake * 18.0;
      }
    }

    if (input.handbrake) {
      braking = true;
      if (forwardSpeed > 2) {
        accel -= 9.0;
      }
    }

    // Smooth stopping deadzone so car never creeps or jitters at rest
    if (Math.abs(forwardSpeed) < 0.25 && input.throttle === 0 && input.brake === 0) {
      forwardSpeed *= 0.8;
      if (Math.abs(forwardSpeed) < 0.03) forwardSpeed = 0;
    }

    const aeroDrag = 0.002 * forwardSpeed * Math.abs(forwardSpeed) + (0.32 + surfaceDrag) * forwardSpeed;
    forwardSpeed += (accel - aeroDrag) * dt;
    forwardSpeed = THREE.MathUtils.clamp(forwardSpeed, -18, maxSpeedMs);

    // Progressive speed-sensitive steering
    const speedFactor = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / 7.5, 0, 1);
    const highSpeedDamp = 1.0 / (1.0 + Math.abs(forwardSpeed) * 0.021);
    const maxSteerAngle = 0.48 * highSpeedDamp + 0.14;
    const targetSteerAngle = -input.steer * maxSteerAngle;
    tel.steerAngle += (targetSteerAngle - tel.steerAngle) * Math.min(1, dt * 14);

    // Controllable drift engagement with automatic spin-out stabilization
    const absLat = Math.abs(lateralSpeed);
    const driftTrigger =
      forwardSpeed > 12 &&
      (input.handbrake || (absLat > 4.6 && Math.abs(input.steer) > 0.3));

    if (driftTrigger) {
      this.driftHoldTimer = 0.24;
    } else {
      this.driftHoldTimer = Math.max(0, this.driftHoldTimer - dt);
    }

    const isDriftPhysics = this.driftHoldTimer > 0 && forwardSpeed > 8;
    const baseLatGrip = input.handbrake
      ? handling.handbrakeGrip
      : isDriftPhysics
        ? handling.driftLateralGrip
        : handling.lateralGrip;

    const downforceBonus = 1.0 + handling.downforce * forwardSpeed * forwardSpeed * 0.12;
    const effectiveLatGrip = baseLatGrip * surfaceGrip * downforceBonus;

    const reverseSign = forwardSpeed >= -0.2 ? 1 : -1;
    const yawBoost = isDriftPhysics ? Math.min(handling.driftYawAssist, 1.32) : 1.0;
    const targetYawRate =
      -input.steer * handling.steerSpeed * speedFactor * highSpeedDamp * yawBoost * reverseSign;

    this.angularVelocity += (targetYawRate - this.angularVelocity) * Math.min(1, dt * 9.5);
    tel.heading += this.angularVelocity * dt;

    // Smooth lateral tire grip decay + bounded drift slip
    const slipDecay = Math.exp(-effectiveLatGrip * dt);
    lateralSpeed *= slipDecay;
    if (isDriftPhysics && Math.abs(input.steer) > 0.12) {
      lateralSpeed += -input.steer * Math.min(forwardSpeed * 0.13, 4.8) * dt * 2.0;
    }
    // Clamp max lateral slip so car never uncontrollably snaps 180°
    const maxLat = Math.max(3.5, Math.abs(forwardSpeed) * 0.52);
    lateralSpeed = THREE.MathUtils.clamp(lateralSpeed, -maxLat, maxLat);

    // Reconstruct world velocity
    const newSin = Math.sin(tel.heading);
    const newCos = Math.cos(tel.heading);
    tel.velocity.x = newSin * forwardSpeed - newCos * lateralSpeed;
    tel.velocity.z = newCos * forwardSpeed + newSin * lateralSpeed;

    tel.position.x += tel.velocity.x * dt;
    tel.position.z += tel.velocity.z * dt;
    tel.position.y = 0;

    // Smooth tangential barrier slide (NO pinball jitter!)
    const postTrack = this.track.queryPoint(tel.position.x, tel.position.z, globalWetness);
    if (postTrack.hitWall) {
      tel.position.x += postTrack.wallNormalX * postTrack.penetration;
      tel.position.z += postTrack.wallNormalZ * postTrack.penetration;

      const vn = tel.velocity.x * postTrack.wallNormalX + tel.velocity.z * postTrack.wallNormalZ;
      if (vn < 0) {
        const impactSpeed = -vn;
        // Remove inward velocity cleanly + very gentle 6% cushion instead of violent bounce
        tel.velocity.x -= 1.06 * vn * postTrack.wallNormalX;
        tel.velocity.z -= 1.06 * vn * postTrack.wallNormalZ;
        tel.velocity.multiplyScalar(0.94);

        // Gently align car nose along guardrail so it glides cleanly instead of snagging
        const wallYaw = Math.atan2(postTrack.tangent.x, postTrack.tangent.z);
        const alignedYaw = dirDot >= 0 ? wallYaw : wallYaw + Math.PI;
        tel.heading = lerpAngle(tel.heading, alignedYaw, Math.min(1, dt * 4.5));
        this.angularVelocity *= 0.6;

        if (impactSpeed > 2.8) {
          this.events.impactIntensity = THREE.MathUtils.clamp(impactSpeed / 22, 0.12, 0.85);
          this.events.impactPoint.set(
            tel.position.x - postTrack.wallNormalX * 0.95,
            0.52,
            tel.position.z - postTrack.wallNormalZ * 0.95,
          );
          if (impactSpeed > 9) {
            tel.activeDriftPoints = 0;
            tel.driftMultiplier = 1;
          }
        }
      }
    }

    // Telemetry
    tel.forwardSpeed = forwardSpeed;
    tel.lateralSpeed = lateralSpeed;
    tel.speedMs = Math.hypot(tel.velocity.x, tel.velocity.z);
    tel.speedKmh = tel.speedMs * 3.6;
    tel.braking = braking;
    tel.wheelSpinAngle += (forwardSpeed / 0.36) * dt;

    const slipAngleRad =
      tel.speedMs > 4 ? Math.atan2(Math.abs(lateralSpeed), Math.max(2, Math.abs(forwardSpeed))) : 0;
    tel.driftAngleDeg = THREE.MathUtils.radToDeg(slipAngleRad);
    tel.drifting = tel.speedKmh > 35 && tel.driftAngleDeg > 10.5;
    tel.slipRatio = THREE.MathUtils.clamp(
      (tel.driftAngleDeg - 6) / 28 + (input.handbrake && tel.speedMs > 6 ? 0.4 : 0),
      0,
      1,
    );

    if (tel.drifting) {
      const rate = tel.driftAngleDeg * (tel.speedKmh / 90) * 14;
      tel.activeDriftPoints += rate * dt;
      tel.driftMultiplier = Math.min(5, 1 + Math.floor(tel.activeDriftPoints / 450));
      tel.nitro = Math.min(1, tel.nitro + dt * 0.14);
    } else if (tel.activeDriftPoints > 0) {
      tel.driftScore += Math.round(tel.activeDriftPoints * tel.driftMultiplier);
      tel.activeDriftPoints = 0;
      tel.driftMultiplier = 1;
    }

    // 6-speed gearbox & RPM
    let gear = 1;
    if (forwardSpeed < -0.5) {
      gear = -1;
    } else {
      for (let g = 1; g <= 6; g++) {
        if (tel.speedKmh >= GEAR_SPEED_THRESHOLDS[g - 1]) gear = g;
      }
    }

    if (gear !== this.prevGear && gear > 0 && this.prevGear > 0) {
      this.events.gearShifted = true;
      if (tel.speedKmh > 55) {
        this.events.backfireIntensity = Math.max(this.events.backfireIntensity, 0.85);
      }
    }
    if (this.prevThrottle > 0.7 && input.throttle < 0.1 && tel.rpm > 6200) {
      this.events.backfireIntensity = Math.max(this.events.backfireIntensity, 0.65);
    }
    if (canNitro) {
      this.events.backfireIntensity = Math.max(this.events.backfireIntensity, 1.0);
    }
    this.prevGear = gear;
    this.prevThrottle = input.throttle;
    tel.gear = gear;

    const lowSpeed = gear > 0 ? GEAR_SPEED_THRESHOLDS[gear - 1] : 0;
    const highSpeed = gear > 0 ? GEAR_SPEED_THRESHOLDS[gear] : 55;
    const gearFrac = THREE.MathUtils.clamp((tel.speedKmh - lowSpeed) / Math.max(10, highSpeed - lowSpeed), 0, 1);
    const targetRpm =
      1150 +
      gearFrac * 6850 +
      (tel.drifting ? 600 : 0) +
      (canNitro ? 500 : 0) +
      (tel.speedKmh < 3 && input.throttle > 0 ? 1700 : 0);
    tel.rpm += (THREE.MathUtils.clamp(targetRpm, 1100, 8600) - tel.rpm) * Math.min(1, dt * 11);

    // Smooth, refined weight-transfer suspension (heavily damped so zero chassis jitter!)
    const longAccel = THREE.MathUtils.clamp((forwardSpeed - this.prevForwardSpeed) / dt, -30, 30);
    this.prevForwardSpeed = forwardSpeed;

    const targetPitch = THREE.MathUtils.clamp(-longAccel * 0.0016, -0.04, 0.04) * handling.suspensionPitch;
    const targetRoll =
      THREE.MathUtils.clamp(this.angularVelocity * forwardSpeed * 0.0019, -0.055, 0.055) *
      handling.suspensionRoll;
    const kerbRumble =
      trackInfo.surface === 'kerb' && tel.speedMs > 8
        ? Math.sin(tel.wheelSpinAngle * 2.4) * 0.014
        : 0;

    this.pitchVel += ((targetPitch - tel.bodyPitch) * 48 - this.pitchVel * 11.5) * dt;
    tel.bodyPitch += this.pitchVel * dt;

    this.rollVel += ((targetRoll - tel.bodyRoll) * 46 - this.rollVel * 11.0) * dt;
    tel.bodyRoll += this.rollVel * dt;

    this.heaveVel += ((kerbRumble - tel.bodyHeave) * 65 - this.heaveVel * 14.0) * dt;
    tel.bodyHeave += this.heaveVel * dt;

    this.updateCheckpoints(postTrack.t);
  }

  private updateCheckpoints(trackT: number): void {
    const count = this.track.checkpointCount;
    const targetT = this.nextCheckpoint / count;
    let deltaT = trackT - targetT;
    if (deltaT > 0.5) deltaT -= 1;
    if (deltaT < -0.5) deltaT += 1;

    if (deltaT >= 0 && deltaT < 0.14) {
      this.telemetry.checkpointIndex = this.nextCheckpoint;
      this.checkpointsHitThisLap += 1;
      this.events.checkpointPassed = true;

      if (this.nextCheckpoint === 0 && this.checkpointsHitThisLap >= count) {
        if (this.telemetry.bestLapTime === null || this.telemetry.lapTime < this.telemetry.bestLapTime) {
          this.telemetry.bestLapTime = this.telemetry.lapTime;
        }
        this.telemetry.lap += 1;
        this.telemetry.lapTime = 0;
        this.checkpointsHitThisLap = 0;
        this.events.lapCompleted = true;
      }

      this.nextCheckpoint = (this.nextCheckpoint + 1) % count;
    }
  }
}
