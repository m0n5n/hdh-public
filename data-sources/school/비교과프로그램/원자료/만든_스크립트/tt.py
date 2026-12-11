import json,collections,os,re,glob,csv,unicodedata
H=os.environ['HOME']; R=H+'/mnt/HDH/hdh'; OUT=H+'/mnt/HDH/학교자료_추가/시간표'
d=json.load(open(OUT+'/hdh_timetable_2025_2026.json',encoding='utf-8'))
um=json.load(open(H+'/work/unit_major.json',encoding='utf-8'))
rows=d['rows']; TERMS=['20251','20252','20261','20262','20263','20264']
TN={'20251':'2025-1','20252':'2025-2','20261':'2026-1','20262':'2026-2','20263':'2026-여름','20264':'2026-겨울'}
maj={}
for t,l in d['majors'].items():
    for cd,nm in l: maj.setdefault(cd,re.sub(r'^\[[^\]]+\]\s*','',nm))
bycode=collections.defaultdict(lambda: collections.defaultdict(dict))
for k,v in rows.items():
    t,m=k.split('|')
    for r in v: bycode[r['code']][t][m]=r
CAT={'전기':'전공기초','전필':'전공필수','전선':'전공선택'}
def w(path,fields,data):
    with open(path,'w',encoding='utf-8-sig',newline='') as f:
        x=csv.DictWriter(f,fieldnames=fields,lineterminator='\n'); x.writeheader(); x.writerows(data)
# 1. all offerings
allrows=[]
for k in sorted(rows):
    t,m=k.split('|')
    for r in rows[k]:
        allrows.append({'학기':TN[t],'개설전공코드':m,'개설전공':maj.get(m,''),'과목코드':r['code'],'과목명':r['name'],'영문명':r['ename'],'이수구분':r['isu'],'학점':r['hakjum'],'학년':r['haknean'],'주야':r['juya'],'수업방식':r['kg'],'교양영역(과목군)':r['gun'],'비고':r['bigo'],'분반수':r['n']})
w(OUT+'/시간표_개설과목_2025-2026.csv',list(allrows[0].keys()),allrows)
# 2. per course offered terms
per=[]
for code in sorted(bycode):
    b=bycode[code]; any_r=next(iter(next(iter(b.values())).values()))
    names={r['name'] for t in b for r in b[t].values()}; hj={r['hakjum'] for t in b for r in b[t].values()}
    o26=sorted({int(t[-1]) for t in b if t.startswith('2026') and t[-1] in '12'}); o25=sorted({int(t[-1]) for t in b if t.startswith('2025') and t[-1] in '12'})
    per.append({'과목코드':code,'과목명':' / '.join(sorted(names)),'학점':'/'.join(sorted(hj)),**{TN[t]:('O' if t in b else '') for t in TERMS},'2026개설학기':','.join(map(str,o26)),'2025개설학기':','.join(map(str,o25)),'개설전공':' | '.join(sorted({maj.get(m,m) for t in b for m in b[t]})),'이수구분':'/'.join(sorted({r['isu'] for t in b for r in b[t].values()}))})
w(OUT+'/과목별_개설학기_2025-2026.csv',list(per[0].keys()),per)
# 3. liberal arts areas
lib=[]
for code in sorted(bycode):
    b=bycode[code]; rs=[r for t in b for m,r in b[t].items() if m in ('L11E','L11F','L11G','L11H')]
    if not rs: continue
    guns=sorted({r['gun'] for r in rs if r['gun']}); isu=sorted({r['isu'] for r in rs})
    lib.append({'과목코드':code,'과목명':rs[0]['name'],'학점':rs[0]['hakjum'],'이수구분':'/'.join(isu),'영역(과목군)':' / '.join(guns),'2025-1':'O' if '20251' in b else '','2025-2':'O' if '20252' in b else '','2026-1':'O' if '20261' in b else '','2026-2':'O' if '20262' in b else '','2026-여름':'O' if '20263' in b else '','2026-겨울':'O' if '20264' in b else ''})
w(OUT+'/교양_영역_개설학기_2025-2026.csv',list(lib[0].keys()),lib)
print('offerings',len(allrows),'courses',len(per),'liberal',len(lib),collections.Counter((x['이수구분'],x['영역(과목군)']) for x in lib).most_common(20))
# 4. existing units check
rep=[]; catfix=[]
units={}
for f in glob.glob(R+'/src/data/curriculum/units/*.json'):
    u=json.load(open(f,encoding='utf-8')); units[u['id']]=u
dirj=json.load(open(R+'/src/data/curriculum/directory.json',encoding='utf-8'))['units']
for du in dirj:
    uid=du.get('unitId'); m=um.get(du['name'])
    if m and m.startswith('?'): m=m[1:].split(',')[-1]
    if not uid or uid not in units: continue
    cs=units[uid]['versions'][-1]['courses']
    n=len(cs); off26=0; off25=0; never=[]; mism=[]
    for c in cs:
        b=bycode.get(c['code'])
        if not b: never.append(c['code']); continue
        if any(t.startswith('2026') for t in b): off26+=1
        elif any(t.startswith('2025') for t in b): off25+=1
        if m:
            isus={CAT.get(b[t][m]['isu'],b[t][m]['isu']) for t in b if m in b[t]}
            if isus and c['category'] not in isus: mism.append((c['code'],c['category'],'/'.join(sorted(isus))))
    ttonly=[]
    if m:
        ucodes={c['code'] for c in cs}
        for code,b in bycode.items():
            if any(m in b[t] for t in b if t.startswith('2026')) and code not in ucodes: ttonly.append(code)
    rep.append({'단위':du['name'],'unitId':uid,'시간표전공코드':m or '','과목표 과목수':n,'2026 개설':off26,'2025만 개설':off25,'2025~2026 미개설':len(never),'이수구분 다름':len(mism),'시간표에만 있는 2026 과목':len(ttonly),'이수구분 다른 과목':' | '.join(f"{a}:{b}→{c}" for a,b,c in mism[:12]),'미개설 과목코드':' '.join(never[:20]),'시간표에만 있는 과목코드':' '.join(sorted(ttonly)[:30])})
