import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Engine } from '@babylonjs/core/Engines/engine';
import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Physics/v2/physicsEngineComponent';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/core/Shaders/default.vertex';
import '@babylonjs/core/Shaders/default.fragment';
import HavokPhysics from '@babylonjs/havok';
import havokWasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';
import type { TimeOfDay, WeatherState } from '../../../src/types/game';
import { buildFishMarketInterior, FishMarketRefs } from './fishMarketInterior';
import { HavokSportsCarController, HavokVehicleTelemetry, VehicleControlInput } from './havokVehicle';
import {
  BabylonWeatherDirector,
  createBabylonSkyFrame,
  hourForPreset,
  sampleBabylonSky,
  WEATHER_LABEL,
} from './skyAdapter';
import { BabylonWorldRefs, buildBabylonWorld } from './worldAdapter';

export interface PrototypeMetricsSnapshot {
  backend: 'WebGPU' | 'WebGL2';
  initMs: number;
  havokInitMs: number;
  firstFrameMs: number;
  fps: number;
  p50FrameMs: number;
  p95FrameMs: number;
  p99FrameMs: number;
  low1Fps: number;
  activeMeshes: number;
  totalMaterials: number;
  roadCount: number;
  medianCount: number;
  lampCount: number;
  worldHour: number;
  weather: WeatherState;
  weatherLabel: string;
  insideFishMarket: boolean;
  district: string;
  vehicle: HavokVehicleTelemetry;
  inspectorAvailable: boolean;
  inspectorOpen: boolean;
  benchRunning: boolean;
  benchResultSummary: string | null;
}

export class BabylonPrototypeApp {
  private readonly canvas: HTMLCanvasElement;
  private engine!: AbstractEngine;
  private scene!: Scene;
  private camera!: FreeCamera;
  private pipeline!: DefaultRenderingPipeline;
  private world!: BabylonWorldRefs;
  private fishMarket!: FishMarketRefs;
  private car!: HavokSportsCarController;
  private weather = new BabylonWeatherDirector();
  private skyFrame = createBabylonSkyFrame();

  private backend: 'WebGPU' | 'WebGL2' = 'WebGL2';
  private initMs = 0;
  private havokInitMs = 0;
  private firstFrameMs = 0;
  private worldHour = 18;
  private autoCycleTime = false;
  private elapsed = 0;

  private readonly frameHistory: number[] = [];
  private lastNow = performance.now();
  private camPos = new Vector3(-96, 4.5, 22);
  private camTarget = new Vector3(-96, 1.2, 12);

  private readonly keys = new Set<string>();
  private inspectorToken: { dispose: () => Promise<void> } | null = null;
  private benchActive = false;
  private benchElapsed = 0;
  private benchSamples: number[] = [];
  private benchResultSummary: string | null = null;
  private onTelemetry?: (snap: PrototypeMetricsSnapshot) => void;
  private hudTimer = 0;

  constructor(canvas: HTMLCanvasElement, onTelemetry?: (snap: PrototypeMetricsSnapshot) => void) {
    this.canvas = canvas;
    this.onTelemetry = onTelemetry;
  }

  async start(): Promise<void> {
    const t0 = performance.now();

    // 1. WebGPU-first with clean WebGL 2 fallback
    let webgpuOk = false;
    try {
      webgpuOk = await WebGPUEngine.IsSupportedAsync;
    } catch {
      webgpuOk = false;
    }

    if (webgpuOk) {
      try {
        const gpuEngine = new WebGPUEngine(this.canvas, {
          antialias: true,
          powerPreference: 'high-performance',
        });
        await gpuEngine.initAsync();
        this.engine = gpuEngine;
        this.backend = 'WebGPU';
      } catch {
        webgpuOk = false;
      }
    }

    if (!webgpuOk) {
      this.engine = new Engine(this.canvas, true, {
        preserveDrawingBuffer: false,
        stencil: true,
        powerPreference: 'high-performance',
        antialias: true,
      });
      this.backend = 'WebGL2';
    }

    this.scene = new Scene(this.engine);
    // Match Three.js right-handed Y-up coordinate space for 1:1 worldLayout reuse
    this.scene.useRightHandedSystem = true;

    // 2. Havok Physics initialization (explicit WASM URL for Vite dev & production)
    const tHavok = performance.now();
    const havokInstance = await HavokPhysics({
      locateFile: () => havokWasmUrl,
    });
    const havokPlugin = new HavokPlugin(true, havokInstance);
    this.scene.enablePhysics(new Vector3(0, -19.6, 0), havokPlugin);
    this.havokInitMs = Number((performance.now() - tHavok).toFixed(1));

    // 3. Camera + DefaultRenderingPipeline (replaces Three.js EffectComposer + UnrealBloom + FXAA + CoastalShader)
    this.camera = new FreeCamera('chaseCam', new Vector3(-96, 4.5, 22), this.scene);
    this.camera.minZ = 0.5;
    this.camera.maxZ = 3200;
    this.camera.fov = (60 * Math.PI) / 180;

    this.pipeline = new DefaultRenderingPipeline('budaiDefaultPipeline', true, this.scene, [this.camera]);
    this.pipeline.fxaaEnabled = true;
    this.pipeline.bloomEnabled = true;
    this.pipeline.bloomThreshold = 0.85;
    this.pipeline.bloomWeight = 0.28;
    this.pipeline.bloomKernel = 48;
    this.pipeline.imageProcessingEnabled = true;
    this.pipeline.imageProcessing.toneMappingEnabled = true;
    this.pipeline.imageProcessing.toneMappingType = 1; // ACES
    this.pipeline.imageProcessing.exposure = 1.08;
    this.pipeline.imageProcessing.contrast = 1.1;
    this.pipeline.imageProcessing.vignetteEnabled = true;
    this.pipeline.imageProcessing.vignetteWeight = 1.4;
    this.pipeline.imageProcessing.vignetteColor = new Color3(0.03, 0.05, 0.1).toColor4(1);

    // 4. Build worldLayout roads, sky, water, Fish Market interior, and Havok car
    this.world = buildBabylonWorld(this.scene);
    this.fishMarket = buildFishMarketInterior(this.scene, this.world.shadowGen);
    this.car = new HavokSportsCarController(this.scene, this.world.shadowGen);

    this.bindInputs();
    window.addEventListener('resize', this.handleResize);

    this.initMs = Number((performance.now() - t0).toFixed(1));
    this.lastNow = performance.now();

    let firstRendered = false;
    this.engine.runRenderLoop(() => {
      const now = performance.now();
      const rawDtMs = Math.max(0.5, now - this.lastNow);
      this.lastNow = now;
      const dt = Math.min(rawDtMs / 1000, 0.05);

      if (!firstRendered) {
        firstRendered = true;
        this.firstFrameMs = Number((now - t0).toFixed(1));
      }

      this.frameHistory.push(rawDtMs);
      if (this.frameHistory.length > 240) this.frameHistory.shift();

      this.stepFrame(dt, rawDtMs);
      this.scene.render();
    });
  }

