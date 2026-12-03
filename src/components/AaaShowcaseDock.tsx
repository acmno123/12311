import React, { useRef, useState } from 'react';
import {
  Box,
  Compass,
  Cpu,
  FileUp,
  Layers,
  Play,
  PlusCircle,
  Sparkles,
  SunMedium,
  Trash2,
  X,
} from 'lucide-react';
import {
  AaaPrefabCatalogItem,
  AaaQualityPreset,
  AaaStreamingStats,
  LoadedCustomModelSummary,
} from '../types/game';

interface AaaShowcaseDockProps {
  stats: AaaStreamingStats;
  bloomEnabled: boolean;
  catalog: AaaPrefabCatalogItem[];
  customModels: LoadedCustomModelSummary[];
  onSetQuality: (preset: AaaQualityPreset) => void;
  onToggleBloom: () => void;
  onToggleSsao: () => void;
  onOptimizeMaterials: () => void;
  onTeleportShowcase: (prefabId: string) => void;
  onSpawnNear: (prefabId: string) => void;
  onClearSpawned: () => void;
  onLoadGlbFile: (file: File) => Promise<LoadedCustomModelSummary | void>;
  onCycleCustomAnim: (id: string) => void;
  onTeleportCustom: (id: string) => void;
  onRemoveCustom: (id: string) => void;
  onClose: () => void;
}

type DockTab = 'render' | 'landmarks' | 'import';

