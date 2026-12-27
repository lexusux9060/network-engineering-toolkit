# NCM Config Splitter v1.0.0

從 CiscoSplitConfig Python v6.1.4 遷移至 Network Engineering Toolkit。完全在瀏覽器記憶體執行，無後端、遠端 API、第三方 CDN、持久化組態或執行紀錄。使用 Web Worker 處理大型文字檔，停止按鈕會終止處理，停止後須重新分析。

## 使用方式

1. 選擇文字紀錄、資料夾或 ZIP（可多選，匯入和解壓後文字合計各不得超過 200 MiB，最多 5,000 個來源）。
2. 設定清理控制碼、辨識無空格 Prompt、未分配內容及重複 Hostname 策略。
3. 分析並分割。檢視各來源、各設備、Prompt 命中數及未分配樣本；可搜尋、預覽前 64 KiB、個別下載。
4. 下載 ZIP，得到 `YYYYMMDD_configs/YYYYMMDD-Hostname.txt`、`summary.csv`（UTF-8 BOM，包含原版 hostname/lines/output_file 順序，增加 prompt_hits/sources）。日期使用台北時區。使用者可將每台輸出解壓後匯入 Interface Inventory。

## 解析規則與差異

- 沿用原版分層 Prompt regex：Cisco、括號、Check Point Expert/admin，以及介面型 token 排除；預設增加有限常見無空格指令（例如 `LAB-SW01#show running-config`），可關閉。
- 同一 Hostname 的非連續區塊依原始順序合併；也可選擇各輸入來源獨立分割。FQDN 裁切 DNS suffix，IPv4 保留完整。Check Point Prompt 中如 `:0` 的 context 延續原版保留，不任意合併不同 context。Hostname 大小寫維持原樣；輸出檔名採不區分大小寫的碰撞保護並加 `_v2` 尾碼。
- 每個來源獨立追蹤目前 Hostname，以避免原版跨檔案繼承造成未分配開頭誤歸屬。無有效 Prompt 的內容預設保留至 `_UNASSIGNED.txt`；可選擇捨棄。
- 控制碼清理沿用原版 ANSI、pager 及控制字元規則；所有輸出換行統一 LF。UTF-8 非法字元以替代字元表示，並通知使用者。
- ZIP 讀取標準 ZIP32 Stored / Deflate，驗證 CRC、解壓大小，不抽取任意檔案路徑。支援 .txt/.log/.cfg/.conf/.out；不支援密碼 ZIP、ZIP64、分卷或其他壓縮演算法。ZIP 輸出採 Stored，避免依賴套件；可能比原始壓縮檔大。
- 瀏覽器無法直接改寫使用者既有的輸出目錄，故原版 append/overwrite/suffix/timestamp 針對實體磁碟的策略與歷史重跑改成每次獨立 ZIP 及同批合併/分來源，避免覆蓋或保留客戶資料。
- 解析以 CLI Prompt 為主，不依主機清單或任意行內 hostname 設定判斷；請使用保留 Prompt 的匯出格式。原版的 hostname 正規化與合理性排除並非適用所有 CLI 格式，需檢查預覽結果。
- 使用近期 Chrome、Edge、Firefox 或 Safari；ZIP Deflate 需要瀏覽器原生 DecompressionStream 支援。大型設定建議在桌上型電腦操作，實際可處理大小受瀏覽器記憶體限制。

## 測試

```sh
node tools/config-splitter/test.cjs
```

所有測試使用虛構資料；不將真實客戶組態、原版 prompt_stats、原始壓縮檔或產出的設定檔提交到公開 repository。
