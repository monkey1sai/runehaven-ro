# 🛠️ 美術與動畫處理管線 (`assets_raw/` & `tools/asset_pipeline/`)

本區由 **`art-animator`** 管理，專門用於處理 AI 生成原始圖片、去背裁切、Sprite Sheet 組裝與 60fps 動作特效合成。

## 1. 原始工作檔目錄 (`assets_raw/`)
- **`assets_raw/illustrations/`**：存放 `image-generator` 剛生成的原始立繪、CG、概念圖母檔（尚未裁切或去背）。
- **`assets_raw/keyframes/`**：存放用於 `action-sequence-animator` 的 2x2 / 3x3 連續動作關鍵幀網格母圖與過渡合成幀。

## 2. 自動化處理腳本 (`tools/asset_pipeline/`)
- 存放 Python 影像與動畫處理腳本（例如：色度去背、Alpha 邊緣淨化、自動對齊重心、Sprite Sheet 打包、FFmpeg 60fps 運動插值與粒子疊加）。
- **硬性規範**：所有 Python 腳本一律使用專案虛擬環境 `.venv\Scripts\python.exe` 執行，處理完成的最終成品輸出至 `public/assets/` 對應子目錄。
