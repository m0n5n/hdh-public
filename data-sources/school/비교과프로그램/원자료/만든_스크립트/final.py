import json, csv, re, unicodedata, difflib, collections, os, io, sys
H=os.environ['HOME']; R=H+'/mnt/HDH/hdh'; EXT=H+'/mnt/HDH/학교자료_추가'
N=lambda s: unicodedata.normalize('NFC',s or '')
AX=['창의력','융합능력','자기관리능력','대인관계능력','글로벌 소통능력','글로벌 시민의식']
srcs=[json.load(open(EXT+'/hdh_hsportal_competency_2026.json',encoding='utf-8'))]
if os.path.exists(EXT+'/hdh_hsportal_competency_2026_extra.json'): srcs.append(json.load(open(EXT+'/hdh_hsportal_competency_2026_extra.json',encoding='utf-8')))
rows={}
for s in srcs:
    for r in s['rows']:
        d=dict(zip(s['cols'],r)); d['from']=s.get('label','keyword=2026'); rows.setdefault(d['id'],d)
rows=list(rows.values()); rows.sort(key=lambda r:int(r['id']))
def key1(name):
    s=N(name); s=re.sub(r'^\s*(\[[^\]]*\]\s*)+','',s)
    s=re.sub(r'^(20)?26(학년도|년도|년)?\s*(-\s*)?((\d)\s*(학기)?|동계|하계|여름|겨울)?(\s*(\d)학기)?(\s*(동계|하계|여름|겨울))?','',s)
    return re.sub(r'[^0-9A-Za-z가-힣]','',s).lower()
def key2(name):
    s=N(name); s=re.sub(r'\[[^\]]*\]','',s); s=re.sub(r'\((?:20)?2[56][^)]*\)','',s)
    s=re.sub(r'(20)?2[56]\s*(학년도|학년|년도|년)?\s*(-\s*\d)?','',s)
    s=re.sub(r'(상상더학기|하계|동계|여름방학|겨울방학|여름|겨울|전반기|후반기|방중)','',s)
    s=re.sub(r'\d\s*학기','',s); s=re.sub(r'\(?제?\s*\d+\s*(회|기|차)\)?','',s); s=re.sub(r'\d+\s*차','',s)
    s=re.sub(r'(인재인증|대플|재맞고)','',s)
    return re.sub(r'[^0-9A-Za-z가-힣]','',s).lower()
def toks(s): return set(re.findall(r'[가-힣A-Za-z]{2,}',N(s)))-{'행정부서','센터','대학','학부','학과','트랙'}
def deptok(a,b):
    a2=re.sub(r'\s','',N(a)); b2=re.sub(r'\s','',N(b))
    if not a2 or not b2: return False
    return a2 in b2 or b2 in a2 or bool(toks(a)&toks(b))
is2026=lambda r: bool(re.search(r'2026|(^|\D)26[-년학]',r['title'])) or '2026.' in (r['apply']+r['operate'])
rows=[r for r in rows if is2026(r) and not re.search(r'(^|\D)(20)?25\s*[-학년]',r['title'])]
for r in rows:
    r['k1']=key1(r['title']); r['k2']=key2(r['title']); r['w']=[float(r['c%d'%i] or 0) for i in range(1,7)]
annual=list(csv.DictReader(open(R+'/data-sources/extracurricular/2026_비교과프로그램_연간목록.csv',encoding='utf-8-sig')))
fixd={f['row']:f['고친운영부서'] for f in json.load(open(H+'/work/deptfix.json',encoding='utf-8'))}
for k,a in enumerate(annual,start=2):
    if k in fixd: a['운영부서']=fixd[k]
