import { useEffect, useRef } from 'react';
import { HudSnapshot } from '../game/types';

interface MinimapProps {
  data: HudSnapshot['minimap'];
  isPolice: boolean;
}

export function Minimap({ data, isPolice }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark GTA V radar base
    ctx.fillStyle = '#0d141c';
    ctx.fillRect(0, 0, w, h);

    const scale = isPolice ? 0.56 : 0.44;
    const cx = w / 2;
    const cy = h / 2;

    ctx.save();
    ctx.translate(cx, cy);
    // Rotate map relative to player facing up (-Z)
    ctx.rotate(data.pAngle);

    const toMap = (wx: number, wz: number) => ({
      mx: (wx - data.px) * scale,
      my: (wz - data.pz) * scale,
    });

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    const step = 45 * scale;
    const offX = -((data.px * scale) % step);
    const offY = -((data.pz * scale) % step);
    for (let x = -w; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + offX, -h);
      ctx.lineTo(x + offX, h);
      ctx.stroke();
    }
    for (let y = -h; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(-w, y + offY);
      ctx.lineTo(w, y + offY);
      ctx.stroke();
    }

    // Draw roads
    ctx.lineCap = 'round';
    for (const seg of data.roadSegments) {
      const p1 = toMap(seg.x1, seg.z1);
      const p2 = toMap(seg.x2, seg.z2);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(4, seg.w * scale);
      ctx.beginPath();
      ctx.moveTo(p1.mx, p1.my);
      ctx.lineTo(p2.mx, p2.my);
      ctx.stroke();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p1.mx, p1.my);
      ctx.lineTo(p2.mx, p2.my);
      ctx.stroke();
    }

    const blinkRed = Math.floor(performance.now() / 180) % 2 === 0;

    // Entities (coins, checkpoints, finish, roadblocks, police vision cones)
    for (const ent of data.entities) {
      const p = toMap(ent.x, ent.z);
      if (Math.abs(p.mx) > w && Math.abs(p.my) > h) continue;

      if (ent.kind === 'coin') {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(p.mx, p.my, 2.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'checkpoint') {
        ctx.fillStyle = ent.active ? '#38bdf8' : 'rgba(56,189,248,0.45)';
        ctx.beginPath();
        ctx.arc(p.mx, p.my, ent.active ? 5.2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'finish') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(p.mx - 4, p.my - 4, 8, 8);
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.mx - 4, p.my - 4, 8, 8);
      } else if (ent.kind === 'roadblock') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(p.mx - 6, p.my - 2, 12, 4);
      } else if (ent.kind === 'police') {
        // Vision radar circle / cone
        ctx.fillStyle = ent.seeing
          ? 'rgba(239, 68, 68, 0.24)'
          : 'rgba(59, 130, 246, 0.16)';
        ctx.beginPath();
        ctx.arc(p.mx, p.my, 64 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ent.seeing ? 'rgba(239,68,68,0.5)' : 'rgba(59,130,246,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Flashing red/blue dot
        ctx.fillStyle = blinkRed ? '#ef4444' : '#3b82f6';
        ctx.beginPath();
        ctx.arc(p.mx, p.my, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    ctx.restore();

    // Player arrow in center pointing up
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Crisp outer border
    ctx.strokeStyle = isPolice && data.entities.some((e) => e.kind === 'police' && e.seeing)
      ? (blinkRed ? '#ef4444' : '#3b82f6')
      : 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
  }, [data, isPolice]);

  return (
    <canvas
      ref={canvasRef}
      width={186}
      height={112}
      className="block rounded-sm shadow-lg"
      aria-label="Bản đồ mini"
    />
  );
}
