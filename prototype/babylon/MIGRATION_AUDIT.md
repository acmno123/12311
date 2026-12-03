# 布袋風雲：鹽海大盜 — Babylon.js 第一階段遷移原型審計與比較報告

> **狀態**：第一階段原型已完成（獨立置於 `prototype/babylon/`），**主線 `src/` Three.js 程式碼與 `firestore.rules` 完全未修改**。本報告嚴格區分「本機建置實測數據」與「需於實機補測項目」，不作任何「保證 60 FPS」或「完美」之宣稱。

---

## 一、Three.js → Babylon.js API 審計與對照表

針對 `src/` 進行靜態掃描（共 `33,544` 行 TS/TSX），以下列出主要渲染管線對照，**標註 `[非 1:1 對應]` 者需特別改寫或調整架構**：

| Three.js 用法（`src/` 實測出現次數） | Babylon.js 目標對應 | 對應性質 | 原型驗證方式與注意事項 |
| :--- | :--- | :--- | :--- |
| `PMREMGenerator` (2) + `RoomEnvironment` (3) (`BudaiEngine.ts`) | `RawCubeTexture` / 預濾波 `.env` (`CubeTexture.CreateFromPrefilteredData`) / `createDefaultEnvironment` | **`[非 1:1 對應]`** | Babylon 無內建 `RoomEnvironment` 程式化房間生成器；原型以 `32×32` 6 面 RGBA8 `RawCubeTexture` 替代環境反射，正式遷移若需高階 PBR 反射須預烘焙 `.env` 或建立動態 `ReflectionProbe`。 |
| `EffectComposer` (4) + `RenderPass` (3) + `SSAOPass` (6) + `UnrealBloomPass` (5) + `ShaderPass` (7) + `FXAAShader` (3) + `OutputPass` (3) (`BudaiEngine.ts`) | `DefaultRenderingPipeline` + `SSAO2RenderingPipeline` + 自訂 `PostProcess` | **`[非 1:1 對應]`** | Babylon `DefaultRenderingPipeline` 整合 HDR、ACES ToneMapping、Bloom、FXAA、Vignette 與 Color Grading，但不包含 `BudaiCoastalShader`（海岸色彩微調）與自訂自適應 `BudaiAdaptiveSSAOPass`，須拆為獨立 `PostProcess` / `SSAO2RenderingPipeline`。 |
| `THREE.InstancedMesh` (92 次：`budaiWorld.ts` 91, `models.ts` 1) | `Mesh.thinInstanceAdd` / `thinInstanceSetBuffer`（靜態高密度）或 `Mesh.createInstance`（需個別 LOD/Frustum 剔除時） | **`[非 1:1 對應]`** | Three.js `InstancedMesh` 可同時設 `count` 與 `setColorAt`；Babylon 須二選一：`ThinInstance` Draw Call 極低但無單實例 Frustum 剔除，改色需自訂 `color` attribute buffer；`InstancedMesh` (`createInstance`) 支援剔除但無法共用於高頻動態批量更新。 |
| `ShaderMaterial` (2) + `MeshPhysicalMaterial.onBeforeCompile` (1，`budaiWorld.ts` 海水與天空) | `ShaderMaterial`（或自訂 `MaterialPluginBase` 擴充 `PBRMaterial`） | **`[非 1:1 對應]`** | Three.js `onBeforeCompile` 依賴 `#include <begin_vertex>` 等內部 GLSL chunk，**完全無法移植**。Babylon 需改用 `MaterialPluginBase` 或獨立 `ShaderMaterial`（原型採獨立 `ShaderMaterial` 實作海浪/泡沫/菲涅耳與天空穹頂）。**WebGPU 警告**：`WebGPUEngine` 執行 GLSL `ShaderMaterial` 需透過 `glslang` + `twgsl` WASM 轉譯為 WGSL（預設從 CDN 下載，離線或嚴格 CSP 會失敗並回退 WebGL 2），正式版建議改寫為原生 WGSL 或自備轉譯 WASM。 |
| `RainSystem`：`LineSegments` + `BufferGeometry.setDrawRange` (`skyCycle.ts` 3, `budaiWorld.ts` 2) | `ThinInstance` 預配置 `Float32Array` 矩陣緩衝 + `thinInstanceCount` | **`[非 1:1 對應]`** | Babylon `LinesMesh` 不支援 Three.js `setDrawRange` 局部頂點更新模式；原型以細長 Box + `750` 筆預配置 `Float32Array` 矩陣與 `thinInstanceCount` 實作零每幀 GC 雨滴。 |
| `MeshPhysicalMaterial` (30 次，含 `clearcoat`) | `PBRMaterial` + `material.clearCoat.isEnabled = true` | 接近 1:1 | 屬性語意接近（`roughness`、`metallic`、`clearCoat`），但預設環境光與曝光曲線不同，須重新校色。 |
| `CanvasTexture` (90) + `DataTexture` (21) | `DynamicTexture` + `RawTexture` | 接近 1:1 | `DynamicTexture` 對應 `CanvasTexture`（注意 `ICanvasRenderingContext` 型別未公開 `textAlign`，TS 下須轉型）；`RawTexture.CreateRGBATexture` 對應 `DataTexture`。 |
| `THREE.Sprite` (9 次，NPC 姓名牌/圖示) | 廣告牌平面 (`Mesh.BILLBOARDMODE_ALL` + `DynamicTexture`) 或 `@babylonjs/gui` | 部分重寫 | Babylon `SpriteManager` 適合圖集精靈但不適合作為動態文字名牌；文字名牌須改用 Billboard Plane + `DynamicTexture`。 |
| `THREE.LOD` (9) + `GLTFLoader`/`MeshoptDecoder` (7) | `mesh.addLODLevel` + `@babylonjs/loaders/glTF` + `MeshoptCompression` | 模組重整 | `aaaAssetPipeline.ts` 的 `AaaChunkStreamer` 分塊幾何邏輯可保留，但 LOD 掛載、Meshopt 解碼與紋理管理須重寫。 |
| `CompressedTexture` ETC2/ASTC/S3TC 自訂編碼器 (`aaaShadowAndCompression.ts`, 29 次) | `.ktx2` (`KhronosTextureContainer2`) / `CompressedTexture` | **`[非 1:1 對應]`** | 現有 `src/game/aaaShadowAndCompression.ts` 內建的程式化 WebGL 壓縮紋理管線依賴 `THREE.CompressedTexture` 與 WebGL 常數，若改走 WebGPU 須重新驗證 `GPUTextureFormat` 支援與 KTX2/Basis 管線。 |
| `worldLayout.ts` 道路幾何 / 號誌時序 / 地形查詢 | **直接原封不動匯入重用** | **100% 相容** | 原型設定 `scene.useRightHandedSystem = true`，使座標系（`+X` 東、`+Y` 上、`+Z` 南）與 `worldLayout.ts` 完全一致。 |
| `audio.ts` (Web Audio API) | **直接保留重用** | **100% 相容** | 純 Web Audio API 實作，僅位置/速度參數來源改讀 Babylon 實體座標。 |

