import * as THREE from 'three';
import { ProceduralTexturePack } from './textures';

interface PooledParticle {
  active: boolean;
  mesh: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  gravity: number;
}

interface SkidQuad {
  mesh: THREE.Mesh;
  life: number;
}

export class VfxPool {
  public readonly group = new THREE.Group();
  private smokePool: PooledParticle[] = [];
  private sparkPool: PooledParticle[] = [];
  private coinPool: PooledParticle[] = [];
  private introMotes: THREE.Points;
  private skidMarks: SkidQuad[] = [];
  private skidCursor = 0;
  private skidGeo: THREE.PlaneGeometry;
  private skidMat: THREE.MeshBasicMaterial;

  constructor(textures: ProceduralTexturePack) {
    // Tire smoke pool (object pooled)
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.particleSoft,
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.group.add(sprite);
      this.smokePool.push({
        active: false,
        mesh: sprite,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1,
        startScale: 0.7, endScale: 2.2,
        gravity: -0.8,
      });
    }

    // Sparks / backfire pool
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.sparkle,
        color: 0xfbbf24,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.group.add(sprite);
      this.sparkPool.push({
        active: false,
        mesh: sprite,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 0.4,
        startScale: 0.55, endScale: 0.08,
        gravity: 16,
      });
    }

    // Coin burst pool
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.sparkle,
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.group.add(sprite);
      this.coinPool.push({
        active: false,
        mesh: sprite,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 0.65,
        startScale: 0.85, endScale: 0.05,
        gravity: 9,
      });
    }

    // Skid marks ring buffer
    this.skidGeo = new THREE.PlaneGeometry(0.42, 1.35);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      map: textures.skidMark,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(this.skidGeo, this.skidMat);
      m.visible = false;
      this.group.add(m);
      this.skidMarks.push({ mesh: m, life: 0 });
    }

    // Floating cinematic intro motes
    const moteCount = 90;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 30;
      positions[i * 3 + 1] = 0.5 + Math.random() * 8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const moteMat = new THREE.PointsMaterial({
      map: textures.sparkle,
      color: 0xbae6fd,
      size: 0.42,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.introMotes = new THREE.Points(moteGeo, moteMat);
    this.introMotes.visible = false;
    this.group.add(this.introMotes);
  }

  public setIntroMotesVisible(visible: boolean): void {
    this.introMotes.visible = visible;
  }

  public spawnSmoke(x: number, y: number, z: number, vx = 0, vz = 0, scale = 1): void {
    const p = this.smokePool.find((item) => !item.active);
    if (!p) return;
    p.active = true;
    p.life = 0;
    p.maxLife = 0.55 + Math.random() * 0.35;
    p.vx = vx * 0.15 + (Math.random() - 0.5) * 1.4;
    p.vy = 0.8 + Math.random() * 1.1;
    p.vz = vz * 0.15 + (Math.random() - 0.5) * 1.4;
    p.startScale = 0.65 * scale;
    p.endScale = 2.4 * scale;
    p.mesh.position.set(x, y + 0.18, z);
    p.mesh.scale.setScalar(p.startScale);
    p.mesh.visible = true;
    p.mesh.material.color.setHex(0xe2e8f0);
    p.mesh.material.opacity = 0.52;
  }

  public spawnSparkBurst(x: number, y: number, z: number, count = 10, colorHex = 0xfb923c): void {
    let spawned = 0;
    for (const p of this.sparkPool) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.26;
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 10;
      p.vx = Math.cos(a) * spd;
      p.vy = 2.5 + Math.random() * 6.5;
      p.vz = Math.sin(a) * spd;
      p.startScale = 0.65 + Math.random() * 0.4;
      p.endScale = 0.08;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(p.startScale);
      p.mesh.material.color.setHex(colorHex);
      p.mesh.material.opacity = 0.95;
      p.mesh.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }

  public spawnCoinBurst(x: number, y: number, z: number): void {
    let spawned = 0;
    for (const p of this.coinPool) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.3;
      const a = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 6;
      p.vx = Math.cos(a) * spd;
      p.vy = 3.5 + Math.random() * 5;
      p.vz = Math.sin(a) * spd;
      p.startScale = 0.95;
      p.endScale = 0.06;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(p.startScale);
      p.mesh.material.color.setHex(spawned % 2 === 0 ? 0xfde047 : 0xfef9c3);
      p.mesh.material.opacity = 1;
      p.mesh.visible = true;
      spawned++;
      if (spawned >= 12) break;
    }
  }

  public spawnSkidMark(x: number, y: number, z: number, angle: number): void {
    const q = this.skidMarks[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.skidMarks.length;
    q.mesh.position.set(x, y + 0.035, z);
    q.mesh.rotation.y = angle;
    q.mesh.visible = true;
    q.life = 7.5;
  }

  public clearAll(): void {
    for (const p of [...this.smokePool, ...this.sparkPool, ...this.coinPool]) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const s of this.skidMarks) {
      s.life = 0;
      s.mesh.visible = false;
    }
  }

  public update(dt: number, elapsed: number): void {
    if (this.introMotes.visible) {
      this.introMotes.rotation.y = elapsed * 0.09;
      this.introMotes.position.y = Math.sin(elapsed * 0.9) * 0.35;
    }

    const updatePool = (pool: PooledParticle[], alphaPeak: number) => {
      for (const p of pool) {
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        const t = p.life / p.maxLife;
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const s = p.startScale + (p.endScale - p.startScale) * t;
        p.mesh.scale.setScalar(s);
        p.mesh.material.opacity = (1 - t) * alphaPeak;
      }
    };

    updatePool(this.smokePool, 0.48);
    updatePool(this.sparkPool, 1.0);
    updatePool(this.coinPool, 1.0);

    for (const s of this.skidMarks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) s.mesh.visible = false;
    }
  }

  public dispose(): void {
    this.skidGeo.dispose();
    this.skidMat.dispose();
    this.introMotes.geometry.dispose();
    (this.introMotes.material as THREE.Material).dispose();
    for (const p of [...this.smokePool, ...this.sparkPool, ...this.coinPool]) {
      p.mesh.material.dispose();
    }
  }
}
