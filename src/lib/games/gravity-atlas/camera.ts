/**
 * Orbital camera rig for Gravity Atlas.
 *
 * The renderer looks at a point on the orbital plane from a spherical offset. The
 * rig keeps current and goal states and interpolates between them so camera work can
 * be tested without a WebGL context. The easing rates match the scene's frame loop.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface OrbitalCameraState {
  focus: Vec2;
  distance: number;
  azimuth: number;
  polar: number;
  lift: number;
  drift: number;
}

export interface OrbitalCameraOptions {
  minDistance?: number;
  maxDistance?: number;
  minPolar?: number;
  maxPolar?: number;
  focusRate?: number;
  angleRate?: number;
}

export interface OrbitalCameraPose {
  focus: Vec2;
  distance: number;
  azimuth: number;
  polar: number;
  lift: number;
  drift: number;
}

export interface OrbitPose {
  position: Vec3;
  lookAt: Vec3;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export class OrbitalCameraRig {
  private focus: Vec2;
  private focusGoal: Vec2;
  private distance: number;
  private distanceGoal: number;
  private azimuth: number;
  private azimuthGoal: number;
  private polar: number;
  private polarGoal: number;
  private lift: number;
  private drift: number;
  private reducedMotionState = false;
  minDistance: number;
  maxDistance: number;
  private readonly minPolar: number;
  private readonly maxPolar: number;
  private readonly focusRate: number;
  private readonly angleRate: number;

  constructor(state: OrbitalCameraState, options: OrbitalCameraOptions = {}) {
    this.minDistance = options.minDistance ?? 4;
    this.maxDistance = options.maxDistance ?? 2000;
    this.minPolar = options.minPolar ?? 0.12;
    this.maxPolar = options.maxPolar ?? 1.45;
    this.focusRate = options.focusRate ?? 7;
    this.angleRate = options.angleRate ?? 5;
    this.focus = { ...state.focus };
    this.focusGoal = { ...state.focus };
    this.distance = clamp(state.distance, this.minDistance, this.maxDistance);
    this.distanceGoal = this.distance;
    this.azimuth = state.azimuth;
    this.azimuthGoal = state.azimuth;
    this.polar = clamp(state.polar, this.minPolar, this.maxPolar);
    this.polarGoal = this.polar;
    this.lift = state.lift;
    this.drift = state.drift;
  }

  get pose(): OrbitalCameraPose {
    return {
      focus: { ...this.focus },
      distance: this.distance,
      azimuth: this.azimuth,
      polar: this.polar,
      lift: this.lift,
      drift: this.drift,
    };
  }

  get distanceTarget(): number {
    return this.distanceGoal;
  }

  /** Camera position and look-at in scene world: the orbital plane is y=0 and simulation y maps to -z. */
  cameraPose(): OrbitPose {
    const sinPolar = Math.sin(this.polar);
    const focusZ = -this.focus.y;
    return {
      position: {
        x: this.focus.x + this.distance * sinPolar * Math.sin(this.azimuth),
        y: this.distance * Math.cos(this.polar),
        z: focusZ + this.distance * sinPolar * Math.cos(this.azimuth),
      },
      lookAt: {
        x: this.focus.x,
        y: this.lift * this.distance,
        z: focusZ,
      },
    };
  }

  frame(x: number, y: number, distance: number, instant = false): void {
    this.focusGoal = { x, y };
    this.distanceGoal = clamp(distance, this.minDistance, this.maxDistance);
    if (instant) {
      this.focus = { x, y };
      this.distance = this.distanceGoal;
    }
  }

  follow(x: number, y: number): void {
    this.focusGoal = { x, y };
  }

  view(azimuth: number, polar: number, instant = false): void {
    this.azimuthGoal = azimuth;
    this.polarGoal = clamp(polar, this.minPolar, this.maxPolar);
    if (instant) {
      this.azimuth = azimuth;
      this.polar = this.polarGoal;
    }
  }

  orbit(dAzimuth: number, dPolar: number): void {
    this.view(this.azimuthGoal + dAzimuth, this.polarGoal + dPolar);
  }

  zoom(factor: number): void {
    if (Number.isNaN(factor)) return;
    const next = this.distanceGoal * factor;
    this.distanceGoal = clamp(
      Number.isFinite(next) ? next : next > 0 ? this.maxDistance : this.minDistance,
      this.minDistance,
      this.maxDistance,
    );
  }

  setLift(value: number): void {
    this.lift = value;
  }

  setDrift(value: number): void {
    this.drift = value;
  }

  setReducedMotion(value: boolean): void {
    this.reducedMotionState = value;
  }

  setMinDistance(value: number): void {
    this.minDistance = Math.min(this.maxDistance, value);
    if (this.distance < this.minDistance) this.distance = this.minDistance;
    if (this.distanceGoal < this.minDistance) this.distanceGoal = this.minDistance;
  }

  setMaxDistance(value: number): void {
    this.maxDistance = Math.max(this.minDistance, value);
    if (this.distance > this.maxDistance) this.distance = this.maxDistance;
    if (this.distanceGoal > this.maxDistance) this.distanceGoal = this.maxDistance;
  }

  get reducedMotion(): boolean { return this.reducedMotionState; }

  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (this.drift !== 0 && !this.reducedMotionState) this.azimuthGoal += this.drift * dt;

    const focusEase = 1 - Math.exp(-this.focusRate * dt);
    this.focus.x += (this.focusGoal.x - this.focus.x) * focusEase;
    this.focus.y += (this.focusGoal.y - this.focus.y) * focusEase;

    const angleEase = 1 - Math.exp(-this.angleRate * dt);
    this.azimuth += (this.azimuthGoal - this.azimuth) * angleEase;
    this.polar += (this.polarGoal - this.polar) * angleEase;
    if (this.distance > 0) this.distance *= Math.pow(this.distanceGoal / this.distance, angleEase);
  }
}