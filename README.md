# Network Engineering Toolkit

網路工程工具箱。以 GitHub Pages 提供靜態網站，各工具獨立維護，完全於瀏覽器處理資料。

## 目前工具

- [Interface Inventory](tools/interface-inventory/)：Cisco IOS、IOS XE、NX-OS CLI 介面與連線盤點。匯入多台設備紀錄、交叉比對 CDP / ARP / MAC、產生 XLSX，包含 Status 條件式格式及 Evidence 分頁。

詳細指令、支援範圍、限制與測試方式見 [Interface Inventory README](tools/interface-inventory/README.md)。

## 架構

- index.html、style.css：工具首頁與共用入口樣式。
- tools/interface-inventory/：第一個獨立工具；內含 HTML、CSS、解析器、Excel 輸出與基礎測試。
- 未來新增工具時，建立 tools/工具名稱/ 並在首頁加入已完成的工具入口，避免影響現有模組。

## 開發與部署

無需 npm 套件或後端。在 repository 根目錄執行 python3 -m http.server 8000 進行本機驗證。

測試：node tools/interface-inventory/test.cjs

GitHub Pages：Settings → Pages → Deploy from a branch → main / (root)。

只提交通用工具原始碼及虛構示範資料。禁止將實際客戶組態、設備清單、Excel 產出或登入資訊提交到公開 Repository。
