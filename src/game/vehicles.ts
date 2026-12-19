import * as THREE from 'three';
import { CarId, CARS } from './types';

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // pitches/rolls/squashes on suspension
  wheels: THREE.Group[]; // 4 wheels [FL, FR, RL, RR]
  frontWheelPivots: THREE.Group[]; // [FL, FR] for steering yaw
  paintMaterials: THREE.MeshPhysicalMaterial[];
  brakeLightsMat: THREE.MeshStandardMaterial;
  headlightCones: THREE.Mesh[];
  nitroFlames: THREE.Mesh[];
  contactShadow: THREE.Mesh;
  // Police extras
  sirenRedMat?: THREE.MeshStandardMaterial;
  sirenBlueMat?: THREE.MeshStandardMaterial;
  sirenRedLight?: THREE.PointLight;
  sirenBlueLight?: THREE.PointLight;
  sirenRedPool?: THREE.Mesh;
  sirenBluePool?: THREE.Mesh;
  setPaintColor: (hex: string) => void;
  setBraking: (on: boolean) => void;
  setNitro: (intensity: number, time: number) => void;
  dispose: () => void;
}

function makeSideProfileBody(
  points: Array<[number, number]>,
  width: number,
  bevel = 0.08
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 2,
  });
  // Rotate so profile X (back->front) aligns with -Z (forward), extrusion along X
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildWheel(radius: number, width: number, rimColor: number, tireMat: THREE.Material, rimMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  g.add(tire);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.025, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.6 }));
  g.add(hub);

  const spokeMat = new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.25, metalness: 0.92 });
  for (let s = 0; s < 5; s++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, radius * 0.14, radius * 1.16), spokeMat);
    spoke.rotation.x = (s * Math.PI) / 5;
    g.add(spoke);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, width + 0.05, 10), rimMat);
  cap.rotateZ(Math.PI / 2);
  g.add(cap);
  return g;
}

