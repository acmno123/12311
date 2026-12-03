# 更新日誌 (CHANGELOG)

## [Phase 1 Prototype] - 2026-12-03

### 新增（Babylon.js 第一階段遷移原型 — 獨立於 `prototype/babylon/`，未修改 `src/` 主線與 `firestore.rules`）
- **Scoped Babylon.js 建置管線** (`prototype/babylon/vite.config.ts`, `prototype/babylon/index.html`)：
  - 全數採用 `@babylonjs/core/...` subpath tree-shaking 匯入；優先初始化 `WebGPUEngine`，不支援時自動回退至 WebGL 2 `Engine`。
  - 動態匯入 `@babylonjs/inspector`（`F8` 或 DEV 模式 HUD 按鈕開啟），於正式版建置流程強制隔離並驗證產物殘留為 `0 bytes`。
- **道路網、橋樑與號誌重用** (`prototype/babylon/src/worldAdapter.ts`)：
  - 啟用 `scene.useRightHandedSystem = true`，零修改直接引入並重用 `src/game/worldLayout.ts` 的 `ROAD_SPANS`、交叉路口斑馬線、四線道分隔島（`ThinInstance`）、布新跨港大橋、台 61 高架橋與 48 秒週期紅綠燈。
  - 以自訂 `ShaderMaterial` 重寫天空穹頂與海岸/龍宮溪動態波浪水體（替代 Three.js `onBeforeCompile`），以 `32×32` 6 面 `RawCubeTexture` 替代 `PMREMGenerator` + `RoomEnvironment`，並以預配置 `Float32Array` + `ThinInstance` 實作 `BabylonRainSystem`。
- **日夜循環與天氣狀態機** (`prototype/babylon/src/skyAdapter.ts`)：
  - 沿用 `src/game/skyCycle.ts` 的 12 時段色彩關鍵影格與 `WeatherDirector`（晴朗 / 霧霾 / 雷陣雨），剝離 Three.js 依賴。
- **Havok 物理可駕駛車輛與步行切換** (`prototype/babylon/src/havokVehicle.ts`)：
  - 引入 `@babylonjs/havok` 驅動 `1420 kg` 布袋黑金 GT 跑車剛體，實作 4 輪 `PhysicsEngine.raycastToRef` 彈簧阻尼懸吊、濕地抓地力衰減、氮氣加速、手煞車甩尾，並支援按 `F` 下車步行進出室內。
- **可進入室內場景** (`prototype/babylon/src/fishMarketInterior.ts`)：
  - 建置可進入之「布袋觀光魚市」(`(-68, 0, -7)`)，含南北/東西通道門洞碰撞、海產攤位冰台、紅塑膠椅圓桌、招牌 `DynamicTexture`、互動光環與進屋自動補光/拉近鏡頭。
- **遷移審計報告** (`prototype/babylon/MIGRATION_AUDIT.md`)：
  - 產出完整 Three.js → Babylon.js 對照表（標註 `PMREM`、`EffectComposer`、`InstancedMesh`、`ShaderMaterial`/`onBeforeCompile`、`RainSystem` 等非 1:1 項目）、逐模組重寫與重用比例、實際打包下載大小比較與遷移建議。

### 建置與大小實測結果（本機已實測）
- `npm run lint` (`tsc --noEmit`)：通過。
- `npm run build`（Three.js 主線 `dist/`）：JS `2,170.19 kB` raw / `613.90 kB` gzip；HTML+CSS+JS 合計 `2,241.22 kB` raw / `626.10 kB` gzip。
- `npx vite build --config prototype/babylon/vite.config.ts`（Babylon.js 原型 `dist-prototype/`）：
  - `babylon-core`: `2,757.74 kB` raw / `636.11 kB` gz
  - `HavokPhysics.wasm`: `2,094.56 kB` raw / `664.19 kB` gz
  - `babylon-havok` + `index` + HTML: `98.68 kB` raw / `32.23 kB` gz
  - 合計初始下載量：`4,950.99 kB` raw / `1,332.53 kB` gz（`@babylonjs/inspector` 產物驗證為 `0 bytes`）。

### ⚠️ 必須由你本人於實機與審查階段完成的項目（本機無法取代）
1. **實機幀率與載入量測**：
   - 本開發容器無實體 GPU 與瀏覽器視窗，**無法實測 WebGPU 與 WebGL 2 實跑幀時間**。
   - 請於目標桌機（Chrome/Edge WebGPU & WebGL2）與目標手機開啟 `/prototype/babylon/index.html`，執行 HUD「**5秒效能基準**」按鈕與冷/暖啟動量測，記錄實機 `p50`、`p95`、`1% low FPS` 與首幀載入時間，確認無超過 `33 ms` 卡頓後再與現行 Three.js 主線比較。
2. **同場景並排截圖比對**：
   - 請於相同時間（如 18:00 黃昏）、相同天氣（晴朗 / 雷陣雨）與相同座標（布袋觀光魚市門口、中山路、布新跨港大橋）截取 Three.js 與 Babylon.js 畫面並排對照光影、水色、天空與反光表現。
3. **試玩手感驗證**：
   - 實機操作 WASD + Shift 氮氣 + Space 手煞車 + `F` 上下車進出魚市，評估 Havok 4 輪懸吊阻尼、轉向靈敏度、過橋爬坡體感與室內鏡頭切換是否符合預期手感。
4. **實際聽感測試**：
   - 第一階段原型依範圍尚未掛載 `audio.ts` 音訊與混音管線；進入第二階段實作引擎轉速混音、都卜勒警笛、電台過場、語音 ducking 與 LUFS/RMS 統一後，需由你本人於桌機喇叭/耳機與手機實機驗證聽感（包含手機首次互動解鎖）。
5. **美術與音樂素材授權審查**：
   - 原型與現行版本目前主要採用程式化幾何與 `<canvas>` 貼圖；若後續於第二階段或正式版引入任何外部 3D 模型（`.glb`/`.gltf`）、PBR 貼圖、字型、音效或背景音樂，**所有外部美術與音樂素材之商業/開源授權條款及原創性合規，需由你本人確認並保留授權憑證**（不得使用任何既有商業遊戲之商標、角色、地圖或素材）。
