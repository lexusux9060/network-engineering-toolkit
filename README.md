# Network Engineering Toolkit

網路工程工具箱。以 GitHub Pages 提供靜態網站，各工具獨立維護，完全於瀏覽器處理資料。

[開啟線上工具箱](https://lexusux9060.github.io/network-engineering-toolkit/) · [GitHub Releases](https://github.com/lexusux9060/network-engineering-toolkit/releases) · [版本更新紀錄](CHANGELOG.md)

## 目前工具

- [Interface Inventory](tools/interface-inventory/)：Cisco IOS、IOS XE、NX-OS CLI 介面與連線盤點。匯入多台設備紀錄、交叉比對 CDP / ARP / MAC、產生 XLSX，包含 Status 條件式格式及 Evidence 分頁。

- [NCM Config Splitter](tools/config-splitter/)：Cisco / Check Point 多設備 CLI 組態紀錄分割，支援文字檔、資料夾、ZIP，並下載每台組態與 CSV 摘要。

支援範圍、限制與測試方式：[Interface Inventory README](tools/interface-inventory/README.md) · [Config Splitter README](tools/config-splitter/README.md)。

## 架構

- index.html、style.css：工具首頁與共用入口樣式。
- tools/interface-inventory/：第一個獨立工具；內含 HTML、CSS、解析器、Excel 輸出與基礎測試。
- tools/config-splitter/：第二個工具；Prompt 解析器、ZIP 讀寫、Web Worker、HTML 與測試。
- 未來新增工具時，建立 tools/工具名稱/ 並在首頁加入已完成的工具入口，避免影響現有模組。

## 開發與部署

無需 npm 套件或後端。在 repository 根目錄執行 python3 -m http.server 8000 進行本機驗證。

測試：

```sh
node tools/interface-inventory/test.cjs
node tools/config-splitter/test.cjs
```

GitHub Pages：Settings → Pages → Deploy from a branch → main / (root)。

## 版本與發行規範

工具箱採 Semantic Versioning，各工具使用獨立版本號。每次完成更新需同步維護 [CHANGELOG.md](CHANGELOG.md)，完成測試後對應至正式 Git tag，並發布 [GitHub Release](https://github.com/lexusux9060/network-engineering-toolkit/releases)。詳細維護流程見 [AGENTS.md](AGENTS.md)。

只提交通用工具原始碼及虛構示範資料。禁止將實際客戶組態、設備清單、Excel 產出或登入資訊提交到公開 Repository。
