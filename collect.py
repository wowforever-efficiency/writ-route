import re,json,base64,struct,urllib.request,time,html
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor,as_completed
from datetime import datetime,timezone
P=Path(__file__).parent
rows=json.loads((P/'rows.json').read_text(encoding='utf-8'))
toc=Path(r'E:\World of Warcraft\_forever_\Interface\AddOns\QuestieDB\QuestieDB_Forever.toc').read_text(encoding='utf-8')
metadata=dict(re.findall(r'^## X-([^:]+): (.*)$',toc,re.M))
def decode(s):
 b=base64.b64decode(s);pos=0
 def read():
  nonlocal pos
  x=b[pos];pos+=1;major=x>>5;n=x&31
  if major==7:
   if n==22:return None
   if n in (20,21):return n==21
   if n in (26,27):
    length=4 if n==26 else 8;v=struct.unpack('>f' if n==26 else '>d',b[pos:pos+length])[0];pos+=length;return v
  if n>=24:
   length={24:1,25:2,26:4,27:8}[n];n=int.from_bytes(b[pos:pos+length],'big');pos+=length
  if major==0:return n
  if major==1:return -1-n
  if major in (2,3):v=b[pos:pos+n];pos+=n;return v.decode('utf-8')
  if major==4:return [read() for _ in range(n)]
  if major==5:return {read():read() for _ in range(n)}
  raise ValueError(major)
 return read()
def get(url,file):
 if file.exists():return file.read_text(encoding='utf-8')
 for attempt in range(3):
  try:
   s=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=25).read().decode();file.write_text(s,encoding='utf-8');return s
  except Exception:
   if attempt==2:raise
   time.sleep(1)
(P/'cache').mkdir(exist_ok=True)
def collect(r):
 r=r.copy();r['errors']=[]
 try:
  qid=decode(metadata[f'Item-{r["writId"]}-S'])[5];r['questId']=qid
  q=get(f'https://wow.kraplo.com/quest/view?quest_id={qid}',P/f'cache/q{qid}.html')
  start=re.search(r'data-item-tooltip="'+str(r['writId'])+'"',q);assert start
  r['questUrl']=f'https://wow.kraplo.com/quest/view?quest_id={qid}'
  mapblock=q[q.find('id="quest-map"'):]
  zone=re.search(r'data-map-zoom="([^"]+)"',mapblock)
  pin=re.search(r'style="left:([\d.]+)%;top:([\d.]+)%"\s+data-map-key="(?:npc|object)-(\d+)" data-map-label="완료하는 곳 — ([^"]+)"',mapblock)
  if zone:r['zone']=html.unescape(zone[1])
  if pin:r.update(x=float(pin[1]),y=float(pin[2]),npcId=int(pin[3]),npc=html.unescape(pin[4]))
  mp=re.search(r'ui_map_id=(\d+)',mapblock)
  if mp:r['mapId']=int(mp[1])
  rep=re.search(r'아제로스 상업 관리국 <span class="muted">\+(\d+)',q)
  r['reputation']=int(rep[1]) if rep else None
  tool=json.loads(get(f'https://nether.wowhead.com/forever/tooltip/quest/{qid}',P/f'cache/t{qid}.json'))
  r['englishName']=tool['name']
  tooltip=tool['tooltip'];parts=re.split(r'<br\s*/?>',tooltip)
  req=[html.unescape(re.sub('<[^>]+>','',p)).strip(' -\n') for p in parts if re.sub('<[^>]+>','',p).strip().startswith('-')]
  r['requirementsOriginal']=req
  nonwrit=[v for v in req if "Craftsman's Writ" not in v]
  if len(nonwrit)==1:
   m=re.search(r'(?:\s+[x×]\s*(\d+)|\s*\((\d+)\))\s*$',nonwrit[0]);r['quantity']=int(m[1] or m[2]) if m else 1
  else:r['errors'].append('요구 수량 확인 필요')
  r['quantitySource']=f'https://www.wowhead.com/forever/quest={qid}'
  r['cost']=r['unitPrice']*r['quantity'] if r['unitPrice'] is not None and r.get('quantity') else None
 except Exception as e:r['errors'].append(str(e))
 return r
result=[]
with ThreadPoolExecutor(max_workers=4) as pool:
 fs=[pool.submit(collect,r) for r in rows]
 for f in as_completed(fs):
  result.append(f.result())
  if len(result)%15==0:print('Collected',len(result),flush=True)
result.sort(key=lambda r:r['writId'])
data={'market':'한국 PvP 얼라이언스','retrievedAt':datetime.now(timezone.utc).isoformat(),'catalogUrl':'https://wow.kraplo.com/writ','rows':result}
(P/'dist/data.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
print('DONE',len(result),'errors',sum(bool(r['errors']) for r in result),'missing locations',sum(not r.get('npc') for r in result),flush=True)
