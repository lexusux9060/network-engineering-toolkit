/* ZIP32 stored writer + checked stored/deflate reader; no remote dependencies. */
'use strict';
const ConfigZip = (() => {
  const LIMIT=200*1024*1024, MAX_ENTRIES=5000;
  const enc=new TextEncoder(), dec=new TextDecoder();
  const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
  function crc32(a){let c=0xffffffff;for(let i=0;i<a.length;i++)c=table[(c^a[i])&255]^(c>>>8);return (c^0xffffffff)>>>0}
  function view(a){return new DataView(a.buffer,a.byteOffset,a.byteLength)}
  function u16(v,p){return v.getUint16(p,true)}
  function u32(v,p){return v.getUint32(p,true)}
  async function* readZip(blob, maxBytes=LIMIT) {
    if(blob.size>LIMIT) throw new Error('ZIP 檔超過 200 MB');
    const bytes=new Uint8Array(await blob.arrayBuffer()), v=view(bytes);
    let end=-1;
    for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--) {
      if(u32(v,p)===0x06054b50 && p+22+u16(v,p+20)===bytes.length){end=p;break}
    }
    if(end<0) throw new Error('ZIP 格式不正確或已損毀');
    const count=u16(v,end+10), dirSize=u32(v,end+12), start=u32(v,end+16);
    if(u16(v,end+4)||u16(v,end+6)||u16(v,end+8)!==count||count>MAX_ENTRIES||start+dirSize>end)
      throw new Error('不支援分卷、ZIP64 或超過 5,000 個項目的 ZIP');
    let p=start,total=0;
    for(let i=0;i<count;i++){
      if(p+46>start+dirSize||u32(v,p)!==0x02014b50) throw new Error('ZIP 中央目錄損毀');
      const flags=u16(v,p+8), method=u16(v,p+10), crc=u32(v,p+16), packed=u32(v,p+20), size=u32(v,p+24);
      const nl=u16(v,p+28),xl=u16(v,p+30),cl=u16(v,p+32),off=u32(v,p+42);
      if(p+46+nl+xl+cl>start+dirSize) throw new Error('ZIP 檔名紀錄損毀');
      const name=dec.decode(bytes.subarray(p+46,p+46+nl)); p+=46+nl+xl+cl;
      if(!/\.(?:txt|log|cfg|conf|out)$/i.test(name)||/(?:^|[\\/])__MACOSX(?:[\\/]|$)/.test(name)) continue;
      if(flags&1 || ![0,8].includes(method)) throw new Error('不支援加密或此壓縮方式：'+name);
      if(size>maxBytes-total) throw new Error('解壓縮後文字檔合計超過 200 MB');
      if(off+30>start||u32(v,off)!==0x04034b50) throw new Error('ZIP 本機檔頭損毀');
      const from=off+30+u16(v,off+26)+u16(v,off+28);
      if(from+packed>start) throw new Error('ZIP 內容超出範圍');
      const compressed=bytes.subarray(from,from+packed);
      let data;
      if(method===0) data=compressed;
      else {
        if(typeof DecompressionStream==='undefined') throw new Error('瀏覽器不支援 ZIP 解壓縮，請先解壓後匯入');
        const reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const parts=[];let actual=0;
        try {
          while(true){const {value,done}=await reader.read();if(done)break;actual+=value.length;if(actual>size||actual>maxBytes-total) throw new Error('ZIP 解壓縮大小異常');parts.push(value)}
        } finally {await reader.cancel().catch(()=>{});reader.releaseLock()}
        data=new Uint8Array(actual);let at=0;for(const part of parts){data.set(part,at);at+=part.length}
      }
      if(data.length!==size||crc32(data)!==crc) throw new Error('ZIP 檔案校驗失敗：'+name);
      total+=size;yield {name,data};
    }
  }
  async function writeZip(entries) {
    if(entries.length>MAX_ENTRIES+2) throw new Error('ZIP 輸出檔案過多');
    const chunks=[],dir=[];let offset=0,dirSize=0;
    for(const {name,blob} of entries){
      const n=enc.encode(name),b=new Uint8Array(await blob.arrayBuffer()),crc=crc32(b);
      if(n.length>65535||offset+b.length>0xffffffff-65536) throw new Error('ZIP32 大小超出限制');
      const h=new Uint8Array(30+n.length),v=view(h);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);h.set(n,30);
      const d=new Uint8Array(46+n.length),w=view(d);
      w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);d.set(n,46);
      chunks.push(h,blob);dir.push(d);offset+=h.length+b.length;dirSize+=d.length;
    }
    const end=new Uint8Array(22),e=view(end);
    e.setUint32(0,0x06054b50,true);e.setUint16(8,dir.length,true);e.setUint16(10,dir.length,true);e.setUint32(12,dirSize,true);e.setUint32(16,offset,true);
    return new Blob([...chunks,...dir,end],{type:'application/zip'});
  }
  return {readZip,writeZip,crc32,LIMIT,MAX_ENTRIES};
})();
if(typeof module!=='undefined') module.exports=ConfigZip;