---

## 二、原型實作範圍與技術驗證（`prototype/babylon/`）

1. **`worldLayout` 完整道路網重用 (`prototype/babylon/src/worldAdapter.ts`)**：
   - 直接引入 `src/game/worldLayout.ts` 的 `ROAD_SPANS`、`getRoadIntersections()`、`getFourLaneMedianSegments()`、`getAllSignalIntersections()`、`evaluateTrafficSignal()`、`HWY61_*` 與 `isWaterPure()`。
   - 建置路網、交叉路口斑馬線、4 線道分隔島（`ThinInstance` + 核區靜態 Havok 碰撞）、布新跨港大橋紅拱與分段斜坡碰撞、台 61 高架橋與匝道，以及 48 秒週期紅綠燈。
2. **可駕駛車輛 + Havok 物理 (`prototype/babylon/src/havokVehicle.ts`)**：
   - 布袋黑金 GT 跑車（`1420 kg` 動態剛體 `PhysicsAggregate` + 4 輪 `PhysicsEngine.raycastToRef` 彈簧阻尼懸吊）。
   - 支援雨天路面濕度連動輪胎抓地力（`setTireGrip`）、氮氣加速、手煞車甩尾、防翻滾穩定力矩，及按 `F` 上下車切換步行狀態。
3. **天空與日夜循環 (`prototype/babylon/src/skyAdapter.ts`)**：
   - 沿用 `src/game/skyCycle.ts` 的 12 時段（`0–24h`）關鍵影格、Smoothstep 插值曲線與 `WeatherDirector` 狀態機（晴朗 / 霧霾 / 雷陣雨與閃電脈衝），剝離 Three.js 物件改用 Babylon `Color3` / `Vector3`。