w(OUT+'/단위별_과목표_시간표_대조.csv',list(rep[0].keys()),rep)
tot=sum(r['과목표 과목수'] for r in rep)
print('units',len(rep),'courses',tot,'2026 개설',sum(r['2026 개설'] for r in rep),'2025만',sum(r['2025만 개설'] for r in rep),'미개설',sum(r['2025~2026 미개설'] for r in rep),'이수구분 다름',sum(r['이수구분 다름'] for r in rep),'시간표에만',sum(r['시간표에만 있는 2026 과목'] for r in rep))
for r in sorted(rep,key=lambda r:-(r['2025~2026 미개설']+r['2025만 개설']))[:12]: print(r['단위'],r['시간표전공코드'],r['과목표 과목수'],r['2026 개설'],r['2025만 개설'],r['2025~2026 미개설'],r['이수구분 다름'],r['시간표에만 있는 2026 과목'])
print([ (r['단위'],r['이수구분 다른 과목'][:200]) for r in rep if r['이수구분 다름']][:10])

# 5. unsupported units from timetable
import hashlib
dirall=list(csv.DictReader(open(R+'/data-sources/school/교육과정표/전체_단위목록.csv',encoding='utf-8-sig')))
new=[]; summ=[]
MANUAL={'인테리어디자인학과(계약학과)':None,'한국언어문화교육':'O020','글로벌K비즈니스':'O030','영상엔터테인먼트':'O040','패션뷰티크리에이션':'O050','SW융합':'O060','글로벌벤처창업':'O070','스마트제조혁신컨설팅학과':'V080'}
SITE={'HmnArt':'hmnart','SclScn':'sclscn','Design':'design','Engineering':'engineering','CreCon':'crecon','futureplus':'futureplus','global':'global'}
for du in dirall:
    if du['변환용ID']: continue
    name=du['단위']; m=MANUAL.get(name, um.get(name))
    if m and m.startswith('?'): m=m[1:].split(',')[-1]
    mm=re.search(r'hansung\.ac\.kr/(\w+)/(\d+)/',du['출처URL']); uid=('dept-' if '학과' in name or du['단과대학']=='글로벌인재대학' else 'track-')+SITE.get(mm.group(1),mm.group(1).lower())+'-'+mm.group(2)
    if not m: summ.append((name,du['상태'],None,0)); continue
    cs={}
    for code,b in bycode.items():
        ts=[t for t in b if m in b[t]]
        if not ts: continue
        r=b[sorted(ts)[-1]][m]
        cat={CAT.get(b[t][m]['isu']) for t in ts}-{None}
        if not cat: continue
        o26=sorted({int(t[-1]) for t in ts if t.startswith('2026') and t[-1] in '12'}); o25=sorted({int(t[-1]) for t in ts if t.startswith('2025') and t[-1] in '12'})
        off=o26 or o25
        if not off: continue
        latest=CAT.get(r['isu']) or sorted(cat)[0]
        cs[code]={'단위ID':uid,'단위이름':name,'종류':'학과' if uid.startswith('dept-') else '트랙','소속':du['학부과'],'단과대학':du['단과대학'],'적용학번시작':'2023','적용학번끝':'','과목코드':code,'과목명':r['name'],'학점':r['hakjum'],'이수구분':latest,'개설학기':'·'.join(map(str,off)),'선수과목':'','출처':'https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp ['+m+'] '+('2026' if o26 else '2025')+' 시간표','_학년':r['haknean'],'_이수구분여럿':'/'.join(sorted(cat)) if len(cat)>1 else '','_2026개설':'O' if o26 else ''}
    order={'전공기초':0,'전공필수':1,'전공선택':2}
    lst=sorted(cs.values(),key=lambda x:(order[x['이수구분']],x['_학년'],x['과목코드']))
    new+=lst
    c=collections.Counter(x['이수구분'] for x in lst); cr=collections.Counter()
    for x in lst: cr[x['이수구분']]+=int(x['학점'] or 0)
    summ.append((name,du['상태'],m,len(lst),dict(c),dict(cr),sum(1 for x in lst if not x['_2026개설'])))
F=['단위ID','단위이름','종류','소속','단과대학','적용학번시작','적용학번끝','과목코드','과목명','학점','이수구분','개설학기','선수과목','출처']
w(OUT+'/미지원단위_시간표기준_변환용.csv',F,[{k:x[k] for k in F} for x in new])
w(OUT+'/미지원단위_시간표기준_참고.csv',F+['_학년','_이수구분여럿','_2026개설'],new)
print('unsupported units rows',len(new))
for s in summ: print(s)
