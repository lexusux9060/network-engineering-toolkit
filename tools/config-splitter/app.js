'use strict';
const $=id=>document.getElementById(id), fmt=n=>n.toLocaleString('zh-TW');
const size=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B';
let files=[],result=null,worker=null,busy=false,page=1,previewRow=null,previewToken=0;
const pageSize=50, limit=200*1024*1024;
function setBusy(next){
  busy=next;
  for(const id of ['demo','pick','pick-dir','files','directory','clean','compact','keep']) $(id).disabled=busy;
  document.querySelectorAll('input[name="group"]').forEach(el=>el.disabled=busy);
  $('clear').disabled=busy||(!files.length&&!result);
  $('run').disabled=busy||!files.length;$('stop').disabled=!busy;
  $('export').disabled=busy||!result?.rows.length;$('summary').disabled=busy||!result;
  $('progress').hidden=!busy;
}
function message(text){$('alert').textContent=text||''}
function kill(){if(worker){worker.terminate();worker=null}}
function dropResult(){
  result=null;page=1;previewToken++;previewRow=null;$('preview-panel').hidden=true;
  $('diagnostics').hidden=true;$('search').value='';
  for(const id of ['m-sources','m-hosts','m-lines','m-unassigned']) $(id).textContent='0';
  $('m-ratio').textContent='0%';$('result-sub').textContent='分割完成後可預覽各設備檔案及下載。';
  renderTable();setBusy(busy);
}
function make(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el}
function renderFiles(){
  $('file-list').replaceChildren();
  for(const [i,f] of files.entries()){
    const li=make('li',undefined,'file-item'),name=make('span',(f.webkitRelativePath||f.name)+' · '+size(f.size));
    const remove=make('button','×');remove.type='button';remove.setAttribute('aria-label','移除 '+f.name);remove.disabled=busy;
    remove.onclick=()=>{if(busy)return;files.splice(i,1);invalidate();renderFiles()};li.append(name,remove);$('file-list').append(li);
  }
  setBusy(busy);
}
function invalidate(){kill();dropResult();message('');$('run-state').textContent=files.length?fmt(files.length)+' 個檔案已就緒，按「分析並分割」開始。':'尚未匯入檔案'}
function add(items,folder=false){
  if(busy)return;
  const rejected=[],next=[...files];
  for(const f of items){
    if(folder&&!/\.(txt|log|cfg|conf|out|zip)$/i.test(f.name)){continue}
    if(f.size>limit){rejected.push(f.name+'：超過 200 MB');continue}
    if(next.some(x=>x.name===f.name&&x.size===f.size&&x.lastModified===f.lastModified&&x.webkitRelativePath===f.webkitRelativePath))continue;
    next.push(f);
  }
  if(next.length>5000||next.reduce((n,f)=>n+f.size,0)>limit){message('匯入檔案合計不可超過 200 MB 或 5,000 個；請分批處理。');return}
  files=next;invalidate();renderFiles();
  if(rejected.length)message(rejected.join('；'));
  if(!files.length&&folder)message('資料夾內沒有支援的文字檔或 ZIP。');
}
function download(blob,name){
  const url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function renderTable(){
  const q=$('search').value.trim().toLowerCase();
  const filtered=(result?.rows||[]).filter(r=>[r.host,r.name,...r.sources].some(s=>s.toLowerCase().includes(q)));
  const max=Math.max(1,Math.ceil(filtered.length/pageSize));page=Math.min(max,page);
  $('filter-count').textContent=result?fmt(filtered.length)+' / '+fmt(result.rows.length)+' 個檔案':'';
  $('rows').replaceChildren();
  for(const row of filtered.slice((page-1)*pageSize,page*pageSize)){
    const tr=make('tr');
    for(const val of [row.host,row.name,fmt(row.lines),fmt(row.prompts),size(row.size),row.sources.join('\n')])tr.append(make('td',val));
    const ops=make('td',undefined,'actions'),p=make('button','預覽','secondary'),d=make('button','下載','secondary');
    p.onclick=()=>showPreview(row);d.onclick=()=>download(row.blob,row.name);ops.append(p,d);tr.append(ops);$('rows').append(tr);
  }
  $('table-wrap').hidden=!filtered.length;$('empty').hidden=!!filtered.length;$('pager').hidden=!filtered.length;
  $('empty-sub').textContent=result?'沒有符合條件的結果。':'選擇檔案並開始分析。';
  $('page-info').textContent='顯示 '+fmt(Math.min(filtered.length,(page-1)*pageSize+1))+'–'+fmt(Math.min(filtered.length,page*pageSize))+' / '+fmt(filtered.length);
  $('page').textContent=page+' / '+max;$('prev').disabled=page<=1;$('next').disabled=page>=max;
}
async function showPreview(row){
  const token=++previewToken;previewRow=row;$('preview-panel').hidden=false;$('preview-meta').textContent=row.name+' · '+fmt(row.lines)+' 行 · '+size(row.size);
  $('preview').textContent='讀取中…';
  const text=await row.blob.slice(0,65536).text();
  if(token!==previewToken)return;
  $('preview').textContent=text+(row.size>65536?'\n\n… 僅顯示前 64 KB，下載可取得完整內容。':'');
  $('preview-panel').scrollIntoView({block:'nearest',behavior:'auto'});$('preview').focus({preventScroll:true});
}
function showResult(data,warnings){
  result=data;page=1;
  for(const [id,v] of Object.entries({'m-sources':data.sourceCount,'m-hosts':data.hosts,'m-lines':data.totalLines,'m-unassigned':data.unassignedLines}))$(id).textContent=fmt(v);
  const ratio=data.totalLines?data.unassignedLines/data.totalLines*100:0;
  $('m-ratio').textContent=ratio.toFixed(3)+'% 未分配';
  $('diagnostics').hidden=false;
  $('hit-summary').textContent='Cisco '+fmt(data.hits.cisco)+' · Check Point '+fmt(data.hits.cp)+' · 括號 '+fmt(data.hits.paren)+' · 無空格 '+fmt(data.hits.compact);
  const health=$('health');health.className='health'+(!data.hosts||ratio>10?' bad':ratio>1?' warn':'');
  health.textContent=!data.hosts?'未辨識設備':ratio>10?'需檢查來源':ratio>1?'注意未分配':'未分配比例低';
  $('source-rows').replaceChildren();
  for(const s of data.sourceStats){const tr=make('tr');for(const v of [s.name,fmt(s.hosts),fmt(s.prompts),fmt(s.lines),fmt(s.unassigned)])tr.append(make('td',v));$('source-rows').append(tr)}
  $('samples-detail').hidden=!data.samples.length;$('samples').textContent=data.samples.map(s=>s.source+':'+s.line+'\n'+s.text).join('\n\n');
  $('result-sub').textContent=fmt(data.rows.length)+' 個輸出文字檔 · '+data.date+'_configs/ · summary.csv';
  $('run-state').textContent='分析完成，已整理 '+fmt(data.hosts)+' 台設備。';
  if(!data.hosts)warnings.unshift('未辨識到有效設備 Prompt；請檢查原始 NCM 匯出格式。');
  if(ratio>10&&data.hosts)warnings.unshift('未分配內容比例偏高，請預覽樣本確認分割結果。');
  message(warnings.join('；'));renderTable();setBusy(false);renderFiles();
}
function run(){
  if(busy||!files.length)return;
  kill();dropResult();message('');setBusy(true);renderFiles();$('run-state').textContent='正在讀取並分析檔案…';
  try {
    worker=new Worker('worker.js');
    worker.onmessage=({data})=>{
      if(data.type==='progress')$('run-state').textContent='處理中：'+data.source+' · '+fmt(data.totalLines)+' 行';
      else if(data.type==='result')showResult(data.result,data.warnings);
      else if(data.type==='zip'){download(data.blob,data.name);setBusy(false);renderFiles();$('run-state').textContent='ZIP 已產生。'}
      else if(data.type==='error'){message(data.message);setBusy(false);renderFiles();$('run-state').textContent='作業未完成，請檢查訊息。'}
    };
    worker.onerror=()=>{message('背景處理無法啟動或發生錯誤，請使用最新版 Chrome / Edge / Firefox / Safari。');kill();dropResult();setBusy(false);renderFiles();$('run-state').textContent='作業未完成。'};
    worker.postMessage({type:'split',files,options:{clean:$('clean').checked,allowCompact:$('compact').checked,unassigned:$('keep').checked?'file':'drop',grouping:document.querySelector('input[name="group"]:checked').value}});
  }catch(e){message(e.message);kill();setBusy(false);renderFiles()}
}
$('pick').onclick=()=>$('files').click();$('pick-dir').onclick=()=>$('directory').click();
$('files').onchange=e=>{add(e.target.files);e.target.value=''};$('directory').onchange=e=>{add(e.target.files,true);e.target.value=''};
$('dropzone').ondragover=e=>{e.preventDefault();if(!busy)$('dropzone').classList.add('dragging')};
$('dropzone').ondragleave=()=>$('dropzone').classList.remove('dragging');
$('dropzone').ondrop=e=>{e.preventDefault();$('dropzone').classList.remove('dragging');add(e.dataTransfer.files)};
$('clear').onclick=()=>{files=[];invalidate();renderFiles()};
$('run').onclick=run;$('stop').onclick=()=>{kill();dropResult();setBusy(false);renderFiles();$('run-state').textContent='已停止，可重新分析。'};
for(const el of document.querySelectorAll('fieldset input'))el.onchange=()=>{if(result)invalidate()};
$('export').onclick=()=>{if(!result||busy||!worker)return;setBusy(true);renderFiles();$('run-state').textContent='正在封裝 ZIP…';worker.postMessage({type:'zip'})};
$('summary').onclick=()=>{if(result)download(result.summary,'summary.csv')};
$('search').oninput=()=>{page=1;renderTable()};$('prev').onclick=()=>{page--;renderTable()};$('next').onclick=()=>{page++;renderTable()};
$('preview-close').onclick=()=>{previewToken++;previewRow=null;$('preview-panel').hidden=true};$('preview-download').onclick=()=>{if(previewRow)download(previewRow.blob,previewRow.name)};
$('demo').onclick=()=>{
  files=[];add([new File(['NCM export example\nLAB-SW01# show running-config\nhostname LAB-SW01\ninterface GigabitEthernet1/0/1\n description Demo uplink\nLAB-SW01# show interfaces status\nGi1/0/1 connected 10 a-full a-1000 10/100/1000BaseTX\nLAB-SW02#show running-config\nhostname LAB-SW02\ninterface Ethernet1/1\n description Demo link\n[Expert@LAB-FW01:0]# show configuration\nset hostname LAB-FW01\nLAB-SW01# show ip interface brief\nInterface IP-Address OK? Method Status Protocol\n'], 'demo-ncm.txt',{type:'text/plain'})]);run();
};
renderFiles();renderTable();