  private stepFrame(dt: number, rawDtMs: number): void {
    this.elapsed += dt;
    if (this.autoCycleTime) {
      this.worldHour = (this.worldHour + dt * 0.35) % 24;
    }

    this.weather.update(dt);
    const grip = 1.0 - this.weather.levels.wetness * 0.36;
    this.car.setTireGrip(grip);

    sampleBabylonSky(this.skyFrame, this.worldHour, this.weather.levels, this.weather.flash);
    this.pipeline.bloomWeight = this.skyFrame.bloomWeight;

    const input = this.readControlInput(dt);
    const vehicleState = this.car.step(dt, input);

    const insideFishMarket = this.fishMarket.isInside(vehicleState.x, vehicleState.y, vehicleState.z);
    this.fishMarket.update(this.elapsed, vehicleState.x, vehicleState.y, vehicleState.z, this.skyFrame.signEmissive);

    // Smooth Chase Camera (zooms in smoothly when entering Fish Market interior)
    const dist = vehicleState.inVehicle ? 9.4 : insideFishMarket ? 4.8 : 6.2;
    const height = vehicleState.inVehicle ? 3.6 : insideFishMarket ? 2.25 : 2.7;
    const desiredCamPos = new Vector3(
      vehicleState.x - Math.sin(vehicleState.yaw) * dist,
      vehicleState.y + height,
      vehicleState.z - Math.cos(vehicleState.yaw) * dist
    );
    const desiredTarget = new Vector3(
      vehicleState.x + Math.sin(vehicleState.yaw) * 3.0,
      vehicleState.y + (vehicleState.inVehicle ? 0.9 : 1.35),
      vehicleState.z + Math.cos(vehicleState.yaw) * 3.0
    );
    const camLerp = 1 - Math.exp(-8.5 * dt);
    Vector3.LerpToRef(this.camPos, desiredCamPos, camLerp, this.camPos);
    Vector3.LerpToRef(this.camTarget, desiredTarget, camLerp, this.camTarget);
    this.camera.position.copyFrom(this.camPos);
    this.camera.setTarget(this.camTarget);

    this.world.update(
      dt,
      this.elapsed,
      this.camera.position,
      this.skyFrame,
      this.weather.levels.wetness,
      this.weather.levels.rain
    );

    if (this.benchActive) {
      this.benchElapsed += dt;
      this.benchSamples.push(rawDtMs);
      if (this.benchElapsed >= 5.0) {
        this.finishBenchmark();
      }
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.12) {
      this.hudTimer = 0;
      this.onTelemetry?.(this.getMetricsSnapshot(vehicleState, insideFishMarket));
    }
  }

  private readControlInput(dt: number): VehicleControlInput {
    if (this.benchActive) {
      // Deterministic 5s benchmark drive past Fish Market & Zhongshan Rd
      return {
        throttle: this.benchElapsed < 3.6,
        brake: this.benchElapsed >= 3.6 && this.benchElapsed < 4.5,
        left: this.benchElapsed > 1.2 && this.benchElapsed < 2.2,
        right: this.benchElapsed > 2.4 && this.benchElapsed < 3.2,
        handbrake: false,
        nitro: this.benchElapsed > 0.4 && this.benchElapsed < 1.5,
      };
    }
    void dt;
    return {
      throttle: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      brake: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      handbrake: this.keys.has('Space'),
      nitro: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };
  }

