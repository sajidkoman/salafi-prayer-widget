// Scriptable iOS widget for Wright Street Mosque, Birmingham.
const RAW_URL = 'https://raw.githubusercontent.com/sajidkoman/salafi-prayer-widget/main/salafi_times.json';
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.cacheDirectory(), 'salafi_times.json');
const C = { bg:'#1e1e2e', surface:'#313244', text:'#cdd6f4', muted:'#a6adc8', green:'#a6e3a1', teal:'#94e2d5', mauve:'#cba6f7', red:'#f38ba8' };
async function load() {
  try {
    const r = new Request(RAW_URL); r.timeoutInterval = 15;
    const d = await r.loadJSON();
    if (!d || typeof d !== 'object' || !d.days || typeof d.days !== 'object' || Array.isArray(d.days)) throw new Error('Unexpected timetable JSON: expected a days dictionary');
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
function mins(t) { if (typeof t !== 'string') return null; const m=t.trim().match(/^(\\d{1,2}):(\\d{2})$/); if(!m) return null; const h=Number(m[1]),n=Number(m[2]); return h<24&&n<60?h*60+n:null; }
function mainEvent(row) { return [['Fajr','fajr_start'],['Shuruq','shuruq'],['Dhuhr','dhuhr_start'],['Asr','asr_start'],['Maghrib','maghrib'],['Isha','isha_start']].map(([name,key])=>({name,time:row[key],value:mins(row[key])})).filter(x=>x.value!==null); }
function fmtCountdown(n) { const h=Math.floor(n/60),m=n%60; return h?`${h}h ${m}m`:`${m}m`; }
function addRow(parent,event,next,compact) {
  const line=parent.addStack(); line.layoutHorizontally(); line.centerAlignContent();
  const active=event.name===next.name;
  const label=line.addText(event.name); label.font=Font.semiboldSystemFont(compact?10:11); label.textColor=new Color(active?C.green:C.text);
  line.addSpacer(4);
  const jamaah=event.name==='Shuruq'?null:parent._row?.[event.name.toLowerCase()+'_jamaah'];
  const shown=[event.time,jamaah].filter(Boolean).join(' / ');
  const value=line.addText(shown); value.font=Font.mediumSystemFont(compact?9:10); value.textColor=new Color(active?C.green:C.muted); value.rightAlignText();
}
async function run() {
  const w=new ListWidget(); w.backgroundColor=new Color(C.bg);
  const compact=config.widgetFamily==='small';
  w.setPadding(compact?9:11,compact?10:14,compact?8:11,compact?10:14);
  try {
    const d=await load(),now=new Date(),key=String(now.getDate()).padStart(2,'0'),row=d.days[key];
    if(!row||typeof row!=='object') throw new Error(`No timetable row for day ${key}`);
    const current=now.getHours()*60+now.getMinutes(),events=mainEvent(row);
    if(!events.length) throw new Error(`No valid prayer times for day ${key}`);
    let next=events.find(x=>x.value>current); if(!next) next={...events[0],value:events[0].value+1440};
    const head=w.addStack(); head.layoutHorizontally();
    const title=head.addText('WRIGHT STREET  ·  BIRMINGHAM'); title.font=Font.boldSystemFont(compact?8:9); title.textColor=new Color(C.muted); title.lineLimit=1;
    w.addSpacer(compact?3:4);
    const date=w.addText(now.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})); date.font=Font.semiboldSystemFont(compact?11:12); date.textColor=new Color(C.text);
    w.addSpacer(compact?3:5);
    const nextLine=w.addStack(); nextLine.layoutHorizontally(); nextLine.centerAlignContent();
    const n=nextLine.addText(`NEXT ${next.name.toUpperCase()}`); n.font=Font.boldSystemFont(compact?9:10); n.textColor=new Color(C.teal);
    nextLine.addSpacer();
    const cd=nextLine.addText(`${next.time} · ${fmtCountdown((next.value-current+1440)%1440)}`); cd.font=Font.boldSystemFont(compact?10:12); cd.textColor=new Color(C.mauve);
    w.addSpacer(compact?4:6);
    if(compact) {
      // Small widgets use a dense two-column grid so all six entries remain visible.
      for(let i=0;i<events.length;i+=2) {
        const grid=w.addStack(); grid.layoutHorizontally(); grid.centerAlignContent();
        for(let j=i;j<Math.min(i+2,events.length);j++) {
          const cell=grid.addStack(); cell.layoutHorizontally(); cell.centerAlignContent();
          const e=events[j],active=e.name===next.name;
          const label=cell.addText(e.name); label.font=Font.semiboldSystemFont(9); label.textColor=new Color(active?C.green:C.text);
          cell.addSpacer(3);
          const jamaah=e.name==='Shuruq'?null:row[e.name.toLowerCase()+'_jamaah'];
          const val=cell.addText([e.time,jamaah].filter(Boolean).join('/')); val.font=Font.mediumSystemFont(8); val.textColor=new Color(active?C.green:C.muted);
          if(j===i) grid.addSpacer(8);
        }
        if(i+2<events.length) w.addSpacer(3);
      }
    } else {
      // Medium/large widgets: compact, readable six-row list.
      for(const e of events) {
        const line=w.addStack(); line.layoutHorizontally(); line.centerAlignContent();
        const active=e.name===next.name;
        const label=line.addText(e.name); label.font=Font.semiboldSystemFont(10); label.textColor=new Color(active?C.green:C.text);
        line.addSpacer();
        const jamaah=e.name==='Shuruq'?null:row[e.name.toLowerCase()+'_jamaah'];
        const val=line.addText([e.time,jamaah].filter(Boolean).join('  /  ')); val.font=Font.mediumSystemFont(10); val.textColor=new Color(active?C.green:C.muted);
        if(e!==events[events.length-1]) w.addSpacer(2);
      }
    }
    const foot=w.addText(`Updated ${d.updated_at?new Date(d.updated_at).toLocaleDateString('en-GB'):'—'}`); foot.font=Font.systemFont(8); foot.textColor=new Color(C.muted);
  } catch(e) { const t=w.addText(`Timetable unavailable\n${String(e).slice(0,120)}`); t.textColor=new Color(C.red); t.font=Font.systemFont(11); }
  w.refreshAfterDate=new Date(Date.now()+15*60*1000);
  if(config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
  Script.complete();
}
await run();