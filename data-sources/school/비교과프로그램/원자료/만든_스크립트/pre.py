import json,os,re,csv,collections,unicodedata
H=os.environ['HOME']; OUT=H+'/mnt/HDH/학교자료_추가/시간표'
p=json.load(open(OUT+'/hdh_prereq_2026.json',encoding='utf-8'))['rows']
d=json.load(open(OUT+'/hdh_timetable_2025_2026.json',encoding='utf-8'))
def nk(x):
    x=unicodedata.normalize('NFKC',x or '')
    for a,b in (('Ⅰ','1'),('Ⅱ','2'),('Ⅲ','3'),('Ⅳ','4')): x=x.replace(a,b)
    x=re.sub(r'(?<![A-Za-z])III(?![A-Za-z])','3',x); x=re.sub(r'(?<![A-Za-z])II(?![A-Za-z])','2',x); x=re.sub(r'(?<=[가-힣\s])I(?![A-Za-z])','1',x)
    return re.sub(r'[^0-9A-Za-z가-힣]','',x).lower()
code_maj=collections.defaultdict(set); names={}; isMajor=set()
for k,v in d['rows'].items():
    t,m=k.split('|')
    for r in v:
        code_maj[r['code']].add(m); names[r['code']]=r['name']
        if r['isu'] in ('전기','전필','전선'): isMajor.add(r['code'])
by_name=collections.defaultdict(set)
for c,n in names.items():
    if c in isMajor or c.startswith(('CT','GEN','REQ')): by_name[nk(n)].add(c)
NONE=re.compile(r'^(없음|없습니다|없다|해당 ?없음|해당사항 ?없음|특별히 없음|x|-+|none|n/?a|no|무|없 음|\.|선수과목 ?없음|별도의 선수과목 없음|없음\.|해당없음\.?)$',re.I)
rows=[]; stat=collections.Counter()
for r in p:
    s=r['sunsu'].strip(); kind=''; found=[]
    if not s: kind='비어 있음'
    elif NONE.match(s) or re.match(r'^(선수 ?과목(은|이)? ?)?(특별히 |별도로 |따로 |필수 )?(선수과목(은|이)? )?없(음|습니다|다|으며|으나)',s) or re.match(r'^(there (are|is) no|no (special |specific |particular )?(pre)?requi|none)',s,re.I): kind='없음'
    else:
        ks=nk(s); mine=code_maj.get(r['code'],set())
        cand=[]
        for nm,codes in by_name.items():
            if len(nm)>=3 and nm in ks:
                cs=[c for c in codes if c!=r['code']]
                if not cs: continue
                same=[c for c in cs if code_maj[c]&mine]
                cand.append((nm,same or cs,bool(same)))
        cand=[c for c in cand if not any(c[0]!=o[0] and c[0] in o[0] for o in cand)]
        for nm,cs,same in cand:
            if len(cs)==1: found.append((cs[0],names[cs[0]],'같은 전공' if same else '다른 전공'))
            else: found.append(('?'+'/'.join(sorted(cs)[:4]),names[sorted(cs)[0]],'과목코드 여럿'))
        kind='과목 찾음' if found and all(not f[0].startswith('?') for f in found) else ('일부만 찾음' if found else '글로만 있음')
    stat[kind]+=1
    rows.append({'과목코드':r['code'],'과목명':r['name'] or names.get(r['code'],''),'확인한 학기':('2026-'+r['term'][-1]) if r['term'] else '','선수과목(수업계획서 원문)':s,'분류':kind,'찾은 선수과목 코드':' '.join(f[0] for f in found),'찾은 선수과목 이름':' | '.join(f[1] for f in found),'찾은 곳':' | '.join(f[2] for f in found),'수강대상(원문)':r['daesang'],'캡스톤':r['capstone']})
with open(OUT+'/선수과목_수업계획서_2026.csv','w',encoding='utf-8-sig',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0].keys()),lineterminator='\n'); w.writeheader(); w.writerows(rows)
print(len(rows),stat)
import random; random.seed(1)
for r in random.sample([x for x in rows if x['분류']=='과목 찾음'],12): print('OK',r['과목명'],'<=',r['선수과목(수업계획서 원문)'][:50],'=>',r['찾은 선수과목 이름'],r['찾은 곳'])
for r in random.sample([x for x in rows if x['분류']=='글로만 있음'],10): print('TXT',r['과목명'],'<=',r['선수과목(수업계획서 원문)'][:70])
