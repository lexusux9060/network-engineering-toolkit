'use strict';
const $ = id=>document.getElementById(id);
let result=null,files=[],tab='interfaces',page=1,epoch=0;
const pageSize=100;
const example=`LAB-SW01#show version
Cisco IOS XE Software, Version 17.12.01
cisco C9500-24Y4C processor
LAB-SW01#show running-config
hostname LAB-SW01
interface TenGigabitEthernet1/0/1
 description Connect To LAB-R01 Gi0/0/0
 no switchport
 ip address 192.0.2.1 255.255.255.252
!
interface TenGigabitEthernet1/0/2
 description Example workstation
 switchport mode access
 switchport access vlan 20
!
interface TenGigabitEthernet1/0/3
 description Spare
 shutdown
!
interface Vlan20
 ip address 198.51.100.1 255.255.255.0
!
LAB-SW01#show interfaces
TenGigabitEthernet1/0/1 is up, line protocol is up
  Hardware is Ten Gigabit Ethernet, address is 0200.0000.0001
  Description: Connect To LAB-R01 Gi0/0/0
  Internet address is 192.0.2.1/30
  Full-duplex, 10Gb/s, media type is SFP-10G-LR
TenGigabitEthernet1/0/2 is up, line protocol is up
  Hardware is Ten Gigabit Ethernet, address is 0200.0000.0002
  Full-duplex, 1000Mb/s, media type is 1000BaseSX
TenGigabitEthernet1/0/3 is administratively down, line protocol is down
  Hardware is Ten Gigabit Ethernet, address is 0200.0000.0003
Vlan20 is up, line protocol is up
  Internet address is 198.51.100.1/24
LAB-SW01#show interfaces status
Port      Name              Status       Vlan       Duplex Speed Type
Te1/0/1   Router            connected    routed     full   10G   SFP-10G-LR
Te1/0/2   Client            connected    20         full   1000  1000BaseSX
Te1/0/3   Spare             disabled     1          auto   auto  10/100/1000BaseTX
LAB-SW01#show cdp neighbors detail
Device ID: LAB-R01
IP address: 192.0.2.2
Interface: TenGigabitEthernet1/0/1, Port ID (outgoing port): GigabitEthernet0/0/0
LAB-SW01#show ip arp
Internet  192.0.2.2  0   0200.0000.0010  ARPA  TenGigabitEthernet1/0/1
Internet  198.51.100.25  1  0200.0000.0025  ARPA  Vlan20
LAB-SW01#show mac address-table
  20   0200.0000.0025   DYNAMIC   Te1/0/2
LAB-SW01#
`;
function setText(id,value){$(id).textContent=value}
function warnings(extra=[]){
  const items=[...extra,...(result?.warnings||[]),...(result?.devices||[]).flatMap(d=>d.warnings.map(w=>d.host+'：'+w))];
  const node=$('alert');node.replaceChildren();
  if(!items.length)return;
  const title=document.createElement('strong');title.textContent='解析提示';node.append(title);
  const list=document.createElement('ul');for(const w of items){const li=document.createElement('li');li.textContent=w;list.append(li)}node.append(list);
}
function update(){
  const ds=result?.devices||[],total=ds.reduce((n,d)=>n+d.summary.total,0),up=ds.reduce((n,d)=>n+d.summary.up,0);
  for(const [id,v] of Object.entries({'m-devices':ds.length,'m-total':total,'m-up':up,'m-down':total-up,'count-interfaces':total,'count-cdp':result?.cdp.length||0,'count-arp':result?.arp.length||0,'count-mac':result?.mac.length||0}))setText(id,v.toLocaleString('zh-TW'));
  $('file-list').replaceChildren(...files.map(f=>{const el=document.createElement('span');el.className='file-item';el.textContent=f.name;return el}));
  $('device').replaceChildren(new Option('所有設備',''),...ds.map(d=>new Option(d.host,d.host)));
  $('export').disabled=!ds.length;$('clear').disabled=!files.length;
  setText('result-sub',ds.length?'共 '+ds.length+' 台設備 · 選擇設備、狀態或搜尋欄位以篩選。':'匯入檔案後可檢視所有介面與證據資料。');
  page=1;render();
}
function render(){
  const ds=result?.devices||[],host=$('device').value,status=$('status').value,q=$('search').value.trim().toLowerCase();
  const headers=tab==='interfaces'?['Device',...Inventory.headers]:Inventory.evidenceHeaders[tab];
  let rows=tab==='interfaces'?ds.flatMap(d=>d.rows.map(r=>[d.host,...r])):result?.[tab]||[];
  rows=rows.filter(r=>(!host||r[0]===host)&&(!q||r.some(v=>String(v).toLowerCase().includes(q)))&&(tab!=='interfaces'||!status||(status==='up'?Inventory.up(r[3]):status==='unknown'?!r[3]:r[3]&&!Inventory.up(r[3]))));
  const pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.max(1,Math.min(pages,page));
  $('status-control').hidden=tab!=='interfaces';$('empty').hidden=rows.length>0;$('table-wrap').hidden=!rows.length;
  const tr=document.createElement('tr');for(const h of headers){const th=document.createElement('th');th.scope='col';th.textContent=h;tr.append(th)}$('thead').replaceChildren(tr);
  $('tbody').replaceChildren(...rows.slice((page-1)*pageSize,page*pageSize).map(r=>{
    const tr=document.createElement('tr');r.forEach((v,i)=>{const td=document.createElement('td');if(tab==='interfaces'&&i===3){const s=document.createElement('span');s.className='status'+(Inventory.up(v)?' up':!v?' unknown':'');s.textContent=v||'未知';td.append(s)}else td.textContent=v??'';tr.append(td)});return tr;
  }));
  $('empty').querySelector('h3').textContent=ds.length?'沒有符合條件的資料':'尚未匯入 CLI 紀錄';
  $('empty').querySelector('p').textContent=ds.length?'請調整篩選條件，或確認來源中是否包含該指令。':'選擇檔案或載入示範資料開始盤點。';
  setText('row-count',rows.length?'顯示 '+((page-1)*pageSize+1)+'–'+Math.min(page*pageSize,rows.length)+' / '+rows.length+' 筆':'0 筆資料');
  setText('page',page+' / '+pages);$('prev').disabled=page===1;$('next').disabled=page===pages;
}
function parse(inputs,extra=[]){files=inputs;try{result=Inventory.parse(inputs)}catch(e){result=null;extra.push('解析失敗：'+e.message)}update();warnings(extra)}
async function importFiles(list){
  const generation=++epoch,errors=[],read=[];
  for(const f of list){
    if(f.size>30*1024*1024){errors.push(f.name+'：檔案超過 30 MB，請拆成較小的 CLI 紀錄。');continue}
    try{const bytes=new Uint8Array(await f.arrayBuffer());let text=new TextDecoder().decode(bytes);if(text.includes('\u0000')&&!text.startsWith('\ufeff')&&bytes[0]===255&&bytes[1]===254)text=new TextDecoder('utf-16le').decode(bytes);else if(bytes[0]===254&&bytes[1]===255)text=new TextDecoder('utf-16be').decode(bytes);else if(text.includes('\ufffd'))text=new TextDecoder('big5').decode(bytes);read.push({name:f.name,text})}catch(e){errors.push(f.name+'：'+e.message)}
  }
  if(generation!==epoch)return;$('files').value='';parse(read,errors);
}
$('files').addEventListener('change',e=>importFiles([...e.target.files]));
const drop=$('dropzone');drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('dragging')});drop.addEventListener('dragleave',()=>drop.classList.remove('dragging'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('dragging');importFiles([...e.dataTransfer.files])});
$('demo').addEventListener('click',()=>{epoch++;parse([{name:'LAB-SW01-demo.txt',text:example}])});
$('clear').addEventListener('click',()=>{epoch++;$('files').value='';$('search').value='';$('status').value='';parse([])});
for(const b of document.querySelectorAll('.tab'))b.addEventListener('click',()=>{tab=b.dataset.tab;for(const t of document.querySelectorAll('.tab')){const active=t===b;t.classList.toggle('active',active);t.setAttribute('aria-pressed',active)}page=1;render()});
for(const id of ['device','status','search'])$(id).addEventListener(id==='search'?'input':'change',()=>{page=1;render()});
$('prev').addEventListener('click',()=>{page--;render();$('table-wrap').scrollTop=0});$('next').addEventListener('click',()=>{page++;render();$('table-wrap').scrollTop=0});
$('export').addEventListener('click',()=>{
  if(!result?.devices.length)return;
  try{const data=InventoryXlsx.workbook(result),url=URL.createObjectURL(new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');const d=new Date();const date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('');a.href=url;a.download='Cisco_Interface_Inventory_'+date+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){warnings(['Excel 匯出失敗：'+e.message])}
});
update();
