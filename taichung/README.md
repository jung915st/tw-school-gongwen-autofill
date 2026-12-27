# 公文自動填入小幫手：臺中市學校版（試用）

改作自阿凱老師（桃園市龍潭區石門國民小學）的 [tw-school-gongwen-autofill](https://github.com/cagoooo/tw-school-gongwen-autofill)，MIT 授權。
適用臺中市學校公文系統 `https://odisedu.taichung.gov.tw/`。

## 目前功能（v0.2.0）

| 功能 | 狀態 |
|---|---|
| 📥 存檔：本文與附件自動命名，存到「下載／公文／年月／」 | 可用 |
| ✉ 轉寄：Email 草稿、加入 Google 日曆、複製無障礙 HTML | 可用 |
| 限辦日期剩 3 天內、今天到期、逾期的標示；📋 複製清單 | 可用 |
| ✍ 簽辦（主辦公文）：把檔號、決行層級、擬辦內容填進便簽 | 可用：一所國小在 Edge 試過，其他學校請先拿單純的公文試 |
| 紫色會辦（受會、會核意見） | 開發中 |
| 🗄 歸檔、批次歸檔 | 開發中：會真的送出公文，測試完成前先鎖住 |
| 📤 送校務系統網頁公告（school.tc.edu.tw） | 開發中：API 介接待測試；先用「複製無障礙 HTML」貼上 |

外掛不會簽收、傳送或歸檔。簽辦只填便簽，「儲存」「傳送」都由承辦人自己按；便簽已經有內容時會先問要不要換掉。公文內容只在自己的電腦處理，不傳到外部，也不接 AI。
只有按「開啟 Gmail 寫信」或「加入日曆」時，才會把草稿帶到 Google 的頁面。

## 安裝（Edge 或 Chrome）

1. [下載 v0.2.0 安裝檔](https://github.com/jung915st/tw-school-gongwen-autofill/raw/taichung/taichung/download/gongwen-taichung-v0.2.0.zip)並解壓縮，資料夾放在固定位置，之後不要刪。
2. Edge 開 `edge://extensions`，Chrome 開 `chrome://extensions`。
3. 打開「開發人員模式」，按「載入解壓縮」（Chrome 是「載入未封裝項目」），選 `gongwen-taichung` 資料夾。
4. 重新整理公文系統，公文文號下面會出現「📥 存檔」「✉ 轉寄」。

## 更新

1. 解壓縮新版，覆蓋原本的 `gongwen-taichung` 資料夾。
2. 在 `edge://extensions` 按這個外掛的「重新載入」，再重新整理公文系統。設定會保留。

## 簽辦

1. 點工具列的外掛圖示開啟設定頁，在「簽辦」填常用檔號（分類號、案次號照以前辦過的公文），按「儲存」。
2. 主辦公文清單按「✍ 簽辦」，選一個範本。公文製作視窗會自己打開並填好便簽。
3. 檢查檔號、決行層級、內容，再自己按「儲存」「傳送」。

已經打開公文製作視窗時，也可以按左下角「一鍵簽辦範本」。

## 開發

原版的 `extension/` 不改，臺中不同的地方放在 `taichung/` 與 `tools/build_taichung.py`，合併原版更新時比較不會衝突。

```bash
npm ci
python tools/build_taichung.py --zip   # 產生 dist/taichung/ 與安裝檔；發布時把 zip 放進 taichung/download/ 並更新上面的下載連結
node test/taichung-build.js            # 臺中版測試
python test/run-all.py                 # 全部測試
```

和桃園的差別（2026-12-26 查看）：

- 清單頁路徑、電子檔頁面、下載網址、分頁樣式都和桃園相同。
- 主辦清單多一欄「公文性質」，原版會把它當成來文機關，臺中版改看「來文機關」欄。
- 另外多一個「未簽收公文」分頁。
- 公文製作視窗在 `https://edmsedu.taichung.gov.tw/DocEditorHome`，工具列、「簽」按鈕、檔號與決行層級欄位的名稱都和桃園相同，沿用原版的填入程式即可（2026-12-27 試用）。

測試與文件一律用虛構的文號、姓名與公文。
