import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { createProceduralTextures, ProceduralTexturePack } from './textures';
import { buildTrack, BuiltTrack } from './tracks';
import {
  BUILDER_CELL,
  BUILDER_GRID_HALF,
  BuilderPiece,
  BuilderPieceType,
  CameraMode,
  CarId,
  CARS,
  GameScreen,
  HudSnapshot,
  LevelId,
  LEVELS,
  LightingTheme,
  MinimapEntity,
  TouchInputState,
} from './types';
import { createVehicleMesh, VehicleRig } from './vehicles';
import { VfxPool } from './vfx';

interface PoliceAgent {
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  angle: number;
  speed: number;
  vx: number;
  vz: number;
  stunTimer: number;
  seeingPlayer: boolean;
  sirenPhase: number;
  takedownCredited: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onCoinsChange: (delta: number) => void;
  onRaceFinish: (levelId: LevelId, score: number, time: number, coinsEarned: number, bonusCoins: number) => void;
  onBuilderChange: (pieces: BuilderPiece[]) => void;
}

const _tmpVec = new THREE.Vector3();
const _tmpCamPos = new THREE.Vector3();
const _tmpLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class StreetApexEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTexturePack;
  public readonly audio: SoundEngine;
  private vfx: VfxPool;
  private callbacks: EngineCallbacks;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private screen: GameScreen = 'intro';
  private activeLevelId: LevelId = 'street';
  private selectedCarId: CarId = 'sedan';
  private paintColor = '#cbd5e1';

  // Showcase / Intro / Garage
  private showroomGroup = new THREE.Group();
  private heroRig: VehicleRig | null = null;
  private garageOrbitYaw = 0.65;
  private garageOrbitPitch = 0.24;
  private garageDragging = false;
  private garageLastX = 0;
  private garageLastY = 0;
  private garageAutoSpin = true;

  // Racing state
  private track: BuiltTrack | null = null;
  private playerRig: VehicleRig | null = null;
  private playerX = 0;
  private playerY = 0;
  private playerZ = 0;
  private playerVx = 0;
  private playerVy = 0;
  private playerVz = 0;
  private playerAngle = 0;
  private playerSteer = 0;
  private wheelSpin = 0;
  private suspOffset = 0;
  private suspVel = 0;
  private pitchAngle = 0;
  private rollAngle = 0;
  private onGround = true;
  private airTime = 0;
  private prevOnRamp = false;

  private nitro = 100;
  private nitroActive = false;
  private wasNitroActive = false;
  private driftCombo = 0;
  private driftScoreAccum = 0;
  private isDrifting = false;
  private score = 0;
  private coinsEarned = 0;
  private elapsedRace = 0;
  private checkpointIdx = 0;
  private raceStatus: HudSnapshot['status'] = 'playing';
  private countdownTimer = 0;
  private lastCountdownInt = 4;
  private hitstopTimer = 0;
  private shakeStrength = 0;
  private cameraMode: CameraMode = 'near';
  private eventBanner = '';
  private eventBannerTone: HudSnapshot['eventBannerTone'] = 'info';
  private eventBannerTimer = 0;
  private wrongWay = false;

  // Police mode
  private policeUnits: PoliceAgent[] = [];
  private wantedStars = 0;
  private wantedHeat = 0;
  private escapeTimer = 0;
  private bustTimer = 0;
  private inPoliceSight = false;
  private takedowns = 0;
  private roadblockStage = 0;
  private policeSpawnTimer = 0;

  // Track builder
  private builderGroup = new THREE.Group();
  private builderPieces: BuilderPiece[] = [];
  private builderTool: BuilderPieceType = 'straight';
  private builderRot = 0;
  private builderErase = false;
  private builderYaw = 0.55;
  private builderDist = 115;
  private builderDragging = false;
  private builderDragMoved = false;
  private builderLastX = 0;
  private builderHoverCell: { gx: number; gz: number } | null = null;
  private builderGhost: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Inputs
  private keys = new Set<string>();
  private touch: TouchInputState = {
    left: false,
    right: false,
    gas: false,
    brake: false,
    handbrake: false,
    nitro: false,
  };

  // Loop management
  private frameId = 0;
  private lastTime = 0;
  private totalTime = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private smokeAccum = 0;
  private skidAccum = 0;

  // Dynamic coins tracking
  private totalCoinsRead = 500;
  private finalStats: HudSnapshot['finalStats'] | undefined;
  private getBestScore: (id: LevelId) => number = () => 0;

  constructor(
    container: HTMLElement,
    initialCar: CarId,
    initialPaint: string,
    initialMuted: boolean,
    initialCustomTrack: BuilderPiece[],
    callbacks: EngineCallbacks,
    getBestScore: (id: LevelId) => number
  ) {
    this.container = container;
    this.selectedCarId = initialCar;
    this.paintColor = initialPaint;
    this.builderPieces = initialCustomTrack.map((p) => ({ ...p }));
    this.callbacks = callbacks;
    this.getBestScore = getBestScore;

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      1200
    );

    // Mandatory Studio PMREM Environment Reflection
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x8bb8ff, 0x1e2433, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 1.55);
    this.keyLight.position.set(28, 46, 22);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 140;
    this.keyLight.shadow.camera.left = -45;
    this.keyLight.shadow.camera.right = 45;
    this.keyLight.shadow.camera.top = 45;
    this.keyLight.shadow.camera.bottom = -45;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    this.rimLight.position.set(-22, 16, -28);
    this.scene.add(this.rimLight);

    this.textures = createProceduralTextures(this.renderer);
    this.audio = new SoundEngine(initialMuted);
    this.vfx = new VfxPool(this.textures);
    this.scene.add(this.vfx.group);

    // Build Intro / Menu / Garage Showroom scene
    this.setupShowroomScene();
    this.scene.add(this.showroomGroup);

    // Build Track Builder ghost mesh
    this.builderGhost = new THREE.Mesh(
      new THREE.BoxGeometry(BUILDER_CELL * 0.92, 1.4, BUILDER_CELL * 0.92),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        wireframe: false,
      })
    );
    this.builderGhost.visible = false;
    this.builderGroup.add(this.builderGhost);
    this.scene.add(this.builderGroup);
    this.builderGroup.visible = false;

    this.applyTheme('night');
    this.setScreen('intro');

    // Events
    this.bindEvents();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.tick();
  }

  private setupShowroomScene(): void {
    this.showroomGroup.clear();
    // Wet night reflective street / showroom turntable floor
    const floorGeo = new THREE.CircleGeometry(90, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshPhysicalMaterial({
      map: this.textures.showroomFloor,
      roughness: 0.22,
      metalness: 0.45,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    this.showroomGroup.add(floor);

    // Wet night background boulevard strips & streetlamps for cinematic intro
    const stripGeo = new THREE.PlaneGeometry(18, 120);
    stripGeo.rotateX(-Math.PI / 2);
    const stripMat = new THREE.MeshPhysicalMaterial({
      map: this.textures.roadNight,
      roughnessMap: this.textures.roadNightRough,
      roughness: 0.35,
      metalness: 0.3,
      clearcoat: 0.65,
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.y = 0.02;
    strip.receiveShadow = true;
    this.showroomGroup.add(strip);

    // Distant night skyline silhouettes with glowing windows
    const facMat = new THREE.MeshStandardMaterial({
      map: this.textures.buildingNight,
      roughness: 0.55,
      metalness: 0.2,
    });
    const neonC = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const neonA = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 36 + (i % 3) * 8;
      const h = 14 + (i % 5) * 9;
      const b = new THREE.Mesh(new THREE.BoxGeometry(10, h, 10), facMat);
      b.position.set(Math.cos(ang) * dist, h / 2, Math.sin(ang) * dist);
      this.showroomGroup.add(b);
      if (i % 2 === 0) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(10.3, 0.38, 10.3), i % 4 === 0 ? neonC : neonA);
        cap.position.set(b.position.x, h - 0.5, b.position.z);
        this.showroomGroup.add(cap);
      }
    }

    // Hero overhead streetlamps for cinematic shine
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 });
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.2, 8), poleMat);
      p.position.set(side * 6.8, 3.6, -5.5);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.14), poleMat);
      arm.position.set(side * 5.2, 7.1, -5.5);
      const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.14, 0.38),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
      );
      bulb.position.set(side * 4.0, 6.98, -5.5);
      this.showroomGroup.add(p, arm, bulb);
    }

    // Ring pedestal light
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.1, 0.06, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    this.showroomGroup.add(ring);

    this.rebuildHeroCar();
  }

  private rebuildHeroCar(): void {
    if (this.heroRig) {
      this.showroomGroup.remove(this.heroRig.root);
      this.heroRig.dispose();
    }
    const carToShow: CarId = this.screen === 'intro' ? 'hyper' : this.selectedCarId;
    const colorToShow = this.screen === 'intro' ? '#0f172a' : this.paintColor;
    this.heroRig = createVehicleMesh(carToShow, colorToShow, this.textures.contactShadow, this.isSoftwareGl);
    this.heroRig.root.position.set(0, 0.02, 0);
    this.showroomGroup.add(this.heroRig.root);
  }

  private applyTheme(theme: LightingTheme): void {
    if (theme === 'sunset') {
      const bg = new THREE.Color(0x2d1b36);
      this.scene.background = bg;
      this.scene.fog = new THREE.FogExp2(0x3a233d, 0.0042);
      this.hemiLight.color.setHex(0xffb585);
      this.hemiLight.groundColor.setHex(0x261a30);
      this.hemiLight.intensity = 1.05;
      this.keyLight.color.setHex(0xffbe7b);
      this.keyLight.intensity = 2.0;
      this.rimLight.color.setHex(0xf472b6);
      this.rimLight.intensity = 0.9;
    } else if (theme === 'day') {
      const bg = new THREE.Color(0x9bc4e8);
      this.scene.background = bg;
      this.scene.fog = new THREE.FogExp2(0xb7d5ef, 0.0032);
      this.hemiLight.color.setHex(0xdbeafe);
      this.hemiLight.groundColor.setHex(0x475569);
      this.hemiLight.intensity = 1.25;
      this.keyLight.color.setHex(0xfffbeb);
      this.keyLight.intensity = 2.15;
      this.rimLight.color.setHex(0x7dd3fc);
      this.rimLight.intensity = 0.7;
    } else if (theme === 'neonSky') {
      const bg = new THREE.Color(0x0b1024);
      this.scene.background = bg;
      this.scene.fog = new THREE.FogExp2(0x0d1530, 0.0036);
      this.hemiLight.color.setHex(0x38bdf8);
      this.hemiLight.groundColor.setHex(0x311442);
      this.hemiLight.intensity = 1.05;
      this.keyLight.color.setHex(0xe0f2fe);
      this.keyLight.intensity = 1.7;
      this.rimLight.color.setHex(0xf59e0b);
      this.rimLight.intensity = 1.3;
    } else {
      // Night wet neon
      const bg = new THREE.Color(0x080c15);
      this.scene.background = bg;
      this.scene.fog = new THREE.FogExp2(0x090f1c, 0.0052);
      this.hemiLight.color.setHex(0x7aa2f7);
      this.hemiLight.groundColor.setHex(0x111827);
      this.hemiLight.intensity = 0.95;
      this.keyLight.color.setHex(0xfff3d6);
      this.keyLight.intensity = 1.5;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 1.15;
    }
  }

  public setTotalCoins(coins: number): void {
    this.totalCoinsRead = coins;
  }

  public setCarAndPaint(carId: CarId, paintHex: string): void {
    this.selectedCarId = carId;
    this.paintColor = paintHex;
    if (this.screen === 'garage' || this.screen === 'menu') {
      this.rebuildHeroCar();
    }
    if (this.playerRig) {
      this.playerRig.setPaintColor(paintHex);
    }
  }

  public setTouchInput(key: keyof TouchInputState, pressed: boolean): void {
    this.audio.unlock();
    this.touch[key] = pressed;
  }

  public clearInputs(): void {
    this.keys.clear();
    this.touch.left = false;
    this.touch.right = false;
    this.touch.gas = false;
    this.touch.brake = false;
    this.touch.handbrake = false;
    this.touch.nitro = false;
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['near', 'far', 'hood'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    if (this.screen === 'racing') this.emitHud();
    return this.cameraMode;
  }

  public setPaused(paused: boolean): void {
    if (this.screen !== 'racing') return;
    if (this.raceStatus === 'playing' && paused) {
      this.raceStatus = 'paused';
      this.clearInputs();
      this.emitHud();
    } else if (this.raceStatus === 'paused' && !paused) {
      this.raceStatus = 'playing';
      this.emitHud();
    }
  }

  public setScreen(screen: GameScreen): void {
    this.screen = screen;
    this.clearInputs();
    this.vfx.setIntroMotesVisible(screen === 'intro' || screen === 'menu');

    if (screen === 'intro' || screen === 'menu' || screen === 'garage') {
      this.cleanupTrack();
      this.showroomGroup.visible = true;
      this.builderGroup.visible = false;
      this.applyTheme('night');
      this.rebuildHeroCar();
      this.audio.updateContinuous({
        active: false, speedRatio: 0, throttle: false, driftAmount: 0,
        nitroActive: false, policeProximity: 0, wantedStars: 0, dt: 0.016,
      });
      if (screen === 'garage') {
        this.garageAutoSpin = true;
      }
    } else if (screen === 'builder') {
      this.cleanupTrack();
      this.showroomGroup.visible = false;
      this.builderGroup.visible = true;
      this.applyTheme('night');
      this.rebuildBuilderScene();
      this.audio.updateContinuous({
        active: false, speedRatio: 0, throttle: false, driftAmount: 0,
        nitroActive: false, policeProximity: 0, wantedStars: 0, dt: 0.016,
      });
    } else {
      this.showroomGroup.visible = false;
      this.builderGroup.visible = false;
    }
  }

  private cleanupTrack(): void {
    this.vfx.clearAll();
    if (this.track) {
      this.scene.remove(this.track.group);
      this.track.dispose();
      this.track = null;
    }
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
      this.playerRig = null;
    }
    for (const p of this.policeUnits) {
      this.scene.remove(p.rig.root);
      p.rig.dispose();
    }
    this.policeUnits = [];
  }

  public startRace(levelId: LevelId, customOverride?: BuilderPiece[]): void {
    this.audio.unlock();
    this.activeLevelId = levelId;
    this.setScreen('racing');
    this.cleanupTrack();

    const pieces = customOverride || this.builderPieces;
    const track = buildTrack(levelId, this.textures, pieces);
    this.track = track;
    this.scene.add(track.group);
    this.applyTheme(track.theme);

    this.playerRig = createVehicleMesh(this.selectedCarId, this.paintColor, this.textures.contactShadow, this.isSoftwareGl);
    this.scene.add(this.playerRig.root);

    this.playerX = track.spawnX;
    this.playerY = track.spawnY;
    this.playerZ = track.spawnZ;
    this.playerAngle = track.spawnAngle;
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.playerSteer = 0;
    this.suspOffset = 0;
    this.suspVel = 0;
    this.pitchAngle = 0;
    this.rollAngle = 0;
    this.onGround = true;
    this.airTime = 0;
    this.prevOnRamp = false;

    this.nitro = 100;
    this.nitroActive = false;
    this.wasNitroActive = false;
    this.driftCombo = 0;
    this.driftScoreAccum = 0;
    this.score = 0;
    this.coinsEarned = 0;
    this.elapsedRace = 0;
    this.checkpointIdx = 0;
    this.finalStats = undefined;
    this.wrongWay = false;
    this.eventBanner = '';
    this.eventBannerTimer = 0;

    // Police setup
    this.wantedStars = levelId === 'police' ? 1 : 0;
    this.wantedHeat = levelId === 'police' ? 20 : 0;
    this.escapeTimer = 0;
    this.bustTimer = 0;
    this.inPoliceSight = false;
    this.takedowns = 0;
    this.roadblockStage = 0;
    this.policeSpawnTimer = 0;

    if (levelId === 'police') {
      this.spawnPoliceUnit(48, -Math.PI);
      this.spawnPoliceUnit(-56, Math.PI * 0.5);
      this.raceStatus = 'playing';
      this.showBanner('TRUY NÃ 1 SAO · CẮT ĐUÔI CẢNH SÁT!', 'danger', 3.0);
    } else {
      this.raceStatus = 'countdown';
      this.countdownTimer = 2.6;
      this.lastCountdownInt = 4;
    }

    this.syncPlayerMesh();
    this.snapCameraBehindPlayer();
    this.emitHud();
  }

  private showBanner(text: string, tone: HudSnapshot['eventBannerTone'], duration = 1.9): void {
    this.eventBanner = text;
    this.eventBannerTone = tone;
    this.eventBannerTimer = duration;
  }

  private spawnPoliceUnit(dist = 65, angleOffset = 0): void {
    if (this.policeUnits.length >= 6) return;
    const ang = this.playerAngle + angleOffset + (Math.random() - 0.5) * 0.8;
    const x = THREE.MathUtils.clamp(this.playerX + Math.sin(ang) * dist, -210, 210);
    const z = THREE.MathUtils.clamp(this.playerZ + Math.cos(ang) * dist, -210, 210);
    const rig = createVehicleMesh('police', '#111827', this.textures.contactShadow, this.isSoftwareGl);
    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);
    this.policeUnits.push({
      rig,
      x,
      y: 0,
      z,
      angle: Math.atan2(-(this.playerX - x), -(this.playerZ - z)),
      speed: 0,
      vx: 0,
      vz: 0,
      stunTimer: 0,
      seeingPlayer: false,
      sirenPhase: Math.random() * Math.PI * 2,
      takedownCredited: false,
    });
  }

  private syncPlayerMesh(): void {
    if (!this.playerRig) return;
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerAngle;
    this.playerRig.bodyGroup.position.y = this.suspOffset;
    this.playerRig.bodyGroup.rotation.x = this.pitchAngle;
    this.playerRig.bodyGroup.rotation.z = this.rollAngle;

    this.playerRig.contactShadow.position.y = Math.max(0.04, 0.04 - this.playerY);
    const shadowScale = THREE.MathUtils.clamp(1 - this.playerY * 0.045, 0.4, 1);
    this.playerRig.contactShadow.scale.setScalar(shadowScale);
    (this.playerRig.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.72 * shadowScale;
  }

  private snapCameraBehindPlayer(): void {
    const fx = -Math.sin(this.playerAngle);
    const fz = -Math.cos(this.playerAngle);
    this.camera.position.set(this.playerX - fx * 11.5, this.playerY + 4.8, this.playerZ - fz * 11.5);
    this.camera.lookAt(this.playerX + fx * 6, this.playerY + 1.4, this.playerZ + fz * 6);
  }

  // ============== TRACK BUILDER 3D ==============
  public setBuilderTool(tool: BuilderPieceType): void {
    this.builderTool = tool;
    this.builderErase = false;
  }

  public setBuilderErase(erase: boolean): void {
    this.builderErase = erase;
  }

  public rotateBuilderPiece(): number {
    this.builderRot = (this.builderRot + 1) % 4;
    return this.builderRot;
  }

  public clearBuilderTrack(): void {
    this.builderPieces = [{ id: `start-${Date.now()}`, type: 'start', gx: 0, gz: 2, rot: 0 }];
    this.rebuildBuilderScene();
    this.callbacks.onBuilderChange([...this.builderPieces]);
  }

  public getBuilderPieces(): BuilderPiece[] {
    return this.builderPieces.map((p) => ({ ...p }));
  }

  private rebuildBuilderScene(): void {
    // Keep ghost mesh
    this.builderGroup.remove(this.builderGhost);
    while (this.builderGroup.children.length > 0) {
      const ch = this.builderGroup.children[0];
      this.builderGroup.remove(ch);
      ch.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    }

    const totalSize = (BUILDER_GRID_HALF * 2 + 1) * BUILDER_CELL;
    const grid = new THREE.GridHelper(totalSize, BUILDER_GRID_HALF * 2 + 1, 0x38bdf8, 0x1e293b);
    grid.position.y = 0.02;
    this.builderGroup.add(grid);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(totalSize + 80, totalSize + 80),
      new THREE.MeshStandardMaterial({ color: 0x0b1120, roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.builderGroup.add(floor);

    for (const p of this.builderPieces) {
      const wx = p.gx * BUILDER_CELL;
      const wz = p.gz * BUILDER_CELL;
      const ang = -p.rot * (Math.PI / 2);
      const cellG = new THREE.Group();
      cellG.position.set(wx, 0, wz);
      cellG.rotation.y = ang;

      const baseColor =
        p.type === 'start'
          ? 0x16a34a
          : p.type === 'finish'
            ? 0xf59e0b
            : p.type === 'ramp'
              ? 0xeab308
              : p.type === 'loop'
                ? 0x0284c7
                : p.type === 'coin'
                  ? 0xfacc15
                  : p.type === 'obstacle'
                    ? 0xef4444
                    : 0x334155;

      const base = new THREE.Mesh(
        new THREE.BoxGeometry(BUILDER_CELL * 0.94, 0.5, BUILDER_CELL * 0.94),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
      );
      base.position.y = 0.25;
      cellG.add(base);

      // Directional arrow / piece indicator
      const marker = new THREE.Mesh(
        new THREE.BoxGeometry(BUILDER_CELL * 0.52, p.type === 'ramp' ? 3.2 : 1.0, BUILDER_CELL * 0.52),
        new THREE.MeshStandardMaterial({ color: baseColor, emissive: baseColor, emissiveIntensity: 0.25 })
      );
      marker.position.y = p.type === 'ramp' ? 1.8 : 0.9;
      cellG.add(marker);

      if (p.type === 'loop') {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(9, 0.7, 8, 22, Math.PI),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        arc.position.y = 0.5;
        cellG.add(arc);
      }
      if (p.type === 'straight' || p.type === 'curveL' || p.type === 'curveR' || p.type === 'start') {
        const arrow = new THREE.Mesh(
          new THREE.ConeGeometry(2.6, 5.8, 4),
          new THREE.MeshBasicMaterial({ color: p.type === 'start' ? 0x4ade80 : 0x38bdf8 })
        );
        arrow.rotation.x = -Math.PI / 2;
        arrow.position.set(p.type === 'curveL' ? -2 : p.type === 'curveR' ? 2 : 0, 1.5, -4);
        if (p.type === 'curveL') arrow.rotation.z = 0.7;
        if (p.type === 'curveR') arrow.rotation.z = -0.7;
        cellG.add(arrow);
      }
      this.builderGroup.add(cellG);
    }

    this.builderGroup.add(this.builderGhost);
  }

  private getGridCellFromPointer(clientX: number, clientY: number): { gx: number; gz: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera({ x: nx, y: ny } as THREE.Vector2, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    const gx = Math.round(hit.x / BUILDER_CELL);
    const gz = Math.round(hit.z / BUILDER_CELL);
    if (Math.abs(gx) > BUILDER_GRID_HALF || Math.abs(gz) > BUILDER_GRID_HALF) return null;
    return { gx, gz };
  }

  private applyBuilderClick(gx: number, gz: number): void {
    const existingIdx = this.builderPieces.findIndex((p) => p.gx === gx && p.gz === gz);
    if (this.builderErase) {
      if (existingIdx >= 0 && this.builderPieces[existingIdx].type !== 'start') {
        this.builderPieces.splice(existingIdx, 1);
        this.audio.playClick();
      }
    } else {
      if (this.builderTool === 'start') {
        this.builderPieces = this.builderPieces.filter((p) => p.type !== 'start');
      }
      const next: BuilderPiece = {
        id: `${this.builderTool}-${gx}-${gz}-${Date.now()}`,
        type: this.builderTool,
        gx,
        gz,
        rot: this.builderRot,
      };
      if (existingIdx >= 0) {
        this.builderPieces[existingIdx] = next;
      } else {
        this.builderPieces.push(next);
      }
      this.audio.playClick();
    }
    this.rebuildBuilderScene();
    this.callbacks.onBuilderChange([...this.builderPieces]);
  }

  // ============== MAIN SIMULATION TICK ==============
  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.totalTime += dt;

    if (this.screen === 'intro' || this.screen === 'menu') {
      this.updateCinematicShowroom(dt);
    } else if (this.screen === 'garage') {
      this.updateGarageCamera(dt);
    } else if (this.screen === 'builder') {
      this.updateBuilderCamera(dt);
    } else if (this.screen === 'racing') {
      this.updateRacing(dt);
    }

    this.vfx.update(dt, this.totalTime);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateCinematicShowroom(_dt: number): void {
    const speed = this.screen === 'intro' ? 0.52 : 0.24;
    const ang = 0.65 + this.totalTime * speed;
    const radius = this.screen === 'intro' ? 6.8 + Math.sin(this.totalTime * 0.9) * 0.8 : 7.8;
    const height = this.screen === 'intro' ? 2.15 + Math.sin(this.totalTime * 0.6) * 0.35 : 2.6;
    this.camera.position.set(Math.cos(ang) * radius, height, Math.sin(ang) * radius);
    this.camera.lookAt(0, 0.85, 0);
    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();
    this.keyLight.position.set(16, 26, 18);
    this.keyLight.target.position.set(0, 0, 0);
  }

  private updateGarageCamera(dt: number): void {
    if (this.garageAutoSpin && !this.garageDragging) {
      this.garageOrbitYaw += dt * 0.35;
    }
    const dist = 7.4;
    const y = 1.4 + Math.sin(this.garageOrbitPitch) * 3.8;
    const horiz = Math.cos(this.garageOrbitPitch) * dist;
    this.camera.position.set(Math.sin(this.garageOrbitYaw) * horiz, y, Math.cos(this.garageOrbitYaw) * horiz);
    this.camera.lookAt(0, 0.82, 0);
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
  }

  private updateBuilderCamera(_dt: number): void {
    this.camera.position.set(
      Math.sin(this.builderYaw) * this.builderDist,
      this.builderDist * 0.88,
      Math.cos(this.builderYaw) * this.builderDist
    );
    this.camera.lookAt(0, 0, 0);
    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();

    if (this.builderHoverCell) {
      this.builderGhost.visible = true;
      this.builderGhost.position.set(
        this.builderHoverCell.gx * BUILDER_CELL,
        0.75,
        this.builderHoverCell.gz * BUILDER_CELL
      );
      (this.builderGhost.material as THREE.MeshBasicMaterial).color.setHex(
        this.builderErase ? 0xef4444 : 0x38bdf8
      );
    } else {
      this.builderGhost.visible = false;
    }
  }

  private updateRacing(dt: number): void {
    if (!this.track || !this.playerRig) return;

    if (this.raceStatus === 'paused') {
      this.audio.updateContinuous({
        active: false, speedRatio: 0, throttle: false, driftAmount: 0,
        nitroActive: false, policeProximity: 0, wantedStars: 0, dt,
      });
      return;
    }

    if (this.eventBannerTimer > 0) {
      this.eventBannerTimer -= dt;
      if (this.eventBannerTimer <= 0) this.eventBanner = '';
    }

    // Countdown sequence
    if (this.raceStatus === 'countdown') {
      this.countdownTimer -= dt;
      const curInt = Math.ceil(this.countdownTimer);
      if (curInt < this.lastCountdownInt && curInt >= 1) {
        this.lastCountdownInt = curInt;
        this.audio.playCountdown(false);
      }
      if (this.countdownTimer <= 0) {
        this.raceStatus = 'playing';
        this.audio.playCountdown(true);
        this.showBanner('XUẤT PHÁT!', 'success', 1.2);
      }
      this.updateChaseCamera(dt, 0);
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.05) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      return;
    }

    if (this.raceStatus === 'finished' || this.raceStatus === 'busted' || this.raceStatus === 'escaped') {
      this.audio.updateContinuous({
        active: false, speedRatio: 0, throttle: false, driftAmount: 0,
        nitroActive: false, policeProximity: 0, wantedStars: 0, dt,
      });
      this.updateChaseCamera(dt, 0);
      return;
    }

    // Hitstop freeze frame on heavy collision
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateChaseCamera(dt, 0);
      return;
    }

    this.elapsedRace += dt;
    const spec = CARS.find((c) => c.id === this.selectedCarId) || CARS[0];

    // Gather inputs
    const gas = this.touch.gas || this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const brake = this.touch.brake || this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.touch.left || this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.touch.right || this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const handbrake = this.touch.handbrake || this.keys.has('Space');
    const wantNitro = this.touch.nitro || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    // Nitro logic
    this.nitroActive = wantNitro && this.nitro > 2 && !brake;
    if (this.nitroActive && !this.wasNitroActive) {
      this.audio.playNitroPop();
      this.shakeStrength = Math.max(this.shakeStrength, 0.25);
    }
    this.wasNitroActive = this.nitroActive;
    if (this.nitroActive) {
      this.nitro = Math.max(0, this.nitro - 28 * dt);
    } else {
      this.nitro = Math.min(100, this.nitro + (this.isDrifting ? 18 : 6) * dt);
    }

    // Basis vectors (car forward = -Z at angle 0)
    const fx = -Math.sin(this.playerAngle);
    const fz = -Math.cos(this.playerAngle);
    const rx = Math.cos(this.playerAngle);
    const rz = -Math.sin(this.playerAngle);

    let forwardVel = this.playerVx * fx + this.playerVz * fz;
    let lateralVel = this.playerVx * rx + this.playerVz * rz;
    const speedMag = Math.hypot(this.playerVx, this.playerVz);

    // Steering with smooth response
    const targetSteer = (left ? 1 : 0) - (right ? 1 : 0);
    this.playerSteer = THREE.MathUtils.damp(this.playerSteer, targetSteer, 11, dt);

    // Longitudinal acceleration
    let pitchTarget = 0;
    const maxSpd = spec.maxSpeed * (this.nitroActive ? 1.38 : 1.0);
    if (this.onGround) {
      if (gas) {
        const accelForce = spec.accel * (this.nitroActive ? 1.65 : 1.0);
        forwardVel += accelForce * dt;
        pitchTarget = this.nitroActive ? 0.085 : 0.045;
      }
      if (brake) {
        if (forwardVel > 2) {
          forwardVel -= spec.brake * dt;
          pitchTarget = -0.075;
        } else {
          forwardVel -= spec.accel * 0.58 * dt;
          pitchTarget = -0.025;
        }
      }
      if (handbrake) {
        forwardVel *= Math.exp(-2.1 * dt);
        pitchTarget = -0.04;
      }
      // Natural aerodynamic drag
      const drag = gas || this.nitroActive ? 0.25 : 0.85;
      forwardVel *= Math.exp(-drag * dt);
      forwardVel = THREE.MathUtils.clamp(forwardVel, -20, maxSpd);
    }

    // Steering yaw rate (scales cleanly with speed and reverses in reverse gear)
    const speedFactor = THREE.MathUtils.clamp(Math.abs(forwardVel) / 14, 0, 1);
    const dirSign = forwardVel >= -0.5 ? 1 : -1;
    const handbrakeBoost = handbrake ? 1.55 : 1.0;
    const yawRate = this.playerSteer * spec.handling * handbrakeBoost * speedFactor * dirSign;
    if (this.onGround || Math.abs(forwardVel) > 6) {
      this.playerAngle += yawRate * (this.onGround ? 1 : 0.25) * dt;
    }

    // Lateral grip (GTA V weighty drift!)
    const grip = handbrake ? spec.driftGrip * 0.22 : this.onGround ? spec.driftGrip : 0.35;
    lateralVel *= Math.exp(-grip * dt);

    // Recompose world velocity using new forward/right
    const nfx = -Math.sin(this.playerAngle);
    const nfz = -Math.cos(this.playerAngle);
    const nrx = Math.cos(this.playerAngle);
    const nrz = -Math.sin(this.playerAngle);
    this.playerVx = nfx * forwardVel + nrx * lateralVel;
    this.playerVz = nfz * forwardVel + nrz * lateralVel;

    // Move player
    this.playerX += this.playerVx * dt;
    this.playerZ += this.playerVz * dt;

    // Keep inside world bounds
    const b = this.track.bounds;
    if (Math.abs(this.playerX) > b) {
      this.playerX = Math.sign(this.playerX) * b;
      this.playerVx *= -0.45;
    }
    if (Math.abs(this.playerZ) > b) {
      this.playerZ = Math.sign(this.playerZ) * b;
      this.playerVz *= -0.45;
    }

    // Floor & Ramp height physics + jump launch
    const surf = this.track.floorYAt(this.playerX, this.playerZ, this.playerY);
    if (this.onGround && this.prevOnRamp && !surf.onRamp && this.playerY > 1.2 && speedMag > 16) {
      // Launch into air off ramp!
      this.onGround = false;
      this.playerVy = Math.max(10.5, speedMag * 0.34);
      this.airTime = 0;
    }
    this.prevOnRamp = surf.onRamp;

    if (this.onGround && surf.y >= this.playerY - 0.6) {
      this.playerY = THREE.MathUtils.damp(this.playerY, surf.y, 18, dt);
      this.playerVy = 0;
      if (surf.onRamp) {
        pitchTarget += surf.slopePitch * 0.9;
      }
    } else {
      this.onGround = false;
      this.airTime += dt;
      this.playerVy -= 28 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= surf.y) {
        // Touched down!
        const impactVy = Math.abs(this.playerVy);
        this.playerY = surf.y;
        this.playerVy = 0;
        this.onGround = true;
        this.suspVel -= Math.min(impactVy * 0.14, 2.2);
        if (impactVy > 6) {
          this.shakeStrength = Math.max(this.shakeStrength, Math.min(impactVy * 0.04, 0.7));
          this.vfx.spawnSparkBurst(this.playerX, this.playerY + 0.15, this.playerZ, 12, 0xfb923c);
          this.audio.playImpact(Math.min(1, impactVy / 24));
        }
        if (this.airTime > 0.75) {
          const bonus = Math.round(this.airTime * 220);
          this.score += bonus;
          this.showBanner(`BAY TRÊN KHÔNG +${bonus}`, 'gold', 1.6);
        }
        this.airTime = 0;
      }
    }

    // Suspension spring-damper
    const springF = -spec.suspensionStiffness * this.suspOffset - spec.suspensionDamping * this.suspVel;
    this.suspVel += springF * dt;
    this.suspOffset = THREE.MathUtils.clamp(this.suspOffset + this.suspVel * dt, -0.22, 0.22);
    this.pitchAngle = THREE.MathUtils.damp(this.pitchAngle, pitchTarget, 8, dt);
    const rollTarget = THREE.MathUtils.clamp(lateralVel * 0.015 - this.playerSteer * speedFactor * 0.055, -0.14, 0.14);
    this.rollAngle = THREE.MathUtils.damp(this.rollAngle, rollTarget, 8, dt);

    // Drift detection & VFX
    const driftStrength = this.onGround ? THREE.MathUtils.clamp((Math.abs(lateralVel) - 4.2) / 14, 0, 1) : 0;
    this.isDrifting = driftStrength > 0.12 && speedMag > 11;
    if (this.isDrifting) {
      this.driftCombo += dt;
      this.driftScoreAccum += driftStrength * 260 * dt;
      this.score += Math.round(driftStrength * 240 * dt);
      this.smokeAccum += dt;
      this.skidAccum += dt;
      if (this.smokeAccum >= 0.045) {
        this.smokeAccum = 0;
        for (const side of [-1, 1]) {
          const wx = this.playerX - nfx * 1.45 + nrx * side * 0.92;
          const wz = this.playerZ - nfz * 1.45 + nrz * side * 0.92;
          this.vfx.spawnSmoke(wx, this.playerY, wz, this.playerVx, this.playerVz, 0.95 + driftStrength * 0.5);
        }
      }
      if (this.skidAccum >= 0.05) {
        this.skidAccum = 0;
        for (const side of [-1, 1]) {
          const wx = this.playerX - nfx * 1.45 + nrx * side * 0.9;
          const wz = this.playerZ - nfz * 1.45 + nrz * side * 0.9;
          this.vfx.spawnSkidMark(wx, this.playerY, wz, this.playerAngle);
        }
      }
    } else if (this.driftCombo > 1.0) {
      this.showBanner(`DRIFT +${Math.round(this.driftScoreAccum)}`, 'gold', 1.2);
      this.driftCombo = 0;
      this.driftScoreAccum = 0;
    } else {
      this.driftCombo = 0;
    }

    // Update wheel visuals
    this.wheelSpin += (forwardVel / 0.38) * dt;
    for (let i = 0; i < this.playerRig.wheels.length; i++) {
      this.playerRig.wheels[i].rotation.x = -this.wheelSpin;
    }
    for (const p of this.playerRig.frontWheelPivots) {
      p.rotation.y = this.playerSteer * 0.42;
    }
    this.playerRig.setBraking(brake || handbrake);
    this.playerRig.setNitro(this.nitroActive ? 1 : 0, this.totalTime);

    // Colliders (buildings + breakable cones/roadblocks)
    for (const c of this.track.colliders) {
      if (c.broken) {
        if (c.mesh) {
          c.vy = (c.vy || 0) - 24 * dt;
          c.mesh.position.x += (c.vx || 0) * dt;
          c.mesh.position.z += (c.vz || 0) * dt;
          c.mesh.position.y = Math.max(0.2, c.mesh.position.y + (c.vy || 0) * dt);
          c.mesh.rotation.x += (c.rotSpeed || 4) * dt;
          c.mesh.rotation.z += (c.rotSpeed || 3) * dt;
        }
        continue;
      }
      const dx = this.playerX - c.x;
      const dz = this.playerZ - c.z;
      const penX = c.hx + 1.1 - Math.abs(dx);
      const penZ = c.hz + 1.1 - Math.abs(dz);
      if (penX > 0 && penZ > 0 && this.playerY < 4.5) {
        if (c.breakable) {
          c.broken = true;
          c.vx = this.playerVx * 1.4 + (Math.random() - 0.5) * 6;
          c.vz = this.playerVz * 1.4 + (Math.random() - 0.5) * 6;
          c.vy = 8 + Math.random() * 5;
          c.rotSpeed = 6;
          this.score += 75;
          this.vfx.spawnSparkBurst(c.x, 1.0, c.z, 8, 0xfb923c);
          this.audio.playImpact(0.35);
          if (this.track.isOpenCity) {
            this.wantedHeat += 12;
          }
        } else {
          if (penX < penZ) {
            this.playerX += Math.sign(dx) * penX;
            this.playerVx *= -0.45;
          } else {
            this.playerZ += Math.sign(dz) * penZ;
            this.playerVz *= -0.45;
          }
          if (speedMag > 16) {
            this.shakeStrength = Math.max(this.shakeStrength, 0.5);
            this.hitstopTimer = 0.032;
            this.vfx.spawnSparkBurst(this.playerX, this.playerY + 0.8, this.playerZ, 12, 0xfbbf24);
            this.audio.playImpact(Math.min(1, speedMag / 45));
          }
        }
      }
    }

    // Boost pads
    for (const pad of this.track.boostPads) {
      if (Math.hypot(this.playerX - pad.x, this.playerZ - pad.z) < pad.radius) {
        this.playerVx += nfx * 90 * dt;
        this.playerVz += nfz * 90 * dt;
        this.nitro = Math.min(100, this.nitro + 35 * dt);
      }
    }

    // Coin pickups
    for (const coin of this.track.coins) {
      if (coin.collected) continue;
      coin.mesh.rotation.y += dt * 3.0;
      coin.mesh.position.y = coin.y + Math.sin(this.totalTime * 3.2 + coin.x) * 0.25;
      if (Math.hypot(this.playerX - coin.x, this.playerZ - coin.z) < 3.6) {
        coin.collected = true;
        coin.mesh.visible = false;
        this.coinsEarned += 25;
        this.totalCoinsRead += 25;
        this.score += 120;
        this.callbacks.onCoinsChange(25);
        this.vfx.spawnCoinBurst(coin.x, coin.y, coin.z);
        this.audio.playCoin();
        if (this.track.isOpenCity) {
          this.wantedHeat += 8;
        }
      }
    }

    // Checkpoints (for race levels & custom tracks)
    let policeClosestDist = 999;
    if (!this.track.isOpenCity && this.track.checkpoints.length > 0) {
      const targetCp = this.track.checkpoints[this.checkpointIdx];
      if (targetCp) {
        // Wrong-way hint
        const toCpX = targetCp.x - this.playerX;
        const toCpZ = targetCp.z - this.playerZ;
        const dot = (toCpX * nfx + toCpZ * nfz) / Math.max(1, Math.hypot(toCpX, toCpZ));
        this.wrongWay = speedMag > 8 && dot < -0.55;

        if (Math.hypot(this.playerX - targetCp.x, this.playerZ - targetCp.z) < targetCp.radius) {
          this.score += targetCp.isFinish ? 600 : 250;
          this.audio.playCheckpoint();
          if (targetCp.isFinish || this.checkpointIdx >= this.track.checkpoints.length - 1) {
            this.finishRace(true);
          } else {
            this.checkpointIdx++;
            this.nitro = Math.min(100, this.nitro + 22);
            this.showBanner(`CHECKPOINT ${this.checkpointIdx}/${this.track.checkpoints.length}`, 'info', 1.1);
          }
        }
      }
    } else if (this.track.isOpenCity) {
      policeClosestDist = this.updatePoliceChase(dt, speedMag, spec.mass);
    }

    // Audio continuous update
    const policeProx = this.wantedStars > 0 ? THREE.MathUtils.clamp(1 - policeClosestDist / 90, 0, 1) : 0;
    this.audio.updateContinuous({
      active: true,
      speedRatio: speedMag / Math.max(1, spec.maxSpeed),
      throttle: gas,
      driftAmount: driftStrength,
      nitroActive: this.nitroActive,
      policeProximity: policeProx,
      wantedStars: this.wantedStars,
      dt,
    });

    // Sync meshes & camera
    this.syncPlayerMesh();
    this.keyLight.position.set(this.playerX + 26, this.playerY + 46, this.playerZ + 22);
    this.keyLight.target.position.set(this.playerX, this.playerY, this.playerZ);
    this.updateChaseCamera(dt, speedMag);

    // Throttled HUD snapshot emission (20Hz — zero React jitter, 60fps WebGL!)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updatePoliceChase(dt: number, playerSpeed: number, playerMass: number): number {
    if (!this.track) return 999;

    // Heat rises slowly over time while evading
    this.wantedHeat += dt * 1.9;
    const desiredStars = Math.min(5, Math.max(1, Math.floor(this.wantedHeat / 28) + 1));
    if (desiredStars > this.wantedStars) {
      this.wantedStars = desiredStars;
      this.showBanner(`MỨC TRUY NÃ ${this.wantedStars} SAO!`, 'danger', 2.2);
      this.audio.playCountdown(false);
    }

    // Spawn more police at higher stars
    const targetCount = Math.min(6, 1 + this.wantedStars);
    this.policeSpawnTimer += dt;
    if (this.policeUnits.length < targetCount && this.policeSpawnTimer > 4.5) {
      this.policeSpawnTimer = 0;
      this.spawnPoliceUnit(78 + Math.random() * 25, (Math.random() - 0.5) * 1.6);
    }

    // Roadblocks at 3+ stars
    if (this.wantedStars >= 3 && this.roadblockStage < 1) {
      this.roadblockStage = 1;
      const fx = -Math.sin(this.playerAngle);
      const fz = -Math.cos(this.playerAngle);
      this.track.addRoadblock(
        THREE.MathUtils.clamp(this.playerX + fx * 85, -200, 200),
        THREE.MathUtils.clamp(this.playerZ + fz * 85, -200, 200),
        this.playerAngle
      );
      this.showBanner('CHỐT CHẶN CẢNH SÁT PHÍA TRƯỚC!', 'danger', 2.2);
    }

    let anySeeing = false;
    let closest = 999;
    let pinning = false;

    for (const p of this.policeUnits) {
      p.sirenPhase += dt * (8 + this.wantedStars * 1.5);
      const redOn = Math.sin(p.sirenPhase) > 0;
      if (p.rig.sirenRedMat && p.rig.sirenBlueMat) {
        p.rig.sirenRedMat.emissiveIntensity = redOn ? 4.5 : 0.25;
        p.rig.sirenBlueMat.emissiveIntensity = redOn ? 0.25 : 4.5;
      }
      if (p.rig.sirenRedLight && p.rig.sirenBlueLight) {
        p.rig.sirenRedLight.intensity = redOn ? 18 : 0;
        p.rig.sirenBlueLight.intensity = redOn ? 0 : 18;
      }
      if (p.rig.sirenRedPool && p.rig.sirenBluePool) {
        (p.rig.sirenRedPool.material as THREE.MeshBasicMaterial).opacity = redOn ? 0.55 : 0.04;
        (p.rig.sirenBluePool.material as THREE.MeshBasicMaterial).opacity = redOn ? 0.04 : 0.55;
      }

      const dx = this.playerX - p.x;
      const dz = this.playerZ - p.z;
      const dist = Math.hypot(dx, dz);
      closest = Math.min(closest, dist);

      // Sight cone detection (radius 68 + 6*stars)
      const sightRange = 64 + this.wantedStars * 5;
      p.seeingPlayer = dist < sightRange && p.stunTimer <= 0;
      if (p.seeingPlayer) anySeeing = true;

      if (p.stunTimer > 0) {
        p.stunTimer -= dt;
        p.vx *= Math.exp(-2.8 * dt);
        p.vz *= Math.exp(-2.8 * dt);
        p.x += p.vx * dt;
        p.z += p.vz * dt;
      } else {
        // Pursue player with speed scaled to wanted stars
        const desiredAng = Math.atan2(-dx, -dz);
        let diff = desiredAng - p.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnSpd = 2.1 + this.wantedStars * 0.22;
        p.angle += THREE.MathUtils.clamp(diff, -turnSpd * dt, turnSpd * dt);

        const maxPolSpd = 38 + this.wantedStars * 6.5;
        p.speed = THREE.MathUtils.damp(p.speed, dist > 5 ? maxPolSpd : maxPolSpd * 0.55, 2.2, dt);
        p.vx = -Math.sin(p.angle) * p.speed;
        p.vz = -Math.cos(p.angle) * p.speed;
        p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -230, 230);
        p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -230, 230);
      }

      // Push police cruisers around solid buildings
      for (const c of this.track.colliders) {
        if (c.breakable) continue;
        const cdx = p.x - c.x;
        const cdz = p.z - c.z;
        const penX = c.hx + 1.2 - Math.abs(cdx);
        const penZ = c.hz + 1.2 - Math.abs(cdz);
        if (penX > 0 && penZ > 0) {
          if (penX < penZ) {
            p.x += Math.sign(cdx || 1) * penX;
            p.vx *= -0.3;
          } else {
            p.z += Math.sign(cdz || 1) * penZ;
            p.vz *= -0.3;
          }
          p.angle += 0.45 * dt * (cdx * p.vz - cdz * p.vx >= 0 ? 1 : -1);
        }
      }

      // Collision with player
      if (dist < 4.3 && this.playerY < 2.2) {
        const nx = dx / Math.max(0.1, dist);
        const nz = dz / Math.max(0.1, dist);
        const push = (4.3 - dist) * 0.55;
        this.playerX += nx * push;
        this.playerZ += nz * push;
        p.x -= nx * push;
        p.z -= nz * push;

        if (playerSpeed > 28 && p.stunTimer <= 0) {
          // Player rammed / took down police!
          p.stunTimer = 2.6;
          p.vx = this.playerVx * 1.15 - nx * 24;
          p.vz = this.playerVz * 1.15 - nz * 24;
          if (!p.takedownCredited) {
            p.takedownCredited = true;
            this.takedowns++;
            this.score += 450;
            this.wantedHeat += 30;
            this.showBanner('HÚC VĂNG CẢNH SÁT! +450', 'gold', 1.6);
            this.hitstopTimer = 0.045;
          }
          this.shakeStrength = Math.max(this.shakeStrength, 0.72);
          this.vfx.spawnSparkBurst((this.playerX + p.x) / 2, 1.1, (this.playerZ + p.z) / 2, 16, 0xf97316);
          this.audio.playImpact(0.95);
        } else {
          // Police bumping/pinning player
          this.playerVx += nx * (9 / playerMass);
          this.playerVz += nz * (9 / playerMass);
          this.shakeStrength = Math.max(this.shakeStrength, 0.42);
          this.audio.playImpact(0.5);
          if (playerSpeed < 10) pinning = true;
        }
      }

      p.rig.root.position.set(p.x, p.y, p.z);
      p.rig.root.rotation.y = p.angle;
      for (const w of p.rig.wheels) w.rotation.x -= p.speed * dt * 2.2;
    }

    // Check pinned / busted (within close range & slow for 3 seconds)
    if (pinning || (closest < 8.5 && playerSpeed < 6.5)) {
      this.bustTimer += dt;
      if (this.bustTimer >= 3.0) {
        this.raceStatus = 'busted';
        this.audio.playResult(false);
        this.finalStats = {
          score: this.score,
          time: this.elapsedRace,
          coins: this.coinsEarned,
          bonusCoins: 0,
          takedowns: this.takedowns,
          bestScore: this.getBestScore('police'),
          isNewBest: false,
        };
        this.emitHud();
      }
    } else {
      this.bustTimer = Math.max(0, this.bustTimer - dt * 1.4);
    }

    // Escape countdown (10s out of sight -> ESCAPED!)
    this.inPoliceSight = anySeeing;
    if (!anySeeing) {
      this.escapeTimer += dt;
      if (this.escapeTimer >= 10.0) {
        this.finishRace(true, true);
      }
    } else {
      this.escapeTimer = 0;
    }

    this.score += Math.round(dt * 18 * this.wantedStars);
    return closest;
  }

  private finishRace(success: boolean, escapedPolice = false): void {
    const meta = LEVELS.find((l) => l.id === this.activeLevelId);
    const timeBonus = meta && !escapedPolice ? Math.max(0, Math.round((meta.parTime - this.elapsedRace) * 18)) : 0;
    const totalScore = this.score + timeBonus;
    const bonusCoins = escapedPolice
      ? 250 + this.wantedStars * 160 + this.takedowns * 80
      : (meta ? meta.rewardCoins : 200) + Math.floor(timeBonus * 0.25);

    const prevBest = this.getBestScore(this.activeLevelId);
    this.raceStatus = escapedPolice ? 'escaped' : success ? 'finished' : 'busted';
    this.score = totalScore;
    this.totalCoinsRead += bonusCoins;
    this.finalStats = {
      score: totalScore,
      time: this.elapsedRace,
      coins: this.coinsEarned,
      bonusCoins,
      takedowns: this.takedowns,
      bestScore: Math.max(prevBest, totalScore),
      isNewBest: totalScore > prevBest,
    };
    this.audio.playResult(success);
    this.callbacks.onRaceFinish(this.activeLevelId, totalScore, this.elapsedRace, this.coinsEarned, bonusCoins);
    this.emitHud();
  }

  private updateChaseCamera(dt: number, speedMag: number): void {
    const fx = -Math.sin(this.playerAngle);
    const fz = -Math.cos(this.playerAngle);

    if (this.cameraMode === 'hood') {
      _tmpCamPos.set(this.playerX + fx * 0.55, this.playerY + 1.52 + this.suspOffset, this.playerZ + fz * 0.55);
      _tmpLook.set(this.playerX + fx * 22, this.playerY + 1.2, this.playerZ + fz * 22);
      this.camera.position.copy(_tmpCamPos);
    } else {
      const dist = this.cameraMode === 'far' ? 14.2 : 10.2;
      const height = this.cameraMode === 'far' ? 5.9 : 4.25;
      _tmpCamPos.set(
        this.playerX - fx * dist,
        this.playerY + height,
        this.playerZ - fz * dist
      );
      this.camera.position.lerp(_tmpCamPos, 1 - Math.exp(-7.5 * dt));
      _tmpLook.set(this.playerX + fx * 5.2, this.playerY + 1.35, this.playerZ + fz * 5.2);
    }

    if (this.shakeStrength > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeStrength;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeStrength * 0.7;
      this.shakeStrength *= Math.exp(-8.5 * dt);
    } else {
      this.shakeStrength = 0;
    }

    _tmpVec.copy(_tmpLook);
    this.camera.lookAt(_tmpVec);

    const targetFov = (this.cameraMode === 'hood' ? 68 : 60) + Math.min(speedMag * 0.24, 16) + (this.nitroActive ? 8 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();
  }

  private emitHud(): void {
    if (!this.track) return;
    const speedMag = Math.hypot(this.playerVx, this.playerVz);
    const speedKmh = Math.round(speedMag * 3.6);

    const entities: MinimapEntity[] = [];
    for (const c of this.track.coins) {
      if (!c.collected) entities.push({ x: c.x, z: c.z, angle: 0, kind: 'coin' });
    }
    this.track.checkpoints.forEach((cp, idx) => {
      if (idx === this.checkpointIdx || cp.isFinish) {
        entities.push({
          x: cp.x,
          z: cp.z,
          angle: cp.angle,
          kind: cp.isFinish ? 'finish' : 'checkpoint',
          active: idx === this.checkpointIdx,
        });
      }
    });
    for (const p of this.policeUnits) {
      entities.push({
        x: p.x,
        z: p.z,
        angle: p.angle,
        kind: 'police',
        seeing: p.seeingPlayer,
      });
    }
    for (const rb of this.track.roadblockPositions) {
      entities.push({ x: rb.x, z: rb.z, angle: rb.angle, kind: 'roadblock' });
    }

    this.callbacks.onHudUpdate({
      speedKmh,
      nitro: Math.round(this.nitro),
      nitroActive: this.nitroActive,
      drifting: this.isDrifting,
      driftCombo: this.driftCombo,
      airTime: this.airTime,
      score: this.score,
      coinsEarned: this.coinsEarned,
      totalCoins: this.totalCoinsRead,
      elapsed: this.elapsedRace,
      checkpointIdx: this.checkpointIdx,
      checkpointTotal: this.track.checkpoints.length,
      isPolice: this.track.isOpenCity,
      wantedStars: this.wantedStars,
      inSight: this.inPoliceSight,
      escapeTimer: this.escapeTimer,
      bustTimer: this.bustTimer,
      policeCount: this.policeUnits.length,
      takedowns: this.takedowns,
      status: this.raceStatus,
      countdownVal: Math.max(1, Math.ceil(this.countdownTimer)),
      cameraMode: this.cameraMode,
      wrongWay: this.wrongWay,
      eventBanner: this.eventBanner,
      eventBannerTone: this.eventBannerTone,
      minimap: {
        px: this.playerX,
        pz: this.playerZ,
        pAngle: this.playerAngle,
        bounds: this.track.bounds,
        isOpenCity: this.track.isOpenCity,
        roadSegments: this.track.roadSegments,
        entities,
      },
      finalStats: this.finalStats,
    });
  }

  // ============== EVENT LISTENERS ==============
  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
    if (this.screen === 'racing') {
      if (e.code === 'KeyC') this.cycleCamera();
      if (e.code === 'KeyP' || e.code === 'Escape') {
        this.setPaused(this.raceStatus === 'playing');
        this.emitHud();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.clearInputs();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.screen === 'garage') {
      this.garageDragging = true;
      this.garageAutoSpin = false;
      this.garageLastX = e.clientX;
      this.garageLastY = e.clientY;
    } else if (this.screen === 'builder') {
      this.builderDragging = true;
      this.builderDragMoved = false;
      this.builderLastX = e.clientX;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.screen === 'garage' && this.garageDragging) {
      const dx = e.clientX - this.garageLastX;
      const dy = e.clientY - this.garageLastY;
      this.garageLastX = e.clientX;
      this.garageLastY = e.clientY;
      this.garageOrbitYaw -= dx * 0.0085;
      this.garageOrbitPitch = THREE.MathUtils.clamp(this.garageOrbitPitch + dy * 0.005, 0.08, 0.72);
    } else if (this.screen === 'builder') {
      if (this.builderDragging) {
        const dx = e.clientX - this.builderLastX;
        if (Math.abs(dx) > 4) this.builderDragMoved = true;
        this.builderLastX = e.clientX;
        this.builderYaw -= dx * 0.007;
      }
      this.builderHoverCell = this.getGridCellFromPointer(e.clientX, e.clientY);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.screen === 'garage') {
      this.garageDragging = false;
    } else if (this.screen === 'builder') {
      if (this.builderDragging && !this.builderDragMoved) {
        const cell = this.getGridCellFromPointer(e.clientX, e.clientY);
        if (cell) this.applyBuilderClick(cell.gx, cell.gz);
      }
      this.builderDragging = false;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.screen === 'builder') {
      this.builderDist = THREE.MathUtils.clamp(this.builderDist + e.deltaY * 0.08, 55, 220);
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.cleanupTrack();
    if (this.heroRig) this.heroRig.dispose();
    this.vfx.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
