# 公文自動填入小幫手：臺中市學校版（試用）

改作自阿凱老師（桃園市龍潭區石門國民小學）的 [tw-school-gongwen-autofill](https://github.com/cagoooo/tw-school-gongwen-autofill)，MIT 授權。
適用臺中市學校公文系統 `https://odisedu.taichung.gov.tw/`。

## 目前功能（v0.1.0）

| 功能 | 狀態 |
|---|---|
| 📥 存檔：本文與附件自動命名，存到「下載／公文／年月／」 | 可用 |
| ✉ 轉寄：Email 草稿、加入 Google 日曆、複製無障礙 HTML | 可用 |
| 限辦日期剩 3 天內、今天到期、逾期的標示；📋 複製清單 | 可用 |
| ✍ 簽辦、紫色會辦 | 未開放：臺中的公文製作視窗還沒實測 |
| 🗄 歸檔、批次歸檔 | 未開放：同上，而且會真的送出公文 |
| 📤 送校網 | 未開放：要另外對接臺中的校網；先用「複製無障礙 HTML」貼上 |

外掛只讀公文，不會簽收、傳送或歸檔。公文內容只在自己的電腦處理，不傳到外部，也不接 AI。
只有按「開啟 Gmail 寫信」或「加入日曆」時，才會把草稿帶到 Google 的頁面。

## 安裝（Edge 或 Chrome）

1. 解壓縮 `gongwen-taichung-v版本.zip`，資料夾放在固定位置，之後不要刪。
2. Edge 開 `edge://extensions`，Chrome 開 `chrome://extensions`。
3. 打開「開發人員模式」，按「載入解壓縮」（Chrome 是「載入未封裝項目」），選 `gongwen-taichung` 資料夾。
4. 重新整理公文系統，公文文號下面會出現「📥 存檔」「✉ 轉寄」。

## 開發

原版的 `extension/` 不改，臺中不同的地方放在 `taichung/` 與 `tools/build_taichung.py`，合併原版更新時比較不會衝突。

```bash
npm ci
python tools/build_taichung.py --zip   # 產生 dist/taichung/ 與安裝檔
node test/taichung-build.js            # 臺中版測試
python test/run-all.py                 # 全部測試
```

和桃園的差別（2026-12-26 查看）：

- 清單頁路徑、電子檔頁面、下載網址、分頁樣式都和桃園相同。
- 主辦清單多一欄「公文性質」，原版會把它當成來文機關，臺中版改看「來文機關」欄。
- 另外多一個「未簽收公文」分頁。
- 公文製作在另一個網域的視窗開啟，網址與欄位還沒確認。

測試與文件一律用虛構的文號、姓名與公文。
