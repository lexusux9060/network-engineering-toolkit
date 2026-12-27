/* Pure Cisco CLI parser. No I/O, no device-specific addresses, no network requests. */
'use strict';
const Inventory = (() => {
  const headers=['Interface','Description','Status','Mode','Port-Channel','Port-Channel Protocol','Vlan','Duplex','Speed','Type','IP/Mask','Connect to(Hostname)','Dest Interface','Dest IP','Dest MAC','Dest Evidence','Notes','Source Lines'];
  const keys=['it','desc','status','mode','po','protocol','vlan','duplex','speed','type','ip','conn','destit','destip','destmac','evidence'];
  const evidenceHeaders={
    cdp:['Local Device','Local Interface','Neighbor Hostname','Remote Interface','CDP Advertised IP','CDP Source MAC','Device ID (raw)','Source'],
    arp:['Local Device','L3 Interface','IP','MAC','Age','Entry Type','Flag','Source Command','Source'],
    mac:['Local Device','VLAN','MAC','Type','Learned Port','Flag','Source']
  };
  const uniq=a=>[...new Set(a.filter(Boolean))];
  const grab=(s,re,fallback='')=>(s.match(re)?.[1]??fallback).trim();
  const norm=s=>String(s??'').trim().replace(/\s/g,'').replace(/^(?:TwentyFiveGigE|TwentyFiveGigabitEthernet|Twe)(?=\d)/i,'Twe').replace(/^(?:FortyGigabitEthernet|Fo)(?=\d)/i,'Fo').replace(/^(?:HundredGigE|HundredGigabitEthernet|Hu)(?=\d)/i,'Hu').replace(/^(?:TenGigabitEthernet|TenGigE|Ten|Te|T)(?=\d)/i,'Te').replace(/^(?:GigabitEthernet|Gig|Gi|G)(?=\d)/i,'Gi').replace(/^(?:FastEthernet|Fa)(?=\d)/i,'Fa').replace(/^(?:Ethernet|Eth|E)(?=\d)/i,'Eth').replace(/^(?:Port-channel|Po)(?=\d)/i,'Po').replace(/^(?:Loopback|Lo)(?=\d)/i,'Lo').replace(/^vlan(?=\d)/i,'Vlan');
  const isInterface=s=>/^(?:Eth|Gi|Te|Fa|Twe|Fo|Hu|Po|Lo|Vlan|mgmt|Tu|Tunnel|BDI|Null|Serial|Se|AppGigabitEthernet|Virtual|Nve|nve)\d/i.test(s);
  const hostnorm=s=>String(s??'').trim().replace(/\([^)]*\)$/,'').split('.')[0];
  const ipOnly=s=>String(s||'').split(';')[0].split('/')[0].trim();
  function ipInt(s){const p=s.split('.').map(Number);if(p.length!==4||p.some(v=>!Number.isInteger(v)||v<0||v>255))return null;return p.reduce((a,b)=>((a<<8)|b)>>>0,0)}
  function prefix(mask){if(/^\d+$/.test(mask)){const n=+mask;return n<=32?n:null}const n=ipInt(mask);if(n===null)return null;const bin=n.toString(2).padStart(32,'0');return /^1*0*$/.test(bin)?bin.replace(/0/g,'').length:null}
  function sameSub(local,ip){const [h,p]=String(local||'').split(';')[0].split('/');if(!p)return false;const a=ipInt(h),b=ipInt(ip),n=prefix(p);if(a===null||b===null||n===null)return false;const mask=n?(0xffffffff<<(32-n))>>>0:0;return (a&mask)===(b&mask)}
  const up=s=>/^(up|connected)$/i.test(s);
  const macpat='[0-9a-f]{4}\\.[0-9a-f]{4}\\.[0-9a-f]{4}';
  function cmdNorm(s){return s.trim().toLowerCase().replace(/\s+/g,' ').replace(/^sh /,'show ').replace(/^show run(?:ning-config)?$/,'show running-config').replace(/^show (?:int|interfaces)(?= |$)/,'show interface').replace(/^show ip int br(?:ief)?$/,'show ip interface brief').replace(/\b(?:nei|neig|neigh|neighbors)\b/g,'neighbor').replace(/\b(?:det)\b/g,'detail').replace(/^show mac-address-table/,'show mac address-table').replace(/^show int status$/,'show interface status')}
  function sections(text,filename){
    const lines=text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').replace(/\x08/g,'').replace(/\x00/g,'').split(/\r?\n/);
    const prompt=/^\s*["']?([A-Za-z0-9][\w.\-:/]*)(?:\([^\r\n]*?\))?[#>]\s*(.*)$/;
    const found=new Map();let current=null;
    for(let i=0;i<lines.length;i++){
      const m=lines[i].match(prompt);
      if(m && (/^(?:sh(?:ow)?\s|ter(?:minal)?\s|end\b|exit\b|enable\b|)$/.test(m[2].trim()) || /^(?:sh(?:ow)?|ter(?:minal)?)\s/i.test(m[2]))){
        const h=hostnorm(m[1]);if(!found.has(h))found.set(h,{host:h,file:filename,sec:new Map()});
        const target=found.get(h);let command=m[2].trim(), start=i+2;
        if(!command){let j=i+1;while(j<lines.length&&!lines[j].trim())j++;if(/^\s*sh(?:ow)?\s/i.test(lines[j]||'')){command=lines[j];i=j;start=j+2}}
        current=null;
        if(command){const key=cmdNorm(command);current={line:start,lines:[]};target.sec.set(key,current)}
        continue;
      }
      if(current)current.lines.push(lines[i]);
    }
    const result=[...found.values()].filter(d=>[...d.sec.keys()].some(c=>c.startsWith('show ')));
    if(result.length)return result;
    // Standalone running-config, without prompts: status remains unknown.
    if(/^interface\s+\S+/mi.test(text)&&/^hostname\s+\S+/mi.test(text)){
      const host=grab(text,/^hostname\s+(\S+)/mi);
      return [{host,file:filename,sec:new Map([['show running-config',{line:1,lines}]])}];
    }
    // A single unlabelled show interface capture is also usable.
    if(lines.some(l=>{const m=l.match(/^(\S+) is /);return m&&isInterface(norm(m[1]))})){
      return [{host:filename.replace(/\.[^.]+$/,''),file:filename,sec:new Map([['show interface',{line:1,lines}]])}];
    }
    return [];
  }
  const empty={line:1,lines:[]};
  const section=(d,c)=>d.sec.get(c)||empty;
  function blocks(section,re){const {line,lines}=section;const hits=[];for(let i=0;i<lines.length;i++){const m=lines[i].match(re);if(m)hits.push([i,m])}return hits.map(([i,m],j)=>({m,ln:line+i,b:lines.slice(i,hits[j+1]?.[0]??lines.length).join('\n')}))}
  function parseDesc(d){
    let s=d.trim().replace(/^#+\s*|\s*#+$/g,'').trim();if(/(?:Mirror|Monitor) Port/i.test(s))return ['',''];
    if(s.includes(',')){const parts=s.split(',');s=/^(?:TFN|CHT)\d/i.test(parts[0])?parts[1].trim():parts[0].trim()}
    s=s.replace(/^.*?(?:Connect\s+To|VPC\s+to|^To)\s*/i,'').replace(/^vpc (?:Peer Link|Keepalive)\s*-\s*/i,'').replace(/^F5_\s*/i,'').replaceAll('""','').trim();
    if(s.includes('&'))return ['',''];
    const m=s.match(/^([\w-]+)[ -]+((?:(?:Eth|E|Gi|G|Ten|Te|T|Po|P|mgmt)\d[\w./-]*|\d+\.\d+))$/i);
    if(m)return [m[1],/^Eth\d+-\d+$/i.test(m[2])?m[2]:norm(m[2])];
    if(/^[\w-]+$/.test(s)&&s.includes('-'))return [s.replace(/-Management$/i,''),''];
    return ['',''];
  }
  const makeRow=it=>({...Object.fromEntries(keys.map(k=>[k,''])),it,mac:'',vrf:'default',line:0,cfgline:0,sources:[],notes:[]});
  const addEvidence=(r,e)=>{r.evidence=r.evidence?r.evidence+' + '+e:e};
  function parseDevice(d){
    d.rows=new Map();d.cdp=[];d.arp=[];d.mac=[];d.channels=new Map();d.warnings=[];
    const ver=section(d,'show version').lines.join('\n');
    d.nx=/NX-OS|Nexus Operating System/i.test(ver)||d.sec.has('show port-channel summary')&&!d.sec.has('show etherchannel summary')||/admin state is (?:up|down)/i.test(section(d,'show interface').lines.join('\n'));
    const version=d.nx?grab(ver,/^\s*(?:system|NXOS):\s+version\s+(\S+)/mi):grab(ver,/Cisco IOS XE Software, Version\s+(\S+)/i,grab(ver,/Cisco IOS Software[^\n]*?, Version\s+([^,\s]+)/i));
    const model=d.nx?grab(ver,/^\s*cisco (.+?) Chassis/mi):grab(ver,/^cisco ([\w-]+)\s+.*?processor/mi);
    d.platform=[model,d.nx?'NX-OS':version?'IOS / IOS XE':'Cisco (未確認)',version].filter(Boolean).join(' ');
    const get=it=>{if(!d.rows.has(it))d.rows.set(it,makeRow(it));return d.rows.get(it)};
    let full=0;
    for(const {m,ln,b} of blocks(section(d,'show interface'),/^(\S+) is (.+)/i)){
      const it=norm(m[1]);if(!isInterface(it))continue;
      const r=get(it);full++;r.line=ln;r.status=m[2].split(',')[0].trim();r.mac=grab(b,new RegExp('(?:address is|address:)\\s*('+macpat+')','i')).toLowerCase();
      r.desc=grab(b,/^\s+Description:\s*(.+)$/mi);
      r.duplex=grab(b,/^\s+((?:full|half|auto)[ -]duplex),/mi).toLowerCase().replace(/[- ]duplex/,'');
      r.speed=grab(b,/^\s+(?:full|half|auto)[ -]duplex,\s*([^,\n]+)/mi);
      r.type=grab(b,/media type is\s*([^\n]+)/i,grab(b,/^\s+Hardware(?: is|:)\s*([^,\n]+)/mi));
      r.ip=grab(b,/Internet address is\s*([\d./]+)/i);
      r.mode=grab(b,/Port mode is\s*(\w+)/i).replace(/^./,s=>s.toUpperCase());
      if(!d.nx&&!r.mode)r.mode='Routed';
      if(/^Po/.test(it)){const mm=b.match(/Member \d+\s*:\s*[^,]+,\s*([^,]+),\s*([^\n]+)/i);if(mm){r.duplex=mm[1].trim().toLowerCase().replace('-duplex','');r.speed=mm[2].trim()}}
    }
    const config=section(d,'show running-config');
    for(const {m,ln,b:raw} of blocks(config,/^interface (\S+)\s*$/i)){
      const it=norm(m[1]);if(!isInterface(it))continue;const r=get(it);r.cfgline=ln;
      const lines=raw.split('\n');let end=lines.findIndex((s,i)=>i>0&&s.trim()&&!/^\s/.test(s));const b=lines.slice(0,end<0?lines.length:end).join('\n');
      r.desc=grab(b,/^\s+description\s+(.+)$/mi,r.desc);
      const ips=[...b.matchAll(/^\s+ip address\s+(\d+\.\d+\.\d+\.\d+)(?:\/(\d+)|\s+(\d+\.\d+\.\d+\.\d+))/gmi)].map(m=>[m[1],prefix(m[2]||m[3])]).filter(([ip,p])=>p!==null&&ipInt(ip)!==null).map(([ip,p])=>ip+'/'+p);
      if(ips.length)r.ip=uniq(ips).join('; ');
      r.vrf=grab(b,/^\s+(?:vrf member|vrf forwarding|ip vrf forwarding)\s+(\S+)/mi,'default');
      const dot=grab(b,/^\s+encapsulation dot1q\s+(\d+)/mi);
      if(dot){r.vlan=dot;r.mode='Routed (802.1Q)'}
      if(/^\s+switchport monitor\s*$/mi.test(b))r.mode='SPAN destination';
      else if(/^\s+switchport mode trunk\s*$/mi.test(b)){r.mode='Trunk';r.vlan=grab(b,/^\s+switchport trunk allowed vlan\s+(?:add\s+)?([^\n]+)/mi,r.vlan)}
      else if(/^\s+switchport mode access\s*$/mi.test(b)||/^\s+switchport access vlan\s+/mi.test(b)){r.mode='Access';r.vlan=grab(b,/^\s+switchport access vlan\s+(\d+)/mi,r.vlan)}
      else if(/^\s+no switchport\s*$/mi.test(b)||r.ip&&!r.mode)r.mode='Routed';
      if(!r.status&&/^\s+shutdown\s*$/mi.test(b))r.status='administratively down';
      const channel=b.match(/^\s+channel-group\s+(\d+)\s*(?:mode\s+(\w+))?/mi);
      if(channel){r.po='Po'+channel[1];r.protocol=/active|passive/i.test(channel[2]||'')?'LACP':/desirable|auto/i.test(channel[2]||'')?'PAgP':channel[2]==='on'?'on':''}
    }
    const status=section(d,'show interface status');
    for(const [i,l] of status.lines.entries()){
      const m=l.match(/^(\S+)\s+.*?\s+(\S+)\s+(trunk|routed|\d+|--|monitor)\s+(\S+)\s+(\S+)\s+(.*?)\s*$/i);
      if(!m||!isInterface(norm(m[1])))continue;
      const r=get(norm(m[1]));r.status=m[2];r.sources.push('status L'+(status.line+i));
      if(!/^(Vlan|Lo)/.test(r.it)){r.duplex=m[4];r.speed=m[5];r.type=m[6]==='--'?'':m[6]}
      if(/^\d+$/.test(m[3])&&r.mode!=='SPAN destination'){r.vlan=m[3];r.mode='Access'}
      if(/^(trunk|routed)$/i.test(m[3])&&r.mode!=='SPAN destination')r.mode=m[3][0].toUpperCase()+m[3].slice(1).toLowerCase();
    }
    for(const {m,ln,b} of blocks(section(d,'show interface switchport'),/^Name:\s*(\S+)/i)){
      const it=norm(m[1]);if(!isInterface(it))continue;const r=get(it);
      let mode=grab(b,/Operational Mode:\s*([^\n]+)/i);
      const admin=grab(b,/Administrative Mode:\s*([^\n]+)/i);
      mode=/trunk/i.test(mode)?'Trunk':/access/i.test(mode)?'Access':/routed/i.test(mode)||/Switchport:\s*Disabled/i.test(b)?'Routed':/trunk/i.test(admin)?'Trunk':/access/i.test(admin)?'Access':r.mode;
      if(r.mode!=='SPAN destination')r.mode=mode||r.mode;
      if(r.mode==='Trunk')r.vlan=grab(b,/Trunking VLANs Allowed:\s*([^\n]+)/i,grab(b,/Trunking VLANs Enabled:\s*([^\n]+)/i,r.vlan));
      if(r.mode==='Access')r.vlan=grab(b,/Access Mode VLAN:\s*(\d+)/i,r.vlan);
      r.sources.push('switchport L'+ln);
    }
    const brief=section(d,'show ip interface brief');
    for(const [i,l] of brief.lines.entries()){
      const m=l.match(/^(\S+)\s+(\d+\.\d+\.\d+\.\d+|unassigned)\s+(.+)$/i);if(!m||!isInterface(norm(m[1])))continue;
      const r=get(norm(m[1]));if(!r.ip&&m[2]!=='unassigned'){r.ip=m[2];r.notes.push('僅有 IP；Mask 未取得')}
      if(!r.status){const s=m[3].match(/(?:YES\s+\S+\s+)?(administratively down|up|down)\b/i);if(s)r.status=s[1]}
      r.sources.push('IP brief L'+(brief.line+i));
    }
    for(const r of d.rows.values()){
      if(r.it.startsWith('Vlan')){r.type='SVI';r.mode='SVI';r.vlan=r.it.slice(4);r.duplex=r.speed=''}
      if(r.it.startsWith('Lo')){r.type='Loopback';r.mode='Loopback';r.duplex=r.speed=''}
      if(r.it.startsWith('Po'))r.type='Port-channel';
      if(r.it==='Gi0'||/^mgmt/i.test(r.it))r.mode='Management';
      if(r.mode==='SPAN destination')r.vlan='';
      if(r.it.includes('.')){const p=d.rows.get(r.it.split('.')[0]);if(p){for(const k of ['duplex','speed','type'])r[k]=p[k];r.notes.push('實體速率／媒介沿用 parent')}}
      const kids=[...d.rows.values()].filter(x=>x.it.startsWith(r.it+'.')&&x.vlan).map(x=>x.vlan);
      if(kids.length){r.mode='Routed (802.1Q parent)';r.vlan=uniq(kids).join(',')}
    }
    const cmd=d.nx?'show port-channel summary':'show etherchannel summary';
    const pc=section(d,cmd);let prev=null;
    for(const [i,l] of pc.lines.entries()){
      const m=l.match(/^\s*\d+\s+(Po\d+)\(\w+\)\s+(?:Eth\s+)?(\S+)\s*(.*)$/i);
      if(m){prev={po:norm(m[1]),proto:m[2],members:[],line:pc.line+i};d.channels.set(prev.po,prev)}
      else if(!/^\s+[A-Za-z]+\d+(?:\/\d+)*\([^)]+\)/.test(l)){prev=null;continue}
      if(prev)for(const mm of (m?m[3]:l).matchAll(/([A-Za-z]+\d+(?:\/\d+)*)(?:\(([^)]+)\))/g))prev.members.push(norm(mm[1]));
    }
    for(const [po,c] of d.channels){for(const it of [po,...c.members]){const r=d.rows.get(it);if(r){r.po=po;r.protocol=c.proto;r.sources.push('channel L'+c.line);if(it===po)r.notes.push('Members: '+c.members.join(', '))}}}
    for(const r of d.rows.values())if(r.po&&!d.channels.has(r.po)){const members=[...d.rows.values()].filter(x=>x.po===r.po&&x.it!==r.po);d.channels.set(r.po,{po:r.po,members:members.map(x=>x.it),proto:r.protocol,line:r.cfgline})}
    for(const {m,ln,b} of blocks(section(d,'show cdp neighbor detail'),/^Device ID:\s*(.+)/i)){
      const inter=b.match(/^Interface:\s*(.*?),\s*Port ID \(outgoing port\):\s*(.+)$/mi);if(!inter)continue;
      d.cdp.push({local:norm(inter[1]),peer:hostnorm(grab(b,/^System Name:\s*(.+)/mi,m[1])),remote:norm(inter[2]),ip:grab(b,/^\s*(?:IPv4 Address|IP address):\s*([\d.]+)/mi),mac:grab(b,/^Peer Source MAC:\s*([\da-f.]+)/mi).toLowerCase(),line:ln,id:m[1].trim()});
    }
    for(const cmd of (d.nx&&d.sec.has('show ip arp vrf all')?['show ip arp vrf all']:['show ip arp','show ip arp mgmt-intf','show ip arp mgmt-vrf'])){
      const a=section(d,cmd);for(const [i,l] of a.lines.entries()){
        const m=l.match(d.nx?new RegExp('^\\s*(\\d+\\.\\d+\\.\\d+\\.\\d+)\\s+(\\S+)\\s+('+macpat+')\\s+(\\S+)(?:\\s+([*+#D]))?','i'):new RegExp('^Internet\\s+(\\d+\\.\\d+\\.\\d+\\.\\d+)\\s+(\\S+)\\s+('+macpat+')\\s+ARPA\\s+(\\S+)','i'));
        if(m){const [,ip,age,mac,it,flag]=m;d.arp.push({it:norm(it),ip,mac:mac.toLowerCase(),age,static:age==='-'||/^0000\.0c(?:07|9f)\./i.test(mac),flag:flag||'',line:a.line+i,cmd})}
      }
    }
    const mt=section(d,d.sec.has('show mac address-table')?'show mac address-table':'show mac address-table dynamic');
    for(const [i,l] of mt.lines.entries()){
      let m=l.match(new RegExp('^\\s*([*+GEOR]?)\\s*(\\d+|-)\\s+('+macpat+')\\s+(\\w+)\\s+\\S+\\s+\\S+\\s+\\S+\\s+(.+?)\\s*$','i'));
      if(!m&&!d.nx){const x=l.match(new RegExp('^\\s*(\\d+|All)\\s+('+macpat+')\\s+(\\w+)\\s+(.+?)\\s*$','i'));if(x)m=[x[0],'',...x.slice(1)]}
      if(m)d.mac.push({flag:m[1],vlan:m[2],mac:m[3].toLowerCase(),type:m[4].toLowerCase(),port:norm(m[5]),line:mt.line+i});
    }
    if(!full)d.warnings.push('缺少可解析的 show interface；介面或狀態可能不完整。');
    if(!config.lines.length)d.warnings.push('缺少 show running-config；IP/Mask、描述與 VLAN 可能不完整。');
    if(!d.cdp.length)d.warnings.push('無 CDP 明細；對端名稱與介面僅能依描述或其他證據判讀。');
    if(!d.arp.length)d.warnings.push('無可解析的 ARP 紀錄。');
    if(!d.mac.length&&(d.nx||[...d.rows.values()].some(r=>r.mode==='Access'||r.mode==='Trunk')))d.warnings.push('無可解析的 MAC Address Table。');
    return d;
  }
  function correlate(devices){
    const byHost=new Map(devices.map(d=>[hostnorm(d.host).toLowerCase(),d]));
    const peerDevice=h=>byHost.get(hostnorm(h).toLowerCase());
    for(const d of devices){
      const cdp=new Map();
      for(const c of d.cdp){if(!cdp.has(c.local))cdp.set(c.local,[]);cdp.get(c.local).push(c)}
      const single=it=>cdp.get(it)?.length===1?cdp.get(it)[0]:null;
      for(const r of d.rows.values()){
        const {it}=r;const [dh,di]=parseDesc(r.desc);let c=single(it);
        if((cdp.get(it)?.length||0)>1)r.notes.push('多筆 CDP 鄰居，請查 CDP Evidence；不選定單一對端');
        const parent=it.split('.')[0];
        if(!c&&parent!==it){const cp=single(parent);const pr=cp&&peerDevice(cp.peer)?.rows.get(cp.remote+'.'+it.split('.').slice(1).join('.'));if(pr&&pr.vlan===r.vlan&&sameSub(r.ip,ipOnly(pr.ip)))c={...cp,remote:pr.it,ip:ipOnly(pr.ip),mac:pr.mac,derived:true}}
        if(c){
          r.conn=c.peer;r.destit=c.remote;r.evidence='CDP'+(c.derived?' + peer config (802.1Q)':'');r.sources.push('CDP L'+c.line);
          if(dh&&dh.toLowerCase()!==r.conn.toLowerCase())r.notes.push('描述對端 '+dh+' 與 CDP '+r.conn+' 不同，採 CDP');
          else if(di&&di.toLowerCase()!==r.destit.toLowerCase())r.notes.push('描述對端介面 '+di+' 與 CDP/peer '+r.destit+' 不同');
          const peer=peerDevice(c.peer)?.rows.get(c.remote);
          if(peer?.ip){r.destip=ipOnly(peer.ip);r.destmac=peer.mac;addEvidence(r,'peer interface');r.notes.push('對端 show interface L'+peer.line+' / config L'+peer.cfgline)}
          else if(c.ip){r.destip=c.ip;r.notes.push(sameSub(r.ip,c.ip)?'CDP IP 與本端同網段':'CDP advertised IP（非必然是對端介面 IP）')}
          if(!r.destmac&&c.mac){r.destmac=c.mac;addEvidence(r,'CDP source MAC')}
          if(!r.destmac&&peer?.mac){r.destmac=peer.mac;addEvidence(r,'peer interface MAC')}
          const a=d.arp.find(a=>a.it===it&&a.ip===r.destip&&!a.static);
          if(a){r.destmac=a.mac;addEvidence(r,'ARP');r.sources.push('ARP L'+a.line)}
        } else if(!cdp.has(it)&&dh&&dh.toLowerCase()!==d.host.toLowerCase()){
          r.conn=dh;r.destit=di;r.evidence='Description only';r.notes.push('組態描述，非鄰居協定驗證');
        }
        if(c&&r.destip&&!r.destmac){
          const a=d.arp.find(a=>!a.static&&a.ip===r.destip&&a.it.startsWith('Vlan')&&d.mac.some(m=>m.mac===a.mac&&m.vlan===a.it.slice(4)&&m.type==='dynamic'&&[it,r.po].includes(m.port)));
          if(a){const m=d.mac.find(m=>m.mac===a.mac&&m.vlan===a.it.slice(4)&&m.type==='dynamic'&&[it,r.po].includes(m.port));r.destmac=a.mac;addEvidence(r,'advertised-IP ARP/FDB');r.notes.push('MAC 為 CDP advertised IP 對應，不保證實體介面 MAC');r.sources.push('ARP L'+a.line+'; MAC L'+m.line)}
        }
        if(d.channels.has(it)){
          const members=d.channels.get(it).members,mcs=members.map(single).filter(Boolean);
          if(mcs.length&&mcs.every(x=>x.peer===mcs[0].peer)){
            const ph=mcs[0].peer,pd=peerDevice(ph),pgroup=uniq(mcs.map(x=>pd?.rows.get(x.remote)?.po));
            if(pgroup.length===1){if(dh&&dh.toLowerCase()!==ph.toLowerCase())r.notes.push('描述對端 '+dh+' 與成員 CDP '+ph+' 不同，採成員 CDP');r.conn=ph;r.destit=pgroup[0];r.evidence='Member CDP + peer port-channel';const pr=pd.rows.get(pgroup[0]);if(pr){r.destmac=pr.mac;r.destip=ipOnly(pr.ip)}}
            else if(!r.conn||r.conn.toLowerCase()!==ph.toLowerCase()){if(r.conn)r.notes.push('描述對端 '+r.conn+' 與成員 CDP '+ph+' 不同，待確認');r.conn=ph;r.destit='';r.evidence='Member CDP';r.notes.push('對端 Port-channel 編號未確認')}
          }else if(!r.conn&&!mcs.length){const hs=uniq(members.map(x=>parseDesc(d.rows.get(x)?.desc||'')[0]));if(hs.length===1){r.conn=hs[0];r.evidence='Member description only'}}
        }
        if(!r.destip&&r.ip&&!/^(Lo|Vlan)/.test(it)){
          const aa=d.arp.filter(a=>a.it===it&&!a.static&&sameSub(r.ip,a.ip)&&a.ip!==ipOnly(r.ip));
          if(aa.length){r.destip=aa.map(a=>a.ip).join('\n');r.destmac=aa.map(a=>a.mac).join('\n');addEvidence(r,'ARP adjacency');r.notes.push('ARP 鄰接，非直接實體對端保證');r.sources.push('ARP L'+aa.map(a=>a.line).join(','))}
        }
        if(r.mode==='Access'&&!c&&!cdp.has(it)&&(!r.po||it.startsWith('Po'))){
          const ms=d.mac.filter(m=>m.port===it&&m.type==='dynamic'&&m.vlan===r.vlan);
          const pairs=new Map();
          for(const m of ms){
            const ads=d.arp.filter(a=>a.it==='Vlan'+m.vlan&&a.mac===m.mac&&!a.static);
            if(ads.length)for(const a of ads)pairs.set(a.ip+' '+m.mac,[a.ip,m.mac]);else pairs.set(' '+m.mac,['',m.mac]);
          }
          if(pairs.size){const ps=[...pairs.values()];r.destip=ps.some(p=>p[0])?ps.map(p=>p[0]||'—').join('\n'):'';r.destmac=ps.map(p=>p[1]).join('\n');addEvidence(r,'MAC table'+(r.destip?' / ARP':''));r.notes.push('Access / Po 學習紀錄；IP/MAC 逐行配對，非直接實體對端保證');r.sources.push('MAC L'+ms.map(m=>m.line).join(','))}
        }
        if(r.po&&!it.startsWith('Po')&&r.mode==='Access'&&!c)r.notes.push('MAC 學習請查 '+r.po+'（不分配至實體 member）');
        if(r.vrf!=='default')r.notes.push('VRF: '+r.vrf);
        if(r.status&&!up(r.status))r.notes.push('非 up/connected；速率/媒介可能為設定或硬體回報');
        if(!r.status)r.notes.push('未取得實際介面狀態');
        if(!r.destip&&it.startsWith('Vlan')&&r.ip){
          const candidates=devices.filter(p=>p!==d).map(p=>({p,r:p.rows.get(it)})).filter(x=>x.r?.ip&&sameSub(r.ip,ipOnly(x.r.ip))).map(x=>({...x,a:d.arp.find(a=>a.it===it&&!a.static&&a.ip===ipOnly(x.r.ip))})).filter(x=>x.a);
          if(candidates.length===1){const {p,a}=candidates[0];r.conn=p.host;r.destit=it;r.destip=a.ip;r.destmac=a.mac;r.evidence='Peer SVI + ARP';r.sources.push('ARP L'+a.line);r.notes.push('邏輯 L3 鄰接，非實體直連')}
        }
      }
    }
  }
  function parse(files){
    const devices=[],warnings=[],byHost=new Map();
    for(const f of files){const ds=sections(f.text,f.name);if(!ds.length)warnings.push(f.name+'：找不到 Cisco CLI 命令或介面內容。');
      for(const d of ds){
        let key=d.host.toLowerCase();if(byHost.has(key)){warnings.push(f.name+'：同一 Hostname 已匯入，後續檔案不合併，避免混用不同時間的紀錄。');continue}
        byHost.set(key,d);devices.push(parseDevice(d));
      }
    }
    correlate(devices);
    const result={headers,devices:[],cdp:[],arp:[],mac:[],warnings};
    for(const d of devices){if(!d.rows.size){warnings.push(d.file+' / '+d.host+'：沒有介面紀錄。');continue}
      const rows=[...d.rows.values()].map(r=>[...keys.map(k=>r[k]),r.notes.join('；'),[r.line?'interface L'+r.line:'',r.cfgline?'config L'+r.cfgline:'',...r.sources].filter(Boolean).join('; ')]);
      const summary={total:rows.length,up:rows.filter(r=>up(r[2])).length,ip:rows.filter(r=>r[10]).length,neighbor:rows.filter(r=>r[11]).length,cdp:d.cdp.length,arp:d.arp.length,mac:d.mac.length};
      result.devices.push({host:d.host,file:d.file,platform:d.platform,rows,summary,warnings:d.warnings});
      for(const c of d.cdp)result.cdp.push([d.host,c.local,c.peer,c.remote,c.ip,c.mac,c.id,d.file+' L'+c.line]);
      for(const a of d.arp)result.arp.push([d.host,a.it,a.ip,a.mac,a.age,a.static?'Local / static / FHRP':'Learned',a.flag,a.cmd,d.file+' L'+a.line]);
      for(const m of d.mac)result.mac.push([d.host,m.vlan,m.mac,m.type,m.port,m.flag,d.file+' L'+m.line]);
    }
    return result;
  }
  return {parse,headers,evidenceHeaders,up};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Inventory;
