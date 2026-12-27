/* Native OOXML workbook with uncompressed ZIP. No network dependencies. */
'use strict';
const InventoryXlsx = (() => {
  const enc = new TextEncoder();
  const xml = v => String(v ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').slice(0,32767).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const col = n => {let s='';for(;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
  const crcTable = Uint32Array.from({length:256},(_,n)=>{for(let j=0;j<8;j++)n=(n&1)?(0xedb88320^(n>>>1)):(n>>>1);return n>>>0});
  const crc32 = a => {let c=0xffffffff;for(const b of a)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0};
  function zip(files){
    const chunks=[],dir=[];let offset=0,dirSize=0;
    for(const [name,source] of Object.entries(files)){
      const n=enc.encode(name),b=enc.encode(source),crc=crc32(b);
      const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);h.set(n,30);
      const d=new Uint8Array(46+n.length),w=new DataView(d.buffer);
      w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);d.set(n,46);
      chunks.push(h,b);dir.push(d);offset+=h.length+b.length;dirSize+=d.length;
    }
    const end=new Uint8Array(22),e=new DataView(end.buffer);
    e.setUint32(0,0x06054b50,true);e.setUint16(8,dir.length,true);e.setUint16(10,dir.length,true);e.setUint32(12,dirSize,true);e.setUint32(16,offset,true);
    const result=new Uint8Array(offset+dirSize+22);let p=0;for(const a of [...chunks,...dir,end]){result.set(a,p);p+=a.length}return result;
  }
  const relationships = items => decl+'<Relationships xmlns="'+pkg+'">'+items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
  function workbook(data){
    const sheets=[],names=new Set();
    function add(name,headers,rows,widths,main=false){
      let base=name.replace(/[\[\]:*?\/\\]/g,'_').replace(/^'+|'+$/g,'').slice(0,31)||'Device',safe=base,n=2;
      while(names.has(safe.toLowerCase())){let suffix='_'+n++;safe=base.slice(0,31-suffix.length)+suffix}
      names.add(safe.toLowerCase());sheets.push({name:safe,headers,rows,widths,main});
    }
    const sumHeaders=['Device','Platform / Version','Interfaces','Up / Connected','Not up / Unknown','With IP/Mask','With peer name','CDP entries','ARP entries','MAC entries','Source file','Warnings'];
    const sumRows=data.devices.map(d=>[d.host,d.platform,d.summary.total,d.summary.up,d.summary.total-d.summary.up,d.summary.ip,d.summary.neighbor,d.summary.cdp,d.summary.arp,d.summary.mac,d.file,d.warnings.join('；')]);
    const totals=sumHeaders.map((_,i)=>i===0?'Total':i>=2&&i<=9?sumRows.reduce((n,r)=>n+r[i],0):'');sumRows.push(totals);
    add('盤點總覽',sumHeaders,sumRows,[32,42,14,19,22,18,18,15,15,15,44,70]);
    for(const d of data.devices)add(d.host,data.headers,d.rows,[17,58,23,25,15,19,38,13,15,24,23,31,20,25,25,46,86,70],true);
    for(const [key,head] of Object.entries((typeof Inventory!=='undefined'?Inventory:require('./parser.js')).evidenceHeaders))add(key.toUpperCase()+' evidence',head,data[key],head.map((_,i)=>i===head.length-1?56:25));
    add('判讀規則',['欄位','說明'],[
      ['Status','實際狀態以 show interface status / show interface 為主。空白表示未知；up 或 connected 綠色，其他非空白狀態橘色（條件式格式）。'],
      ['Mode / Vlan','Access VLAN、Trunk allowed VLAN、SVI VLAN、802.1Q tag；SPAN 不作 Access VLAN 判斷。'],
      ['Port-Channel','從 channel summary 或 running-config 判斷成員群組及協定。'],
      ['IP/Mask','running-config 或 show interface 的 IP/CIDR；IP brief 無遮罩時原樣保留。'],
      ['Connect to / Dest Interface','CDP 優先；已匯入對端與子介面時交叉比對。Description only 是推測，不代表實體鄰接。'],
      ['Dest IP / Dest MAC','CDP advertised IP 可能是管理位址；ARP / MAC table 為學習紀錄，多筆逐行配對；Trunk 不填任意學習 MAC。'],
      ['Peer SVI + ARP','同 VLAN、同 IP 子網且 ARP 實際有對端紀錄才填入，代表邏輯鄰接，非實體直連。'],
      ['Source Lines','匯入原始文字的 1-based 行號；對端與 MAC/ARP 證據分頁可追查。'],
      ['資料限制','空白表示未知或不適用；僅 running-config 無法證明連線即時狀態。重複 Hostname 不合併，避免混用不同時間的快照。'],
      ['解析警示',data.warnings.join('；')||'無']
    ],[32,115]);
    const files={};
    const style=decl+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="10"/><name val="Calibri"/><color rgb="FF172C3D"/></font><font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF203B54"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="2"><dxf><font><color rgb="FF205B3B"/></font><fill><patternFill patternType="solid"><bgColor rgb="FFDDF2E6"/></patternFill></fill></dxf><dxf><font><color rgb="FF8E4C16"/></font><fill><patternFill patternType="solid"><bgColor rgb="FFFCE9D6"/></patternFill></fill></dxf></dxfs><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>';
    files['xl/styles.xml']=style;
    const overrides=[],workRels=[],sheetTags=[];
    sheets.forEach((s,i)=>{
      const id=i+1,ref='A1:'+col(s.headers.length)+(s.rows.length+1),hasTable=s.rows.length>0;
      const rows=[s.headers,...s.rows].map((r,j)=>{
        const n=j+1;const lines=Math.max(1,...r.map((x,k)=>String(x??'').split('\n').reduce((m,l)=>m+Math.max(1,Math.ceil([...l].reduce((m2,c)=>m2+(c.charCodeAt(0)>255?1.8:1),0)/(s.widths[k]||25))),0)));
        const h=j===0?32:Math.min(409,Math.max(21,14*lines+6));
        const cells=r.map((x,k)=>{const addr=col(k+1)+n;return typeof x==='number'?'<c r="'+addr+'" s="0"><v>'+x+'</v></c>':'<c r="'+addr+'" s="'+(j===0?1:0)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(x)+'</t></is></c>'}).join('');
        return '<row r="'+n+'" ht="'+h+'" customHeight="1">'+cells+'</row>';
      }).join('');
      const cf=s.main&&s.rows.length?'<conditionalFormatting sqref="C2:C'+(s.rows.length+1)+'"><cfRule type="expression" dxfId="0" priority="1"><formula>OR($C2="up",$C2="connected")</formula></cfRule><cfRule type="expression" dxfId="1" priority="2"><formula>AND($C2&lt;&gt;"",$C2&lt;&gt;"up",$C2&lt;&gt;"connected")</formula></cfRule></conditionalFormatting>':'';
      files['xl/worksheets/sheet'+id+'.xml']=decl+'<worksheet xmlns="'+ns+'" xmlns:r="'+rel+'"><dimension ref="'+ref+'"/><sheetViews><sheetView showGridLines="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="21"/><cols>'+s.widths.map((w,k)=>'<col min="'+(k+1)+'" max="'+(k+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows+'</sheetData>'+cf+(hasTable?'<tableParts count="1"><tablePart r:id="rId1"/></tableParts>':'')+'</worksheet>';
      if(hasTable){
        files['xl/tables/table'+id+'.xml']=decl+'<table xmlns="'+ns+'" id="'+id+'" name="InventoryTable'+id+'" displayName="InventoryTable'+id+'" ref="'+ref+'" totalsRowShown="0"><autoFilter ref="'+ref+'"/><tableColumns count="'+s.headers.length+'">'+s.headers.map((h,k)=>'<tableColumn id="'+(k+1)+'" name="'+xml(h)+'"/>').join('')+'</tableColumns><tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>';
        files['xl/worksheets/_rels/sheet'+id+'.xml.rels']=relationships([['rId1','table','../tables/table'+id+'.xml']]);
        overrides.push(['/xl/tables/table'+id+'.xml','table']);
      }
      overrides.push(['/xl/worksheets/sheet'+id+'.xml','worksheet']);workRels.push(['rId'+id,'worksheet','worksheets/sheet'+id+'.xml']);sheetTags.push('<sheet name="'+xml(s.name)+'" sheetId="'+id+'" r:id="rId'+id+'"/>');
    });
    files['xl/workbook.xml']=decl+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><bookViews><workbookView/></bookViews><sheets>'+sheetTags.join('')+'</sheets></workbook>';
    files['xl/_rels/workbook.xml.rels']=relationships([...workRels,['rIdStyles','styles','styles.xml']]);
    files['_rels/.rels']=relationships([['rId1','officeDocument','xl/workbook.xml']]);
    files['[Content_Types].xml']=decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+overrides.map(([p,t])=>'<Override PartName="'+p+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+t+'+xml"/>').join('')+'</Types>';
    return zip(files);
  }
  return {workbook};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=InventoryXlsx;
