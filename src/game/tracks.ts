import * as THREE from 'three';
import {
  BUILDER_CELL,
  BuilderPiece,
  LevelId,
  LightingTheme,
} from './types';
import { ProceduralTexturePack } from './textures';

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  w: number;
  y?: number;
}

export interface RampBox {
  x: number;
  z: number;
  baseY: number;
  length: number;
  width: number;
  height: number;
  angle: number; // direction ramp climbs toward (forward = -Z at angle 0)
}

export interface SolidCollider {
  x: number;
  z: number;
  hx: number;
  hz: number;
  breakable?: boolean;
  mesh?: THREE.Object3D;
  broken?: boolean;
  vx?: number;
  vz?: number;
  vy?: number;
  rotSpeed?: number;
}

export interface CoinItem {
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Mesh;
}

export interface CheckpointItem {
  x: number;
  y: number;
  z: number;
  radius: number;
  angle: number;
  mesh: THREE.Group;
  isFinish?: boolean;
}

export interface BoostPad {
  x: number;
  z: number;
  radius: number;
}

export interface BuiltTrack {
  group: THREE.Group;
  theme: LightingTheme;
  isOpenCity: boolean;
  bounds: number;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  spawnAngle: number;
  roadSegments: RoadSegment[];
  ramps: RampBox[];
  colliders: SolidCollider[];
  coins: CoinItem[];
  checkpoints: CheckpointItem[];
  boostPads: BoostPad[];
  floorYAt: (x: number, z: number, currentY: number) => { y: number; slopePitch: number; onRamp: boolean };
  addRoadblock: (x: number, z: number, angle: number) => void;
  roadblockPositions: Array<{ x: number; z: number; angle: number }>;
  dispose: () => void;
}

function addBuilding(
  parent: THREE.Group,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  facadeMat: THREE.Material,
  roofMat: THREE.Material,
  colliders: SolidCollider[],
  neonTrim?: THREE.Material
): void {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
    facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat,
  ]);
  b.position.set(x, h / 2, z);
  b.castShadow = true;
  b.receiveShadow = true;
  parent.add(b);

  if (neonTrim) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.45, d + 0.3), neonTrim);
    cap.position.set(x, h - 0.6, z);
    parent.add(cap);
  }
  colliders.push({ x, z, hx: w / 2, hz: d / 2 });
}

function createCoinMesh(x: number, y: number, z: number, coinGeo: THREE.BufferGeometry, coinMat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(coinGeo, coinMat);
  m.position.set(x, y, z);
  return m;
}

function createCheckpointArch(
  x: number,
  y: number,
  z: number,
  angle: number,
  width: number,
  isFinish: boolean,
  checkTex: THREE.Texture
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = angle;

  const pillarMat = new THREE.MeshStandardMaterial({
    color: isFinish ? 0xf8fafc : 0x0f172a,
    roughness: 0.4,
    metalness: 0.6,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: isFinish ? 0xf59e0b : 0x38bdf8,
    emissive: isFinish ? 0xf59e0b : 0x38bdf8,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  const pL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9.5, 0.9), pillarMat);
  pL.position.set(-width / 2 - 0.5, 4.75, 0);
  const pR = pL.clone();
  pR.position.x = width / 2 + 0.5;
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(width + 2, 1.4, 0.8),
    isFinish
      ? new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.35 })
      : glowMat
  );
  bar.position.set(0, 9.2, 0);

  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 2.4),
    new THREE.MeshBasicMaterial({
      color: isFinish ? 0xf59e0b : 0x38bdf8,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;

  g.add(pL, pR, bar, ring);
  return g;
}

function createRampMesh(r: RampBox, tex: THREE.Texture): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-r.length / 2, 0);
  shape.lineTo(r.length / 2, 0);
  shape.lineTo(r.length / 2, r.height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: r.width,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -r.width / 2);
  // Rotate so high side (+X) points toward -Z at angle 0
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.45,
    metalness: 0.25,
    color: 0xffffff,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(r.x, r.baseY, r.z);
  mesh.rotation.y = r.angle;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createStreetLamp(x: number, y: number, z: number, angle: number, bulbColor: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = angle;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.35 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 7.6, 8), poleMat);
  pole.position.y = 3.8;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.18), poleMat);
  arm.position.set(1.2, 7.5, 0);
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.16, 0.36),
    new THREE.MeshBasicMaterial({ color: bulbColor })
  );
  bulb.position.set(2.3, 7.38, 0);
  g.add(pole, arm, bulb);
  return g;
}

