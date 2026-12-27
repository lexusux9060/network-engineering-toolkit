'use strict';
importScripts('splitter.js','zip.js');
let result=null;
async function* readSources(files,warnings) {
  let total=0,count=0;
  function decode(data,name) {
    total+=data.byteLength;
    if(total>ConfigZip.LIMIT) throw new Error('文字來源合計超過 200 MB');
    if(++count>ConfigZip.MAX_ENTRIES) throw new Error('文字來源超過 5,000 個');
    let text;
    try {text=new TextDecoder('utf-8',{fatal:true}).decode(data)}
    catch {text=new TextDecoder().decode(data);warnings.push(name+'：含非 UTF-8 字元，已以替代字元保留位置。')}
    return {name,text};
  }
  for(const file of files){
    if(/\.zip$/i.test(file.name)){
      let found=false;
      for await(const entry of ConfigZip.readZip(file,ConfigZip.LIMIT-total)){
        found=true;yield decode(entry.data,file.name+' / '+entry.name);
      }
      if(!found) warnings.push(file.name+'：ZIP 內沒有支援的文字檔案。');
    } else yield decode(new Uint8Array(await file.arrayBuffer()),file.webkitRelativePath||file.name);
  }
}
self.onmessage=async ({data})=>{
  try {
    if(data.type==='split'){
      result=null;const warnings=[];
      result=await ConfigSplitter.splitSources(readSources(data.files,warnings),data.options,p=>postMessage({type:'progress',...p}));
      postMessage({type:'result',result,warnings});
    } else if(data.type==='zip'&&result){
      const folder=result.date+'_configs/';
      const entries=result.rows.map(r=>({name:folder+r.name,blob:r.blob}));
      entries.push({name:folder+'summary.csv',blob:result.summary});
      postMessage({type:'zip',blob:await ConfigZip.writeZip(entries),name:result.date+'_configs.zip'});
    }
  }catch(error){postMessage({type:'error',message:error.message||String(error)});}
};
