import React, { useState } from 'react';
import {
  CarFront,
  Check,
  Compass,
  Disc,
  Flame,
  Gauge,
  PaintBucket,
  Sparkles,
  Volume2,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  getUpgradeCost,
  HORN_OPTIONS,
  NEON_OPTIONS,
  PAINT_FINISH_OPTIONS,
  PAINT_OPTIONS,
  RIM_COLOR_OPTIONS,
  RIM_STYLE_OPTIONS,
  SPOILER_OPTIONS,
} from '../game/workshopAndWeather';
import {
  HornStyle,
  PaintFinish,
  SpoilerStyle,
  VehicleWorkshopState,
  WheelRimStyle,
} from '../types/game';

interface VehicleWorkshopModalProps {
  cash: number;
  tireGrip: number;
  weatherLabel: string;
  workshop: VehicleWorkshopState;
  onBuyPaint: (colorHex: number) => { ok: boolean; message: string };
  onBuyPaintFinish: (finish: PaintFinish) => { ok: boolean; message: string };
  onBuyRim: (rimStyle: WheelRimStyle, rimColorHex: number) => { ok: boolean; message: string };
  onBuySpoiler: (spoiler: SpoilerStyle) => { ok: boolean; message: string };
  onBuyNeon: (neonColorHex: number | null) => { ok: boolean; message: string };
  onBuyHorn: (hornStyle: HornStyle) => { ok: boolean; message: string };
  onUpgradeStat: (stat: 'accel' | 'topSpeed' | 'handling' | 'nitro') => { ok: boolean; message: string };
  onClose: () => void;
}