function createTrafficCone(x: number, y: number, z: number): THREE.Mesh {
  const geo = new THREE.ConeGeometry(0.55, 1.35, 8);
  const mat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y + 0.67, z);
  m.castShadow = true;
  return m;
}

function addRoadSegmentMesh(
  parent: THREE.Group,
  seg: RoadSegment,
  mat: THREE.Material
): void {
  const dx = seg.x2 - seg.x1;
  const dz = seg.z2 - seg.z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.1) return;
  const angle = Math.atan2(dx, dz);
  const geo = new THREE.PlaneGeometry(seg.w, len + seg.w * 0.25);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((seg.x1 + seg.x2) / 2, seg.y ?? 0.02, (seg.z1 + seg.z2) / 2);
  mesh.rotation.y = angle;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

export function buildTrack(
  levelId: LevelId,
  textures: ProceduralTexturePack,
  customPieces: BuilderPiece[]
): BuiltTrack {
  const group = new THREE.Group();
  const roadSegments: RoadSegment[] = [];
  const ramps: RampBox[] = [];
  const colliders: SolidCollider[] = [];
  const coins: CoinItem[] = [];
  const checkpoints: CheckpointItem[] = [];
  const boostPads: BoostPad[] = [];
  const roadblockPositions: Array<{ x: number; z: number; angle: number }> = [];

  const coinGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.26, 16);
  coinGeo.rotateZ(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.65,
    metalness: 0.9,
    roughness: 0.18,
  });

  const theme: LightingTheme =
    levelId === 'highway'
      ? 'sunset'
      : levelId === 'stunt'
        ? 'neonSky'
        : levelId === 'obstacle'
          ? 'day'
          : 'night';

  const isNight = theme === 'night' || theme === 'neonSky';
  const facadeMat = new THREE.MeshStandardMaterial({
    map: isNight ? textures.buildingNight : textures.buildingDay,
    roughness: isNight ? 0.55 : 0.72,
    metalness: 0.22,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x0f172a : 0x475569,
    roughness: 0.8,
  });
  const neonCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const neonAmber = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  const roadMat =
    theme === 'neonSky'
      ? new THREE.MeshStandardMaterial({ map: textures.roadStunt, roughness: 0.35, metalness: 0.35 })
      : isNight
        ? new THREE.MeshStandardMaterial({
            map: textures.roadNight,
            roughnessMap: textures.roadNightRough,
            roughness: 0.58,
            metalness: 0.18,
          })
        : new THREE.MeshStandardMaterial({ map: textures.roadDay, roughness: 0.78, metalness: 0.05 });

  let isOpenCity = false;
  let bounds = 320;
  let spawnX = 0;
  let spawnY = 0;
  let spawnZ = 0;
  let spawnAngle = 0;

  // Base ground (huge plane so outdoor world never floats in a void)
  if (levelId !== 'stunt') {
    const gGeo = new THREE.PlaneGeometry(1400, 1400);
    gGeo.rotateX(-Math.PI / 2);
    const gMat = new THREE.MeshStandardMaterial({
      map: isNight ? textures.groundNight : textures.groundDay,
      roughness: 0.9,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(gGeo, gMat);
    ground.receiveShadow = true;
    group.add(ground);
  } else {
    // Low neon cloud sea below Sky Stunt Track
    const seaGeo = new THREE.PlaneGeometry(1600, 1600);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.MeshBasicMaterial({ color: 0x080d1a });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.position.y = -32;
    group.add(sea);
  }

  const addCoin = (x: number, y: number, z: number) => {
    const m = createCoinMesh(x, y, z, coinGeo, coinMat);
    group.add(m);
    coins.push({ x, y, z, collected: false, mesh: m });
  };

  const addCheckpoint = (x: number, y: number, z: number, angle: number, w = 22, isFinish = false) => {
    const mesh = createCheckpointArch(x, y, z, angle, w, isFinish, textures.checkered);
    group.add(mesh);
    checkpoints.push({ x, y, z, radius: w * 0.62, angle, mesh, isFinish });
  };

  const addBoostPad = (x: number, y: number, z: number, angle: number) => {
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 11),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = -angle;
    pad.position.set(x, y + 0.06, z);
    group.add(pad);
    boostPads.push({ x, z, radius: 5.8 });
  };

  const addCone = (x: number, y: number, z: number) => {
    const m = createTrafficCone(x, y, z);
    group.add(m);
    colliders.push({ x, z, hx: 0.7, hz: 0.7, breakable: true, mesh: m, broken: false });
  };

  const buildPolylineTrack = (
    pts: Array<[number, number]>,
    roadW: number,
    decorateCity: boolean,
    addRampsAt: number[] = [],
    addConesAt: number[] = [],
    elevated = false
  ) => {
    spawnX = pts[0][0];
    spawnZ = pts[0][1];
    spawnAngle = Math.atan2(-(pts[1][0] - pts[0][0]), -(pts[1][1] - pts[0][1]));

    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const seg: RoadSegment = { x1, z1, x2, z2, w: roadW, y: 0.03 };
      roadSegments.push(seg);
      addRoadSegmentMesh(group, seg, roadMat);

      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const ang = Math.atan2(-dx, -dz);
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const nx = -dz / len;
      const nz = dx / len;

      // Elevated side barriers / support pillars for sky stunt track
      if (elevated) {
        const railMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: 0x0284c7,
          emissiveIntensity: 0.38,
          roughness: 0.35,
        });
        for (const s of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.35, len + 2), railMat);
          rail.position.set(mx + nx * s * (roadW / 2 + 0.3), 0.7, mz + nz * s * (roadW / 2 + 0.3));
          rail.rotation.y = ang;
          group.add(rail);
        }
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 34, 3.2),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 })
        );
        pillar.position.set(mx, -17, mz);
        group.add(pillar);
      }

      // Coins down the segment
      if (len > 26) {
        for (let k = 0.25; k <= 0.75; k += 0.25) {
          addCoin(x1 + dx * k + (k === 0.5 ? nx * 2.5 : 0), 1.35, z1 + dz * k + (k === 0.5 ? nz * 2.5 : 0));
        }
      }

      // Street lamps
      if (i % 2 === 0 && !elevated) {
        const lampColor = theme === 'sunset' ? 0xfdba74 : theme === 'day' ? 0xe2e8f0 : 0xbae6fd;
        group.add(createStreetLamp(mx + nx * (roadW / 2 + 2.4), 0, mz + nz * (roadW / 2 + 2.4), ang + Math.PI, lampColor));
      }

      // Buildings alongside city tracks
      if (decorateCity) {
        for (const side of [-1, 1]) {
          const bx = mx + nx * side * (roadW / 2 + 16 + Math.random() * 8);
          const bz = mz + nz * side * (roadW / 2 + 16 + Math.random() * 8);
          const bw = 11 + Math.random() * 10;
          const bd = 11 + Math.random() * 10;
          const bh = 16 + Math.random() * 34;
          addBuilding(
            group,
            bx,
            bz,
            bw,
            bd,
            bh,
            facadeMat,
            roofMat,
            colliders,
            isNight && Math.random() > 0.4 ? (Math.random() > 0.5 ? neonCyan : neonAmber) : undefined
          );
        }
      }

      if (addRampsAt.includes(i)) {
        const r: RampBox = {
          x: mx,
          z: mz,
          baseY: 0,
          length: 16,
          width: 11,
          height: elevated ? 5.2 : 3.8,
          angle: ang,
        };
        ramps.push(r);
        group.add(createRampMesh(r, textures.rampChevron));
        addBoostPad(x1 + dx * 0.25, 0, z1 + dz * 0.25, ang);
      }

      if (addConesAt.includes(i)) {
        for (let c = -2; c <= 2; c++) {
          addCone(
            x1 + dx * (0.3 + (c + 2) * 0.1) + nx * (c % 2 === 0 ? -4 : 4),
            0,
            z1 + dz * (0.3 + (c + 2) * 0.1) + nz * (c % 2 === 0 ? -4 : 4)
          );
        }
      }

      // Checkpoint at segment end
      if (i > 0 && i < pts.length - 1) {
        addCheckpoint(x2, 0, z2, ang, roadW, i === pts.length - 2);
      }
    }
  };

  if (levelId === 'street') {
    buildPolylineTrack(
      [
        [0, 120],
        [0, 20],
        [0, -90],
        [85, -160],
        [180, -140],
        [200, -30],
        [130, 50],
        [130, 150],
        [25, 190],
      ],
      22,
      true,
      [3],
      []
    );
  } else if (levelId === 'highway') {
    buildPolylineTrack(
      [
        [0, 180],
        [0, 60],
        [-70, -40],
        [40, -140],
        [-50, -240],
        [110, -290],
        [220, -200],
        [170, -80],
        [240, 40],
        [120, 160],
      ],
      26,
      false,
      [5],
      []
    );
  } else if (levelId === 'stunt') {
    buildPolylineTrack(
      [
        [0, 160],
        [0, 40],
        [0, -90],
        [0, -210],
        [95, -260],
        [190, -180],
        [160, -50],
        [100, 60],
        [180, 170],
        [80, 240],
      ],
      24,
      false,
      [1, 3, 6],
      [],
      true
    );
    // Decorative glowing neon ring arches over the stunt track
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const ringGeo = new THREE.TorusGeometry(15, 0.75, 10, 32, Math.PI);
    const loopPos: Array<[number, number, number]> = [
      [0, -25, 0],
      [182, -110, Math.PI * 0.45],
    ];
    for (const [lx, lz, rot] of loopPos) {
      const arch = new THREE.Mesh(ringGeo, ringMat);
      arch.position.set(lx, 0.2, lz);
      arch.rotation.y = rot;
      group.add(arch);
    }
  } else if (levelId === 'obstacle') {
    buildPolylineTrack(
      [
        [0, 170],
        [0, 60],
        [60, -40],
        [-40, -140],
        [80, -230],
        [190, -160],
        [140, -20],
        [200, 100],
        [90, 180],
      ],
      22,
      true,
      [4],
      [1, 2, 3, 5, 6]
    );
  } else if (levelId === 'apex') {
    buildPolylineTrack(
      [
        [0, 200],
        [0, 80],
        [0, -60],
        [-100, -160],
        [-180, -60],
        [-110, -260],
        [50, -320],
        [200, -250],
        [240, -90],
        [150, 20],
        [210, 150],
        [90, 220],
      ],
      24,
      true,
      [2, 6, 9],
      [3, 7]
    );
  } else if (levelId === 'police') {
    isOpenCity = true;
    bounds = 260;
    spawnX = 0;
    spawnZ = 0;
    spawnAngle = 0;

    // Wide grid of city boulevards for open Police Chase mode
    const gridCoords = [-180, -90, 0, 90, 180];
    for (const c of gridCoords) {
      const hSeg: RoadSegment = { x1: -240, z1: c, x2: 240, z2: c, w: 22, y: 0.03 };
      const vSeg: RoadSegment = { x1: c, z1: -240, x2: c, z2: 240, w: 22, y: 0.03 };
      roadSegments.push(hSeg, vSeg);
      addRoadSegmentMesh(group, hSeg, roadMat);
      addRoadSegmentMesh(group, vSeg, roadMat);
    }

    // Populate city blocks inside the grid (leaving generous roads)
    for (let gx = -180; gx <= 90; gx += 90) {
      for (let gz = -180; gz <= 90; gz += 90) {
        const cx = gx + 45;
        const cz = gz + 45;
        if (Math.abs(cx) < 60 && Math.abs(cz) < 60) {
          // Leave central plaza open with stunt ramps!
          continue;
        }
        const b1h = 18 + Math.random() * 44;
        addBuilding(
          group,
          cx - 14,
          cz - 12,
          24,
          24,
          b1h,
          facadeMat,
          roofMat,
          colliders,
          Math.random() > 0.35 ? neonCyan : neonAmber
        );
        const b2h = 14 + Math.random() * 32;
        addBuilding(
          group,
          cx + 16,
          cz + 15,
          20,
          22,
          b2h,
          facadeMat,
          roofMat,
          colliders,
          Math.random() > 0.5 ? neonAmber : undefined
        );
        // Street lamps on intersections
        group.add(createStreetLamp(gx + 14, 0, gz + 14, 0, 0xbae6fd));
      }
    }

    // Central chase stunt ramps & boost pads
    const rampDefs: RampBox[] = [
      { x: 0, z: -48, baseY: 0, length: 14, width: 10, height: 3.8, angle: 0 },
      { x: 90, z: -45, baseY: 0, length: 14, width: 10, height: 3.8, angle: 0 },
      { x: -90, z: 45, baseY: 0, length: 14, width: 10, height: 3.8, angle: Math.PI },
      { x: 45, z: 90, baseY: 0, length: 14, width: 10, height: 3.8, angle: Math.PI / 2 },
    ];
    for (const r of rampDefs) {
      ramps.push(r);
      group.add(createRampMesh(r, textures.rampChevron));
    }

    // Coins scattered along avenues to tempt high-risk driving
    for (const c of gridCoords) {
      for (let d = -160; d <= 160; d += 80) {
        if (Math.abs(d) === 0 && Math.abs(c) === 0) continue;
        addCoin(c, 1.35, d);
      }
    }
    // Cones to smash for fun
    for (let i = 0; i < 16; i++) {
      const rx = (i % 4 - 1.5) * 90;
      const rz = (Math.floor(i / 4) - 1.5) * 90;
      addCone(rx + 6, 0, rz + 12);
    }
  } else if (levelId === 'custom') {
    const pieces = customPieces.length > 0 ? customPieces : [];
    const startP = pieces.find((p) => p.type === 'start') || pieces[0];
    if (startP) {
      spawnX = startP.gx * BUILDER_CELL;
      spawnZ = startP.gz * BUILDER_CELL;
      spawnAngle = -startP.rot * (Math.PI / 2);
    }

    for (const p of pieces) {
      const wx = p.gx * BUILDER_CELL;
      const wz = p.gz * BUILDER_CELL;
      const ang = -p.rot * (Math.PI / 2);

      // Base asphalt cell
      const tileGeo = new THREE.PlaneGeometry(BUILDER_CELL, BUILDER_CELL);
      tileGeo.rotateX(-Math.PI / 2);
      const tile = new THREE.Mesh(tileGeo, roadMat);
      tile.position.set(wx, 0.03, wz);
      tile.receiveShadow = true;
      group.add(tile);

      roadSegments.push({
        x1: wx,
        z1: wz - BUILDER_CELL * 0.45,
        x2: wx,
        z2: wz + BUILDER_CELL * 0.45,
        w: BUILDER_CELL * 0.9,
      });

      if (p.type === 'ramp') {
        const r: RampBox = {
          x: wx,
          z: wz,
          baseY: 0,
          length: BUILDER_CELL * 0.85,
          width: 12,
          height: 4.5,
          angle: ang,
        };
        ramps.push(r);
        group.add(createRampMesh(r, textures.rampChevron));
      } else if (p.type === 'loop') {
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(11.5, 0.85, 10, 28, Math.PI),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.75,
          })
        );
        arch.position.set(wx, 0.2, wz);
        arch.rotation.y = ang;
        group.add(arch);
        addBoostPad(wx, 0, wz, ang);
      } else if (p.type === 'obstacle') {
        addCone(wx - 4, 0, wz - 3);
        addCone(wx + 4, 0, wz + 3);
        addCone(wx, 0, wz);
      } else if (p.type === 'coin') {
        addCoin(wx, 1.4, wz);
        addCoin(wx - 4, 1.4, wz);
        addCoin(wx + 4, 1.4, wz);
      } else if (p.type === 'finish') {
        addCheckpoint(wx, 0, wz, ang, 20, true);
      } else if (p.type === 'curveL' || p.type === 'curveR') {
        addCheckpoint(wx, 0, wz, ang, 18, false);
      }
    }
    // Guarantee at least one finish checkpoint if builder lacked one
    if (!checkpoints.some((c) => c.isFinish) && pieces.length > 0) {
      const last = pieces[pieces.length - 1];
      addCheckpoint(last.gx * BUILDER_CELL, 0, last.gz * BUILDER_CELL, 0, 20, true);
    }
  }

  const addRoadblock = (x: number, z: number, angle: number) => {
    const rb = new THREE.Group();
    rb.position.set(x, 0, z);
    rb.rotation.y = angle;
    const barMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    for (const off of [-6, 0, 6]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.35, 1.2), off === 0 ? whiteMat : barMat);
      b.position.set(off, 0.68, 0);
      b.castShadow = true;
      rb.add(b);
    }
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    beacon.position.set(0, 1.7, 0);
    rb.add(beacon);
    group.add(rb);
    roadblockPositions.push({ x, z, angle });
    colliders.push({ x, z, hx: 5.5, hz: 1.2, breakable: true, mesh: rb, broken: false });
  };

  const floorYAt = (x: number, z: number, _currentY: number) => {
    let bestY = 0;
    let slopePitch = 0;
    let onRamp = false;

    for (const r of ramps) {
      const dx = x - r.x;
      const dz = z - r.z;
      const cos = Math.cos(-r.angle);
      const sin = Math.sin(-r.angle);
      const localX = dx * cos - dz * sin;
      const localZ = dx * sin + dz * cos;
      if (Math.abs(localX) <= r.width * 0.54 && Math.abs(localZ) <= r.length * 0.52) {
        // localZ goes from +length/2 (low) to -length/2 (high)
        const t = THREE.MathUtils.clamp((r.length * 0.5 - localZ) / r.length, 0, 1);
        const h = r.baseY + t * r.height;
        if (h > bestY) {
          bestY = h;
          slopePitch = Math.atan2(r.height, r.length);
          onRamp = true;
        }
      }
    }
    return { y: bestY, slopePitch, onRamp };
  };

  return {
    group,
    theme,
    isOpenCity,
    bounds,
    spawnX,
    spawnY,
    spawnZ,
    spawnAngle,
    roadSegments,
    ramps,
    colliders,
    coins,
    checkpoints,
    boostPads,
    floorYAt,
    addRoadblock,
    roadblockPositions,
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}
