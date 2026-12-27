/* CiscoSplitConfig v6.1.4 prompt-routing logic, adapted for browser files. */
'use strict';
const ConfigSplitter = (() => {
  const patterns = [
    ['cp', /^\s*\[(?:Expert|admin)@([A-Za-z0-9][\w.\-/:]{0,62})[^\]]*\]\s*[>#$](?=\s|$)/],
    ['paren', /^\s*\(([^)\s]{1,63})\)\s*[>#](?=\s|$)/],
    ['cisco', /^\s*([A-Za-z0-9][\w.\-/:]{0,62})(?:\s*\([^)]*\))?\s*[>#](?=\s|$)/]
  ];
  // Allow common compact CLI commands, not arbitrary text after # or >.
  const compact = /^\s*([A-Za-z0-9][\w.\-/:]{0,62})(?:\s*\([^)]*\))?\s*[>#](?=(?:show|sh|terminal|term|enable|exit|quit|end|configure|conf|display|clish|expert)(?:\s|$))/i;
  const extendedPatterns=[...patterns,['compact',compact]];
  const blocked = new Set(['description','device','hostname','interface','switch','router']);
  function prompt(line, allowCompact = true) {
    for (const [kind, re] of (allowCompact ? extendedPatterns : patterns)) {
      const match = re.exec(line);
      if (!match) continue;
      const raw = match[1].trim();
      if (raw.length < 2 || raw.length > 63 || raw.endsWith(':') || raw.includes('/') ||
          blocked.has(raw.toLowerCase()) || /^(?:gi|te|twe|fa|po|eth|vlan|lo|mgmt|port-channel)\d/i.test(raw)) continue;
      // Original normalization strips DNS suffix. Preserve a literal IPv4 address.
      const base = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(raw) ? raw : raw.split('.')[0];
      if (base.length < 2) continue;
      return { host: base.toLowerCase() === 'ciscoasa' ? 'ASA' : base, kind };
    }
    return null;
  }
  function cleanLine(line) {
    return line.replace(/\x1b\[[0-9;?]*[A-Za-z]/g,'')
      .replace(/--More--|<--- More --->|\(q\)uit/gi,'')
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'');
  }
  const safeName = name => name.replace(/[\\/*?:"<>|\x00-\x1f]/g,'_').trim().replace(/[. ]+$/,'') || 'UNKNOWN';
  const dateTag = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).replace(/-/g,'');
  const csvCell = value => {
    let s = String(value);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g,'""') + '"';
  };
  async function splitSources(sources, options = {}, onProgress = () => {}) {
    const { clean=true, unassigned='file', grouping='merge', allowCompact=true, date=dateTag() } = options;
    if (!/^\d{8}$/.test(date)) throw new Error('日期格式錯誤');
    const groups = new Map(), samples=[], sourceStats=[], hits={cp:0,paren:0,cisco:0,compact:0};
    let totalLines=0, unassignedLines=0, sourceCount=0;
    const unknown = {host:'_UNASSIGNED',lines:0,prompts:0,sources:new Set(),parts:[],pending:[],unknown:true};
    function append(g,line,source) {
      g.lines++; g.sources.add(source); g.pending.push(line);
      if(g.pending.length >= 1024) { g.parts.push(g.pending.join('')); g.pending.length=0; }
    }
    for await (const src of sources) {
      const id=sourceCount++, stat={name:src.name,lines:0,unassigned:0,prompts:0,hosts:0};
      const seen=new Set();
      let current=null; // Never assign a new file's preamble to the preceding file's device.
      const value=src.text.replace(/\r\n?/g,'\n');
      const lines=/[^\n]*\n|[^\n]+$/g;
      for (const match of value.matchAll(lines)) {
        const raw=match[0], line=clean ? cleanLine(raw) : raw;
        const detected=prompt(line,allowCompact);
        stat.lines++; totalLines++;
        if(detected) {
          const {host,kind}=detected;
          const key=grouping==='source' ? id+'\0'+host : host;
          if(!groups.has(key)) groups.set(key,{host,lines:0,prompts:0,sources:new Set(),parts:[],pending:[]});
          current=groups.get(key); current.prompts++; stat.prompts++; hits[kind]++; seen.add(host);
        }
        if(current) append(current,line,src.name);
        else {
          stat.unassigned++; unassignedLines++;
          if(samples.length < 10) samples.push({source:src.name,line:stat.lines,text:line.slice(0,240).trimEnd()});
          if(unassigned==='file') append(unknown,line,src.name);
        }
        if(totalLines%25000===0) onProgress({source:src.name,sourceCount,totalLines,hosts:groups.size});
      }
      stat.hosts=seen.size; sourceStats.push(stat);
      onProgress({source:src.name,sourceCount,totalLines,hosts:groups.size});
    }
    const used=new Set(), rows=[];
    // Reserve unassigned name even if an actual hostname sanitizes to that value.
    used.add((date+'-_UNASSIGNED.txt').toLowerCase());
    function finish(g) {
      const base=date+'-'+safeName(g.host); let name=base+'.txt', n=2;
      if (!g.unknown) {
        while(used.has(name.toLowerCase())) name=base+'_v'+(n++)+'.txt';
        used.add(name.toLowerCase());
      }
      if(g.pending.length) g.parts.push(g.pending.join(''));
      const blob=new Blob(g.parts,{type:'text/plain;charset=utf-8'});
      rows.push({host:g.host,name,lines:g.lines,prompts:g.prompts,sources:[...g.sources],size:blob.size,blob,unknown:!!g.unknown});
    }
    for(const g of [...groups.values()].sort((a,b)=>a.host.localeCompare(b.host))) finish(g);
    if(unknown.lines) finish(unknown);
    const csv='hostname,lines,output_file,prompt_hits,sources\r\n'+rows.map(r=>[r.host,r.lines,r.name,r.prompts,r.sources.join('; ')].map(csvCell).join(',')).join('\r\n')+'\r\n';
    return {rows,sourceStats,totalLines,unassignedLines,sourceCount,hosts:new Set([...groups.values()].map(g=>g.host)).size,hits,samples,date,summary:new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'})};
  }
  return {prompt,cleanLine,splitSources,dateTag};
})();
if(typeof module!=='undefined') module.exports=ConfigSplitter;
