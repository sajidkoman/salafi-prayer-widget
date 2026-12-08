// Scriptable iOS widget for Wright Street Mosque, Birmingham.
const RAW_URL = 'https://raw.githubusercontent.com/sajidkoman/salafi-prayer-widget/main/salafi_times.json';
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.cacheDirectory(), 'salafi_times.json');
const C = { bg:'#1e1e2e', surface:'#313244', text:'#cdd6f4', muted:'#a6adc8', green:'#a6e3a1', teal:'#94e2d5', blue:'#89b4fa', mauve:'#cba6f7', red:'#f38ba8' };
async function load() {
  try {
    const r = new Request(RAW_URL); r.timeoutInterval = 15;
    const d = await r.loadJSON();
    if (!d || typeof d !== 'object' || !d.days || typeof d.days !== 'object' || Array.isArray(d.days)) throw new Error('Unexpected timetable JSON: expected an object with a days dictionary');
    fm.writeString(cachePath, JSON.stringify(d));
    return d;
  } catch(e) {
    if (fm.fileExists(cachePath)) {
      const cached = JSON.parse(fm.readString(cachePath));
      if (cached && cached.days && typeof cached.days === 'object' && !Array.isArray(cached.days)) return cached;
    }
    throw e;
  }
}
function mins(t) { if (typeof t !== 'string') return null; const match=t.trim().match(/^(\d{1,2}):(\d{2})$/); if(!match) return null; const h=Number(match[1]),m=Number(match[2]); return h<24 && m<60 ? h*60+m : null; }
function mainEvent(row) { return [['Fajr',row.fajr_start],['Shuruq',row.shuruq],['Dhuhr',row.dhuhr_start],['Asr',row.asr_start],['Maghrib',row.maghrib],['Isha',row.isha_start]]; }
function fmtCountdown(n) { const h=Math.floor(n/60),m=n%60; return h ? `${h}h ${m}m` : `${m}m`; }
async function run() {
  const w = new ListWidget(); w.backgroundColor=new Color(C.bg); w.setPadding(14,16,14,16);
  try {
    const d=await load(), now=new Date();
    const key=String(now.getDate()).padStart(2,'0'), row=d.days[key];
    if(!row || typeof row !== 'object') throw new Error(`No timetable row for day ${key}; JSON must contain a days dictionary keyed by zero-padded day`);
    const current=now.getHours()*60+now.getMinutes(), events=mainEvent(row).map(([n,t])=>({name:n,time:t,value:mins(t)})).filter(x=>x.value!==null);
    if (!events.length) throw new Error(`No valid prayer times in day ${key}: ${JSON.stringify(row)}`);
    let next=events.find(x=>x.value>current); if(!next) next={...events[0],value:events[0].value+1440};
    const title=w.addText('SALAFI MASJID  ·  BIRMINGHAM'); title.font=Font.boldSystemFont(10); title.textColor=new Color(C.muted);
    w.addSpacer(8);
    const date=w.addText(now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})); date.font=Font.semiboldSystemFont(15); date.textColor=new Color(C.text);
    w.addSpacer(10);
    const n=w.addText(`NEXT  ${next.name.toUpperCase()}`); n.font=Font.boldSystemFont(11); n.textColor=new Color(C.teal);
    const cd=w.addText(`${next.time}  ·  in ${fmtCountdown((next.value-current+1440)%1440)}`); cd.font=Font.boldSystemFont(20); cd.textColor=new Color(C.mauve);
    w.addSpacer(8); w.addSpacer(1); w.addText('');
    for (const event of events) {
      const name=event.name, time=event.time;
      const line=w.addStack(); line.layoutHorizontally();
      const label=line.addText(name); label.font=Font.mediumSystemFont(12); label.textColor=new Color(name===next.name?C.green:C.text);
      line.addSpacer();
      const jamaah=row[name.toLowerCase()+'_jamaah'];
      const shown=[time,jamaah].filter(Boolean).join('  /  ');
      const value=line.addText(shown); value.font=Font.mediumSystemFont(12); value.textColor=new Color(name===next.name?C.green:C.muted);
      w.addSpacer(5);
    }
    const foot=w.addText(`Updated ${d.updated_at ? new Date(d.updated_at).toLocaleDateString('en-GB') : '—'}`); foot.font=Font.systemFont(9); foot.textColor=new Color(C.muted);
  } catch(e) { const t=w.addText(`Timetable unavailable\n${String(e).slice(0,120)}`); t.textColor=new Color(C.red); t.font=Font.systemFont(12); }
  w.refreshAfterDate=new Date(Date.now()+15*60*1000);
  if(config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
  Script.complete();
}
await run();
