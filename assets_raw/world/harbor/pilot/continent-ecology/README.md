# 大陸地表與植被套件

由 `tools/asset_pipeline/build_continent_ecology.py` 在 Blender 5.2 產出。三株橡樹沿用專案 `assets_raw/terrain-study/forest-edge-20261022` 的原創模型，減面到每株約 1,004 三角面，松杉、偏冠樺樹與三款草叢則在 Blender 製作。橡樹共用一張內嵌 1024 × 1024 貼圖，地表貼圖從同套原創森林圖集取樣，接合邊緣以支援無縫平鋪。完整可編輯母檔在本目錄。

Babylon.js 的近景草以六區生態密度和固定座標種子分布，並排除既有道路、耕地、探索物近旁及不可行走地面。樹木沿用大陸生成器已落地的 1,048 個座標與高度，不移動既有碰撞點。手機視野內最多 145 株樹，樹及草以 GPU 實例繪製。場景仍用原先的幾何和頂點色辨認海岸、草原、森林與高地。

中遠景用田界灌木、森林下層植被與高地岩層疊出各區輪廓，手機最多 96 組、桌機最多 210 組，每組低於 224 三角面。岩層與草丘的色帶疊加於原地形頂點色，沿用既有地形高度和可行走範圍。

灌木和岩層組合依附近坡度調整落地高度。套件驗證限制模型寬高比，避免在遠景攤成扁片。

白盒村落和地標周邊的尖錐樹冠換成松杉或樺樹。替換模型對齊原樹幹，沿用既有碰撞占地。

翠野村的近路廣葉樹沿用原樹幹座標、碰撞與散佈上限，改用 `meadow-hero-oak.blend` 的叉枝與分層葉冠。單網格、單材質、826 三角面，樹冠與枝幹的手繪明暗使用頂點色。用 Blender 背景執行 `--python tools/asset_pipeline/build_meadow_oak.py` 可重建 GLB。

長路的倒木、礦架和風切石稜由 `tools/asset_pipeline/build_corridor_dressing.py` 產出。套件使用頂點上色，共三個網格。九個落地點和碰撞範圍由 `corridorDressingSites` 及 `corridorDressingFootprints` 提供，並驗證與道路和探索物的間隔。

生成命令為 Blender 背景執行 `--python tools/asset_pipeline/build_continent_ecology.py`。執行檔與母檔都只供專案內部使用。
