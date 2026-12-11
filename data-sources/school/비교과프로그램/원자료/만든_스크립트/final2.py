import json, csv, re, unicodedata, difflib, collections, os
H=os.environ['HOME']; R=H+'/mnt/HDH/hdh'; EXT=H+'/mnt/HDH/학교자료_추가'
N=lambda s: unicodedata.normalize('NFC',s or '')
AX=['창의력','융합능력','자기관리능력','대인관계능력','글로벌 소통능력','글로벌 시민의식']
src=json.load(open(EXT+'/hdh_hsportal_all_2025-02_2026-11.json',encoding='utf-8'))
rows=[dict(zip(src['cols'],r)) for r in src['rows']]
def opdate(r):
    m=re.search(r'(\d{4})\.(\d{2})\.(\d{2})',r['operate'] or r['apply'] or ''); return '-'.join(m.groups()) if m else ''
for r in rows:
    r['op']=opdate(r); r['w']=[float(r['c%d'%i] or 0) for i in range(1,7)]
    t=r['title']
    y=None
    if re.search(r'2026|(^|\D)26\s*[-년학]|[\'’]26',t): y=2026
    elif re.search(r'2025|(^|\D)25\s*[-년학]|[\'’]25',t): y=2025
    # 학년도: 3월~다음해 2월
    if y is None and r['op']:
        yy,mm=int(r['op'][:4]),int(r['op'][5:7]); y=yy if mm>=3 else yy-1
    elif y is not None and r['op']:
        yy,mm=int(r['op'][:4]),int(r['op'][5:7]); ay=yy if mm>=3 else yy-1
        # 제목 연도와 운영 학년도가 다르면 제목을 따른다(예: 2025-동계는 2026.1 운영)
    r['ay']=y
def key1(name):
    s=N(name); s=re.sub(r'^\s*(\[[^\]]*\]\s*)+','',s)
    s=re.sub(r'^(20)?2[56](학년도|년도|년)?\s*(-\s*)?((\d)\s*(학기)?|동계|하계|여름|겨울)?(\s*(\d)학기)?(\s*(동계|하계|여름|겨울))?','',s)
    return re.sub(r'[^0-9A-Za-z가-힣]','',s).lower()
def key2(name):
    s=N(name); s=re.sub(r'\[[^\]]*\]','',s); s=re.sub(r'\((?:20)?2[56][^)]*\)','',s)
    s=re.sub(r"['’]?(20)?2[56]\s*(학년도|학년|년도|년)?\s*(-\s*\d)?",'',s)
    s=re.sub(r'(상상더학기|하계|동계|여름방학|겨울방학|여름|겨울|전반기|후반기|방중)','',s)
    s=re.sub(r'\d\s*학기','',s); s=re.sub(r'\(?제?\s*\d+\s*(회|기|차)\)?','',s); s=re.sub(r'\d+\s*차','',s)
    s=re.sub(r'(인재인증|대플|재맞고|졸특)','',s)
    return re.sub(r'[^0-9A-Za-z가-힣]','',s).lower()
def toks(s): return set(re.findall(r'[가-힣A-Za-z]{2,}',N(s)))-{'행정부서','센터','대학','학부','학과','트랙'}
def deptok(a,b):
    a2=re.sub(r'\s','',N(a)); b2=re.sub(r'\s','',N(b))
    if not a2 or not b2: return False
    return a2 in b2 or b2 in a2 or bool(toks(a)&toks(b))
for r in rows: r['k1']=key1(r['title']); r['k2']=key2(r['title'])
P26=[r for r in rows if r['ay']==2026]; P25=[r for r in rows if r['ay']==2025]
annual=list(csv.DictReader(open(R+'/data-sources/extracurricular/2026_비교과프로그램_연간목록.csv',encoding='utf-8-sig')))
fixd={f['row']:f['고친운영부서'] for f in json.load(open(EXT+'/운영부서_정정_2026-11-26.json',encoding='utf-8'))}
for k,a in enumerate(annual,start=2):
    if k in fixd: a['운영부서']=fixd[k]
EXCLUDE={'2026년도 1학기 인공지능을 활용한 기초통계','2026 대학연합 HSP 성과공유대회 참관','2026-2) 기초학문 가차확산 프로그램 [인문학살롱]','2026-1학기 공공행정트랙, 법&정책트랙 3차 현장견학','제3회 역사문화큐레이션트랙, 역사콘텐츠트랙 답사 후기 공모전','2026년 1학기 국제무역트랙&글로벌비즈니스트랙 연합MT','2026년 일학습병행','스마트제조혁신컨설팅학과 2026 재학생 Workshop'}
MANUAL={'[인재인증] 2026 온라인 신입생 오리엔테이션':['13685']}
byid={r['id']:r for r in rows}
def find(pool,name,dept):
    k1,k2=key1(name),key2(name)
    m=[r for r in pool if k1 and r['k1']==k1]; how='이름 같음'
    if not m: m=[r for r in pool if k2 and r['k2']==k2]; how='연도·학기·차수 뗀 이름 같음'
    if not m and len(k2)>=4:
        c=[r for r in pool if len(r['k2'])>=4 and (k2 in r['k2'] or r['k2'] in k2) and deptok(dept,r['sub']+' '+r['dept'])]
        if c:
            best=min(abs(len(r['k2'])-len(k2)) for r in c); m=[r for r in c if abs(len(r['k2'])-len(k2))==best]; how='이름 포함+운영부서 같음'
    if not m and len(k2)>=4:
        sc=[(difflib.SequenceMatcher(None,k2,r['k2']).ratio(),r) for r in pool if deptok(dept,r['sub']+' '+r['dept'])]
        sc=[x for x in sc if x[0]>=0.8]
        if sc:
            best=max(x[0] for x in sc); m=[r for s,r in sc if s>=best-0.02]; how='비슷한 이름+운영부서 같음(%.2f)'%best
    if len(m)>1:
        md=[r for r in m if deptok(dept,r['sub']+' '+r['dept'])]
        if md: m=md
    return m,how
