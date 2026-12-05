# 餘燼破斧候選

使用核准的 `incoming/concepts/level-1-5/ember-cleaver-concept.png`（SHA-256 `a569d0aaad9bc4fcfb9d35feeecacbb834a9fbd28a85d25843d68c79e5569795`）。側視依原畫製作上揚斧背、向下的回勾、厚紅尾、橙暗刃帶、白蠟木柄與銅箍。正面以厚背至薄刃的漸縮描出重量。保留掌心握把與染色、右手掛點和原揮斧動作。

## 從雙斧母檔重建

在 repo 根目錄以 Blender 5.2 執行，最後一個參數須是尚未建立的輸出資料夾。

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_barbarian_ember.py -- assets_raw/world/harbor/pilot/shore-quality/barbarian-axes/barbarian.blend .local/ember-replay
python tools/asset_pipeline/validate_glb_asset.py .local/ember-replay/barbarian.glb --kind hero --json
Get-FileHash .local/ember-replay/barbarian.glb
```

- 基準 `barbarian-axes/barbarian.glb` SHA-256 `e6d27d2c7ce4e51de1ef0c326fca67c5b7bfddbaf4783ac557acbef69f6c56ab`。
- 候選 `barbarian.glb` SHA-256 `50ebcf0a8641a16a492ad9afafd35e8c21048e8393ac98405b407c987493c826`。11,556 三角面、2 材質、3,520,072 bytes、三張 1024×1024 內嵌貼圖。
- 匯出比較確認 22 個節點變換、15 骨綁定及 Idle／Run／Action／Hit 每組 54 軌保持相同，原野蠻人身體和鐵脊戰斧的頂點等資料相同。沿 Babylon 揮斧取樣器擷取的兩個 GLB 切刃點皆為 0.0 m 位移。餘燼破斧的切刃點在 `(-0.294, 0.465, 0.019)` m。
- 磨坊試演台正式距離，Idle 0% 架斧與 Action 48% 揮斧可用暗紅斧尾和橙色刃口區分兩把主手，正交前視可看握把與回勾。Action 33% 與 61% 接近刀口正前方，斧面會被透視縮短。
- 鐵脊戰斧保留既有輪廓。相對核准五職列隊圖，月牙的下勾內收與末端仍較鈍，鐵色亮邊對比偏低。上一輪獨立持具審查的 89/100 仍適用於這把未改動的斧。

本候選供獨立實機驗收後再選用。試演台畫面與規格可供複核，現版的模型相似度與動作是否通過由獨立評審判定。
