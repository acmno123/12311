import React, { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  HardDrive,
  Monitor,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Tablet,
} from 'lucide-react';
import { BUDAI_LANDMARKS } from '../game/budaiWorld';
import { GtaFeatureFlags, HudSnapshot, PlatformMode, SaveSlotId } from '../types/game';
import { SaveSlotsPanel } from './SaveSlotsPanel';

const GTA_TOGGLE_ITEMS: Array<{ key: keyof GtaFeatureFlags; label: string; desc: string }> = [
  { key: 'trafficAi', label: '1. 交通車流 AI', desc: '路網行駛、紅燈停車、禮讓玩家後恢復行駛、碰撞損傷' },
  { key: 'pedestrianLife', label: '2. 行人與城市生氣', desc: '人行道動線、雨天撐傘快走、夜間人數減少與驚逃' },
  { key: 'wantedPolice', label: '3. 通緝與警察追緝', desc: '1–5 星警車追逐、3 星路障、4 星直升機與甩開冷卻' },
  { key: 'missions', label: '4. 街頭可重複差事', desc: '外送快遞、計程車載客、貨運運輸接單與導航' },
  { key: 'vehicleHandling', label: '5. 車種物理與車損', desc: '機車／轎車／貨車專屬加速與重心側傾、濕地打滑' },
  { key: 'spatialAudio', label: '6. 引擎轉速與都卜勒音', desc: '轉速引擎聲、警笛都卜勒、海浪／市場／雨聲環境音' },
  { key: 'visualAtmosphere', label: '7. 夜間霓虹與雨天水痕', desc: '夜間霓虹與路燈光暈、濕地反射、擋風玻璃雨滴' },
];

