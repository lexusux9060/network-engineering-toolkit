# Changelog

本檔記錄 Network Engineering Toolkit 的正式版本；各工具另保留獨立版本號。GitHub [Releases](https://github.com/lexusux9060/network-engineering-toolkit/releases) 提供相應標籤與發行說明。

## [Unreleased]

尚無待發行變更。

## [v1.1.0] — 2026-12-27

### NCM Config Splitter 正式加入工具箱

本版新增 NCM Config Splitter v1.0.0，保留既有 Interface Inventory v1.0.0。工具箱版本由 v1.0.0 升級至 v1.1.0。

#### Added｜新增功能
- **NCM Config Splitter v1.0.0**：將 CiscoSplitConfig Python v6.1.4 的設備紀錄分割流程移植到網頁。
- 支援 Cisco IOS / IOS XE / NX-OS 與 Check Point CLI Prompt，包含常見無空格命令；支援多個文字檔、資料夾及 ZIP 匯入。
- 依 Hostname 合併組態，或按來源獨立分割；提供安全檔名與重名處理。
- 提供 Prompt 命中統計、設備搜尋、未分配內容及組態預覽；支援個別下載、整批 ZIP 和 summary.csv（UTF-8 BOM）。
- Web Worker 背景解析、處理進度及停止功能。

#### Changed｜改善
- 各來源獨立辨識設備，避免跨檔案誤歸屬；可選擇保留或捨棄未分配內容。
- ZIP 讀取驗證 CRC 與解壓大小；保留本機瀏覽器處理，不持久保存組態。
- 首頁增加新工具入口，原有 Interface Inventory 功能與版本不變。
- 建立 CHANGELOG.md 與 AGENTS.md，明訂未來的版本管理、測試及 GitHub Release Notes 維護流程。

#### Verification｜驗證
- 通過原版 Python 與網頁版的獨立測試資料回歸比對；分割輸出 SHA-256 一致。
- 通過虛構資料的瀏覽器端文字及 ZIP 匯入、預覽、下載與 ZIP 完整性核對。
- 既有 Interface Inventory 基礎測試通過；GitHub Pages 已驗證兩項工具皆可使用。

#### Known limitations｜已知限制
- 文字來源與解壓後文字合計各上限 200 MiB，最多 5,000 個來源；實際可處理大小受裝置記憶體限制。
- 支援 ZIP32 Stored / Deflate；不支援加密 ZIP、ZIP64、分卷及其他演算法。輸出 ZIP 採 Stored（未壓縮）。
- 解析依賴保留 CLI Prompt 的紀錄；特殊 Prompt 需檢查預覽。原桌面版本的磁碟覆寫及歷史重跑改為獨立下載。
- ZIP Deflate 需要支援原生 DecompressionStream 的瀏覽器。Interface Inventory 的既有限制仍適用。

#### Privacy｜資料保護
- 不將任何客戶組態、設備資訊、驗證原始資料或輸出檔案提交至公開 Repository。

[線上工具箱](https://lexusux9060.github.io/network-engineering-toolkit/) · [NCM Config Splitter](https://lexusux9060.github.io/network-engineering-toolkit/tools/config-splitter/) · [Interface Inventory](https://lexusux9060.github.io/network-engineering-toolkit/tools/interface-inventory/)

## [v1.0.0] — 2026-12-27

### 首次正式發行

建立 Network Engineering Toolkit，透過 GitHub Pages 提供獨立、純瀏覽器端的網路工程工具。

#### Added｜新增功能
- Interface Inventory v1.0.0：支援 Cisco IOS、IOS XE、NX-OS CLI 紀錄，多設備匯入與介面盤點。
- 擷取 Interface、Description、Status、Mode、Port-Channel、VLAN、Duplex、Speed、Type、IP/Mask 等欄位。
- 交叉比對 CDP、ARP、MAC Table，補充對端 Hostname、Interface、IP、MAC 及判讀證據。
- 依設備、狀態及文字搜尋；匯出 XLSX，包含盤點總覽、各設備分頁、Evidence 與判讀規則，Status 使用條件式格式。
- 支援 UTF-8、UTF-16 BOM 與 Big5 fallback；單一來源上限 30 MB。

#### Verification｜驗證
- 基礎解析及 XLSX 匯出測試；以瀏覽器操作驗證匯入及下載。

#### Known limitations｜已知限制
- CLI 資料為快照，若缺少相關 show 指令，動態狀態與對端資訊可能不足。重複 Hostname 只採第一份快照。
- 目前僅支援 IPv4 位址比對；尚無 LLDP 解析。Description 推測不能視為鄰接驗證。

#### Privacy｜資料保護
- 全部組態在瀏覽器本機處理，不依賴後端、API 金鑰或第三方 CDN；不公開真實客戶資料。

[v1.1.0]: https://github.com/lexusux9060/network-engineering-toolkit/releases/tag/v1.1.0
[v1.0.0]: https://github.com/lexusux9060/network-engineering-toolkit/releases/tag/v1.0.0