export const VehicleWorkshopModal: React.FC<VehicleWorkshopModalProps> = ({
  cash,
  tireGrip,
  weatherLabel,
  workshop,
  onBuyPaint,
  onBuyPaintFinish,
  onBuyRim,
  onBuySpoiler,
  onBuyNeon,
  onBuyHorn,
  onUpgradeStat,
  onClose,
}) => {
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const accelCost = getUpgradeCost('accel', workshop.accelLevel);
  const topSpeedCost = getUpgradeCost('topSpeed', workshop.topSpeedLevel);
  const handlingCost = getUpgradeCost('handling', workshop.handlingLevel);
  const nitroCost = getUpgradeCost('nitro', workshop.nitroLevel);
  const hasVehicle = workshop.vehicleId !== null;

  const handleResult = (res: { ok: boolean; message: string }) => {
    setStatusNotice(res.message);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workshop-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#090f1a] border border-amber-400/35 rounded-2xl shadow-2xl p-4 sm:p-6 text-slate-100">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="text-[11px] font-bold tracking-widest text-amber-400 uppercase">
                BUDAI CUSTOM GARAGE · 布袋實體塗裝改裝廠
              </div>
              <h2 id="workshop-title" className="text-xl sm:text-2xl font-black text-white">
                車輛全方位改裝工坊
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1 font-semibold text-sky-300">
                  <CarFront className="w-3.5 h-3.5" />
                  <span>{workshop.vehicleName}</span>
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>
                  目前路況：<strong className="text-white">{weatherLabel}</strong>（輪胎抓地力{' '}
                  <strong className="font-mono-num text-amber-300">{Math.round(tireGrip * 100)}%</strong>）
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="bg-[#0e1726] border border-emerald-400/35 rounded-xl px-3.5 py-2 text-right">
              <div className="text-[10px] text-slate-400">可用遊戲幣</div>
              <div
                data-workshop-cash="true"
                className="text-lg sm:text-xl font-black text-emerald-400 font-mono-num"
              >
                ${cash.toLocaleString()}
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="關閉車輛改裝工作坊"
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 flex items-center justify-center text-slate-200 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {statusNotice && (
          <div className="mt-3 px-3.5 py-2 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold">
            {statusNotice}
          </div>
        )}

        {/* Section 1: 4 Performance Upgrades */}
        <section className="mt-5">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-slate-300 uppercase mb-2.5">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>動力、懸吊與氮氣全面調校</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Acceleration */}
            <div className="bg-[#0e1624] border border-white/12 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-400" />
                    <span>渦輪加速性能</span>
                  </span>
                  <span className="text-xs font-mono-num font-bold text-amber-300">
                    Lv.{workshop.accelLevel}/{workshop.maxUpgradeLevel}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-5 gap-1">
                  {Array.from({ length: workshop.maxUpgradeLevel }).map((_, idx) => (
                    <div key={idx} className={`h-2 rounded-full ${idx < workshop.accelLevel ? 'bg-amber-400' : 'bg-slate-800'}`} />
                  ))}
                </div>
                <div className="mt-2 text-xs text-slate-300 font-mono-num">
                  目前加速推力：<strong className="text-white">{workshop.effectiveAccel}</strong> m/s²
                  <span className="text-slate-400 ml-1">(原廠 {workshop.baseAccel})</span>
                </div>
              </div>
              <button
                data-upgrade-stat="accel"
                disabled={!hasVehicle || accelCost === null || cash < accelCost}
                onClick={() => handleResult(onUpgradeStat('accel'))}
                className={`w-full h-10 rounded-lg text-xs font-black tracking-wide transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  accelCost === null
                    ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                    : cash >= accelCost
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      : 'bg-slate-800 text-slate-500 border border-white/10'
                }`}
              >
                {accelCost === null
                  ? '已達頂級渦輪調校 (MAX)'
                  : `升級加速 Lv.${workshop.accelLevel + 1} · $${accelCost.toLocaleString()}`}
              </button>
            </div>

            {/* Top Speed */}
            <div className="bg-[#0e1624] border border-white/12 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Gauge className="w-4 h-4 text-sky-400" />
                    <span>極速齒比調校</span>
                  </span>
                  <span className="text-xs font-mono-num font-bold text-sky-300">
                    Lv.{workshop.topSpeedLevel}/{workshop.maxUpgradeLevel}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-5 gap-1">
                  {Array.from({ length: workshop.maxUpgradeLevel }).map((_, idx) => (
                    <div key={idx} className={`h-2 rounded-full ${idx < workshop.topSpeedLevel ? 'bg-sky-400' : 'bg-slate-800'}`} />
                  ))}
                </div>
                <div className="mt-2 text-xs text-slate-300 font-mono-num">
                  目前極速上限：<strong className="text-white">{workshop.effectiveMaxSpeedKmh}</strong> KM/H
                  <span className="text-slate-400 ml-1">(原廠 {workshop.baseMaxSpeedKmh})</span>
                </div>
              </div>
              <button
                data-upgrade-stat="topSpeed"
                disabled={!hasVehicle || topSpeedCost === null || cash < topSpeedCost}
                onClick={() => handleResult(onUpgradeStat('topSpeed'))}
                className={`w-full h-10 rounded-lg text-xs font-black tracking-wide transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  topSpeedCost === null
                    ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                    : cash >= topSpeedCost
                      ? 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                      : 'bg-slate-800 text-slate-500 border border-white/10'
                }`}
              >
                {topSpeedCost === null
                  ? '已達頂級極速齒比 (MAX)'
                  : `升級極速 Lv.${workshop.topSpeedLevel + 1} · $${topSpeedCost.toLocaleString()}`}
              </button>
            </div>

            {/* Handling / Suspension */}
            <div className="bg-[#0e1624] border border-white/12 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-emerald-400" />
                    <span>競技懸吊與操控</span>
                  </span>
                  <span className="text-xs font-mono-num font-bold text-emerald-300">
                    Lv.{workshop.handlingLevel}/{workshop.maxUpgradeLevel}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-5 gap-1">
                  {Array.from({ length: workshop.maxUpgradeLevel }).map((_, idx) => (
                    <div key={idx} className={`h-2 rounded-full ${idx < workshop.handlingLevel ? 'bg-emerald-400' : 'bg-slate-800'}`} />
                  ))}
                </div>
                <div className="mt-2 text-xs text-slate-300 font-mono-num">
                  過彎轉向靈敏度：<strong className="text-white">{workshop.effectiveTurnSpeed}</strong> rad/s
                </div>
              </div>
              <button
                data-upgrade-stat="handling"
                disabled={!hasVehicle || handlingCost === null || cash < handlingCost}
                onClick={() => handleResult(onUpgradeStat('handling'))}
                className={`w-full h-10 rounded-lg text-xs font-black tracking-wide transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  handlingCost === null
                    ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                    : cash >= handlingCost
                      ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                      : 'bg-slate-800 text-slate-500 border border-white/10'
                }`}
              >
                {handlingCost === null
                  ? '已達賽道級懸吊 (MAX)'
                  : `升級操控懸吊 Lv.${workshop.handlingLevel + 1} · $${handlingCost.toLocaleString()}`}
              </button>
            </div>

            {/* Nitro System */}
            <div className="bg-[#0e1624] border border-white/12 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-rose-400" />
                    <span>高壓氮氣增壓系統</span>
                  </span>
                  <span className="text-xs font-mono-num font-bold text-rose-300">
                    Lv.{workshop.nitroLevel}/{workshop.maxUpgradeLevel}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-5 gap-1">
                  {Array.from({ length: workshop.maxUpgradeLevel }).map((_, idx) => (
                    <div key={idx} className={`h-2 rounded-full ${idx < workshop.nitroLevel ? 'bg-rose-400' : 'bg-slate-800'}`} />
                  ))}
                </div>
                <div className="mt-2 text-xs text-slate-300 font-mono-num">
                  爆發推力倍率：<strong className="text-white">{(1.38 + workshop.nitroLevel * 0.045).toFixed(2)}x</strong>（更省氣＋回充更快）
                </div>
              </div>
              <button
                data-upgrade-stat="nitro"
                disabled={!hasVehicle || nitroCost === null || cash < nitroCost}
                onClick={() => handleResult(onUpgradeStat('nitro'))}
                className={`w-full h-10 rounded-lg text-xs font-black tracking-wide transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  nitroCost === null
                    ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                    : cash >= nitroCost
                      ? 'bg-rose-400 hover:bg-rose-300 text-slate-950'
                      : 'bg-slate-800 text-slate-500 border border-white/10'
                }`}
              >
                {nitroCost === null
                  ? '已達頂級雙氮氣瓶 (MAX)'
                  : `升級氮氣系統 Lv.${workshop.nitroLevel + 1} · $${nitroCost.toLocaleString()}`}
              </button>
            </div>
          </div>
        </section>

        {/* Section 2: Paint Color & Paint Finish */}
        <section className="mt-5">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-slate-300 uppercase mb-2.5">
            <PaintBucket className="w-4 h-4 text-rose-400" />
            <span>車身烤漆塗裝與漆面質感</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {PAINT_OPTIONS.map((opt) => {
              const active = workshop.paintHex === opt.hex;
              const affordable = cash >= opt.cost;
              return (
                <button
                  key={opt.id}
                  data-paint-id={opt.id}
                  disabled={!hasVehicle || active || !affordable}
                  onClick={() => handleResult(onBuyPaint(opt.hex))}
                  className={`p-2.5 rounded-xl border text-left flex flex-col gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    active
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : affordable
                        ? 'bg-[#0e1624] hover:bg-slate-800 border-white/12 text-slate-200'
                        : 'bg-[#0b111c] border-white/8 text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="w-6 h-6 rounded-md border border-white/30 shrink-0"
                      style={{ backgroundColor: opt.css }}
                    />
                    {active ? (
                      <span className="text-[10px] font-bold text-amber-300 inline-flex items-center gap-0.5">
                        <Check className="w-3 h-3" />
                        <span>裝備中</span>
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono-num font-bold text-emerald-400">
                        ${opt.cost}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold truncate">{opt.name}</div>
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
            {PAINT_FINISH_OPTIONS.map((fin) => {
              const active = workshop.paintFinish === fin.id;
              const affordable = cash >= fin.cost;
              return (
                <button
                  key={fin.id}
                  disabled={!hasVehicle || active || !affordable}
                  onClick={() => handleResult(onBuyPaintFinish(fin.id))}
                  className={`px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    active
                      ? 'bg-rose-500/15 border-rose-400 text-white'
                      : affordable
                        ? 'bg-[#0e1624] hover:bg-slate-800 border-white/12 text-slate-200'
                        : 'bg-[#0b111c] border-white/8 text-slate-500'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">{fin.name}</div>
                    <div className="text-[10px] font-mono-num text-slate-400">{fin.subtitle}</div>
                  </div>
                  {active ? (
                    <span className="text-[11px] font-bold text-rose-300 inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      <span>已套用</span>
                    </span>
                  ) : (
                    <span className="text-xs font-mono-num font-bold text-emerald-400 shrink-0">${fin.cost}</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 3: Aero Spoiler & Underbody Neon */}
        <section className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-slate-300 uppercase mb-2">
              <Wind className="w-4 h-4 text-sky-400" />
              <span>空力尾翼套件</span>
            </div>
            <div className="flex flex-col gap-2">
              {SPOILER_OPTIONS.map((sp) => {
                const active = workshop.spoilerStyle === sp.id;
                const affordable = cash >= sp.cost;
                return (
                  <button
                    key={sp.id}
                    disabled={!hasVehicle || active || !affordable}
                    onClick={() => handleResult(onBuySpoiler(sp.id))}
                    className={`px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      active
                        ? 'bg-sky-500/15 border-sky-400 text-white'
                        : affordable
                          ? 'bg-[#0e1624] hover:bg-slate-800 border-white/12 text-slate-200'
                          : 'bg-[#0b111c] border-white/8 text-slate-500'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold">{sp.name}</div>
                      <div className="text-[10px] font-mono-num text-slate-400">{sp.subtitle}</div>
                    </div>
                    {active ? (
                      <span className="text-[11px] font-bold text-sky-300 inline-flex items-center gap-1 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        <span>已安裝</span>
                      </span>
                    ) : (
                      <span className="text-xs font-mono-num font-bold text-emerald-400 shrink-0">
                        {sp.cost === 0 ? '免費' : `$${sp.cost}`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-slate-300 uppercase mb-2">
              <Sparkles className="w-4 h-4 text-violet-400" />
              <span>底盤霓虹燈條（夜間行駛更炫目）</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NEON_OPTIONS.map((ne) => {
                const active = workshop.neonColorHex === ne.hex;
                const affordable = cash >= ne.cost;
                return (
                  <button
                    key={ne.id}
                    disabled={!hasVehicle || active || !affordable}
                    onClick={() => handleResult(onBuyNeon(ne.hex))}
                    className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      active
                        ? 'bg-violet-500/15 border-violet-400 text-white'
                        : affordable
                          ? 'bg-[#0e1624] hover:bg-slate-800 border-white/12 text-slate-200'
                          : 'bg-[#0b111c] border-white/8 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                        style={{ backgroundColor: ne.css }}
                      />
                      <span className="text-xs font-bold truncate">{ne.name}</span>
                    </div>
                    {active ? (
                      <Check className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                    ) : (
                      <span className="text-[11px] font-mono-num font-bold text-emerald-400 shrink-0">
                        {ne.cost === 0 ? '免費' : `$${ne.cost}`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 4: Wheel Rim Style & Color */}
        <section className="mt-5">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-slate-300 uppercase mb-2.5">
            <Disc className="w-4 h-4 text-sky-400" />
            <span>輪框樣式與塗裝</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {RIM_STYLE_OPTIONS.map((rim) => {
              const active = workshop.rimStyle === rim.id;
              const affordable = cash >= rim.cost;
              return (
                <button
                  key={rim.id}
                  data-rim-style={rim.id}
                  disabled={!hasVehicle || active || !affordable}
                  onClick={() => handleResult(onBuyRim(rim.id, workshop.rimColorHex))}
                  className={`px-3.5 py-3 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    active
                      ? 'bg-sky-500/15 border-sky-400 text-white'
                      : affordable
                        ? 'bg-[#0e1624] hover:bg-slate-800 border-white/12 text-slate-200'
                        : 'bg-[#0b111c] border-white/8 text-slate-500'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">{rim.name}</div>
                    <div className="text-[10px] font-mono-num tracking-wider text-slate-400">
                      {rim.subtitle}
                    </div>
                  </div>
                  {active ? (
                    <span className="text-xs font-bold text-sky-300 inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      <span>已安裝</span>
                    </span>
                  ) : (
                    <span className="text-xs font-mono-num font-bold text-emerald-400 shrink-0">
                      ${rim.cost}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 mr-1">輪框烤漆：</span>
            {RIM_COLOR_OPTIONS.map((rc) => {
              const active = workshop.rimColorHex === rc.hex;
              const affordable = cash >= rc.cost;
              return (
                <button
                  key={rc.id}
                  data-rim-color={rc.id}
                  disabled={!hasVehicle || active || !affordable}
                  onClick={() => handleResult(onBuyRim(workshop.rimStyle, rc.hex))}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    active
                      ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                      : affordable
                        ? 'bg-[#0e1624] hover:bg-slate-800 border-white/12 text-slate-200'
                        : 'bg-[#0b111c] border-white/8 text-slate-500'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/30"
                    style={{ backgroundColor: rc.css }}
                  />
                  <span>{rc.name}</span>
                  {!active && <span className="text-emerald-400 font-mono-num">${rc.cost}</span>}
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 5: Custom Horn */}
        <section className="mt-5">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-slate-300 uppercase mb-2">
            <Volume2 className="w-4 h-4 text-amber-300" />
            <span>專屬競技喇叭聲（點擊即時試聽與改裝）</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {HORN_OPTIONS.map((h) => {
              const active = workshop.hornStyle === h.id;
              const affordable = cash >= h.cost;
              return (
                <button
                  key={h.id}
                  disabled={!hasVehicle || (!active && !affordable)}
                  onClick={() => handleResult(onBuyHorn(h.id))}
                  className={`px-3 py-2.5 rounded-xl border flex flex-col justify-between gap-1 text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    active
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : affordable
                        ? 'bg-[#0e1624] hover:bg-slate-800 border-white/12 text-slate-200'
                        : 'bg-[#0b111c] border-white/8 text-slate-500'
                  }`}
                >
                  <div className="text-xs font-bold">{h.name}</div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono-num text-slate-400">{h.subtitle}</span>
                    {active ? (
                      <span className="text-[10px] font-bold text-amber-300">試聽中</span>
                    ) : (
                      <span className="text-[11px] font-mono-num font-bold text-emerald-400">
                        {h.cost === 0 ? '免費' : `$${h.cost}`}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Footer */}
        <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-400">
            將車輛駛入「布袋塗裝修車廠」實體維修區或按 <strong className="text-amber-300">B</strong> 皆可開啟改裝
          </span>
          <button
            onClick={onClose}
            className="h-10 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-sm font-bold text-white cursor-pointer transition-colors"
          >
            完成改裝駛出修車廠
          </button>
        </div>
      </div>
    </div>
  );
};
