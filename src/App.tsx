import {
  Car,
  Hammer,
  Play,
  RotateCw,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GaragePanel } from './components/GaragePanel';
import { Hud } from './components/Hud';
import { TrackBuilderBar } from './components/TrackBuilderBar';
import { StreetApexEngine } from './game/engine';
import { loadSave, persistSave } from './game/storage';
import {
  BuilderPiece,
  BuilderPieceType,
  CarId,
  CARS,
  GameScreen,
  HudSnapshot,
  LevelId,
  LEVELS,
  SaveData,
  TouchInputState,
} from './game/types';

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StreetApexEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSave());
  const saveRef = useRef(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<GameScreen>('intro');
  const [showLevelPicker, setShowLevelPicker] = useState(false);
  const [viewingCarId, setViewingCarId] = useState<CarId>(save.selectedCar);
  const [activeLevelId, setActiveLevelId] = useState<LevelId>('street');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [isPortrait, setIsPortrait] = useState(false);

  // Track Builder UI state
  const [builderTool, setBuilderTool] = useState<BuilderPieceType>('straight');
  const [builderErase, setBuilderErase] = useState(false);
  const [builderRotDeg, setBuilderRotDeg] = useState(0);
  const [builderCount, setBuilderCount] = useState(save.customTrack.length);
  const [savedNotice, setSavedNotice] = useState(false);

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSave(next);
      return next;
    });
  }, []);

  // Orientation detection for mobile rotate-to-landscape reminder
  useEffect(() => {
    const check = () => {
      setIsPortrait(window.innerHeight > window.innerWidth && window.innerWidth < 900);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  // Mount isolated Three.js engine once
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const initSave = saveRef.current;
    const initPaint = initSave.carColors[initSave.selectedCar] || CARS[0].defaultColor;

    const engine = new StreetApexEngine(
      host,
      initSave.selectedCar,
      initPaint,
      initSave.muted,
      initSave.customTrack,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onCoinsChange: (delta) => {
          updateSave((prev) => ({ ...prev, coins: prev.coins + delta }));
        },
        onRaceFinish: (levelId, score, time, _coinsEarned, bonusCoins) => {
          updateSave((prev) => ({
            ...prev,
            coins: prev.coins + bonusCoins,
            bestScores: {
              ...prev.bestScores,
              [levelId]: Math.max(prev.bestScores[levelId] || 0, score),
            },
            bestTimes: {
              ...prev.bestTimes,
              [levelId]: prev.bestTimes[levelId]
                ? Math.min(prev.bestTimes[levelId]!, time)
                : time,
            },
          }));
        },
        onBuilderChange: (pieces: BuilderPiece[]) => {
          setBuilderCount(pieces.length);
          updateSave((prev) => ({ ...prev, customTrack: pieces }));
        },
      },
      (id) => saveRef.current.bestScores[id] || 0
    );

    engine.setTotalCoins(initSave.coins);
    engineRef.current = engine;

    // Auto-advance cinematic intro after 3.5s
    const timer = window.setTimeout(() => {
      setScreen((cur) => {
        if (cur === 'intro') {
          engine.setScreen('menu');
          return 'menu';
        }
        return cur;
      });
    }, 3500);

    return () => {
      window.clearTimeout(timer);
      engine.dispose();
      engineRef.current = null;
    };
  }, [updateSave]);

  // Keep engine coin readout synced
  useEffect(() => {
    engineRef.current?.setTotalCoins(save.coins);
  }, [save.coins]);

  const unlockAudioAndIntro = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.audio.unlock();
    if (screen === 'intro') eng.audio.startIntroMusic();
  };

  const skipIntro = () => {
    engineRef.current?.audio.unlock();
    engineRef.current?.audio.playClick();
    engineRef.current?.setScreen('menu');
    setScreen('menu');
  };

  const toggleMute = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.audio.unlock();
    const nextMuted = eng.audio.toggleMute();
    updateSave((prev) => ({ ...prev, muted: nextMuted }));
  };

  const goScreen = (next: GameScreen) => {
    engineRef.current?.audio.unlock();
    engineRef.current?.audio.playClick();
    setShowLevelPicker(false);
    if (next === 'garage') {
      setViewingCarId(save.selectedCar);
      const color = save.carColors[save.selectedCar] || CARS.find((c) => c.id === save.selectedCar)!.defaultColor;
      engineRef.current?.setCarAndPaint(save.selectedCar, color);
    }
    engineRef.current?.setScreen(next);
    setScreen(next);
  };

  const launchLevel = (levelId: LevelId) => {
    engineRef.current?.audio.unlock();
    engineRef.current?.audio.playClick();
    setShowLevelPicker(false);
    setActiveLevelId(levelId);
    setScreen('racing');
    engineRef.current?.startRace(levelId, levelId === 'custom' ? save.customTrack : undefined);
  };

  const handleGaragePreview = (carId: CarId) => {
    engineRef.current?.audio.playClick();
    setViewingCarId(carId);
    const car = CARS.find((c) => c.id === carId)!;
    const color = save.carColors[carId] || car.defaultColor;
    engineRef.current?.setCarAndPaint(carId, color);
  };

  const handleGarageSelectOrBuy = (carId: CarId) => {
    const car = CARS.find((c) => c.id === carId)!;
    const owned = save.unlockedCars.includes(carId);
    if (owned) {
      engineRef.current?.audio.playClick();
      updateSave((prev) => ({ ...prev, selectedCar: carId }));
      const color = save.carColors[carId] || car.defaultColor;
      engineRef.current?.setCarAndPaint(carId, color);
    } else if (save.coins >= car.price) {
      engineRef.current?.audio.playCoin();
      updateSave((prev) => ({
        ...prev,
        coins: prev.coins - car.price,
        unlockedCars: [...prev.unlockedCars, carId],
        selectedCar: carId,
      }));
      const color = save.carColors[carId] || car.defaultColor;
      engineRef.current?.setCarAndPaint(carId, color);
    }
  };

  const handleChangePaint = (hex: string) => {
    engineRef.current?.audio.playClick();
    updateSave((prev) => ({
      ...prev,
      carColors: { ...prev.carColors, [viewingCarId]: hex },
    }));
    engineRef.current?.setCarAndPaint(viewingCarId, hex);
  };

  const handleTouchChange = useCallback((key: keyof TouchInputState, pressed: boolean) => {
    engineRef.current?.setTouchInput(key, pressed);
  }, []);

  const currentGaragePaint =
    save.carColors[viewingCarId] || CARS.find((c) => c.id === viewingCarId)?.defaultColor || '#cbd5e1';

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#070a10] text-slate-100"
      onPointerDown={unlockAudioAndIntro}
    >
      {/* Isolated full-viewport WebGL container */}
      <div ref={canvasHostRef} className="fixed inset-0 h-full w-full" />

      {/* Subtle cinematic vignette */}
      <div
        className="pointer-events-none fixed inset-0 z-10"
        style={{
          background:
            'radial-gradient(circle at center, transparent 58%, rgba(4, 7, 14, 0.56) 100%)',
        }}
      />

      {/* INTRO SPLASH SCREEN ("Game by Bao Long") */}
      {screen === 'intro' && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center">
          <div className="intro-fade-seq flex flex-col items-center px-6 text-center">
            <div className="mb-3 h-px w-24 bg-gradient-to-r from-transparent via-sky-400 to-transparent" />
            <h1 className="font-display intro-shimmer-text text-5xl font-black tracking-[0.14em] uppercase sm:text-7xl">
              Game by Bao Long
            </h1>
            <div className="mt-3 h-px w-36 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
            <p className="mt-4 text-xs font-semibold tracking-[0.35em] text-sky-200/80 uppercase">
              Street Apex 3D
            </p>
          </div>

          <button
            type="button"
            onClick={skipIntro}
            className="fixed right-5 bottom-5 rounded-md border border-white/25 bg-slate-950/75 px-4 py-1.5 text-xs font-semibold tracking-wider text-slate-200 uppercase hover:border-sky-400 hover:text-white"
          >
            Skip
          </button>
        </div>
      )}

      {/* MAIN MENU OVERLAY (Live 3D car orbit behind) */}
      {screen === 'menu' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
          {/* Top row */}
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              {/* Bespoke SVG Title Lockup */}
              <svg
                viewBox="0 0 380 74"
                className="h-12 w-auto drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)] sm:h-16"
                aria-label="Street Apex 3D"
              >
                <defs>
                  <linearGradient id="apexGrad" x1="0" x2="1" y1="0" y2="1">
                    <stop offset="0%" stopColor="#f8fafc" />
                    <stop offset="55%" stopColor="#e2e8f0" />
                    <stop offset="100%" stopColor="#38bdf8" />
                  </linearGradient>
                </defs>
                <polygon points="0,66 16,12 28,12 12,66" fill="#f59e0b" />
                <text
                  x="38"
                  y="42"
                  fill="url(#apexGrad)"
                  fontSize="40"
                  fontWeight="900"
                  fontStyle="italic"
                  fontFamily="Barlow Condensed, Impact, system-ui, sans-serif"
                  letterSpacing="2"
                >
                  STREET APEX
                </text>
                <text
                  x="294"
                  y="64"
                  fill="#38bdf8"
                  fontSize="24"
                  fontWeight="900"
                  fontStyle="italic"
                  fontFamily="Chakra Petch, monospace"
                  letterSpacing="3"
                >
                  3D
                </text>
                <rect x="38" y="51" width="244" height="3" fill="#f59e0b" />
              </svg>
              <span className="mt-1 pl-1 text-[11px] font-medium tracking-[0.22em] text-slate-300/85 uppercase">
                Game by Bao Long
              </span>
            </div>

            <div className="pointer-events-auto flex items-center gap-2.5">
              <div className="font-hud rounded-md border border-white/15 bg-slate-950/78 px-3.5 py-1.5 text-lg font-bold text-emerald-400">
                ${save.coins.toLocaleString()}
              </div>
              <button
                type="button"
                onClick={toggleMute}
                className="flex h-10 w-10 items-center justify-center rounded-md border border-white/15 bg-slate-950/78 text-white hover:bg-slate-800"
                aria-label="Âm thanh"
              >
                {save.muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-sky-400" />}
              </button>
            </div>
          </div>

          {/* Bottom Menu Controls Dock */}
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowLevelPicker(true)}
                className="flex items-center gap-2 rounded-md bg-amber-400 px-6 py-3 text-sm font-black tracking-wide text-slate-950 uppercase shadow-lg hover:bg-amber-300"
              >
                <Play className="h-4 w-4 fill-current" /> Đua Ngay (5 Màn)
              </button>

              <button
                type="button"
                onClick={() => launchLevel('police')}
                className="flex items-center gap-2 rounded-md border border-rose-500/70 bg-rose-600/85 px-4 py-3 text-sm font-bold text-white shadow-lg hover:bg-rose-500"
              >
                <ShieldAlert className="h-4 w-4" /> Cảnh Sát Rượt Đuổi
              </button>

              <button
                type="button"
                onClick={() => goScreen('garage')}
                className="flex items-center gap-2 rounded-md border border-white/20 bg-slate-950/82 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <Car className="h-4 w-4 text-sky-400" /> Gara Xe
              </button>

              <button
                type="button"
                onClick={() => goScreen('builder')}
                className="flex items-center gap-2 rounded-md border border-white/20 bg-slate-950/82 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <Hammer className="h-4 w-4 text-amber-400" /> Xây Đường Đua
              </button>
            </div>

            <div className="hidden text-[11px] font-medium text-slate-300/80 drop-shadow-[0_1px_2px_#000] lg:block">
              WASD / Mũi tên lái · Space Drift · Shift Nitro · C Góc nhìn
            </div>
          </div>

          {/* LEVEL PICKER MODAL */}
          {showLevelPicker && (
            <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4">
              <div className="w-full max-w-3xl rounded-lg border border-white/15 bg-slate-900 p-5 shadow-2xl">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-display text-3xl font-bold text-white">CHỌN MÀN ĐUA</h2>
                  <button
                    type="button"
                    onClick={() => setShowLevelPicker(false)}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                    aria-label="Đóng"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {LEVELS.map((lvl) => {
                    const best = save.bestScores[lvl.id];
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => launchLevel(lvl.id)}
                        className={`flex flex-col items-start rounded-md border p-3.5 text-left transition-colors ${
                          lvl.isPolice
                            ? 'border-rose-500/50 bg-rose-950/40 hover:bg-rose-900/50'
                            : 'border-white/10 bg-slate-950/80 hover:border-sky-400 hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between text-[11px] font-semibold">
                          <span className={lvl.isPolice ? 'text-rose-400' : 'text-sky-400'}>
                            {lvl.isPolice ? 'MÀN ĐẶC BIỆT' : `Level 0${lvl.index}`}
                          </span>
                          <span className="font-hud text-emerald-400">+${lvl.rewardCoins}</span>
                        </div>
                        <div className="font-display mt-1 text-xl font-bold text-white">
                          {lvl.name}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">{lvl.subtitle}</div>
                        {best ? (
                          <div className="font-hud mt-2 text-[11px] text-amber-300">
                            Kỷ lục: {best.toLocaleString()} điểm
                          </div>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {save.customTrack.length > 0 && (
                  <button
                    type="button"
                    onClick={() => launchLevel('custom')}
                    className="mt-3 flex w-full items-center justify-between rounded-md border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/25"
                  >
                    <span>Chạy Đường Đua Tự Tạo ({save.customTrack.length} khối)</span>
                    <span className="flex items-center gap-1 text-xs font-bold">
                      <Play className="h-3.5 w-3.5 fill-current" /> Bắt đầu
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* GARAGE 360 OVERLAY */}
      {screen === 'garage' && (
        <GaragePanel
          coins={save.coins}
          unlockedCars={save.unlockedCars}
          viewingCarId={viewingCarId}
          selectedCarId={save.selectedCar}
          paintColor={currentGaragePaint}
          onBack={() => goScreen('menu')}
          onSelectPreview={handleGaragePreview}
          onSelectOrBuy={handleGarageSelectOrBuy}
          onChangePaint={handleChangePaint}
        />
      )}

      {/* TRACK BUILDER 3D OVERLAY */}
      {screen === 'builder' && (
        <TrackBuilderBar
          tool={builderTool}
          eraseMode={builderErase}
          pieceCount={builderCount}
          rotDeg={builderRotDeg}
          savedNotice={savedNotice}
          onBack={() => goScreen('menu')}
          onSelectTool={(t) => {
            setBuilderTool(t);
            setBuilderErase(false);
            engineRef.current?.setBuilderTool(t);
          }}
          onToggleErase={() => {
            const next = !builderErase;
            setBuilderErase(next);
            engineRef.current?.setBuilderErase(next);
          }}
          onRotate={() => {
            const rot = engineRef.current?.rotateBuilderPiece() ?? 0;
            setBuilderRotDeg(rot * 90);
          }}
          onClear={() => engineRef.current?.clearBuilderTrack()}
          onSave={() => {
            const pieces = engineRef.current?.getBuilderPieces() || save.customTrack;
            updateSave((prev) => ({ ...prev, customTrack: pieces }));
            setSavedNotice(true);
            engineRef.current?.audio.playClick();
            window.setTimeout(() => setSavedNotice(false), 1600);
          }}
          onTestDrive={() => {
            const pieces = engineRef.current?.getBuilderPieces() || save.customTrack;
            updateSave((prev) => ({ ...prev, customTrack: pieces }));
            setActiveLevelId('custom');
            setScreen('racing');
            engineRef.current?.startRace('custom', pieces);
          }}
        />
      )}

      {/* RACING & POLICE CHASE HUD */}
      {screen === 'racing' && hud && (
        <Hud
          hud={hud}
          muted={save.muted}
          onToggleMute={toggleMute}
          onCycleCamera={() => {
            engineRef.current?.audio.playClick();
            engineRef.current?.cycleCamera();
          }}
          onPauseToggle={() => {
            engineRef.current?.audio.playClick();
            engineRef.current?.setPaused(hud.status === 'playing');
          }}
          onRestart={() => launchLevel(activeLevelId)}
          onExitMenu={() => goScreen('menu')}
          onTouchChange={handleTouchChange}
          isCustomTrack={activeLevelId === 'custom'}
          onReturnBuilder={() => goScreen('builder')}
        />
      )}

      {/* MOBILE PORTRAIT ROTATE REMINDER */}
      {isPortrait && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/95 p-8 text-center">
          <RotateCw className="h-12 w-12 text-amber-400" />
          <h2 className="font-display mt-4 text-3xl font-bold text-white">
            XOAY NGANG MÀN HÌNH
          </h2>
          <p className="mt-2 max-w-xs text-sm text-slate-300">
            Street Apex 3D được tối ưu cho màn hình nằm ngang (Landscape) để lái xe và điều khiển cảm ứng đa điểm mượt nhất.
          </p>
        </div>
      )}
    </div>
  );
}
