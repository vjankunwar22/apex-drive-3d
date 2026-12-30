import {
  BIOME_PRESETS,
  HANDLING_PRESETS,
  PAINT_PRESETS,
  type BiomeId,
  type CameraModeId,
  type ColorGradingLook,
  type GraphicsSettings,
  type HandlingModeId,
  type PaintPresetId,
} from '../types/config';
import type { ChowkInfo, TrackSpline } from '../core/TrackSpline';
import type { VehicleTelemetry } from '../physics/VehiclePhysics';

export interface HudCallbacks {
  onSelectBiome: (id: BiomeId) => void;
  onSelectHandling: (id: HandlingModeId) => void;
  onSelectPaint: (id: PaintPresetId) => void;
  onCycleCamera: () => void;
  onToggleHeadlights: () => void;
  onToggleMute: () => void;
  onReset: () => void;
  onStartPlay: () => void;
  onResume: () => void;
  onTeleportChowk: (chowkId: string) => void;
  onSettingsChanged: () => void;
}

const CAMERA_LABELS: Record<CameraModeId, string> = {
  chase: 'Chase',
  bumper: 'Bumper',
  hood: 'Hood',
  cinematic: 'Photo Orbit',
};

const MINIMAP_LABEL_IDS = new Set([
  'kalanki',
  'gongabu',
  'maharajgunj',
  'chabahil',
  'airport',
  'koteshwor',
  'gwarko',
  'satdobato',
  'balkhu',
]);

function formatLapTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds * 100) % 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(tenths).padStart(2, '0')}`;
}

export class Hud {
  private readonly speedEl = document.querySelector<HTMLElement>('#hud-speed')!;
  private readonly gearEl = document.querySelector<HTMLElement>('#hud-gear')!;
  private readonly rpmArcEl = document.querySelector<SVGPathElement>('#hud-rpm-arc')!;
  private readonly nitroFillEl = document.querySelector<HTMLElement>('#hud-nitro-fill')!;
  private readonly lapEl = document.querySelector<HTMLElement>('#hud-lap')!;
  private readonly lapTimeEl = document.querySelector<HTMLElement>('#hud-lap-time')!;
  private readonly bestLapEl = document.querySelector<HTMLElement>('#hud-best-lap')!;
  private readonly driftTotalEl = document.querySelector<HTMLElement>('#hud-drift-score')!;
  private readonly driftBannerEl = document.querySelector<HTMLElement>('#drift-banner')!;
  private readonly driftPointsEl = document.querySelector<HTMLElement>('#drift-points')!;
  private readonly driftMultEl = document.querySelector<HTMLElement>('#drift-mult')!;
  private readonly driftAngleEl = document.querySelector<HTMLElement>('#drift-angle')!;
  private readonly surfacePillEl = document.querySelector<HTMLElement>('#hud-surface')!;
  private readonly fpsEl = document.querySelector<HTMLElement>('#hud-fps')!;
  private readonly chowkNameEl = document.querySelector<HTMLElement>('#hud-chowk-name')!;
  private readonly chowkLandmarkEl = document.querySelector<HTMLElement>('#hud-chowk-landmark')!;
  private readonly chowkNextEl = document.querySelector<HTMLElement>('#hud-chowk-next')!;
  private readonly spaceDriftKeyEl = document.querySelector<HTMLElement>('#kbd-space-drift')!;
  private readonly shiftNitroKeyEl = document.querySelector<HTMLElement>('#kbd-shift-nitro')!;
  private readonly wrongWayEl = document.querySelector<HTMLElement>('#wrong-way-alert')!;
  private readonly cameraBtnEl = document.querySelector<HTMLButtonElement>('#btn-camera')!;
  private readonly lightsBtnEl = document.querySelector<HTMLButtonElement>('#btn-lights')!;
  private readonly muteBtnEl = document.querySelector<HTMLButtonElement>('#btn-mute')!;
  private readonly labDrawerEl = document.querySelector<HTMLElement>('#graphics-lab')!;
  private readonly routeDrawerEl = document.querySelector<HTMLElement>('#route-drawer')!;
  private readonly startOverlayEl = document.querySelector<HTMLElement>('#start-overlay')!;
  private readonly pauseOverlayEl = document.querySelector<HTMLElement>('#pause-overlay')!;
  private readonly toastEl = document.querySelector<HTMLElement>('#hud-toast')!;
  private readonly minimapCanvas = document.querySelector<HTMLCanvasElement>('#ktm-minimap');
  private readonly minimapCtx: CanvasRenderingContext2D | null;

  private readonly mapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  private toastTimer = 0;
  private labOpen = false;
  private routeMapOpen = false;
  private readonly rpmArcLength = 248;

  constructor(
    private readonly track: TrackSpline,
    private readonly settings: GraphicsSettings,
    private readonly callbacks: HudCallbacks,
  ) {
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;

    // Precompute exact bounding box of Kathmandu Ring Road for crisp North-up GPS rendering
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of track.samples) {
      if (s.position.x < minX) minX = s.position.x;
      if (s.position.x > maxX) maxX = s.position.x;
      if (s.position.z < minZ) minZ = s.position.z;
      if (s.position.z > maxZ) maxZ = s.position.z;
    }
    this.mapBounds = { minX, maxX, minZ, maxZ };

    this.buildPresetButtons();
    this.buildGraphicsLabControls();
    this.buildRouteChowkList();
    this.bindTopBarActions();
  }

  private buildPresetButtons(): void {
    const biomeContainer = document.querySelector<HTMLElement>('#biome-pills');
    if (biomeContainer) {
      biomeContainer.innerHTML = '';
      (Object.keys(BIOME_PRESETS) as BiomeId[]).forEach((id) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill-btn';
        btn.dataset.biome = id;
        btn.textContent =
          id === 'golden-twilight' ? 'Twilight' : id === 'tokyo-night' ? 'Night Rain' : 'Valley Mist';
        btn.addEventListener('click', () => this.callbacks.onSelectBiome(id));
        biomeContainer.appendChild(btn);
      });
    }

    const handlingContainer = document.querySelector<HTMLElement>('#handling-pills');
    if (handlingContainer) {
      handlingContainer.innerHTML = '';
      (Object.keys(HANDLING_PRESETS) as HandlingModeId[]).forEach((id) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill-btn';
        btn.dataset.handling = id;
        btn.textContent =
          id === 'simcade-drift' ? 'Drift' : id === 'strict-grip' ? 'Grip Sim' : 'Arcade Mix';
        btn.addEventListener('click', () => this.callbacks.onSelectHandling(id));
        handlingContainer.appendChild(btn);
      });
    }

    const paintContainer = document.querySelector<HTMLElement>('#paint-swatches');
    if (paintContainer) {
      paintContainer.innerHTML = '';
      (Object.keys(PAINT_PRESETS) as PaintPresetId[]).forEach((id) => {
        const p = PAINT_PRESETS[id];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'swatch-btn';
        btn.dataset.paint = id;
        btn.title = p.label;
        btn.style.background = p.swatch;
        btn.addEventListener('click', () => this.callbacks.onSelectPaint(id));
        paintContainer.appendChild(btn);
      });
    }
  }

  private buildRouteChowkList(): void {
    const list = document.querySelector<HTMLElement>('#route-chowk-list');
    if (!list) return;
    list.innerHTML = '';

    this.track.chowks.forEach((chowk, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chowk-item';
      btn.dataset.chowkId = chowk.id;
      btn.innerHTML = `
        <span class="chowk-num">${String(idx + 1).padStart(2, '0')}</span>
        <div class="chowk-meta">
          <strong>${chowk.name}</strong>
          <span>${chowk.landmarkName}</span>
        </div>
        <em class="chowk-go">GO ▸</em>
      `;
      btn.addEventListener('click', () => {
        this.callbacks.onTeleportChowk(chowk.id);
        this.setRouteMapOpen(false);
      });
      list.appendChild(btn);
    });
  }

  private bindTopBarActions(): void {
    this.cameraBtnEl?.addEventListener('click', () => this.callbacks.onCycleCamera());
    this.lightsBtnEl?.addEventListener('click', () => this.callbacks.onToggleHeadlights());
    this.muteBtnEl?.addEventListener('click', () => this.callbacks.onToggleMute());
    document.querySelector('#btn-reset')?.addEventListener('click', () => this.callbacks.onReset());
    document.querySelector('#btn-lab')?.addEventListener('click', () => this.toggleGraphicsLab());
    document.querySelector('#btn-lab-close')?.addEventListener('click', () => this.setGraphicsLabOpen(false));
    document.querySelector('#btn-map')?.addEventListener('click', () => this.toggleRouteMap());
    document.querySelector('#btn-route-close')?.addEventListener('click', () => this.setRouteMapOpen(false));
    document.querySelector('#minimap-wrap')?.addEventListener('click', () => this.toggleRouteMap());
    document.querySelector('#btn-start-drive')?.addEventListener('click', () => this.callbacks.onStartPlay());
    document.querySelector('#btn-resume')?.addEventListener('click', () => this.callbacks.onResume());
    document.querySelector('#btn-pause-reset')?.addEventListener('click', () => {
      this.callbacks.onReset();
      this.callbacks.onResume();
    });
  }

  private buildGraphicsLabControls(): void {
    const body = document.querySelector<HTMLElement>('#graphics-lab-body');
    if (!body) return;
    body.innerHTML = '';

    const addPillar = (
      num: number,
      title: string,
      toggleKey: keyof GraphicsSettings,
      controls: Array<{
        label: string;
        key: keyof GraphicsSettings;
        min: number;
        max: number;
        step: number;
      }>,
      extraSelect?: {
        label: string;
        key: keyof GraphicsSettings;
        options: Array<{ value: ColorGradingLook; label: string }>;
      },
    ) => {
      const card = document.createElement('div');
      card.className = 'pillar-card';

      const header = document.createElement('div');
      header.className = 'pillar-header';

      const name = document.createElement('span');
      name.className = 'pillar-title';
      name.innerHTML = `<em>${String(num).padStart(2, '0')}</em> ${title}`;

      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'switch';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(this.settings[toggleKey]);
      checkbox.dataset.settingKey = String(toggleKey);
      checkbox.addEventListener('change', () => {
        (this.settings as unknown as Record<string, unknown>)[toggleKey] = checkbox.checked;
        this.callbacks.onSettingsChanged();
      });
      const sliderSpan = document.createElement('span');
      sliderSpan.className = 'switch-track';
      toggleLabel.append(checkbox, sliderSpan);

      header.append(name, toggleLabel);
      card.appendChild(header);

      for (const ctrl of controls) {
        const row = document.createElement('div');
        row.className = 'pillar-slider-row';
        const lbl = document.createElement('span');
        lbl.textContent = ctrl.label;
        const val = document.createElement('code');
        const initialVal = Number(this.settings[ctrl.key]);
        val.textContent = ctrl.step < 0.001 ? initialVal.toFixed(5) : initialVal.toFixed(2);
        val.dataset.valFor = String(ctrl.key);

        const input = document.createElement('input');
        input.type = 'range';
        input.min = String(ctrl.min);
        input.max = String(ctrl.max);
        input.step = String(ctrl.step);
        input.value = String(initialVal);
        input.dataset.settingKey = String(ctrl.key);
        input.addEventListener('input', () => {
          const numVal = parseFloat(input.value);
          (this.settings as unknown as Record<string, unknown>)[ctrl.key] = numVal;
          val.textContent = ctrl.step < 0.001 ? numVal.toFixed(5) : numVal.toFixed(2);
          this.callbacks.onSettingsChanged();
        });

        row.append(lbl, input, val);
        card.appendChild(row);
      }

      if (extraSelect) {
        const row = document.createElement('div');
        row.className = 'pillar-slider-row';
        const lbl = document.createElement('span');
        lbl.textContent = extraSelect.label;
        const sel = document.createElement('select');
        sel.className = 'lab-select';
        sel.dataset.settingKey = String(extraSelect.key);
        for (const opt of extraSelect.options) {
          const o = document.createElement('option');
          o.value = opt.value;
          o.textContent = opt.label;
          if (this.settings[extraSelect.key] === opt.value) o.selected = true;
          sel.appendChild(o);
        }
        sel.addEventListener('change', () => {
          (this.settings as unknown as Record<string, unknown>)[extraSelect.key] = sel.value;
          this.callbacks.onSettingsChanged();
        });
        row.append(lbl, sel);
        card.appendChild(row);
      }

      body.appendChild(card);
    };

    addPillar(1, 'Displacement Map', 'displacementEnabled', [
      { label: 'Relief Scale', key: 'displacementScale', min: 0, max: 1.2, step: 0.05 },
    ]);
    addPillar(2, 'Clear Coat', 'clearCoatEnabled', [
      { label: 'Lacquer Coat', key: 'clearCoatIntensity', min: 0, max: 1, step: 0.05 },
      { label: 'Coat Rough', key: 'clearCoatRoughness', min: 0.01, max: 0.4, step: 0.01 },
    ]);
    addPillar(3, 'Ambient Occlusion', 'aoEnabled', [
      { label: 'AO Intensity', key: 'aoIntensity', min: 0, max: 1.5, step: 0.05 },
      { label: 'GTAO Radius', key: 'aoRadius', min: 0.2, max: 1.6, step: 0.05 },
    ]);
    addPillar(4, 'HDRI Sky & IBL', 'hdriEnabled', [
      { label: 'IBL Strength', key: 'hdriEnvIntensity', min: 0.2, max: 2.0, step: 0.05 },
      { label: 'Sun Elev (°)', key: 'sunElevation', min: -4, max: 48, step: 0.5 },
    ]);
    addPillar(5, 'Roughness Map', 'roughnessMapEnabled', [
      { label: 'Road Wetness', key: 'roadWetness', min: 0, max: 1, step: 0.02 },
    ]);
    addPillar(6, 'Planar Reflection', 'planarReflectionEnabled', [
      { label: 'Mirror Blend', key: 'planarReflectionIntensity', min: 0, max: 1, step: 0.02 },
    ]);
    addPillar(7, 'Particle System', 'particlesEnabled', [
      { label: 'FX Density', key: 'particleDensity', min: 0.2, max: 1.6, step: 0.1 },
    ]);
    addPillar(8, 'Volumetric Fog', 'volumetricFogEnabled', [
      { label: 'Mist Density', key: 'fogDensity', min: 0, max: 0.014, step: 0.0005 },
      { label: 'Light Shafts', key: 'volumetricBeamIntensity', min: 0, max: 1.4, step: 0.05 },
    ]);
    addPillar(9, 'Depth of Field', 'dofEnabled', [
      { label: 'Aperture', key: 'dofAperture', min: 0.00002, max: 0.0006, step: 0.00002 },
    ]);
    addPillar(
      10,
      'Color Grading & HDR',
      'colorGradingEnabled',
      [
        { label: 'Exposure', key: 'exposure', min: 0.5, max: 1.35, step: 0.02 },
        { label: 'HDR Bloom', key: 'bloomStrength', min: 0, max: 0.5, step: 0.02 },
        { label: 'Vignette', key: 'vignette', min: 0, max: 0.85, step: 0.02 },
      ],
      {
        label: 'Cinema Look',
        key: 'colorGradingLook',
        options: [
          { value: 'filmic-golden', label: 'Filmic Golden' },
          { value: 'tokyo-neon', label: 'Night Neon' },
          { value: 'alpine-neutral', label: 'Valley Neutral' },
          { value: 'raw-sim', label: 'Raw Sim' },
        ],
      },
    );
  }

  syncControlsFromSettings(): void {
    const inputs = this.labDrawerEl.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-setting-key]');
    inputs.forEach((el) => {
      const key = el.dataset.settingKey as keyof GraphicsSettings;
      const val = this.settings[key];
      if (el instanceof HTMLInputElement && el.type === 'checkbox') {
        el.checked = Boolean(val);
      } else {
        el.value = String(val);
        const readout = this.labDrawerEl.querySelector<HTMLElement>(`[data-val-for="${key}"]`);
        if (readout && typeof val === 'number') {
          readout.textContent = Number((el as HTMLInputElement).step) < 0.001 ? val.toFixed(5) : val.toFixed(2);
        }
      }
    });
  }

  syncActivePresets(
    biome: BiomeId,
    handling: HandlingModeId,
    paint: PaintPresetId,
    camera: CameraModeId,
    headlightsOn: boolean,
    muted: boolean,
  ): void {
    document.querySelectorAll<HTMLButtonElement>('[data-biome]').forEach((b) => {
      b.classList.toggle('active', b.dataset.biome === biome);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-handling]').forEach((b) => {
      b.classList.toggle('active', b.dataset.handling === handling);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-paint]').forEach((b) => {
      b.classList.toggle('active', b.dataset.paint === paint);
    });
    if (this.cameraBtnEl) this.cameraBtnEl.textContent = `Cam: ${CAMERA_LABELS[camera]}`;
    if (this.lightsBtnEl) {
      this.lightsBtnEl.classList.toggle('active', headlightsOn);
      this.lightsBtnEl.textContent = headlightsOn ? 'Lights ON' : 'Lights OFF';
    }
    if (this.muteBtnEl) {
      this.muteBtnEl.textContent = muted ? 'Audio OFF' : 'Audio ON';
    }
  }

  toggleGraphicsLab(): void {
    this.setGraphicsLabOpen(!this.labOpen);
  }

  setGraphicsLabOpen(open: boolean): void {
    this.labOpen = open;
    if (open) this.setRouteMapOpen(false);
    this.labDrawerEl?.classList.toggle('open', open);
    document.body.classList.toggle('drawer-open', this.labOpen || this.routeMapOpen);
    document.querySelector('#btn-lab')?.classList.toggle('active', open);
  }

  toggleRouteMap(): void {
    this.setRouteMapOpen(!this.routeMapOpen);
  }

  setRouteMapOpen(open: boolean): void {
    this.routeMapOpen = open;
    if (open) {
      this.labOpen = false;
      this.labDrawerEl?.classList.remove('open');
      document.querySelector('#btn-lab')?.classList.remove('active');
    }
    this.routeDrawerEl?.classList.toggle('open', open);
    document.body.classList.toggle('drawer-open', this.labOpen || this.routeMapOpen);
    document.querySelector('#btn-map')?.classList.toggle('active', open);
  }

  setStartOverlayVisible(visible: boolean): void {
    this.startOverlayEl?.classList.toggle('hidden', !visible);
  }

  setPauseOverlayVisible(visible: boolean): void {
    this.pauseOverlayEl?.classList.toggle('hidden', !visible);
  }

  showToast(message: string): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.add('visible');
    this.toastTimer = 2.1;
  }

  update(
    tel: VehicleTelemetry,
    fps: number,
    dt: number,
    currentChowk: ChowkInfo,
    nextChowk: ChowkInfo,
    distToNextMeters: number,
    spaceHeld: boolean,
    shiftHeld: boolean,
  ): void {
    if (this.speedEl) this.speedEl.textContent = String(Math.round(tel.speedKmh));
    if (this.gearEl) this.gearEl.textContent = tel.gear === -1 ? 'R' : String(tel.gear);

    if (this.rpmArcEl) {
      const rpmFrac = Math.max(0, Math.min(1, (tel.rpm - 1000) / 7600));
      const offset = this.rpmArcLength * (1 - rpmFrac);
      this.rpmArcEl.style.strokeDashoffset = String(offset);
      this.rpmArcEl.style.stroke = rpmFrac > 0.84 ? '#ff3b3b' : rpmFrac > 0.65 ? '#ff9f2e' : '#3ce6ff';
    }

    if (this.nitroFillEl) {
      this.nitroFillEl.style.width = `${Math.round(tel.nitro * 100)}%`;
      this.nitroFillEl.classList.toggle('burning', tel.nitroActive);
    }

    if (this.lapEl) this.lapEl.textContent = `LAP ${tel.lap}`;
    if (this.lapTimeEl) this.lapTimeEl.textContent = formatLapTime(tel.lapTime);
    if (this.bestLapEl) {
      this.bestLapEl.textContent = tel.bestLapTime !== null ? formatLapTime(tel.bestLapTime) : '--:--.--';
    }
    if (this.driftTotalEl) this.driftTotalEl.textContent = tel.driftScore.toLocaleString();

    // Real Kathmandu Chowk & Landmark Location Header
    if (this.chowkNameEl) this.chowkNameEl.textContent = currentChowk.name.toUpperCase();
    if (this.chowkLandmarkEl) this.chowkLandmarkEl.textContent = currentChowk.landmarkName;
    if (this.chowkNextEl) {
      // Scale distance to feel like real Ring Road km/m
      const realMeters = Math.round(distToNextMeters * 7.8);
      const distLabel = realMeters >= 1000 ? `${(realMeters / 1000).toFixed(1)} km` : `${realMeters} m`;
      this.chowkNextEl.textContent = `NEXT ▸ ${nextChowk.name} (${distLabel})`;
    }

    // Highlight active chowk inside Route Drawer
    if (this.routeMapOpen) {
      document.querySelectorAll<HTMLElement>('.chowk-item').forEach((el) => {
        el.classList.toggle('current', el.dataset.chowkId === currentChowk.id);
      });
    }

    // Tactile Spacebar Drift & Shift Nitro key indicators
    this.spaceDriftKeyEl?.classList.toggle('active-key', spaceHeld || tel.drifting);
    this.shiftNitroKeyEl?.classList.toggle('active-key', shiftHeld || tel.nitroActive);

    if (this.driftBannerEl) {
      const showDrift = tel.activeDriftPoints > 15;
      this.driftBannerEl.classList.toggle('visible', showDrift);
      if (showDrift) {
        if (this.driftPointsEl) this.driftPointsEl.textContent = `+${Math.round(tel.activeDriftPoints)}`;
        if (this.driftMultEl) this.driftMultEl.textContent = `${tel.driftMultiplier}x`;
        if (this.driftAngleEl) this.driftAngleEl.textContent = `${Math.round(tel.driftAngleDeg)}° DRIFT`;
      }
    }

    if (this.surfacePillEl) {
      this.surfacePillEl.textContent =
        tel.surface === 'puddle'
          ? 'WET PUDDLE'
          : tel.surface === 'kerb'
            ? 'RING RD KERB'
            : tel.surface === 'shoulder'
              ? 'SHOULDER'
              : 'CHAKRAPATH NH39';
      this.surfacePillEl.dataset.surface = tel.surface;
    }

    if (this.fpsEl) this.fpsEl.textContent = `${Math.round(fps)} FPS`;
    if (this.wrongWayEl) this.wrongWayEl.classList.toggle('visible', tel.wrongWay);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastEl?.classList.remove('visible');
      }
    }

    this.drawMinimap(tel, currentChowk.id);
  }

  private drawMinimap(tel: VehicleTelemetry, currentChowkId: string): void {
    if (!this.minimapCanvas || !this.minimapCtx) return;
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const pad = 22;
    const { minX, maxX, minZ, maxZ } = this.mapBounds;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offX = (w - spanX * scale) * 0.5;
    const offY = (h - spanZ * scale) * 0.5;

    const toPx = (wx: number, wz: number): [number, number] => [
      offX + (wx - minX) * scale,
      offY + (wz - minZ) * scale,
    ];

    ctx.clearRect(0, 0, w, h);

    // Subtle Kathmandu Valley grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let gx = 28; gx < w; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 28; gy < h; gy += 32) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // Draw exact Kathmandu Ring Road orbital loop
    ctx.beginPath();
    this.track.samples.forEach((s, i) => {
      const [px, py] = toPx(s.position.x, s.position.z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(60, 230, 255, 0.25)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#9be8ff';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Draw all 18 real Chowk markers & key area labels
    ctx.font = '700 8px Inter, sans-serif';
    ctx.textAlign = 'center';
    for (const c of this.track.chowks) {
      const [cx, cy] = toPx(c.worldPos.x, c.worldPos.z);
      const isCurrent = c.id === currentChowkId;
      ctx.beginPath();
      ctx.arc(cx, cy, isCurrent ? 3.8 : 2.1, 0, Math.PI * 2);
      ctx.fillStyle = isCurrent ? '#ff9a3c' : 'rgba(255,255,255,0.75)';
      ctx.fill();

      if (MINIMAP_LABEL_IDS.has(c.id)) {
        ctx.fillStyle = isCurrent ? '#ffd18c' : 'rgba(220,235,250,0.72)';
        const shortName = c.id === 'airport' ? 'TIA' : c.name.split(' ')[0];
        ctx.fillText(shortName, cx, cy - 5);
      }
    }

    // Rotating live player GT car arrow on the exact Ring Road map
    const [carX, carY] = toPx(tel.renderPosition.x, tel.renderPosition.z);
    ctx.save();
    ctx.translate(carX, carY);
    // World forward is (sin(h), cos(h)) where +Z is South (+Y on canvas) and +X is East (+X on canvas)
    const mapAngle = Math.atan2(Math.cos(tel.renderHeading), Math.sin(tel.renderHeading));
    ctx.rotate(mapAngle);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fillStyle = '#ff4b3a';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
}
