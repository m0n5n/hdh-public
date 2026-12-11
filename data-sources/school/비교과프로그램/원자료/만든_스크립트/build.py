import json, csv, re, unicodedata, difflib, collections, sys
R='/'.join([__import__('os').environ['HOME'],'mnt/HDH/hdh'])
src=json.load(open(__import__('os').environ['HOME']+'/mnt/HDH/학교자료_추가/hdh_hsportal_competency_2026.json',encoding='utf-8'))
AX=['창의력','융합능력','자기관리능력','대인관계능력','글로벌 소통능력','글로벌 시민의식']
IDS=['creativity','convergence','self-management','interpersonal','global-communication','global-citizenship']
cols=src['cols']; rows=[dict(zip(cols,r)) for r in src['rows']]
N=lambda s: unicodedata.normalize('NFC',s or '')
def key1(name):  # repo nameKey
    s=N(name)
    s=re.sub(r'^\s*(\[[^\]]*\]\s*)+','',s)
    s=re.sub(r'^(20)?26(학년도|년도|년)?\s*(-\s*)?((\d)\s*(학기)?|동계|하계|여름|겨울)?(\s*(\d)학기)?(\s*(동계|하계|여름|겨울))?','',s)
    return re.sub(r'[^0-9A-Za-z가-힣]','',s).lower()
def key2(name):  # extended
    s=N(name)
    s=re.sub(r'\[[^\]]*\]','',s)
    s=re.sub(r'\((?:20)?2[56][^)]*\)','',s)
    s=re.sub(r'(20)?2[56]\s*(학년도|년도|년)?\s*(-\s*\d)?','',s)
    s=re.sub(r'(상상더학기|하계|동계|여름방학|겨울방학|여름|겨울|전반기|후반기)','',s)
    s=re.sub(r'\d\s*학기','',s)
    s=re.sub(r'\(?제?\s*\d+\s*(회|기|차)\)?','',s)
    s=re.sub(r'\d+\s*차','',s)
    s=re.sub(r'(인재인증|대플|재맞고)','',s)
    return re.sub(r'[^0-9A-Za-z가-힣]','',s).lower()
def deptok(a,b):
    a=re.sub(r'\s','',N(a)); b=re.sub(r'\s','',N(b))
    if not a or not b: return False
    return a in b or b in a or bool(set(re.findall(r'[가-힣A-Za-z]{2,}',N(a)))&set(re.findall(r'[가-힣A-Za-z]{2,}',N(b))))
for r in rows:
    r['k1']=key1(r['title']); r['k2']=key2(r['title'])
    w=[float(r['c%d'%i] or 0) for i in range(1,7)]; r['w']=w
annual=list(csv.DictReader(open(R+'/data-sources/school/비교과프로그램/2026_비교과프로그램_연간목록.csv',encoding='utf-8-sig')))
progs=json.load(open(R+'/src/data/extracurricular/programs.json',encoding='utf-8'))['programs']
byname=collections.defaultdict(list)
for p in progs: byname[N(p['name'])].append(p)
out=[]; stat=collections.Counter()
for a in annual:
    name=N(a['프로그램명']); dept=N(a['운영부서'])
    k1,k2=key1(name),key2(name)
    m=[r for r in rows if r['k1']==k1 and k1]; how='이름 같음'
    if not m: m=[r for r in rows if r['k2']==k2 and k2]; how='연도·학기·차수 뗀 이름 같음'
    if not m and len(k2)>=4:
        m=[r for r in rows if len(r['k2'])>=4 and (k2 in r['k2'] or r['k2'] in k2) and deptok(dept,r['sub']+' '+r['dept'])]; how='이름 포함+부서 같음'
    if not m and len(k2)>=4:
        sc=[(difflib.SequenceMatcher(None,k2,r['k2']).ratio(),r) for r in rows if deptok(dept,r['sub']+' '+r['dept'])]
        sc=[x for x in sc if x[0]>=0.8]
        if sc:
            best=max(x[0] for x in sc); m=[r for s,r in sc if s>=best-0.02]; how='비슷한 이름(%.2f)+부서 같음'%best
    # if multiple and some share dept, prefer those
    if len(m)>1:
        md=[r for r in m if deptok(dept,r['sub']+' '+r['dept'])]
        if md: m=md
    w=[0]*6
    for r in m:
        for i in range(6): w[i]+=r['w'][i]
    real=[AX[i] for i in range(6) if w[i]>0]
    tot=sum(w)
    p=byname.get(name,[None])[0]
    est=[{'creativity':'창의력','convergence':'융합능력','self-management':'자기관리능력','interpersonal':'대인관계능력','global-communication':'글로벌 소통능력','global-citizenship':'글로벌 시민의식'}[c] for c in (p['competencies'] if p else [])]
    estimated = bool(p and 'competencies' in (p.get('_unverified') or []))
    if not m: how='못 찾음'
    elif tot==0: how+=' (학교 역량 0)'
    stat[how.split('(')[0].strip() if m else '못 찾음']+=1
    out.append({'영역':a['영역'],'운영부서':dept,'프로그램명':name,'중분류':a['중분류'],'학기':a['학기'],'programId':p['id'] if p else '',
      '지금역량(HDH추정이면 추정)':'·'.join(est)+(' (추정)' if estimated else ''),
      '실제핵심역량':'·'.join(real) if m and tot>0 else '',
      **{AX[i]+'(%)':(round(w[i]/tot*100) if tot>0 else '') for i in range(6)},
      '맞춘방법':how,'스마트자기관리시스템번호':' '.join(r['id'] for r in m),'스마트자기관리시스템제목':' | '.join(r['title'] for r in m)})
json.dump({'out':out,'stat':stat},open(__import__('os').environ['HOME']+'/work/match.json','w',encoding='utf-8'),ensure_ascii=False)
print(len(annual),dict(stat))
est_total=sum(1 for o in out if '(추정)' in o['지금역량(HDH추정이면 추정)'])
est_fixed=sum(1 for o in out if '(추정)' in o['지금역량(HDH추정이면 추정)'] and o['실제핵심역량'])
print('estimated',est_total,'fixable',est_fixed)
used=set(i for o in out for i in o['스마트자기관리시스템번호'].split())
print('hsportal used',len(used),'of',len(rows))