4. **可進入室內場景 (`prototype/babylon/src/fishMarketInterior.ts`)**：
   - 布袋觀光魚市（座標 `(-68, 0, -7)`，`28×24×6m`），具備南側（中山路）與西側（港區碼頭）雙向 5.4m 開放門洞、靜態牆體 Havok 碰撞、室內魚貨攤位冰台與燈泡、紅塑膠椅圓桌、動態招牌 `DynamicTexture`、互動光環與進入室內自動增強暖色 `PointLight` 及拉近第三人稱鏡頭。
5. **渲染與開發工具分離 (`prototype/babylon/src/BabylonPrototypeApp.ts`, `prototype/babylon/vite.config.ts`)**：
   - **渲染器**：優先檢測 `WebGPUEngine.IsSupportedAsync` 並呼叫 `initAsync()`；不支援時自動回退 WebGL 2 `Engine`。
   - **後處理**：使用 scoped `DefaultRenderingPipeline`（Bloom、ACES ToneMapping、FXAA、Vignette）。
   - **Inspector 隔離**：`@babylonjs/inspector` 僅在 `import.meta.env.DEV` 條件下以動態 `import()` 載入（`F8` 或 HUD 按鈕觸發）；正式版建置（`vite.config.ts` 于 `build` 階段強制將 `import.meta.env.DEV` 設為 `false`）經驗證已從正式產物完全剔除（`0 bytes`）。

---

## 三、量測數據與版本比較（嚴格區分「實測」與「待實機量測」）

### 3.1 建置與打包實測數據（已在本機實際執行量測）

| 比較指標 | 現有 Three.js 主線 (`dist/`, `npm run build`) | Babylon.js Scoped 原型 (`dist-prototype/`) | 說明 |
| :--- | :--- | :--- | :--- |
| 編譯模組數 (Vite 8) | `1,729` modules（含全遊戲 + React + Firebase + GenAI UI） | `836` modules（原型含 `worldLayout` + Havok + 魚市 + GT 跑車） | 兩者範疇不同：主線含 React/Firebase UI，原型不含 React/Firebase 但含完整物理 WASM。 |
| JS 總大小（未壓縮 / gzip） | `2,170.19 kB` (`2,170,192 B`) / `613.90 kB` gz | `2,855.51 kB` (`2,855,512 B`) / `667.78 kB` gz | Babylon 核心 (`babylon-core`: `2,757.74 kB` raw / `636.11 kB` gz) + `babylon-havok` JS (`34.28 kB`) + 應用層 (`63.49 kB`)。 |
| WASM / CSS / 靜態資源 | CSS `69.57 kB` (`11.34 kB` gz) + HTML `1.45 kB`（另 `favicon.ico` `606.26 kB`） | `HavokPhysics.wasm`: `2,094.56 kB` (`664.19 kB` gz) + HTML `0.91 kB` | **Babylon + Havok 須額外下載 ~2.09 MB (`664 kB` gz) WASM 物理引擎**。 |
| 總計初始程式下載量（不含 favicon） | **`2,241.22 kB` raw / `626.10 kB` gz** | **`4,950.99 kB` raw / `1,332.53 kB` gz** | 原型總下載量（gzip）約為現行主線全包的 **2.13 倍**（主因：`babylon-core` + `HavokPhysics.wasm`）。 |
| `@babylonjs/inspector` 正式版殘留 | N/A | **0 bytes（已掃描確認無 `ShowInspector` / GUIEditor 殘留）** | 初次建置曾因宿主環境 `NODE_ENV=development` 導致 Vite 誤打包 `27.5 MB`（含 NodeGeometry/GUI Editor）；已於 `prototype/babylon/vite.config.ts` 在 `command === 'build'` 強制鎖定生產旗標解決。 |
| Phase 1 開發實際耗時 | — | **約 3.5 小時**（AI 輔助工程實作與除錯） | 涵蓋 Three.js 審計、7 個原型檔案（`2,473` 行）、TypeScript 型別修正與生產 Tree-shaking 驗證。 |

