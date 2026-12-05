# 港門磨刀匠寬工作台

依[核准工作台三視圖](../../../incoming/concepts/harbor-workbench/README.md)製作。桌面寬 1.93 m、深 0.80 m，磨石寬 1.192 m、厚 0.224 m，沿桌面長向置中。深色桌裙與下橫枨分開。台面和四腳沿木料的長邊使用木紋，石面沿用港門灰石材質。

磨石工作區維持原世界座標，頂面高 1.0025 m。為避開原本在窄石外掃過的刀柄，磨石左端低 16 mm，接一小段斜面回到工作區。台側往後退，讓磨刀匠保留原站位。匯入後與磨刀匠共用根節點原點、朝向和縮放。

[舊工作台](../gate-armorer/sharpening-station.glb)仍可比較。重匯入候選與[磨刀匠](../gate-armorer/gate-armorer.glb)後，原動作 31 格的刀刃與石面座標、0.50 mm 間距、沿 X 方向 0.22 m 行程均與舊版相同。刀刃與刀柄未穿入石面。[逐格接觸及檔案雜湊](sharpening-contact-check.json)

GLB SHA-256 為 `4676fea040781a9276f4807ec0ef6a83ac794d31720fab3d8e82cf1bd3280fe9`，通過 prop 檢查，200 個三角面、2 個材質、4 張內嵌 256² 貼圖，546,540 bytes。選用港門遊戲相機 0°／30°，分別擷取磨刀動作的 25%／50% 比較，並用孤立正視與側視檢查台面與手部。

## 重建

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_sharpening_station.py -- --landmark assets_raw/world/harbor/route-landmarks.blend --armorer assets_raw/world/harbor/pilot/shore-wardrobe-candidates/gate-armorer/gate-armorer.glb --output .local/gate-armorer-workbench --turnaround
python tools/asset_pipeline/validate_glb_asset.py .local/gate-armorer-workbench/sharpening-station.glb --kind prop
```
