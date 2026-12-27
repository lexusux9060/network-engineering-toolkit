# Cisco Interface Inventory

以繁體中文呈現的 Cisco IOS / IOS XE / NX-OS CLI 介面與連線盤點工具。純瀏覽器端運作，不需要後端、帳號、API 金鑰或 CDN。

## 使用方式

1. 於 GitHub Pages 開啟網頁，選擇或拖曳一個以上的 CLI 文字紀錄。
2. 檢視設備、介面、CDP、ARP、MAC 資訊，可依設備、狀態及文字搜尋篩選。
3. 點選「下載 Excel」，下載所有設備的 XLSX。每台設備有獨立分頁、篩選表格、凍結標題列，Status 欄使用條件式格式；另有盤點總覽、CDP / ARP / MAC evidence 及判讀規則。

建議蒐集指令列於頁面中的「建議蒐集指令與解析方式」。保留 CLI prompt 與 show 指令；只提供 running-config 時，實際狀態及對端的動態資訊可能缺少。重複 Hostname 只取第一份檔案，不混合不同快照。每份檔案上限 30 MB。支援 UTF-8、具 BOM 的 UTF-16 及 Big5 fallback。

## 判讀方式及限制

- Interface、Description、Status、Mode、Port-Channel、Port-Channel Protocol、Vlan、Duplex、Speed、Type、IP/Mask、Connect to(Hostname)、Dest Interface、Dest IP、Dest MAC、Dest Evidence、Notes、Source Lines。
- CDP 優先；比對已匯入對端的介面、Port-channel 及子介面。Description only 是推測，並非 CDP 驗證。
- Access port 的 MAC 與同 VLAN 的本機 ARP 比對，未確認 IP 時不猜測。Trunk 不將任意轉發 MAC 當成對端。
- SVI 的跨設備比對僅於相同 VLAN、同子網、且有 ARP 證據時填寫，屬邏輯鄰接。
- 設備型號及 CLI 輸出格式可能因版本而異；非即時資料，須核對 Notes 及 Source Lines。尚未蒐集 LLDP 的解析支援。僅支援 IPv4 位址比對。
- XLSX 以 inline string 輸出文字，避免把描述當成公式。

## 本機開發

不需安裝 npm 套件。可執行 python3 -m http.server 8000 後開啟 http://localhost:8000，或由一般瀏覽器開啟 index.html（不同瀏覽器對 file URL 的安全政策可能有差異）。

執行 node test.cjs 即可進行基礎單元測試。

## GitHub Pages 部署

將本目錄中的文件提交至獨立的 GitHub repository，於 Settings → Pages → Build and deployment 選擇 Deploy from a branch，選 main / (root)，Save。GitHub Pages 完成部署後即可開啟網站。

本專案不附真實設備組態、IP 盤點 Excel 或任何客戶資料。示範內容皆為虛構。
