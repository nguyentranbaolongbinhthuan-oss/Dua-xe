import { ArrowLeft, Eraser, Play, RotateCw, Save, Trash2 } from 'lucide-react';
import { BuilderPieceType } from '../game/types';

interface TrackBuilderBarProps {
  tool: BuilderPieceType;
  eraseMode: boolean;
  pieceCount: number;
  rotDeg: number;
  onBack: () => void;
  onSelectTool: (t: BuilderPieceType) => void;
  onToggleErase: () => void;
  onRotate: () => void;
  onClear: () => void;
  onSave: () => void;
  onTestDrive: () => void;
  savedNotice: boolean;
}

const TOOLS: Array<{ id: BuilderPieceType; label: string }> = [
  { id: 'straight', label: 'Đường thẳng' },
  { id: 'curveL', label: 'Cua trái' },
  { id: 'curveR', label: 'Cua phải' },
  { id: 'ramp', label: 'Dốc nhảy' },
  { id: 'loop', label: 'Vòng lượn' },
  { id: 'obstacle', label: 'Chướng ngại' },
  { id: 'coin', label: 'Điểm xu' },
  { id: 'start', label: 'Xuất phát' },
  { id: 'finish', label: 'Vạch đích' },
];

export function TrackBuilderBar({
  tool,
  eraseMode,
  pieceCount,
  rotDeg,
  onBack,
  onSelectTool,
  onToggleErase,
  onRotate,
  onClear,
  onSave,
  onTestDrive,
  savedNotice,
}: TrackBuilderBarProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-md border border-white/15 bg-slate-950/82 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" /> Menu
          </button>
          <span className="rounded-md bg-slate-950/75 px-3 py-2 text-xs font-semibold text-slate-300">
            {pieceCount} khối · Góc {rotDeg}° · Chạm ô để đặt, kéo để xoay camera
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onSave}
            className="flex items-center gap-1.5 rounded-md border border-white/15 bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Save className="h-3.5 w-3.5 text-emerald-400" />
            {savedNotice ? 'Đã lưu' : 'Lưu đường'}
          </button>
          <button
            type="button"
            onClick={onTestDrive}
            className="flex items-center gap-1.5 rounded-md bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Chơi thử ngay
          </button>
        </div>
      </div>

      {/* Bottom Consolidated Builder Dock */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 rounded-lg border border-white/15 bg-slate-950/90 p-2.5 shadow-2xl">
        <div className="flex flex-1 items-center gap-1 overflow-x-auto pb-0.5">
          {TOOLS.map((t) => {
            const active = !eraseMode && tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTool(t.id)}
                className={`shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  active
                    ? 'border-sky-400 bg-sky-500/25 text-white'
                    : 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRotate}
            className="flex items-center gap-1 rounded-md border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <RotateCw className="h-3.5 w-3.5 text-sky-400" /> Xoay
          </button>
          <button
            type="button"
            onClick={onToggleErase}
            className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
              eraseMode
                ? 'border-rose-400 bg-rose-600/30 text-rose-200'
                : 'border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Eraser className="h-3.5 w-3.5" /> Xóa
          </button>
          <button
            type="button"
            onClick={onClear}
            className="flex items-center gap-1 rounded-md border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            aria-label="Xóa tất cả"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