export function createVehicleMesh(
  carId: CarId | 'police',
  paintHex: string,
  shadowTex: THREE.Texture,
  isSoftwareGl = false
): VehicleRig {
  const isPolice = carId === 'police';
  const spec = isPolice ? CARS[0] : CARS.find((c) => c.id === carId) || CARS[0];

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(isPolice ? '#111827' : paintHex),
    metalness: isPolice ? 0.5 : 0.72,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: 0x151921,
    roughness: 0.62,
    metalness: 0.35,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    metalness: 0.1,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.86,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.94,
    roughness: 0.16,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x171a1f,
    roughness: 0.88,
    metalness: 0.05,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  const brakeLightsMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });

  const paintMaterials: THREE.MeshPhysicalMaterial[] = [paintMat];

  // Silhouette coordinates in side profile: X = forward (+Z -> -Z after rotateY), Y = height above ground
  let profile: Array<[number, number]>;
  let bodyY = 0.28;
  let wheelRadius = 0.36;
  let wheelWidth = 0.28;
  let wheelTrack = spec.width * 0.48;
  let wheelBaseF = spec.length * 0.3;
  let wheelBaseR = -spec.length * 0.31;
  let rimColor = 0xcbd5e1;

  if (carId === 'hyper') {
    bodyY = 0.18;
    wheelRadius = 0.37;
    wheelWidth = 0.34;
    rimColor = 0x38bdf8;
    profile = [
      [-2.25, 0.24],
      [-2.32, 0.56],
      [-1.78, 0.72],
      [-0.82, 0.92],
      [0.12, 0.88],
      [1.05, 0.54],
      [2.12, 0.36],
      [2.32, 0.14],
      [1.55, 0.08],
      [-1.7, 0.08],
    ];
  } else if (carId === 'muscle') {
    bodyY = 0.26;
    wheelRadius = 0.39;
    wheelWidth = 0.33;
    rimColor = 0xf59e0b;
    profile = [
      [-2.28, 0.18],
      [-2.32, 0.66],
      [-1.55, 0.74],
      [-0.95, 1.06],
      [0.25, 1.08],
      [0.85, 0.68],
      [2.18, 0.6],
      [2.32, 0.22],
      [-2.0, 0.12],
    ];
  } else if (carId === 'sports') {
    bodyY = 0.22;
    wheelRadius = 0.36;
    wheelWidth = 0.3;
    rimColor = 0xe2e8f0;
    profile = [
      [-2.18, 0.2],
      [-2.22, 0.64],
      [-1.48, 0.72],
      [-0.88, 1.0],
      [0.18, 1.0],
      [0.92, 0.6],
      [2.05, 0.44],
      [2.22, 0.14],
      [-1.95, 0.1],
    ];
  } else if (carId === 'buggy') {
    bodyY = 0.46;
    wheelRadius = 0.52;
    wheelWidth = 0.42;
    wheelTrack = spec.width * 0.5;
    wheelBaseF = 1.48;
    wheelBaseR = -1.48;
    rimColor = 0xfacc15;
    profile = [
      [-1.85, 0.2],
      [-1.95, 0.68],
      [-1.15, 0.72],
      [-0.65, 1.15],
      [0.45, 1.12],
      [0.98, 0.68],
      [1.82, 0.56],
      [1.92, 0.26],
      [1.35, 0.1],
      [-1.35, 0.1],
    ];
  } else {
    // Sedan & Police cruiser
    profile = [
      [-2.18, 0.18],
      [-2.22, 0.66],
      [-1.5, 0.7],
      [-0.95, 1.12],
      [0.32, 1.12],
      [0.88, 0.68],
      [2.08, 0.54],
      [2.22, 0.2],
      [-2.0, 0.1],
    ];
  }

  // Primary extruded chassis
  const hullGeo = makeSideProfileBody(profile, spec.width * 0.94, carId === 'hyper' ? 0.07 : 0.08);
  const hull = new THREE.Mesh(hullGeo, paintMat);
  hull.position.y = bodyY;
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyGroup.add(hull);

  // Police white doors & roof band
  if (isPolice) {
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      metalness: 0.2,
      roughness: 0.28,
      clearcoat: 0.9,
    });
    const doors = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.96, 0.54, 1.85), whiteMat);
    doors.position.set(0, bodyY + 0.38, -0.05);
    doors.castShadow = true;
    bodyGroup.add(doors);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.76, 0.12, 1.25), whiteMat);
    roof.position.set(0, bodyY + 1.11, -0.32);
    bodyGroup.add(roof);
    // Push bumper
    const bullBar = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.66, 0.44, 0.18), secondaryMat);
    bullBar.position.set(0, bodyY + 0.28, -2.3);
    bodyGroup.add(bullBar);
  }

  // Underbody skirt & diffuser
  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.96, 0.16, spec.length * 0.9),
    secondaryMat
  );
  skirt.position.set(0, bodyY + 0.08, 0);
  bodyGroup.add(skirt);

  // Glass canopy inset
  const glassW = spec.width * 0.78;
  const glassH = carId === 'hyper' ? 0.28 : 0.34;
  const glassZ = carId === 'hyper' ? 1.5 : 1.72;
  const glassY = bodyY + (carId === 'hyper' ? 0.72 : carId === 'buggy' ? 0.88 : 0.88);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(glassW, glassH, glassZ), glassMat);
  canopy.position.set(0, glassY, carId === 'muscle' ? 0.28 : -0.14);
  bodyGroup.add(canopy);

  // Front grille & splitter
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.98, 0.09, 0.38),
    secondaryMat
  );
  splitter.position.set(0, bodyY + 0.07, -spec.length * 0.49);
  bodyGroup.add(splitter);

  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.56, 0.22, 0.12),
    secondaryMat
  );
  grille.position.set(0, bodyY + 0.26, -spec.length * 0.495);
  bodyGroup.add(grille);

  // Specific iconic car details
  if (carId === 'muscle') {
    // Supercharger hood blower scoop
    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.68), chromeMat);
    blower.position.set(0, bodyY + 0.76, -1.32);
    bodyGroup.add(blower);
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.12), brakeLightsMat);
    intake.position.set(0, bodyY + 0.8, -1.67);
    bodyGroup.add(intake);
  }
  if (carId === 'buggy') {
    // Roll cage bars & roof spare lightbar
    const barL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 8), secondaryMat);
    barL.position.set(-0.62, bodyY + 1.0, 0.55);
    barL.rotation.x = 0.65;
    bodyGroup.add(barL);
    const barR = barL.clone();
    barR.position.x = 0.62;
    bodyGroup.add(barR);
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.16), headlightMat);
    lightBar.position.set(0, bodyY + 1.24, -0.45);
    bodyGroup.add(lightBar);
  }

  // Rear GT spoiler (sports, hyper, muscle)
  if (carId === 'hyper' || carId === 'sports' || carId === 'muscle') {
    const wingH = carId === 'hyper' ? 0.34 : 0.24;
    const wingZ = spec.length * 0.47;
    const wingY = bodyY + (carId === 'hyper' ? 0.88 : 0.82);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.08, wingH, 0.22), secondaryMat);
    strutL.position.set(-spec.width * 0.28, wingY - wingH * 0.5, wingZ);
    const strutR = strutL.clone();
    strutR.position.x = spec.width * 0.28;
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width * 1.02, 0.07, carId === 'hyper' ? 0.42 : 0.28),
      carId === 'hyper' ? secondaryMat : paintMat
    );
    blade.position.set(0, wingY, wingZ + 0.04);
    blade.castShadow = true;
    const endL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.44), paintMat);
    endL.position.set(-spec.width * 0.51, wingY, wingZ + 0.04);
    const endR = endL.clone();
    endR.position.x = spec.width * 0.51;
    bodyGroup.add(strutL, strutR, blade, endL, endR);
  }

  // Side mirrors
  const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.16), paintMat);
  mirrorL.position.set(-spec.width * 0.52, bodyY + 0.72, -0.58);
  const mirrorR = mirrorL.clone();
  mirrorR.position.x = spec.width * 0.52;
  bodyGroup.add(mirrorL, mirrorR);

  // Headlights & soft ground light cones
  const hlY = bodyY + (carId === 'hyper' ? 0.34 : 0.42);
  const hlZ = -spec.length * 0.49;
  const hlW = carId === 'hyper' ? 0.44 : 0.36;
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(hlW, 0.12, 0.1), headlightMat);
  hlL.position.set(-spec.width * 0.31, hlY, hlZ);
  const hlR = hlL.clone();
  hlR.position.x = spec.width * 0.31;
  bodyGroup.add(hlL, hlR);

  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const coneGeo = new THREE.PlaneGeometry(2.6, 11);
  coneGeo.rotateX(-Math.PI / 2);
  const coneL = new THREE.Mesh(coneGeo, coneMat);
  coneL.position.set(-spec.width * 0.3, 0.08, hlZ - 5.6);
  const coneR = new THREE.Mesh(coneGeo, coneMat);
  coneR.position.set(spec.width * 0.3, 0.08, hlZ - 5.6);
  root.add(coneL, coneR);

  // Brake / Tail light bar
  const tlZ = spec.length * 0.49;
  const tlY = bodyY + (carId === 'hyper' ? 0.46 : 0.5);
  const tlBar = new THREE.Mesh(
    new THREE.BoxGeometry(carId === 'hyper' ? spec.width * 0.78 : spec.width * 0.72, 0.12, 0.08),
    brakeLightsMat
  );
  tlBar.position.set(0, tlY, tlZ);
  bodyGroup.add(tlBar);

  // Twin exhausts + Nitro flame cones
  const exMat = chromeMat;
  const flameGeo = new THREE.ConeGeometry(0.16, 1.55, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.78);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const nitroFlames: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.3, 10), exMat);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(side * 0.38, bodyY + 0.14, spec.length * 0.49);
    bodyGroup.add(ex);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(side * 0.38, bodyY + 0.14, spec.length * 0.51);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // Wheels + steering pivots
  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheelCoords: Array<[number, number, boolean]> = [
    [-wheelTrack, -wheelBaseF, true],
    [wheelTrack, -wheelBaseF, true],
    [-wheelTrack, -wheelBaseR, false],
    [wheelTrack, -wheelBaseR, false],
  ];
  for (const [wx, wz, isFront] of wheelCoords) {
    const w = buildWheel(wheelRadius, wheelWidth, rimColor, tireMat, chromeMat);
    if (isFront) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wheelRadius, wz);
      pivot.add(w);
      root.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      w.position.set(wx, wheelRadius, wz);
      root.add(w);
    }
    wheels.push(w);
  }

  // Contact shadow grounding plane
  const shadowGeo = new THREE.PlaneGeometry(spec.width * 1.48, spec.length * 1.32);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  // Police lightbar & reflective red/blue road pools
  let sirenRedMat: THREE.MeshStandardMaterial | undefined;
  let sirenBlueMat: THREE.MeshStandardMaterial | undefined;
  let sirenRedLight: THREE.PointLight | undefined;
  let sirenBlueLight: THREE.PointLight | undefined;
  let sirenRedPool: THREE.Mesh | undefined;
  let sirenBluePool: THREE.Mesh | undefined;

  if (isPolice) {
    sirenRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 3.0,
      roughness: 0.15,
    });
    sirenBlueMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 3.0,
      roughness: 0.15,
    });
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.28), secondaryMat);
    barBase.position.set(0, bodyY + 1.2, -0.25);
    const barR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.24), sirenRedMat);
    barR.position.set(-0.34, bodyY + 1.26, -0.25);
    const barB = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.24), sirenBlueMat);
    barB.position.set(0.34, bodyY + 1.26, -0.25);
    bodyGroup.add(barBase, barR, barB);

    const poolGeo = new THREE.PlaneGeometry(7.5, 7.5);
    poolGeo.rotateX(-Math.PI / 2);
    sirenRedPool = new THREE.Mesh(
      poolGeo,
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        color: 0xef4444,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sirenRedPool.position.set(-2.2, 0.09, 0);
    sirenBluePool = new THREE.Mesh(
      poolGeo,
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        color: 0x3b82f6,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sirenBluePool.position.set(2.2, 0.09, 0);
    root.add(sirenRedPool, sirenBluePool);

    if (!isSoftwareGl) {
      sirenRedLight = new THREE.PointLight(0xef4444, 0, 14, 1.8);
      sirenRedLight.position.set(-0.8, 2.2, -0.25);
      sirenBlueLight = new THREE.PointLight(0x3b82f6, 0, 14, 1.8);
      sirenBlueLight.position.set(0.8, 2.2, -0.25);
      root.add(sirenRedLight, sirenBlueLight);
    }
  }

  return {
    root,
    bodyGroup,
    wheels,
    frontWheelPivots,
    paintMaterials,
    brakeLightsMat,
    headlightCones: [coneL, coneR],
    nitroFlames,
    contactShadow,
    sirenRedMat,
    sirenBlueMat,
    sirenRedLight,
    sirenBlueLight,
    sirenRedPool,
    sirenBluePool,
    setPaintColor: (hex: string) => {
      if (isPolice) return;
      paintMat.color.set(hex);
    },
    setBraking: (on: boolean) => {
      brakeLightsMat.emissiveIntensity = on ? 4.4 : 1.0;
    },
    setNitro: (intensity: number, time: number) => {
      const visible = intensity > 0.05;
      const flicker = 0.8 + Math.sin(time * 55) * 0.25 + Math.random() * 0.2;
      for (const f of nitroFlames) {
        f.visible = visible;
        if (visible) {
          f.scale.set(0.85 + intensity * 0.35, 0.85 + intensity * 0.35, (0.7 + intensity * 0.9) * flicker);
        }
      }
    },
    dispose: () => {
      root.traverse((obj) => {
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
