import { ArrowLeft, Check, Lock } from 'lucide-react';
import { CarId, CARS, PAINT_COLORS } from '../game/types';

interface GaragePanelProps {
  coins: number;
  unlockedCars: CarId[];
  viewingCarId: CarId;
  selectedCarId: CarId;
  paintColor: string;
  onBack: () => void;
  onSelectPreview: (carId: CarId) => void;
  onSelectOrBuy: (carId: CarId) => void;
  onChangePaint: (hex: string) => void;
}

export function GaragePanel({
  coins,
  unlockedCars,
  viewingCarId,
  selectedCarId,
  paintColor,
  onBack,
  onSelectPreview,
  onSelectOrBuy,
  onChangePaint,
}: GaragePanelProps) {
  const car = CARS.find((c) => c.id === viewingCarId) || CARS[0];
  const isUnlocked = unlockedCars.includes(car.id);
  const isEquipped = selectedCarId === car.id;
  const canAfford = coins >= car.price;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Bar */}
      <div className="flex items-start justify-between">
        <button
          type="button"
          onClick={onBack}
          className="pointer-events-auto flex items-center gap-2 rounded-md border border-white/15 bg-slate-950/82 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" /> Menu
        </button>

        <div className="rounded-md border border-white/15 bg-slate-950/82 px-4 py-2 text-right">
          <div className="font-hud text-xl leading-none font-bold text-emerald-400">
            ${coins.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400">Kéo để xoay 360°</div>
        </div>
      </div>

      {/* Bottom Consolidated Showroom Dock (keeps center 3D car unobstructed!) */}
      <div className="pointer-events-auto mx-auto w-full max-w-4xl rounded-lg border border-white/15 bg-slate-950/88 p-3 shadow-2xl sm:p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {/* Car Selector & Name */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {CARS.map((c) => {
                const owned = unlockedCars.includes(c.id);
                const active = c.id === viewingCarId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectPreview(c.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                      active
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {!owned && <Lock className="h-3 w-3 text-amber-400" />}
                    <span>{c.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-3 gap-3 text-[11px]">
              <div>
                <div className="flex justify-between text-slate-400">
                  <span>Tốc độ</span>
                  <span className="font-hud text-white">{car.topSpeedKmh}</span>
                </div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-sky-400" style={{ width: `${car.statSpeed}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-slate-400">
                  <span>Gia tốc</span>
                  <span className="font-hud text-white">{car.statAccel}</span>
                </div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-emerald-400" style={{ width: `${car.statAccel}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-slate-400">
                  <span>Drift</span>
                  <span className="font-hud text-white">{car.statDrift}</span>
                </div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-amber-400" style={{ width: `${car.statDrift}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Paint Swatches + Buy/Equip */}
          <div className="flex flex-wrap items-center justify-between gap-3 md:flex-col md:items-end">
            <div className="flex flex-wrap items-center gap-1.5">
              {PAINT_COLORS.map((p) => (
                <button
                  key={p.hex}
                  type="button"
                  title={p.name}
                  onClick={() => onChangePaint(p.hex)}
                  className={`h-6 w-6 rounded-full border-2 ${
                    paintColor.toLowerCase() === p.hex.toLowerCase()
                      ? 'scale-110 border-white'
                      : 'border-white/25'
                  }`}
                  style={{ backgroundColor: p.hex }}
                  aria-label={p.name}
                />
              ))}
            </div>

            <button
              type="button"
              disabled={!isUnlocked && !canAfford}
              onClick={() => onSelectOrBuy(car.id)}
              className={`flex min-w-[155px] items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-bold whitespace-nowrap ${
                isEquipped
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                  : isUnlocked
                    ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                    : canAfford
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'cursor-not-allowed bg-slate-800 text-slate-500 border border-white/10'
              }`}
            >
              {isEquipped ? (
                <>
                  <Check className="h-4 w-4" /> Đang sử dụng
                </>
              ) : isUnlocked ? (
                'Chọn xe này'
              ) : (
                `Mua · $${car.price.toLocaleString()}`
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