### 3.2 執行期效能與畫面比較（需於你的目標桌機 / 手機實機量測）

> **環境限制說明**：本建置容器無實體 GPU 與 headless Chromium 瀏覽器二進位檔，因此 **無法在本機偽造或猜測任何 p50/p95 幀時間與 WebGPU 實跑數據**。原型 HUD 已內建「**5秒效能基準**」與即時遙測面板，請依下列步驟在實機記錄填入實測值：

| 量測指標 | Three.js 主線 (`/`，WebGL 2) | Babylon.js 原型 (`/prototype/babylon/index.html`) | 實機量測方式 |
| :--- | :--- | :--- | :--- |
| 實際啟用後端（WebGPU / WebGL 2） | WebGL 2 | **待實機確認**（HUD 右上角徽章顯示 `WebGPU` 或 `WebGL2`） | 分別於支援 WebGPU 桌機 Chrome/Edge 與手機 Safari/Chrome 開啟 |
| 首次載入到首幀時間 (`firstFrameMs`) | 待實機 DevTools 記錄 | **待實機確認**（HUD 顯示 `Init`、`Havok` 與 `1st Frame ms`） | Clear Cache Cold Load vs Warm Load |
| 5 秒定線基準 `p50` 幀時間 (ms) | 待實機記錄（同路段手動/錄製駕駛） | **待實機確認**（點擊 HUD「5秒效能基準」） | 分別測試 晴天黃昏 / 雷陣雨夜景 / 進入魚市室內 |
| 5 秒定線基準 `p95` 幀時間 / `1% low FPS` | 待實機記錄 | **待實機確認**（HUD 自動計算 `p95FrameMs` 與 `low1Fps`） | 觀察是否有轉向/進門/切天氣時超過 `33.3 ms` 卡頓 |
| 同場景並排截圖比對 | — | **待人工截圖並排** | 固定於魚市門口 `(-68, 1.05, 10)`、黃昏 18:00、雷陣雨截圖對照 |

---

## 四、遷移成本估計與可重用程式碼比例

以 `src/` 全專案 **`33,544` 行** 逐模組盤點估計：

| 模組 / 目錄 | 檔案行數（實測） | 預估重寫比例 | 可直接重用比例 | 遷移難度與工作重點 |
| :--- | :---: | :---: | :---: | :--- |
| `src/game/worldLayout.ts` (+ `.test.ts`) | `1,699` | **0%** | **100%** | 零 Three.js 依賴，已於原型直接驗證完全相容。 |
| `src/game/workshopAndWeather.ts` (+ `.test.ts`) | `432` | **0%** | **100%** | 純數值與改裝/天氣規格表，可直接沿用。 |
| `src/game/audio.ts` | `945` | **0–5%** | **95–100%** | 純 Web Audio API，僅需保留並接上新引擎速度/轉速/位置。 |
| `src/game/saveSystem.ts` | `429` | **0%** | **100%** | 存檔結構與序列化完全保留（確保與現有存檔相容）。 |
| `src/types/game.ts` | `374` | **0–5%** | **95–100%** | 狀態定義型別，無 Three.js 耦合。 |
| `src/components/*` + `src/App.tsx` + `src/hooks/*` + `src/firebase.ts` | `6,348` | **5–10%** | **90–95%** | React HUD/地圖/多人/Firebase 介面僅需換接引擎控制介面（`EngineAdapter`）。 |
| `src/game/skyCycle.ts` | `527` | **25–30%** | **70–75%** | 時段調色盤與 `WeatherDirector` 可重用（原型已證實），`RainSystem` 需改寫為 `ThinInstance`。 |
| `src/game/interiors.ts` | `1,527` | **85%** | **15%** | 建築配置座標與傢俱清單可參考，網格/材質/燈光/動態門禁碰撞須改寫。 |
| `src/game/textures.ts` | `2,387` | **70%** | **30%** | 2D `<canvas>` 繪圖演算法（招牌、路面、磁磚）可保留，`CanvasTexture`/`DataTexture` 包裝須改為 `DynamicTexture`/`RawTexture`。 |
| `src/game/models.ts` | `2,876` | **90%** | **10%** | 車種參數保留，所有車體/主角/路燈/NPC 程式化幾何與 `MeshPhysicalMaterial` 須改寫並綁定 Havok 剛體。 |
| `src/game/budaiWorld.ts` | `5,092` | **85%** | **15%** | 高難度：含 91 處 `InstancedMesh`、海水 `onBeforeCompile` Shader、建築群與水陸分區網格。 |
| `src/game/BudaiEngine.ts` | `6,955` | **90%** | **10%** | 最高成本核心：渲染循環、後處理 `EffectComposer`、自研碰撞與駕駛物理須改為 `Havok`、攝影機、AI 交通與警察系統整合。 |
| `src/game/aaaPrefabs.ts` / `aaaAssetPipeline.ts` / `aaaShadowAndCompression.ts` | `3,169` | **85–95%** | **5–15%** | `LOD`、GLTF/Meshopt 載入、陰影與壓縮紋理系統皆重度綁定 Three.js 與 WebGL 常數，須對接 Babylon 對應機制。 |
| **全專案合計（含 UI / 後端基準 `33,544` 行）** | **`33,544`** | **約 54–58%** | **約 42–46%** | 若只看 **`src/game/` 3D 引擎層（約 `27,200` 行）**，需重寫比例約 **75–82%**；整體預估全功能遷移工期約 **3–5 週**（視 Phase 2 新系統納入程度）。 |