export const AaaShowcaseDock: React.FC<AaaShowcaseDockProps> = ({
  stats,
  bloomEnabled,
  catalog,
  customModels,
  onSetQuality,
  onToggleBloom,
  onToggleSsao,
  onOptimizeMaterials,
  onTeleportShowcase,
  onSpawnNear,
  onClearSpawned,
  onLoadGlbFile,
  onCycleCustomAnim,
  onTeleportCustom,
  onRemoveCustom,
  onClose,
}) => {
  const [tab, setTab] = useState<DockTab>('landmarks');
  const [loadingFile, setLoadingFile] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      setLoadError('請選擇 .glb 或 .gltf 格式的 3D 模型檔案');
      return;
    }
    setLoadError(null);
    setLoadingFile(true);
    try {
      await onLoadGlbFile(file);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '模型載入失敗');
    } finally {
      setLoadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div
      className="fixed bottom-20 right-4 z-40 w-[360px] max-w-[92vw] rounded-2xl border border-cyan-400/35 shadow-2xl overflow-hidden text-slate-100 pointer-events-auto"
      style={{ backgroundColor: 'rgba(8, 13, 22, 0.94)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Box className="w-4 h-4 text-cyan-400" />
          <span className="text-xs font-black tracking-wide text-white">
            3A Three.js 資產串流引擎
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="關閉面板 (U / Esc)"
          className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1.5 border-b border-white/10 bg-[#050810]">
        <button
          type="button"
          onClick={() => setTab('landmarks')}
          className={`h-8 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
            tab === 'landmarks'
              ? 'bg-cyan-500 text-slate-950'
              : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>3A 地標 ({catalog.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('import')}
          className={`h-8 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
            tab === 'import'
              ? 'bg-amber-400 text-slate-950'
              : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          <FileUp className="w-3.5 h-3.5" />
          <span>匯入 GLB ({customModels.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('render')}
          className={`h-8 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
            tab === 'render'
              ? 'bg-emerald-400 text-slate-950'
              : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>畫質 / 串流</span>
        </button>
      </div>

      {/* Body */}
      <div className="p-3 max-h-[340px] overflow-y-auto space-y-2.5">
        {tab === 'landmarks' && (
          <>
            <div className="flex items-center justify-between text-[11px] text-slate-300 px-0.5">
              <span>分塊串流已掛載 {stats.mountedProps} 座多部件 LOD 地標</span>
              <button
                type="button"
                onClick={onClearSpawned}
                className="text-[11px] text-rose-300 hover:text-rose-200 underline cursor-pointer"
              >
                清除生成物件
              </button>
            </div>
            <div className="space-y-1.5">
              {catalog.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{item.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">{item.subtitle}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onTeleportShowcase(item.id)}
                      className="h-7 px-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-[11px] font-bold cursor-pointer"
                    >
                      傳送
                    </button>
                    <button
                      type="button"
                      onClick={() => onSpawnNear(item.id)}
                      title="於玩家前方地面立即生成"
                      className="h-7 px-2 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <PlusCircle className="w-3 h-3" />
                      <span>生成</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'import' && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".glb,.gltf"
              className="hidden"
              onChange={(e) => void handleFiles(e.target.files)}
            />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void handleFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed px-4 py-4 text-center cursor-pointer transition-colors ${
                dragOver
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-white/20 hover:border-cyan-400/60 bg-white/[0.02]'
              }`}
            >
              <FileUp className="w-6 h-6 text-amber-400 mx-auto mb-1.5" />
              <div className="text-xs font-bold text-white">
                {loadingFile ? '正在解析 PBR 網格與骨骼動畫...' : '點擊或拖放 .glb / .gltf 3A 模型'}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                自動正規化尺度、貼齊地面並套用 IBL 環境反射與陰影
              </div>
            </div>

            {loadError && (
              <div className="rounded-lg border border-rose-500/45 bg-rose-950/50 px-3 py-2 text-[11px] text-rose-200">
                {loadError}
              </div>
            )}

            {customModels.length === 0 ? (
              <div className="text-[11px] text-slate-400 text-center py-2">
                尚未匯入外部模型；支援離線 Meshopt 與標準 glTF 動畫播放
              </div>
            ) : (
              <div className="space-y-1.5">
                {customModels.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{m.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono-num">
                        {m.triangleCount.toLocaleString()} 三角面
                        {m.animationCount > 0 ? ` · 動畫 ${m.activeClipName ?? ''}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {m.animationCount > 1 && (
                        <button
                          type="button"
                          onClick={() => onCycleCustomAnim(m.id)}
                          title="切換動畫軌道"
                          className="h-7 px-2 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold flex items-center gap-0.5 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>動作</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onTeleportCustom(m.id)}
                        className="h-7 px-2 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[11px] font-bold cursor-pointer"
                      >
                        前往
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveCustom(m.id)}
                        title="移除並釋放 GPU 記憶體"
                        className="h-7 w-7 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'render' && (
          <>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'standard', title: '標準流暢', sub: '1024px · 420m' },
                  { id: 'high', title: 'AAA 高畫質', sub: 'FXAA · 680m' },
                  { id: 'ultra', title: '旗艦極致', sub: '4xMSAA · 960m' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetQuality(opt.id)}
                  className={`rounded-xl border px-2 py-2 text-center cursor-pointer transition-colors ${
                    stats.preset === opt.id
                      ? 'border-emerald-400 bg-emerald-400/20 text-white'
                      : 'border-white/12 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="text-xs font-black">{opt.title}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 font-mono-num">{opt.sub}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onToggleBloom}
                className={`h-9 rounded-xl border text-[11px] font-bold flex items-center justify-between px-2.5 cursor-pointer ${
                  bloomEnabled
                    ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                    : 'border-white/15 bg-white/5 text-slate-300'
                }`}
              >
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>ACES Bloom</span>
                </span>
                <span>{bloomEnabled ? '開啟' : '關閉'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleSsao}
                className={`h-9 rounded-xl border text-[11px] font-bold flex items-center justify-between px-2.5 cursor-pointer ${
                  stats.ssaoEnabled
                    ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                    : 'border-white/15 bg-white/5 text-slate-300'
                }`}
              >
                <span className="flex items-center gap-1">
                  <SunMedium className="w-3.5 h-3.5" />
                  <span>動態 SSAO</span>
                </span>
                <span>
                  {stats.ssaoTier === 'high'
                    ? '高品質'
                    : stats.ssaoTier === 'medium'
                      ? '中品質'
                      : stats.ssaoTier === 'low'
                        ? '節能低'
                        : '關閉'}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOptimizeMaterials}
              className="w-full h-9 rounded-xl border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 text-[11px] font-bold flex items-center justify-between px-3 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-emerald-300" />
                <span>執行 WebGL2 紋理壓縮 (optimizeAaaMaterials)</span>
              </span>
              <span className="font-mono-num text-[10px] text-emerald-300">
                {stats.compressedCodec !== 'none'
                  ? `${stats.compressedCodec.toUpperCase()} · -${stats.vramSavedMb} MB`
                  : '立即壓縮'}
              </span>
            </button>

            <div className="rounded-xl border border-white/10 bg-[#050810] p-3 grid grid-cols-2 gap-y-2 gap-x-3 text-[11px] font-mono-num">
              <div>
                <div className="text-slate-400 text-[10px]">距離光影 LOD (動態 / 烘焙)</div>
                <div className="text-amber-300 font-bold">
                  動態 {stats.shadowDynamicCount} · 烘焙 {stats.shadowBakedCount}
                </div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">WebGL2 紋理壓縮狀態</div>
                <div className="text-emerald-300 font-bold">
                  {stats.compressedCodec !== 'none'
                    ? `${stats.compressedCodec.toUpperCase()} (${stats.compressedTexturesCount}張)`
                    : '未壓縮 RGBA8'}
                </div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">串流區塊 (240m²)</div>
                <div className="text-cyan-300 font-bold">
                  {stats.activeChunks} / {stats.totalChunks} 活躍
                </div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">LOD 層級分佈</div>
                <div className="text-emerald-300 font-bold">
                  高精 {stats.lodHighCount} · 遠景 {stats.lodMidCount}
                </div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">GPU 三角面繪製</div>
                <div className="text-amber-300 font-bold">
                  {stats.gpuTriangles.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">VRAM 幾何 / 貼圖</div>
                <div className="text-slate-200 font-bold">
                  {stats.gpuGeometries} / {stats.gpuTextures}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