out=[]; stat=collections.Counter(); used=collections.defaultdict(list)
EXCLUDE={'2026-2) 기초학문 가차확산 프로그램 [인문학살롱]','2026-1학기 공공행정트랙, 법&정책트랙 3차 현장견학','제3회 역사문화큐레이션트랙, 역사콘텐츠트랙 답사 후기 공모전','2026년 1학기 국제무역트랙&글로벌비즈니스트랙 연합MT','2026년 일학습병행','스마트제조혁신컨설팅학과 2026 재학생 Workshop'}
MANUAL={'[인재인증] 2026 온라인 신입생 오리엔테이션':['13685']}
byid={r['id']:r for r in rows}
sem=lambda t: (re.search(r'(?:20)?26\s*-\s*([12])(?!\d)|([12])\s*학기',t) or [None])
for a in annual:
    name=N(a['프로그램명']).strip(); dept=N(a['운영부서']).strip(); k1,k2=key1(name),key2(name)
    if name in EXCLUDE:
        out.append({'영역':a['영역'],'운영부서':dept,'프로그램명':name,'중분류':a['중분류'],'학기':a['학기'],'실제핵심역량':'',**{AX[i]+'(%)':'' for i in range(6)},'인재인증(시스템)':'','맞춘방법':'못 찾음(이름이 비슷한 다른 프로그램만 있음)','스마트자기관리시스템번호':'','스마트자기관리시스템제목':''}); stat['못 찾음']+=1; continue
    if name in MANUAL:
        m=[byid[i] for i in MANUAL[name] if i in byid]; how='직접 확인해 맞춤'
    else:
        m=[r for r in rows if k1 and r['k1']==k1]; how='이름 같음'
    if not m: m=[r for r in rows if k2 and r['k2']==k2]; how='연도·학기·차수 뗀 이름 같음'
    if not m and len(k2)>=4:
        c=[r for r in rows if len(r['k2'])>=4 and (k2 in r['k2'] or r['k2'] in k2) and deptok(dept,r['sub']+' '+r['dept'])]
        if c:
            best=min(abs(len(r['k2'])-len(k2)) for r in c); m=[r for r in c if abs(len(r['k2'])-len(k2))==best]; how='이름 포함+운영부서 같음'
    if not m and len(k2)>=4:
        m=[r for r in rows if len(r['k2'])>=4 and (k2 in r['k2'] or r['k2'] in k2) and deptok(dept,r['sub']+' '+r['dept'])]; how='이름 포함+운영부서 같음'
    if not m and len(k2)>=4:
        sc=[(difflib.SequenceMatcher(None,k2,r['k2']).ratio(),r) for r in rows if deptok(dept,r['sub']+' '+r['dept'])]
        sc=[x for x in sc if x[0]>=0.8]
        if sc:
            best=max(x[0] for x in sc); m=[r for s,r in sc if s>=best-0.02]; how='비슷한 이름+운영부서 같음(%.2f)'%best
    if len(m)>1:
        md=[r for r in m if deptok(dept,r['sub']+' '+r['dept'])]
        if md: m=md
    w=[0]*6
    for r in m:
        for i in range(6): w[i]+=r['w'][i]
        used[r['id']].append(name)
    tot=sum(w)
    def sm(t):
        x=re.search(r'(?:20)?26\s*-\s*([12])(?!\d)',t) or re.search(r'([12])\s*학기',t)
        return x.group(1) if x else None
    if m and sm(name) and any(sm(r['title']) and sm(r['title'])!=sm(name) for r in m) and not any(sm(r['title'])==sm(name) for r in m): how+=' / 다른 학기 운영분'
    if not m: how='못 찾음'
    elif tot==0: how+=' / 학교 역량 지수 0'
    stat[how.split('(')[0].split(' / ')[0]]+=1
    out.append({'영역':a['영역'],'운영부서':dept,'프로그램명':name,'중분류':a['중분류'],'학기':a['학기'],
      '실제핵심역량':'·'.join(AX[i] for i in range(6) if w[i]>0) if m and tot>0 else '',
      **{AX[i]+'(%)':(round(w[i]/tot*100) if tot>0 else '') for i in range(6)},
      '인재인증(시스템)':'Y' if any(r['certified']==1 for r in m) else ('' if not m else 'N'),
      '맞춘방법':how,'스마트자기관리시스템번호':' '.join(r['id'] for r in m),'스마트자기관리시스템제목':' | '.join(r['title'] for r in m)})
def wcsv(path,fields,data):
    with open(path,'w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields,lineterminator='\n'); w.writeheader(); w.writerows(data)
F1=['영역','운영부서','프로그램명','중분류','학기','실제핵심역량']+[a+'(%)' for a in AX]+['인재인증(시스템)','맞춘방법','스마트자기관리시스템번호','스마트자기관리시스템제목']
full=[]
for r in rows:
    full.append({'프로그램번호':r['id'],'프로그램명':r['title'],'운영부서':r['sub'] or r['dept'],'분류':r['category'],'신청단위':r['type'],'모집대상':r['target'],
      '비교과포인트':r['pts'],'신청기간':r['apply'],'운영기간':r['operate'],'회차수':r['sessions'],
      '핵심역량':'·'.join(AX[i] for i in range(6) if r['w'][i]>0),
      **{a+'(지수)':(('%g'%r['w'][i])) for i,a in enumerate(AX)},
      '인재인증':'Y' if r['certified']==1 else '','연간목록 프로그램':' | '.join(sorted(set(used.get(r['id'],[])))),
      '상세주소':'https://hsportal.hansung.ac.kr/ko/program/all/view/'+r['id']})
F2=list(full[0].keys())
for base in [EXT+'/extracurricular', EXT+'/school_비교과프로그램']:
    wcsv(base+'/연간목록_실제역량_매칭_2026-11-26.csv',F1,out)
    wcsv(base+'/스마트자기관리시스템_2026_전체_역량_2026-11-26.csv',F2,full)
print('hsportal rows',len(rows),'annual',len(annual),dict(stat))
progs=json.load(open(R+'/src/data/extracurricular/programs.json',encoding='utf-8'))['programs']
est={N(p['name']).strip() for p in progs if 'competencies' in (p.get('_unverified') or [])}
fix=sum(1 for o in out if o['프로그램명'] in est and o['실제핵심역량'])
print('estimated',len(est),'replaced',fix,'remain',len(est)-fix)
json.dump({'stat':stat,'est':len(est),'fix':fix,'rows':len(rows)},open(H+'/work/final_stat.json','w'),ensure_ascii=False)