---

## 五、是否建議整體遷移的明確建議

**結論：建議「依實機測試結果再決定全量切換；若以開放世界駕駛手感與長期效能天花板為優先，『有條件支持分模組遷移』；若以短期穩定交付新功能為優先，則應謹慎評估是否值得承擔 ~56% 程式碼重寫與 +706 kB gz 下載增幅」。**

1. **支援遷移的關鍵理由（Pros）**：
   - **原生 Havok 物理**：實作真四輪射線懸吊、斜坡摩擦、剛體碰撞反饋與門洞精準通行時，遠比 Three.js 手寫 AABB/高度場省事且物理可信度高。
   - **WebGPU 與後處理整合**：官方維護 `WebGPUEngine` + `DefaultRenderingPipeline`，避免長期自行維護 `EffectComposer` 多重 Pass 與自訂 SSAO 相容性。
2. **反對盲目一次全遷移的關鍵風險（Cons）**：
   - **重寫規模龐大**：`BudaiEngine.ts`、`budaiWorld.ts`、`models.ts`、`textures.ts`、`interiors.ts` 與 AAA 管線合計逾 `22,000` 行高度客製 Three.js 程式碼，全部重寫存在回歸風險（特別是 91 處建築/植被實例與壓縮紋理管線）。
   - **初始下載體積倍增**：即便嚴格使用 scoped `@babylonjs/core/*` 並完全剝離 Inspector，Babylon + Havok WASM 仍比現行 Three.js 主線多出 **~706 kB (gzip) / ~2.71 MB (raw)**；在行動網路首載會較慢。
   - **WebGPU 轉譯隱性成本**：若未把 GLSL `ShaderMaterial` 改寫為原生 WGSL，WebGPU 模式下首次仍會從外部或本地載入 `glslang`/`twgsl` WASM。
3. **建議下一步審查門檻（進入 Phase 2 前）**：
   - 若你在目標桌機/手機實測 `/prototype/babylon/index.html` 後，**確認 Babylon (WebGPU/WebGL2) 的駕駛手感與 p95 幀穩定度明顯優於現行 Three.js，且可接受多 ~700 kB gz 首載體積** → 建議確認遷移，並於 Phase 2 以「建立 `EngineAdapter` 抽象 + 保留 `worldLayout`/`audio`/`saveSystem`/React UI」方式逐項替換。
   - 若實機測試中 **手機/低階機因 `HavokPhysics.wasm` + `babylon-core` 載入偏慢或 WebGPU 未見明顯幀時間優勢** → 建議保留 Three.js 主線，將 Phase 2 的輸入系統、交通/通緝/音效/效能降級機制直接做在主線架構上，避免高風險重寫。
