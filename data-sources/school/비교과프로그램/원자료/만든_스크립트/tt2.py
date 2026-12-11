import json,collections,os,re,csv,unicodedata,difflib
H=os.environ['HOME']; R=H+'/mnt/HDH/hdh'; OUT=H+'/mnt/HDH/학교자료_추가/시간표'
d=json.load(open(OUT+'/hdh_timetable_2025_2026.json',encoding='utf-8'))
um=json.load(open(H+'/work/unit_major.json',encoding='utf-8'))
rows=d['rows']
maj={}
for t,l in d['majors'].items():
    for cd,nm in l: maj.setdefault(cd,re.sub(r'^\[[^\]]+\]\s*','',nm))
bycode=collections.defaultdict(lambda: collections.defaultdict(dict))
for k,v in rows.items():
    t,m=k.split('|')
    for r in v: bycode[r['code']][t][m]=r
def nk(s):
    s=unicodedata.normalize('NFKC',s or '')
    for a,b in (('Ⅰ','1'),('Ⅱ','2'),('Ⅲ','3'),('Ⅳ','4')): s=s.replace(a,b)
    s=re.sub(r'\bIII\b','3',s); s=re.sub(r'\bII\b','2',s); s=re.sub(r'(?<=[가-힣\s])I\b','1',s)
    return re.sub(r'[^0-9A-Za-z가-힣]','',s).lower()
name_any=collections.defaultdict(set); name_maj=collections.defaultdict(lambda: collections.defaultdict(set))
for code,b in bycode.items():
    for t in b:
        for m,r in b[t].items():
            name_any[nk(r['name'])].add(code); name_maj[m][nk(r['name'])].add(code)
CATN={'전기':'전공기초','전필':'전공필수','전선':'전공선택','기초':'전공기초','필수':'전공필수','선택':'전공선택'}
def catn(s):
    s=re.sub(r'\s','',s or '')
    return CATN.get(s, s if s in ('전공기초','전공필수','전공선택') else None)
MANUAL={'한국언어문화교육':'O020','글로벌K비즈니스':'O030','영상엔터테인먼트':'O040','패션뷰티크리에이션':'O050','SW융합':'O060','글로벌벤처창업':'O070','스마트제조혁신컨설팅학과':'V080','문학문화콘텐츠학과':'Y020','미래 모빌리티학과':'Y050'}
SITE={'HmnArt':'hmnart','SclScn':'sclscn','Design':'design','Engineering':'engineering','CreCon':'crecon','futureplus':'futureplus','global':'global'}
dirall=list(csv.DictReader(open(R+'/data-sources/school/교육과정표/전체_단위목록.csv',encoding='utf-8-sig')))
hp=list(csv.DictReader(open(R+'/data-sources/school/교육과정표/전체_과목표_통합.csv',encoding='utf-8-sig')))
byunit=collections.defaultdict(list)
for x in hp: byunit[x['단위']].append(x)
F=['단위ID','단위이름','종류','소속','단과대학','적용학번시작','적용학번끝','과목코드','과목명','학점','이수구분','개설학기','선수과목','출처']
out=[]; left=[]; summ=[]
for du in dirall:
    if du['변환용ID']: continue
    name=du['단위']; m=MANUAL.get(name, um.get(name))
    if m and m.startswith('?'): m=m[1:].split(',')[-1]
    mm=re.search(r'hansung\.ac\.kr/(\w+)/(\d+)/',du['출처URL']); uid=('dept-' if ('학과' in name or du['단과대학']=='글로벌인재대학') else 'track-')+SITE.get(mm.group(1),mm.group(1).lower())+'-'+mm.group(2)
    base={'단위ID':uid,'단위이름':name,'종류':'학과' if uid.startswith('dept-') else '트랙','소속':du['학부과'],'단과대학':du['단과대학'],'적용학번시작':'2023','적용학번끝':'','선수과목':''}
    hrows=byunit.get(name,[]); got={}; how=collections.Counter()
    if hrows:
        for x in hrows:
            k=nk(x['교과목']); cat=catn(x['교과구분'])
            cands=set(name_maj[m].get(k,())) if m else set()
            src='홈페이지 과목표+시간표 과목코드'
            if not cands and k in name_any: cands=set(name_any[k]); src='홈페이지 과목표+시간표 과목코드(다른 전공 개설)'
            if not cands and m:
                best=[(difflib.SequenceMatcher(None,k,kk).ratio(),kk) for kk in name_maj[m]]
                best=[b for b in best if b[0]>=0.86]
                if best: kk=max(best)[1]; cands=set(name_maj[m][kk]); src='홈페이지 과목표+시간표 과목코드(이름 비슷)'
            if len(cands)!=1 or not cat:
                left.append({'단위':name,'교과목':x['교과목'],'교과구분':x['교과구분'],'학년':x['학년'],'학기':x['학기'],'까닭':'이수구분 없음' if not cat else ('시간표에 없음' if not cands else '같은 이름 과목코드 여럿: '+' '.join(sorted(cands)))}); how['못 찾음']+=1; continue
            code=next(iter(cands)); b=bycode[code]; r=next(iter(b[sorted(b)[-1]].values()))
            sem='·'.join(sorted(set(re.findall(r'[12]',x['학기'])))) or '·'.join(map(str,sorted({int(t[-1]) for t in b if t[-1] in '12'})))
            if code in got: continue
            got[code]={**base,'과목코드':code,'과목명':r['name'],'학점':x['학점'] or r['hakjum'],'이수구분':cat,'개설학기':sem,'출처':du['출처URL']+' + 시간표 ['+(m or '')+']','_방법':src}; how[src]+=1
    if m:
        for code,b in bycode.items():
            if code in got: continue
            ts=[t for t in b if m in b[t]]
            if not ts: continue
            r=b[sorted(ts)[-1]][m]; cat=catn(r['isu'])
            if not cat: continue
            o26=sorted({int(t[-1]) for t in ts if t.startswith('2026') and t[-1] in '12'}); o25=sorted({int(t[-1]) for t in ts if t.startswith('2025') and t[-1] in '12'})
            if not (o26 or o25): continue
            got[code]={**base,'과목코드':code,'과목명':r['name'],'학점':r['hakjum'],'이수구분':cat,'개설학기':'·'.join(map(str,o26 or o25)),'출처':'https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp ['+m+'] '+('2026' if o26 else '2025')+' 시간표','_방법':'시간표만(홈페이지 과목표에 없거나 과목표가 없음)'}; how['시간표만']+=1
    lst=list(got.values()); cr=collections.Counter()
    for x in lst: cr[x['이수구분']]+=int(float(x['학점'] or 0))
    ok = cr['전공기초']>=3 and cr['전공필수']>=15 and sum(cr.values())>=39
    summ.append({'시간표로 보탬':how['시간표만'],'단위':name,'단과대학':du['단과대학'],'홈페이지 상태':du['상태'],'시간표 전공코드':m or '','홈페이지 과목 수':len(hrows),'과목코드 찾음':len(lst),'못 찾음':how['못 찾음'],'전공기초 학점':cr['전공기초'],'전공필수 학점':cr['전공필수'],'전공선택 학점':cr['전공선택'],'넣을 수 있음(기초3·필수15·합39 이상)':'O' if ok else '','단위ID':uid})
    for x in lst: x['_ok']=ok
    out+=lst
