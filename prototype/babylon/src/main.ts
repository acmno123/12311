import { BabylonPrototypeApp, PrototypeMetricsSnapshot } from './BabylonPrototypeApp';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLDivElement;

const app = new BabylonPrototypeApp(canvas, renderHud);

function renderHud(m: PrototypeMetricsSnapshot): void {
  const hourStr = `${String(Math.floor(m.worldHour) % 24).padStart(2, '0')}:${String(Math.floor((m.worldHour % 1) * 60)).padStart(2, '0')}`;
  hud.innerHTML = `
    <div style="position:fixed;top:12px;left:12px;z-index:20;background:rgba(8,12,20,0.84);backdrop-filter:blur(8px);border:1px solid rgba(56,189,248,0.3);border-radius:12px;padding:12px 14px;min-width:300px;font-size:12px;line-height:1.5;color:#e2e8f0;pointer-events:auto;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
        <strong style="color:#fbbf24;font-size:13px;">布袋風雲 · Babylon.js 原型 (Phase 1)</strong>
        <span style="padding:2px 8px;border-radius:6px;background:${m.backend === 'WebGPU' ? '#065f46' : '#1e3a8a'};color:#fff;font-weight:700;font-size:11px;">${m.backend}</span>
      </div>
      <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#cbd5e1;">
        FPS: <b style="color:#4ade80;">${m.fps}</b> | p50: <b>${m.p50FrameMs}ms</b> | p95: <b style="color:${m.p95FrameMs > 16.7 ? '#facc15' : '#4ade80'};">${m.p95FrameMs}ms</b> | 1% low: <b>${m.low1Fps}</b><br/>
        Init: ${m.initMs}ms (Havok: ${m.havokInitMs}ms) | 1st Frame: ${m.firstFrameMs}ms<br/>
        Active Meshes: ${m.activeMeshes} | Roads: ${m.roadCount} | Medians: ${m.medianCount} | Lamps: ${m.lampCount}
      </div>
      <div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.12);font-size:11px;">
        區域: <b style="color:#38bdf8;">${m.district}</b> ${m.insideFishMarket ? '<span style="color:#4ade80;">(室內)</span>' : ''}<br/>
        時間: <b>${hourStr}</b> | 天氣: <b>${m.weatherLabel}</b> | 模式: <b>${m.vehicle.inVehicle ? '駕駛 (Havok 4輪)' : '步行探索'}</b> | 車速: <b>${m.vehicle.speedKmh} km/h</b> | 氮氣: <b>${m.vehicle.nitro}%</b>
      </div>
      ${m.benchResultSummary ? `<div style="margin-top:6px;padding:6px 8px;border-radius:6px;background:rgba(16,185,129,0.18);border:1px solid rgba(16,185,129,0.4);font-size:11px;color:#a7f3d0;">${m.benchResultSummary}</div>` : ''}
      <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:4px;">
        <button data-act="tod:sunset" style="${btnStyle()}">黃昏</button>
        <button data-act="tod:noon" style="${btnStyle()}">正午</button>
        <button data-act="tod:night" style="${btnStyle()}">夜晚</button>
        <button data-act="tod:auto" style="${btnStyle()}">自動日夜</button>
        <button data-act="wx:clear" style="${btnStyle()}">晴朗</button>
        <button data-act="wx:thunderstorm" style="${btnStyle()}">雷陣雨</button>
        <button data-act="wx:haze" style="${btnStyle()}">霧霾</button>
      </div>
      <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px;">
        <button data-act="tp:starter" style="${btnStyle('#0369a1')}">起點魚市旁</button>
        <button data-act="tp:fish_market" style="${btnStyle('#0f766e')}">魚市門口</button>
        <button data-act="tp:buxin_bridge" style="${btnStyle('#0369a1')}">布新跨港橋</button>
        <button data-act="tp:hwy61" style="${btnStyle('#0369a1')}">台61高架</button>
        <button data-act="bench" style="${btnStyle('#b45309')}">${m.benchRunning ? '基準測試中...' : '5秒效能基準'}</button>
        ${m.inspectorAvailable ? `<button data-act="inspector" style="${btnStyle('#6d28d9')}">${m.inspectorOpen ? '關閉 Inspector' : '開 Inspector (F8)'}</button>` : ''}
      </div>
      <div style="margin-top:6px;font-size:10px;color:#94a3b8;">
        WASD 駕駛/移動 · Shift 氮氣 · Space 手煞車 · <b>F 上/下車 (可走進觀光魚市)</b>
      </div>
    </div>
  `;
}

function btnStyle(bg = '#1e293b'): string {
  return `background:${bg};color:#f8fafc;border:1px solid rgba(255,255,255,0.18);border-radius:6px;padding:3px 7px;font-size:11px;cursor:pointer;font-weight:600;`;
}

hud.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button[data-act]') as HTMLButtonElement | null;
  if (!btn) return;
  const act = btn.dataset.act || '';
  if (act === 'tod:sunset') app.setTimePreset('sunset');
  else if (act === 'tod:noon') app.setTimePreset('noon');
  else if (act === 'tod:night') app.setTimePreset('night');
  else if (act === 'tod:auto') app.setTimePreset('auto');
  else if (act === 'wx:clear') app.setWeather('clear');
  else if (act === 'wx:thunderstorm') app.setWeather('thunderstorm');
  else if (act === 'wx:haze') app.setWeather('haze');
  else if (act === 'tp:starter') app.teleportPreset('starter');
  else if (act === 'tp:fish_market') app.teleportPreset('fish_market');
  else if (act === 'tp:buxin_bridge') app.teleportPreset('buxin_bridge');
  else if (act === 'tp:hwy61') app.teleportPreset('hwy61');
  else if (act === 'bench') app.startBenchmark();
  else if (act === 'inspector') void app.toggleInspector();
});

app.start().catch((err) => {
  console.error('Babylon prototype boot error:', err);
  hud.innerHTML = `<div style="position:fixed;top:16px;left:16px;background:#7f1d1d;color:#fff;padding:12px 16px;border-radius:8px;font-size:12px;">原型啟動失敗：${String(err)}</div>`;
});
