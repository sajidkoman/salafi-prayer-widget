#!/usr/bin/env python3
"""Fetch and parse the latest Wright Street Mosque monthly prayer timetable PDF."""
from __future__ import annotations
import json, re, sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.parse import urljoin
import requests
from bs4 import BeautifulSoup
import pdfplumber

BASE = 'https://www.wrightstreetmosque.com/'
CATEGORY = urljoin(BASE, 'category/prayer-timetables/')
OUT = Path(__file__).with_name('salafi_times.json')
HEADERS = {'User-Agent': 'SalafiPrayerWidget/1.0 (personal timetable parser)'}
MONTHS = {m.lower(): i for i,m in enumerate(('January February March April May June July August September October November December').split(),1)}
TIME = r'(?:[01]?\d|2[0-3])[:.]\d{2}'

def get(url):
    r=requests.get(url,headers=HEADERS,timeout=30); r.raise_for_status(); return r

def latest_post():
    soup=BeautifulSoup(get(CATEGORY).text,'html.parser')
    candidates=[]
    for a in soup.select('a[href]'):
        title=' '.join(a.get_text(' ',strip=True).split())
        href=urljoin(CATEGORY,a['href'])
        m=re.search(r'\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b', title, re.I)
        if m and 'prayer timetable' in title.lower() and 'wrightstreetmosque.com' in href:
            candidates.append((int(m.group(2)),MONTHS[m.group(1).lower()],href,title))
    if not candidates: raise RuntimeError('No monthly timetable post found on category page')
    _,_,url,title=max(candidates)
    return url,title

def pdf_url(post_url):
    soup=BeautifulSoup(get(post_url).text,'html.parser')
    links=[]
    for a in soup.select('a[href]'):
        href=urljoin(post_url,a['href'])
        if '.pdf' in href.lower() and 'wrightstreetmosque.com' in href:
            links.append(href)
    if not links: raise RuntimeError('No PDF link found on latest post')
    return links[0]

def norm(s):
    return re.sub(r'\s+',' ',s.replace('\u00a0',' ').replace('：',':').replace('.',':')).strip()
def parse_pdf(data):
    with pdfplumber.open(__import__('io').BytesIO(data)) as pdf:
        text='\n'.join(p.extract_text(layout=False) or '' for p in pdf.pages)
    text=norm(text)
    # Table extraction is typically a sequence of date + named time columns. Require all dates and parse row-wise.
    tokens=text.split()
    # Normalize extracted row separators and collect rows by day number; PDF layouts may yield one line per day.
    rows=[]
    with pdfplumber.open(__import__('io').BytesIO(data)) as pdf:
        for page in pdf.pages:
            for line in (page.extract_text() or '').splitlines():
                line=norm(line)
                dm=re.match(r'^(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?\s+)?(\d{1,2})\b\s*(.*)$',line,re.I)
                if not dm: continue
                times=re.findall(TIME,dm.group(2))
                if len(times)>=5:
                    rows.append((int(dm.group(1)),[x.replace('.',':') for x in times]))
    if not rows:
        raise RuntimeError('Could not parse daily rows from PDF text; likely scanned/image PDF. Refusing to write incomplete data (OCR required).')
    # PDF timetable's conventional order: Fajr start/jamaah, sunrise, Dhuhr start/jamaah, Asr start/jamaah, Maghrib, Isha start/jamaah.
    result={}
    for day,ts in rows:
        # require at least six prayer-period values; preserve variable jamaah columns as null when absent
        fields=['fajr_start','fajr_jamaah','shuruq','dhuhr_start','dhuhr_jamaah','asr_start','asr_jamaah','maghrib','isha_start','isha_jamaah']
        if len(ts)>=10: vals=dict(zip(fields,ts[:10]))
        elif len(ts)>=8: # tolerate no jama'ah columns for Dhuhr/Asr, retain documented sequence best-effort
            vals={'fajr_start':ts[0],'fajr_jamaah':ts[1],'shuruq':ts[2],'dhuhr_start':ts[3],'dhuhr_jamaah':None,'asr_start':ts[4],'asr_jamaah':None,'maghrib':ts[5],'isha_start':ts[6],'isha_jamaah':ts[7]}
        else: continue
        result[f'{day:02d}']=vals
    if len(result)<25: raise RuntimeError(f'Only parsed {len(result)} days; expected a full monthly table. No output written.')
    return result

def main():
    post,title=latest_post(); m=re.search(r'\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b',title,re.I)
    pdf=pdf_url(post); parsed=parse_pdf(get(pdf).content)
    payload={'title':title,'year':int(m.group(2)),'month':MONTHS[m.group(1).lower()],'timezone':'Europe/London','source_page':post,'source_pdf':pdf,'updated_at':datetime.now(ZoneInfo('Europe/London')).isoformat(),'days':parsed}
    tmp=OUT.with_suffix('.json.tmp'); tmp.write_text(json.dumps(payload,indent=2,ensure_ascii=False)+'\n',encoding='utf-8'); tmp.replace(OUT)
    print(f'Wrote {OUT} ({len(parsed)} daily rows) from {pdf}')
if __name__=='__main__':
    try: main()
    except Exception as e: print(f'ERROR: {e}',file=sys.stderr); sys.exit(1)
