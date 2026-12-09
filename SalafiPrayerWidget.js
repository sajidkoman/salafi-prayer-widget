// Scriptable iOS widget for Wright Street Mosque, Birmingham.
const RAW_URL = 'https://raw.githubusercontent.com/sajidkoman/salafi-prayer-widget/main/salafi_times.json';
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.cacheDirectory(), 'salafi_times.json');
const C = { bg:'#1e1e2e', surface:'#313244', text:'#cdd6f4', muted:'#a6adc8', green:'#a6e3a1', teal:'#94e2d5', mauve:'#cba6f7', red:'#f38ba8' };
async function load() {
  let networkError = null;
  try {
    const separator = RAW_URL.includes('?') ? '&' : '?';
    const r = new Request(`${RAW_URL}${separator}t=${Date.now()}`);
    r.timeoutInterval = 15;
    const d = await r.loadJSON();
    if (!d || typeof d !== 'object' || !d.days || typeof d.days !== 'object' || Array.isArray(d.days)) throw new Error('Unexpected timetable JSON: expected a days dictionary');
    fm.writeString(cachePath, JSON.stringify(d));
    return d;
  } catch (e) { networkError = e; }
  if (fm.fileExists(cachePath)) {
    try {
      const cached = JSON.parse(fm.readString(cachePath));
      if (cached && typeof cached === 'object' && cached.days && typeof cached.days === 'object' && !Array.isArray(cached.days)) return cached;
    } catch (cacheError) { throw new Error(`Network fetch failed (${String(networkError)}); cached timetable is invalid (${String(cacheError)})`); }
  }
  throw new Error(`Could not load a valid timetable from network or cache: ${String(networkError)}`);
}
function mins(t) {
  if (typeof t !== 'string') return null;
  const m = t.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]), minute = Number(m[2]);
  return h < 24 && minute < 60 ? h * 60 + minute : null;
}
function mainEvent(row) {
  return [['Fajr','fajr_start'],['Shuruq','shuruq'],['Dhuhr','dhuhr_start'],['Asr','asr_start'],['Maghrib','maghrib'],['Isha','isha_start']]
    .map(([name,key]) => ({name,time:row[key],value:mins(row[key])})).filter(event => event.value !== null);
}
function fmtCountdown(n) { n=Math.max(0,Math.floor(n)); const h=Math.floor(n/60),m=n%60; return h?`${h}h ${m}m`:`${m}m`; }
function makePrayerDate(base, minuteOfDay, dayOffset=0) {
  const date = new Date(base.getFullYear(), base.getMonth(), base.getDate()+dayOffset, 0, 0, 0, 0);
  date.setMinutes(minuteOfDay);
  return date;
}
function fmtTime(date) { return `${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`; }
function fmtRemaining(ms) { return fmtCountdown(Math.max(0,Math.ceil(ms/60000))); }
async function run() {
  const w = new ListWidget(); w.backgroundColor = new Color(C.bg);
  const compact = config.widgetFamily === 'small';
  const family = config.widgetFamily || '';
  const lockScreen = args.widgetParameter === 'lockscreen' || family.startsWith('accessory');
  const inline = family === 'accessoryInline';
  w.setPadding(lockScreen?8:(compact?9:11),lockScreen?10:(compact?10:14),lockScreen?8:(compact?8:11),lockScreen?10:(compact?10:14));
  try {
    const d=await load(), now=new Date(), key=String(now.getDate()).padStart(2,'0'), row=d.days[key];
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`No timetable row for day ${key}`);
    const events=mainEvent(row);
    if (!events.length) throw new Error(`No valid prayer times for day ${key}`);
    const candidates=events.map(e=>({...e,date:makePrayerDate(now,e.value)}));
    let next=candidates.find(e=>e.date.getTime()>now.getTime());
    if (!next) {
      const tomorrowKey=String(new Date(now.getFullYear(),now.getMonth(),now.getDate()+1).getDate()).padStart(2,'0');
      const tomorrowRow=d.days[tomorrowKey];
      const tomorrowEvents=tomorrowRow && typeof tomorrowRow==='object' ? mainEvent(tomorrowRow) : events;
      const first=tomorrowEvents[0];
      next={...first,date:makePrayerDate(now,first.value,1)};
    }
    const remaining=Math.max(0,next.date.getTime()-now.getTime());
    const countdown=fmtRemaining(remaining);
    if (lockScreen) {
      if (inline) {
        const t=w.addText(`${next.name} ${fmtTime(next.date)} (in ${countdown})`); t.font=Font.mediumSystemFont(13); t.textColor=new Color(C.text); t.lineLimit=1;
      } else {
        const title=w.addText(args.widgetParameter==='lockscreen'?'Next Prayer':'WRIGHT STREET'); title.font=Font.semiboldSystemFont(11); title.textColor=new Color(C.muted); title.lineLimit=1;
        w.addSpacer(3);
        const name=w.addText(next.name); name.font=Font.boldSystemFont(22); name.textColor=new Color(C.text); name.lineLimit=1;
        const detail=w.addText(`${fmtTime(next.date)} · in ${countdown}`); detail.font=Font.mediumSystemFont(13); detail.textColor=new Color(C.teal); detail.lineLimit=1;
      }
    } else {
      const head=w.addStack(); head.layoutHorizontally();
      const title=head.addText('WRIGHT STREET  ·  BIRMINGHAM'); title.font=Font.boldSystemFont(compact?8:9); title.textColor=new Color(C.muted); title.lineLimit=1;
      w.addSpacer(compact?3:4);
      const date=w.addText(now.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})); date.font=Font.semiboldSystemFont(compact?11:12); date.textColor=new Color(C.text);
      w.addSpacer(compact?3:5);
      const nextLine=w.addStack(); nextLine.layoutHorizontally(); nextLine.centerAlignContent();
      const n=nextLine.addText(`NEXT ${next.name.toUpperCase()}`); n.font=Font.boldSystemFont(compact?9:10); n.textColor=new Color(C.teal);
      nextLine.addSpacer();
      const cd=nextLine.addText(`${fmtTime(next.date)} · ${countdown}`); cd.font=Font.boldSystemFont(compact?10:12); cd.textColor=new Color(C.mauve);
      w.addSpacer(compact?4:6);
      if (compact) {
        for (let i=0;i<events.length;i+=2) {
          const grid=w.addStack(); grid.layoutHorizontally(); grid.centerAlignContent();
          for (let j=i;j<Math.min(i+2,events.length);j++) {
            const cell=grid.addStack(); cell.layoutHorizontally(); cell.centerAlignContent();
            const e=events[j], active=e.name===next.name;
            const label=cell.addText(e.name); label.font=Font.semiboldSystemFont(9); label.textColor=new Color(active?C.green:C.text);
            cell.addSpacer(3);
            const jamaah=e.name==='Shuruq'?null:row[e.name.toLowerCase()+'_jamaah'];
            const val=cell.addText([e.time,jamaah].filter(Boolean).join('/')); val.font=Font.mediumSystemFont(8); val.textColor=new Color(active?C.green:C.muted);
            if (j===i) grid.addSpacer(8);
          }
          if (i+2<events.length) w.addSpacer(3);
        }
      } else {
        for (const e of events) {
          const line=w.addStack(); line.layoutHorizontally(); line.centerAlignContent();
          const active=e.name===next.name; const label=line.addText(e.name);
          label.font=Font.semiboldSystemFont(10); label.textColor=new Color(active?C.green:C.text); line.addSpacer();
          const jamaah=e.name==='Shuruq'?null:row[e.name.toLowerCase()+'_jamaah'];
          const val=line.addText([e.time,jamaah].filter(Boolean).join('  /  ')); val.font=Font.mediumSystemFont(10); val.textColor=new Color(active?C.green:C.muted);
          if (e!==events[events.length-1]) w.addSpacer(2);
        }
      }
      const foot=w.addText(`Updated ${d.updated_at?new Date(d.updated_at).toLocaleDateString('en-GB'):'—'}`); foot.font=Font.systemFont(8); foot.textColor=new Color(C.muted);
    }
  } catch(e) {
    const message=e&&e.message?e.message:String(e); const t=w.addText(`Timetable unavailable\n${message.slice(0,240)}`); t.textColor=new Color(C.red); t.font=Font.systemFont(11);
  }
  w.refreshAfterDate=new Date(Date.now()+15*60*1000);
  if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
  Script.complete();
}
await run();