  private finishBenchmark(): void {
    this.benchActive = false;
    const stats = this.computePercentiles(this.benchSamples);
    this.benchResultSummary = `[${this.backend}] 5s 實測 (${this.benchSamples.length} frames): p50=${stats.p50}ms, p95=${stats.p95}ms, 1%low=${stats.low1Fps} FPS`;
  }

  private computePercentiles(samples: number[]): { p50: number; p95: number; p99: number; low1Fps: number; avgFps: number } {
    if (samples.length === 0) return { p50: 16.7, p95: 16.7, p99: 16.7, low1Fps: 60, avgFps: 60 };
    const sorted = [...samples].sort((a, b) => a - b);
    const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 16.7;
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 16.7;
    const p99 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))] ?? 16.7;
    const avgMs = samples.reduce((s, v) => s + v, 0) / samples.length;
    return {
      p50: Number(p50.toFixed(2)),
      p95: Number(p95.toFixed(2)),
      p99: Number(p99.toFixed(2)),
      low1Fps: Math.max(1, Math.round(1000 / Math.max(p99, 0.5))),
      avgFps: Math.max(1, Math.round(1000 / Math.max(avgMs, 0.5))),
    };
  }

  getMetricsSnapshot(vehicleState?: HavokVehicleTelemetry, insideFishMarket?: boolean): PrototypeMetricsSnapshot {
    const v = vehicleState ?? this.car.step(0, {
      throttle: false,
      brake: false,
      left: false,
      right: false,
      handbrake: false,
      nitro: false,
    });
    const inside = insideFishMarket ?? this.fishMarket.isInside(v.x, v.y, v.z);
    const pct = this.computePercentiles(this.frameHistory);
    return {
      backend: this.backend,
      initMs: this.initMs,
      havokInitMs: this.havokInitMs,
      firstFrameMs: this.firstFrameMs,
      fps: pct.avgFps,
      p50FrameMs: pct.p50,
      p95FrameMs: pct.p95,
      p99FrameMs: pct.p99,
      low1Fps: pct.low1Fps,
      activeMeshes: this.scene.getActiveMeshes().length,
      totalMaterials: this.scene.materials.length,
      roadCount: this.world.roadCount,
      medianCount: this.world.medianCount,
      lampCount: this.world.lampCount,
      worldHour: Number(this.worldHour.toFixed(2)),
      weather: this.weather.state,
      weatherLabel: WEATHER_LABEL[this.weather.state],
      insideFishMarket: inside,
      district: this.world.getDistrictAt(v.x, v.z, v.y),
      vehicle: v,
      inspectorAvailable: import.meta.env.DEV,
      inspectorOpen: this.inspectorToken !== null,
      benchRunning: this.benchActive,
      benchResultSummary: this.benchResultSummary,
    };
  }

  setTimePreset(tod: TimeOfDay | 'auto'): void {
    if (tod === 'auto') {
      this.autoCycleTime = !this.autoCycleTime;
      return;
    }
    this.autoCycleTime = false;
    this.worldHour = hourForPreset(tod);
  }

  setWeather(next: WeatherState): void {
    this.weather.force(next);
  }

  teleportPreset(spot: 'starter' | 'fish_market' | 'buxin_bridge' | 'hwy61'): void {
    if (spot === 'starter') {
      this.car.inVehicle = true;
      this.car.playerMesh.setEnabled(false);
      this.car.teleportTo(-96, 1.05, 12, -Math.PI / 2);
    } else if (spot === 'fish_market') {
      this.car.inVehicle = true;
      this.car.playerMesh.setEnabled(false);
      this.car.teleportTo(-68, 1.05, 10, Math.PI);
    } else if (spot === 'buxin_bridge') {
      this.car.inVehicle = true;
      this.car.playerMesh.setEnabled(false);
      this.car.teleportTo(-210, 1.1, 16, Math.PI);
    } else {
      this.car.inVehicle = true;
      this.car.playerMesh.setEnabled(false);
      this.car.teleportTo(1608, 12.6, 40, Math.PI);
    }
  }

  startBenchmark(): void {
    this.teleportPreset('starter');
    this.benchSamples = [];
    this.benchElapsed = 0;
    this.benchResultSummary = null;
    this.benchActive = true;
  }

  async toggleInspector(): Promise<void> {
    if (import.meta.env.DEV) {
      if (this.inspectorToken) {
        await this.inspectorToken.dispose();
        this.inspectorToken = null;
        return;
      }
      // Dynamically imported ONLY in DEV; stripped in production builds
      const { ShowInspector } = await import('@babylonjs/inspector');
      this.inspectorToken = ShowInspector(this.scene, { layoutMode: 'overlay' });
    }
  }

  private bindInputs(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (e.code === 'KeyF') {
      this.car.toggleEnterExit();
    } else if (e.code === 'F8' && import.meta.env.DEV) {
      void this.toggleInspector();
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly handleResize = (): void => {
    this.engine.resize();
  };

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);
    void this.inspectorToken?.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