cat_j={c['code']:c for c in json.load(open(R+'/src/data/curriculum/catalog.json',encoding='utf-8'))['courses']}
nfix=0
for x in out:
    code=x['과목코드']; b=bycode[code]
    if code in cat_j:
        c=cat_j[code]; v=(c['name'],str(c['credits']),'·'.join(map(str,c.get('offered') or [])))
    else:
        r=next(iter(b[sorted(b)[-1]].values()))
        o26=sorted({int(t[-1]) for t in b if t.startswith('2026') and t[-1] in '12'}); o25=sorted({int(t[-1]) for t in b if t.startswith('2025') and t[-1] in '12'})
        v=(r['name'],r['hakjum'],'·'.join(map(str,o26 or o25)) or x['개설학기'])
    if (x['과목명'],str(x['학점']),x['개설학기'])!=v: nfix+=1
    x['과목명'],x['학점'],x['개설학기']=v
print('unified rows',nfix)
def w(path,fields,data):
    with open(path,'w',encoding='utf-8-sig',newline='') as f:
        x=csv.DictWriter(f,fieldnames=fields,lineterminator='\n',extrasaction='ignore'); x.writeheader(); x.writerows(data)
w(OUT+'/미지원단위_변환용_넣을수있음.csv',F,[x for x in out if x['_ok']]); w(OUT+'/미지원단위_변환용_넣을수있음_방법포함.csv',F+['_방법'],[x for x in out if x['_ok']])
w(OUT+'/미지원단위_변환용_부족(참고).csv',F+['_방법'],[x for x in out if not x['_ok']])
w(OUT+'/미지원단위_과목코드_못찾음.csv',['단위','교과목','교과구분','학년','학기','까닭'],left)
w(OUT+'/미지원단위_요약.csv',list(summ[0].keys()),summ)
for s in summ: print(s['단위'],'|',s['시간표 전공코드'],'| hp',s['홈페이지 과목 수'],'tt+',s['시간표로 보탬'],'found',s['과목코드 찾음'],'miss',s['못 찾음'],'| 기',s['전공기초 학점'],'필',s['전공필수 학점'],'선',s['전공선택 학점'],'|',s['넣을 수 있음(기초3·필수15·합39 이상)'])
print('ok rows',sum(1 for x in out if x['_ok']),'ok units',sum(1 for s in summ if s['넣을 수 있음(기초3·필수15·합39 이상)']))
import os