interface PauseModalProps {
  hud: HudSnapshot;
  authError?: string | null;
  onResume: () => void;
  onRespawn: () => void;
  onSwitchPlatform: (mode: PlatformMode) => void;
  onCycleTime: () => void;
  onToggleBloom: () => void;
  onToggleGtaFlag: (key: keyof GtaFeatureFlags, enabled: boolean) => void;
  onSaveSlot: (slotId: SaveSlotId) => void;
  onLoadSlot: (slotId: SaveSlotId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  authError,
  onResume,
  onRespawn,
  onSwitchPlatform,
  onCycleTime,
  onToggleBloom,
  onToggleGtaFlag,
  onSaveSlot,
  onLoadSlot,
  onDeleteSlot,
  onSignInGoogle,
  onSignOutGoogle,
}) => {
  const [subPanel, setSubPanel] = useState<'main' | 'saves' | 'systems'>('main');
  const isWasted = hud.phase === 'wasted';
  const isBusted = isWasted && hud.wastedReason === 'busted';
  const pm = hud.perfMetrics;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060911]/86 p-4">
      <div
        className={`w-full ${subPanel === 'main' ? 'max-w-md' : 'max-w-lg'} bg-[#0f172a] border rounded-2xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto ${
          isBusted
            ? 'border-sky-400/60'
            : isWasted
              ? 'border-rose-500/60'
              : 'border-white/15'
        }`}
      >
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div>
            <div
              className={`text-xs font-black tracking-widest uppercase ${
                isBusted ? 'text-sky-400' : isWasted ? 'text-rose-400' : 'text-amber-400'
              }`}
            >
              {isBusted
                ? 'BUSTED · 警方拘捕'
                : isWasted
                  ? 'WASTED · 生命值歸零'
                  : 'PAUSED · 遊戲暫停'}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white mt-1 font-display">
              {subPanel === 'saves'
                ? '存檔紀錄與雲端同步'
                : subPanel === 'systems'
                  ? '效能剖析與 GTA 系統開關'
                  : isBusted
                    ? '你在布袋街頭被警方壓制了'
                    : isWasted
                      ? '你倒在布袋海港街頭了'
                      : '嘉義布袋鎮自由探索'}
            </h2>
          </div>

          {!isWasted && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSubPanel((v) => (v === 'systems' ? 'main' : 'systems'))}
                className={`h-9 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                  subPanel === 'systems'
                    ? 'bg-sky-500 border-sky-300 text-slate-950'
                    : 'bg-[#080c14] hover:bg-slate-800 border-sky-400/45 text-sky-300'
                }`}
              >
                {subPanel === 'systems' ? <ArrowLeft className="w-3.5 h-3.5" /> : <Sliders className="w-3.5 h-3.5" />}
                <span>{subPanel === 'systems' ? '返回' : '效能/GTA'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSubPanel((v) => (v === 'saves' ? 'main' : 'saves'))}
                className={`h-9 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                  subPanel === 'saves'
                    ? 'bg-slate-800 border-white/20 text-white'
                    : 'bg-[#080c14] hover:bg-slate-800 border-emerald-400/45 text-emerald-300'
                }`}
              >
                {subPanel === 'saves' ? <ArrowLeft className="w-3.5 h-3.5" /> : <HardDrive className="w-3.5 h-3.5" />}
                <span>{subPanel === 'saves' ? '返回' : `存檔 (${hud.saveSlots.length})`}</span>
              </button>
            </div>
          )}
        </div>

        {subPanel === 'saves' && !isWasted ? (
          <div className="mt-4">
            <SaveSlotsPanel
              mode="pause"
              saveSlots={hud.saveSlots}
              cloudUser={hud.cloudUser}
              cloudSyncing={hud.cloudSyncing}
              authError={authError}
              onSaveSlot={(slotId) => onSaveSlot(slotId)}
              onLoadSlot={(slotId) => {
                setSubPanel('main');
                onLoadSlot(slotId);
              }}
              onDeleteSlot={onDeleteSlot}
              onSignInGoogle={onSignInGoogle}
              onSignOutGoogle={onSignOutGoogle}
            />
          </div>
        ) : subPanel === 'systems' && !isWasted ? (
          <div className="mt-4 space-y-4">
            <div className="bg-[#080c14] border border-white/10 rounded-xl p-3">
              <div className="flex items-center justify-between text-xs font-bold text-sky-300 mb-2">
                <span className="flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5" />
                  即時幀時間剖析（600 幀滑動視窗）
                </span>
                <span className="font-mono-num text-slate-400">
                  解析度 {Math.round(hud.renderScale * 100)}%
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono-num">
                <div className="bg-[#0f172a] rounded-lg p-2 border border-white/8">
                  <div className="text-[10px] text-slate-400">平均 FPS</div>
                  <div className="text-sm font-black text-emerald-400">{pm.avgFps}</div>
                </div>
                <div className="bg-[#0f172a] rounded-lg p-2 border border-white/8">
                  <div className="text-[10px] text-slate-400">1% Low FPS</div>
                  <div className="text-sm font-black text-amber-300">{pm.low1PercentFps}</div>
                </div>
                <div className="bg-[#0f172a] rounded-lg p-2 border border-white/8">
                  <div className="text-[10px] text-slate-400">p95 幀時間</div>
                  <div className="text-sm font-black text-sky-300">{pm.p95FrameMs.toFixed(1)} ms</div>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11px] font-mono-num text-slate-300">
                <div>Update: <span className="text-white">{pm.updateMs.toFixed(2)}ms</span></div>
                <div>Render: <span className="text-white">{pm.renderMs.toFixed(2)}ms</span></div>
                <div>DrawCalls: <span className="text-emerald-300">{pm.drawCalls}</span></div>
                <div>Traffic: <span className="text-white">{pm.trafficMs.toFixed(2)}ms</span></div>
                <div>Peds: <span className="text-white">{pm.pedsMs.toFixed(2)}ms</span></div>
                <div>Triangles: <span className="text-white">{pm.triangles.toLocaleString()}</span></div>
                <div>Streamer: <span className="text-white">{pm.streamerMs.toFixed(2)}ms</span></div>
                <div>Particles: <span className="text-white">{pm.particlesMs.toFixed(2)}ms</span></div>
                <div>Geo/Tex: <span className="text-white">{pm.geometries}/{pm.textures}</span></div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-300">GTA 模組獨立開關（便於實測與除錯）</div>
              {GTA_TOGGLE_ITEMS.map((item) => {
                const enabled = hud.gtaFlags[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onToggleGtaFlag(item.key, !enabled)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                      enabled
                        ? 'bg-[#080c14] border-emerald-400/40 text-white'
                        : 'bg-[#080c14]/60 border-white/10 text-slate-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{item.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{item.desc}</div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-black ${
                        enabled
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {enabled ? '開啟' : '關閉'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2 bg-[#080c14] border border-white/10 rounded-xl p-3 text-center font-mono-num">
              <div>
                <div className="text-[11px] text-slate-400">持有現金</div>
                <div className="text-sm font-bold text-emerald-400 mt-0.5">${hud.cash.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">主線進度</div>
                <div className="text-sm font-bold text-rose-400 mt-0.5">
                  第 {hud.story.chapter}/{hud.story.totalChapters} 章
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">目前區域</div>
                <div className="text-xs font-bold text-white mt-1 truncate">{hud.district}</div>
              </div>
            </div>

            {/* Landmarks quick guide */}
            <div className="mt-4">
              <div className="text-xs font-medium text-slate-400 mb-2">布袋鎮與北門地標指南</div>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                {BUDAI_LANDMARKS.slice(0, 8).map((lm) => (
                  <div
                    key={lm.id}
                    className="flex items-center gap-2 bg-[#080c14] px-2.5 py-1.5 rounded-lg border border-white/8"
                  >
                    <span
                      className="w-2 h-2 rounded-sm shrink-0"
                      style={{ backgroundColor: lm.color }}
                    />
                    <span className="text-slate-200 truncate">{lm.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 3-Tier Platform Switcher */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <button
                onClick={() => onSwitchPlatform('desktop')}
                className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                  hud.platform === 'desktop'
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-[#080c14] text-slate-300 border-white/15'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>電腦 60FPS</span>
              </button>
              <button
                onClick={() => onSwitchPlatform('tablet')}
                className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                  hud.platform === 'tablet'
                    ? 'bg-sky-400 text-slate-950 border-sky-300'
                    : 'bg-[#080c14] text-slate-300 border-white/15'
                }`}
              >
                <Tablet className="w-3.5 h-3.5" />
                <span>平板高畫質</span>
              </button>
              <button
                onClick={() => onSwitchPlatform('mobile')}
                className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                  hud.platform === 'mobile'
                    ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                    : 'bg-[#080c14] text-slate-300 border-white/15'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>手機流暢</span>
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                onClick={isWasted ? onRespawn : onResume}
                className="flex-1 min-w-[140px] h-11 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {isWasted ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                <span>{isWasted ? '於布袋漁市重生' : '繼續遊戲'}</span>
              </button>

              {!isWasted && (
                <button
                  type="button"
                  onClick={() => onSaveSlot('slot_1')}
                  className="h-11 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>保存進度</span>
                </button>
              )}

              {hud.platform === 'desktop' && (
                <button
                  onClick={onToggleBloom}
                  className="h-11 px-3 rounded-xl bg-[#080c14] hover:bg-slate-800 border border-white/15 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>{hud.bloomEnabled ? '光暈開' : '直連60FPS'}</span>
                </button>
              )}

              <button
                onClick={onCycleTime}
                className="h-11 px-3 rounded-xl bg-[#080c14] hover:bg-slate-800 border border-white/15 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Sun className="w-4 h-4 text-amber-400" />
                <span>天色</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
