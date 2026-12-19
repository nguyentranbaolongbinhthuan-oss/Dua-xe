import * as THREE from 'three';

export interface ProceduralTexturePack {
  roadNight: THREE.CanvasTexture;
  roadNightRough: THREE.CanvasTexture;
  roadDay: THREE.CanvasTexture;
  roadStunt: THREE.CanvasTexture;
  rampChevron: THREE.CanvasTexture;
  checkered: THREE.CanvasTexture;
  buildingNight: THREE.CanvasTexture;
  buildingDay: THREE.CanvasTexture;
  groundNight: THREE.CanvasTexture;
  groundDay: THREE.CanvasTexture;
  showroomFloor: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleSoft: THREE.CanvasTexture;
  sparkle: THREE.CanvasTexture;
  skidMark: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function setupTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildAsphalt(
  anisotropy: number,
  base: string,
  stripeColor: string,
  edgeColor: string,
  wetPuddles: boolean
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = wetPuddles ? 22 + Math.floor(Math.random() * 34) : 45 + Math.floor(Math.random() * 38);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  if (wetPuddles) {
    for (let i = 0; i < 8; i++) {
      const gx = 90 + Math.random() * 332;
      const gy = Math.random() * 512;
      const r = 48 + Math.random() * 72;
      const grad = ctx.createRadialGradient(gx, gy, 5, gx, gy, r);
      grad.addColorStop(0, 'rgba(38, 56, 86, 0.35)');
      grad.addColorStop(1, 'rgba(15, 22, 34, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Shoulders & edge lines
  ctx.fillStyle = edgeColor;
  ctx.fillRect(22, 0, 10, 512);
  ctx.fillRect(480, 0, 10, 512);

  // Dashed center line
  ctx.fillStyle = stripeColor;
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(249, y, 14, 52);
  }

  return setupTex(c, true, anisotropy);
}

function buildWetRoughness(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#c8c8c8'; // mostly matte asphalt
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14; i++) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    const r = 40 + Math.random() * 90;
    const g = ctx.createRadialGradient(gx, gy, 6, gx, gy, r);
    g.addColorStop(0, 'rgba(36,36,36,0.95)'); // shiny wet puddle
    g.addColorStop(1, 'rgba(200,200,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return setupTex(c, false, anisotropy);
}

function buildStuntRoad(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#121826';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 3;
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(10, 0, 14, 512);
  ctx.fillRect(488, 0, 14, 512);

  ctx.fillStyle = '#f59e0b';
  for (let y = 24; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(256, y);
    ctx.lineTo(312, y + 48);
    ctx.lineTo(292, y + 48);
    ctx.lineTo(256, y + 18);
    ctx.lineTo(220, y + 48);
    ctx.lineTo(200, y + 48);
    ctx.closePath();
    ctx.fill();
  }
  return setupTex(c, true, anisotropy);
}

function buildRampChevron(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#f59e0b';
  for (let y = -64; y < 320; y += 64) {
    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.lineTo(232, y + 48);
    ctx.lineTo(200, y + 48);
    ctx.lineTo(128, y + 16);
    ctx.lineTo(56, y + 48);
    ctx.lineTo(24, y + 48);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);
  return setupTex(c, true, anisotropy);
}

function buildCheckered(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const s = 32;
  for (let y = 0; y < 256; y += s) {
    for (let x = 0; x < 256; x += s) {
      ctx.fillStyle = ((x / s + y / s) % 2 === 0) ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x, y, s, s);
    }
  }
  return setupTex(c, true, anisotropy);
}

function buildBuildingFacade(anisotropy: number, night: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = night ? '#0e131e' : '#64748b';
  ctx.fillRect(0, 0, 256, 512);

  // Architectural bands
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = night ? '#172033' : '#475569';
    ctx.fillRect(0, y, 256, 6);
  }
  // Windows
  for (let y = 12; y < 500; y += 32) {
    for (let x = 14; x < 242; x += 28) {
      const lit = night ? Math.random() > 0.42 : Math.random() > 0.25;
      if (night) {
        if (lit) {
          const warm = Math.random() > 0.35;
          ctx.fillStyle = warm
            ? `rgba(253, 224, 155, ${0.55 + Math.random() * 0.4})`
            : `rgba(125, 211, 252, ${0.5 + Math.random() * 0.4})`;
        } else {
          ctx.fillStyle = '#090d16';
        }
      } else {
        ctx.fillStyle = lit ? '#cbd5e1' : '#334155';
      }
      ctx.fillRect(x, y, 18, 18);
    }
  }
  return setupTex(c, true, anisotropy);
}

function buildGround(anisotropy: number, night: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = night ? '#11161f' : '#3a4a3d';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = night ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  return setupTex(c, true, anisotropy, 24, 24);
}

function buildShowroomFloor(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#0e131b';
  ctx.fillRect(0, 0, 512, 512);
  const g = ctx.createRadialGradient(256, 256, 18, 256, 256, 240);
  g.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
  g.addColorStop(0.5, 'rgba(30, 41, 59, 0.25)');
  g.addColorStop(1, 'rgba(10, 14, 20, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 510, 510);
  ctx.beginPath();
  ctx.arc(256, 256, 210, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = 4;
  ctx.stroke();
  return setupTex(c, true, anisotropy);
}

function buildRadialSprite(inner: string, mid: string, outer: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSparkle(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 52);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,220,120,0.85)');
  g.addColorStop(1, 'rgba(255,180,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 8);
  ctx.lineTo(64, 120);
  ctx.moveTo(8, 64);
  ctx.lineTo(120, 64);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSkidMark(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, 'rgba(10,10,12,0)');
  g.addColorStop(0.18, 'rgba(10,10,12,0.82)');
  g.addColorStop(0.82, 'rgba(10,10,12,0.82)');
  g.addColorStop(1, 'rgba(10,10,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTexturePack {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const roadNight = buildAsphalt(aniso, '#171c24', '#eab308', '#94a3b8', true);
  const roadNightRough = buildWetRoughness(aniso);
  const roadDay = buildAsphalt(aniso, '#343a44', '#f8fafc', '#fbbf24', false);
  const roadStunt = buildStuntRoad(aniso);
  const rampChevron = buildRampChevron(aniso);
  const checkered = buildCheckered(aniso);
  const buildingNight = buildBuildingFacade(aniso, true);
  const buildingDay = buildBuildingFacade(aniso, false);
  const groundNight = buildGround(aniso, true);
  const groundDay = buildGround(aniso, false);
  const showroomFloor = buildShowroomFloor(aniso);
  const contactShadow = buildRadialSprite('rgba(0,0,0,0.72)', 'rgba(0,0,0,0.34)', 'rgba(0,0,0,0)');
  const particleSoft = buildRadialSprite('rgba(255,255,255,0.9)', 'rgba(226,232,240,0.45)', 'rgba(226,232,240,0)');
  const sparkle = buildSparkle();
  const skidMark = buildSkidMark();

  const all = [
    roadNight,
    roadNightRough,
    roadDay,
    roadStunt,
    rampChevron,
    checkered,
    buildingNight,
    buildingDay,
    groundNight,
    groundDay,
    showroomFloor,
    contactShadow,
    particleSoft,
    sparkle,
    skidMark,
  ];

  return {
    roadNight,
    roadNightRough,
    roadDay,
    roadStunt,
    rampChevron,
    checkered,
    buildingNight,
    buildingDay,
    groundNight,
    groundDay,
    showroomFloor,
    contactShadow,
    particleSoft,
    sparkle,
    skidMark,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