def sm(t):
    x=re.search(r'(?:20)?2[56]\s*-\s*([12])(?!\d)',t) or re.search(r'([12])\s*학기',t)
    return x.group(1) if x else None
out=[]; stat=collections.Counter(); used=collections.defaultdict(list)
for a in annual:
    name=N(a['프로그램명']).strip(); dept=N(a['운영부서']).strip(); m=[]; how=''; year=''
    if name in MANUAL: m=[byid[i] for i in MANUAL[name] if i in byid]; how='직접 확인해 맞춤'; year='2026'
    elif name not in EXCLUDE:
        m,how=find(P26,name,dept); year='2026'
        if not m or sum(sum(r['w']) for r in m)==0:
            m2,how2=find(P25,name,dept)
            if m2 and sum(sum(r['w']) for r in m2)>0: m,how,year=m2,how2,'2025'
    w=[0]*6
    for r in m:
        for i in range(6): w[i]+=r['w'][i]
        used[r['id']].append(name)
    tot=sum(w)
    if not m: how='못 찾음'+('(이름이 비슷한 다른 프로그램만 있음)' if name in EXCLUDE else ''); year=''
    else:
        if year=='2025': how+=' / 전년도(2025) 운영분'
        elif sm(name) and not any(sm(r['title'])==sm(name) for r in m) and any(sm(r['title']) for r in m): how+=' / 다른 학기 운영분'
        if tot==0: how+=' / 학교 역량 지수 0'
    stat[('2026' if year=='2026' else '2025' if year=='2025' else '못 찾음')+(' 지수0' if m and tot==0 else '')]+=1
    grades=sorted({r.get('grade','') for r in m if r.get('grade')})
    out.append({'영역':a['영역'],'운영부서':dept,'프로그램명':name,'중분류':a['중분류'],'학기':a['학기'],
      '실제핵심역량':'·'.join(AX[i] for i in range(6) if w[i]>0) if m and tot>0 else '',
      **{AX[i]+'(%)':(round(w[i]/tot*100) if tot>0 else '') for i in range(6)},
      '기준연도':year if (m and tot>0) else '','인재인증(시스템)':'Y' if any(r['certified']==1 for r in m) else ('' if not m else 'N'),
      '모집대상(시스템)':' | '.join(sorted({r['target'] for r in m if r['target']})),'학년(시스템)':' | '.join(grades),
      '맞춘방법':how,'스마트자기관리시스템번호':' '.join(r['id'] for r in m),'스마트자기관리시스템제목':' | '.join(r['title'] for r in m)})
def wcsv(path,fields,data):
    with open(path,'w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields,lineterminator='\n'); w.writeheader(); w.writerows(data)
F1=list(out[0].keys())
full=[]
for r in sorted(rows,key=lambda r:int(r['id'])):
    if r['ay'] not in (2025,2026): continue
    full.append({'프로그램번호':r['id'],'학년도':r['ay'],'프로그램명':r['title'],'운영부서':r['sub'] or r['dept'],'분류':r['category'],'신청단위':r['type'],'모집대상':r['target'],'학년/성별':r.get('grade',''),
      '비교과포인트':r['pts'],'신청기간':r['apply'],'운영기간':r['operate'],'회차수':r['sessions'],'핵심역량':'·'.join(AX[i] for i in range(6) if r['w'][i]>0),
      **{a+'(지수)':('%g'%r['w'][i]) for i,a in enumerate(AX)},'인재인증':'Y' if r['certified']==1 else '','연간목록 프로그램':' | '.join(sorted(set(used.get(r['id'],[])))),
      '상세주소':'https://hsportal.hansung.ac.kr/ko/program/all/view/'+r['id']})
for base in [EXT+'/extracurricular', EXT+'/school_비교과프로그램']:
    wcsv(base+'/연간목록_실제역량_매칭_2026-11-27.csv',F1,out)
    wcsv(base+'/스마트자기관리시스템_2025-2026_전체_역량_2026-11-27.csv',list(full[0].keys()),full)
print('rows',len(rows),'ay2026',len(P26),'ay2025',len(P25),'annual',len(annual),dict(stat))
progs=json.load(open(R+'/src/data/extracurricular/programs.json',encoding='utf-8'))['programs']
est={N(p['name']).strip() for p in progs if 'competencies' in (p.get('_unverified') or [])}
f26=sum(1 for o in out if o['프로그램명'] in est and o['실제핵심역량'] and o['기준연도']=='2026'); f25=sum(1 for o in out if o['프로그램명'] in est and o['실제핵심역량'] and o['기준연도']=='2025')
print('estimated',len(est),'replaced 2026',f26,'2025',f25,'remain',len(est)-f26-f25)
json.dump({'stat':dict(stat),'est':len(est),'f26':f26,'f25':f25,'rows':len(rows),'p26':len(P26),'p25':len(P25)},open(H+'/work/final2_stat.json','w'),ensure_ascii=False)
