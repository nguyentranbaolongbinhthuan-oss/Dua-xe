import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
  Home,
} from 'lucide-react';
import { useRef } from 'react';
import { HudSnapshot, TouchInputState } from '../game/types';
import { Minimap } from './Minimap';

interface HudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onPauseToggle: () => void;
  onRestart: () => void;
  onExitMenu: () => void;
  onTouchChange: (key: keyof TouchInputState, pressed: boolean) => void;
  onReturnBuilder?: () => void;
  isCustomTrack?: boolean;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
}

interface TouchButtonProps {
  inputKey: keyof TouchInputState;
  onTouchChange: (key: keyof TouchInputState, pressed: boolean) => void;
  className: string;
  children: React.ReactNode;
  label: string;
}

function TouchPadButton({ inputKey, onTouchChange, className, children, label }: TouchButtonProps) {
  const activePointers = useRef<Set<number>>(new Set());

  const press = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    activePointers.current.add(e.pointerId);
    e.currentTarget.dataset.active = 'true';
    onTouchChange(inputKey, true);
  };

  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size === 0) {
      e.currentTarget.dataset.active = 'false';
      onTouchChange(inputKey, false);
    }
  };

  return (
    <button
      type="button"
      aria-label={label}
      data-active="false"
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-btn flex flex-col items-center justify-center rounded-lg border select-none ${className}`}
    >
      {children}
    </button>
  );
}

export function Hud({
  hud,
  muted,
  onToggleMute,
  onCycleCamera,
  onPauseToggle,
  onRestart,
  onExitMenu,
  onTouchChange,
  onReturnBuilder,
  isCustomTrack,
}: HudProps) {
  const camLabel =
    hud.cameraMode === 'near' ? 'Gần' : hud.cameraMode === 'far' ? 'Xa' : 'Capo';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Nitro Speed Lines overlay */}
      {hud.nitroActive && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(circle at center, transparent 48%, rgba(56, 189, 248, 0.24) 100%)',
            boxShadow: 'inset 0 0 90px rgba(56, 189, 248, 0.35)',
          }}
        />
      )}

      {/* TOP-LEFT Quick Utility Buttons */}
      <div className="pointer-events-auto fixed top-3 left-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onPauseToggle}
          className="flex h-10 w-10 items-center justify-center rounded-md border border-white/20 bg-slate-950/75 text-white hover:bg-slate-900"
          aria-label="Tạm dừng"
        >
          <Pause className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onCycleCamera}
          className="flex h-10 items-center gap-1.5 rounded-md border border-white/20 bg-slate-950/75 px-3 text-xs font-semibold text-white hover:bg-slate-900"
          aria-label="Đổi góc nhìn"
        >
          <Camera className="h-3.5 w-3.5 text-sky-400" />
          <span>{camLabel}</span>
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          className="flex h-10 w-10 items-center justify-center rounded-md border border-white/20 bg-slate-950/75 text-white hover:bg-slate-900"
          aria-label="Âm thanh"
        >
          {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-sky-400" />}
        </button>
      </div>

      {/* TOP-RIGHT GTA V Status Cluster */}
      <div className="fixed top-3 right-3 flex flex-col items-end gap-1.5">
        {/* Wanted Stars (Police mode) */}
        {hud.isPolice && (
          <div className="flex items-center gap-1 rounded-sm bg-slate-950/70 px-2.5 py-1">
            {[1, 2, 3, 4, 5].map((n) => {
              const active = n <= hud.wantedStars;
              return (
                <Star
                  key={n}
                  className={`h-5 w-5 ${
                    active
                      ? hud.inSight
                        ? 'wanted-star-active fill-current'
                        : 'wanted-star-escape fill-current'
                      : 'text-slate-600/70'
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Green Cash / Coin Readout (GTA V style) */}
        <div className="font-hud text-right text-2xl leading-none font-bold tracking-tight text-emerald-400 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
          ${hud.totalCoins.toLocaleString()}
        </div>

        {/* Clean unboxed Score · Timer · Progress metadata */}
        <div className="font-hud flex items-center gap-2 rounded-sm bg-slate-950/72 px-2.5 py-1 text-xs font-semibold text-slate-100">
          <span className="text-amber-400">{hud.score.toLocaleString()} điểm</span>
          <span className="text-slate-500">·</span>
          <span>{formatTime(hud.elapsed)}</span>
          {!hud.isPolice && hud.checkpointTotal > 0 && (
            <>
              <span className="text-slate-500">·</span>
              <span className="text-sky-300">
                CP {Math.min(hud.checkpointIdx + 1, hud.checkpointTotal)}/{hud.checkpointTotal}
              </span>
            </>
          )}
          {hud.isPolice && (
            <>
              <span className="text-slate-500">·</span>
              <span className="text-rose-400">{hud.policeCount} xe CS</span>
            </>
          )}
        </div>

        {/* Police Escape / Bust progress bar */}
        {hud.isPolice && !hud.inSight && hud.escapeTimer > 0 && (
          <div className="flex w-44 flex-col items-end gap-0.5">
            <span className="font-hud text-[11px] font-bold text-sky-300 drop-shadow-[0_1px_3px_#000]">
              THOÁT TRUY NÃ {Math.max(0, Math.ceil(10 - hud.escapeTimer))}s
            </span>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
              <div
                className="h-full bg-sky-400"
                style={{ width: `${Math.min(100, (hud.escapeTimer / 10) * 100)}%` }}
              />
            </div>
          </div>
        )}
        {hud.isPolice && hud.bustTimer > 0.15 && (
          <div className="flex w-44 flex-col items-end gap-0.5">
            <span className="font-hud text-[11px] font-bold text-rose-400 drop-shadow-[0_1px_3px_#000]">
              SẮP BỊ BẮT!
            </span>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
              <div
                className="h-full bg-rose-500"
                style={{ width: `${Math.min(100, (hud.bustTimer / 3) * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* CENTER Event / Wrong Way / Countdown Banners */}
      <div className="fixed top-14 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5">
        {hud.wrongWay && (
          <div className="font-display rounded-sm bg-rose-600/90 px-4 py-1 text-lg font-bold tracking-wider text-white shadow-lg">
            NGƯỢC CHIỀU
          </div>
        )}
        {hud.eventBanner && (
          <div
            className={`font-display rounded-sm px-4 py-1 text-lg font-bold tracking-wide shadow-lg ${
              hud.eventBannerTone === 'gold'
                ? 'bg-amber-500/92 text-slate-950'
                : hud.eventBannerTone === 'danger'
                  ? 'bg-rose-600/92 text-white'
                  : hud.eventBannerTone === 'success'
                    ? 'bg-emerald-500/92 text-slate-950'
                    : 'bg-sky-500/92 text-slate-950'
            }`}
          >
            {hud.eventBanner}
          </div>
        )}
        {hud.drifting && hud.driftCombo > 0.4 && (
          <div className="font-hud text-sm font-bold text-amber-300 drop-shadow-[0_2px_4px_#000]">
            DRIFT x{hud.driftCombo.toFixed(1)}
          </div>
        )}
      </div>

      {hud.status === 'countdown' && (
        <div className="fixed inset-0 flex items-center justify-center">
          <div className="font-display text-8xl font-black text-amber-400 drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)]">
            {hud.countdownVal}
          </div>
        </div>
      )}

      {/* BOTTOM-LEFT: GTA V Minimap + Left/Right Touch Steering */}
      <div className="pointer-events-none fixed bottom-3 left-3 flex flex-col gap-2">
        <div className="pointer-events-auto flex items-center gap-2">
          <TouchPadButton
            inputKey="left"
            onTouchChange={onTouchChange}
            label="Rẽ trái"
            className="h-16 w-20 border-white/25 bg-slate-950/72 text-white hover:bg-slate-800/80"
          >
            <ChevronLeft className="h-8 w-8" />
          </TouchPadButton>
          <TouchPadButton
            inputKey="right"
            onTouchChange={onTouchChange}
            label="Rẽ phải"
            className="h-16 w-20 border-white/25 bg-slate-950/72 text-white hover:bg-slate-800/80"
          >
            <ChevronRight className="h-8 w-8" />
          </TouchPadButton>
        </div>
        <div className="hidden sm:block">
          <Minimap data={hud.minimap} isPolice={hud.isPolice} />
        </div>
      </div>

      {/* On very compact mobile landscape show minimap cleanly top-center-left? Actually keep visible scaled! */}
      <div className="fixed bottom-3 left-[184px] origin-bottom-left scale-[0.72] sm:hidden">
        <Minimap data={hud.minimap} isPolice={hud.isPolice} />
      </div>

      {/* BOTTOM-RIGHT: Digital Speedometer + Nitro Bar + Touch Pedals */}
      <div className="pointer-events-none fixed right-3 bottom-3 flex flex-col items-end gap-2">
        {/* Speedometer & Nitro */}
        <div className="flex flex-col items-end rounded-sm border border-white/15 bg-slate-950/76 px-3 py-1.5">
          <div className="flex items-baseline gap-1.5">
            <span className="font-hud text-3xl leading-none font-bold text-white">
              {String(hud.speedKmh).padStart(3, '0')}
            </span>
            <span className="text-[11px] font-semibold text-slate-400">KM/H</span>
          </div>
          <div className="mt-1.5 flex w-32 items-center gap-1.5">
            <Flame className={`h-3.5 w-3.5 shrink-0 ${hud.nitroActive ? 'text-sky-300' : 'text-sky-500'}`} />
            <div className="h-2 flex-1 overflow-hidden rounded-sm bg-slate-800">
              <div
                className={`h-full transition-[width] duration-75 ${
                  hud.nitroActive ? 'bg-cyan-300' : 'bg-sky-500'
                }`}
                style={{ width: `${hud.nitro}%` }}
              />
            </div>
          </div>
        </div>

        {/* Multi-touch Gas / Brake / Drift / Nitro controls */}
        <div className="pointer-events-auto flex items-end gap-2">
          <div className="flex flex-col gap-2">
            <TouchPadButton
              inputKey="nitro"
              onTouchChange={onTouchChange}
              label="Nitro"
              className="h-12 w-18 border-sky-400/60 bg-sky-600/35 text-xs font-bold text-sky-200"
            >
              <Flame className="h-4 w-4 text-sky-300" />
              <span className="text-[10px]">NITRO</span>
            </TouchPadButton>
            <TouchPadButton
              inputKey="handbrake"
              onTouchChange={onTouchChange}
              label="Phanh tay"
              className="h-12 w-18 border-amber-400/55 bg-amber-600/30 text-[10px] font-bold text-amber-200"
            >
              DRIFT
            </TouchPadButton>
          </div>

          <TouchPadButton
            inputKey="brake"
            onTouchChange={onTouchChange}
            label="Phanh lùi"
            className="h-16 w-16 border-rose-400/50 bg-rose-950/65 text-xs font-bold text-rose-200"
          >
            PHANH
          </TouchPadButton>

          <TouchPadButton
            inputKey="gas"
            onTouchChange={onTouchChange}
            label="Ga"
            className="h-24 w-20 border-emerald-400/65 bg-emerald-600/40 text-sm font-bold text-emerald-100"
          >
            GA
          </TouchPadButton>
        </div>
      </div>

      {/* PAUSE MODAL */}
      {hud.status === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-sm rounded-lg border border-white/15 bg-slate-900 p-6 text-center shadow-2xl">
            <h2 className="font-display text-4xl font-bold text-white">TẠM DỪNG</h2>
            <p className="mt-1 text-xs text-slate-400">
              WASD / Phím mũi tên lái · Space Drift · Shift Nitro · C Góc nhìn
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onPauseToggle}
                className="flex items-center justify-center gap-2 rounded-md bg-sky-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-400"
              >
                <Play className="h-4 w-4" /> Tiếp tục đua
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="flex items-center justify-center gap-2 rounded-md border border-white/15 bg-slate-800 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" /> Chơi lại màn này
              </button>
              {isCustomTrack && onReturnBuilder && (
                <button
                  type="button"
                  onClick={onReturnBuilder}
                  className="rounded-md border border-amber-400/40 bg-amber-500/15 py-2.5 text-sm font-semibold text-amber-300 hover:bg-amber-500/25"
                >
                  Quay lại trình xây đường đua
                </button>
              )}
              <button
                type="button"
                onClick={onExitMenu}
                className="flex items-center justify-center gap-2 rounded-md border border-white/10 bg-slate-950 py-2.5 text-sm font-semibold text-slate-300 hover:bg-slate-800"
              >
                <Home className="h-4 w-4" /> Về menu chính
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESULT / BUSTED / ESCAPED MODAL */}
      {(hud.status === 'finished' || hud.status === 'busted' || hud.status === 'escaped') &&
        hud.finalStats && (
          <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/82 p-4">
            <div className="w-full max-w-md rounded-lg border border-white/15 bg-slate-900 p-6 text-center shadow-2xl">
              <h2
                className={`font-display text-5xl font-black tracking-wider ${
                  hud.status === 'busted'
                    ? 'text-rose-500'
                    : hud.status === 'escaped'
                      ? 'text-sky-400'
                      : 'text-amber-400'
                }`}
              >
                {hud.status === 'busted'
                  ? 'BUSTED'
                  : hud.status === 'escaped'
                    ? 'THOÁT TRUY NÃ'
                    : 'HOÀN THÀNH'}
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                {hud.status === 'busted'
                  ? 'Xe bạn đã bị cảnh sát khống chế'
                  : hud.status === 'escaped'
                    ? 'Bạn đã cắt đuôi cảnh sát thành công'
                    : hud.finalStats.isNewBest
                      ? 'Kỷ lục điểm số mới!'
                      : 'Chặng đua hoàn tất'}
              </p>

              <div className="font-hud mt-5 grid grid-cols-3 gap-3 border-y border-white/10 py-4">
                <div>
                  <div className="text-[11px] text-slate-400">Điểm số</div>
                  <div className="text-xl font-bold text-white">
                    {hud.finalStats.score.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Thời gian</div>
                  <div className="text-xl font-bold text-sky-300">
                    {formatTime(hud.finalStats.time)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Xu thưởng</div>
                  <div className="text-xl font-bold text-emerald-400">
                    +${(hud.finalStats.coins + hud.finalStats.bonusCoins).toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex flex-1 items-center justify-center gap-2 rounded-md bg-sky-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-400"
                >
                  <RotateCcw className="h-4 w-4" /> Chơi lại
                </button>
                {isCustomTrack && onReturnBuilder && (
                  <button
                    type="button"
                    onClick={onReturnBuilder}
                    className="flex-1 rounded-md border border-amber-400/40 bg-amber-500/20 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/30"
                  >
                    Sửa đường
                  </button>
                )}
                <button
                  type="button"
                  onClick={onExitMenu}
                  className="flex flex-1 items-center justify-center gap-2 rounded-md border border-white/15 bg-slate-800 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
                >
                  <Home className="h-4 w-4" /> Menu
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  );
}
