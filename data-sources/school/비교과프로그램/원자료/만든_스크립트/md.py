import re,json,os,csv,collections,unicodedata
H=os.environ['HOME']; EXT=H+'/mnt/HDH/학교자료_추가'
t=open(EXT+'/학사안내/학교홈페이지_학사안내_원문_2026-11-27.md',encoding='utf-8').read()
s=t[t.index('## Micro Degree과정'):t.index('## 학석사연계과정')]
lines=[l.strip() for l in s.splitlines()]
mds=[]
for i,l in enumerate(lines):
    if l.startswith('과목구성'):
        # walk back: 소개, (유형), name
        j=i-1
        while j>0 and not re.match(r'^\(유형',lines[j]): j-=1
        name=lines[j-1]; typ=lines[j]
        mds.append({'name':name,'type':typ,'courses':[c.strip() for c in re.split(r',\s*',l.split(':',1)[1]) if c.strip()]})
print(len(mds))
d=json.load(open(EXT+'/시간표/hdh_timetable_2025_2026.json',encoding='utf-8'))
def nk(x):
    x=unicodedata.normalize('NFKC',x)
    for a,b in (('Ⅰ','1'),('Ⅱ','2'),('Ⅲ','3')): x=x.replace(a,b)
    return re.sub(r'[^0-9A-Za-z가-힣]','',x).lower()
idx=collections.defaultdict(dict)
for k,v in d['rows'].items():
    term=k.split('|')[0]
    for r in v:
        e=idx[nk(r['name'])].setdefault(r['code'],{'name':r['name'],'hakjum':r['hakjum'],'terms':set(),'isu':set()})
        e['terms'].add(term); e['isu'].add(r['isu'])
out=[]; ok=0
for m in mds:
    allfound=True
    for c in m['courses']:
        hit=idx.get(nk(c),{})
        if len(hit)==1:
            code,e=next(iter(hit.items())); out.append({'MD과정':m['name'],'유형':m['type'],'과목명(학교 페이지)':c,'과목코드':code,'시간표 과목명':e['name'],'학점':e['hakjum'],'개설학기(2025~2026)':' '.join(sorted(e['terms'])),'이수구분(시간표)':'/'.join(sorted(e['isu'])),'비고':''})
        else:
            allfound=False; out.append({'MD과정':m['name'],'유형':m['type'],'과목명(학교 페이지)':c,'과목코드':'','시간표 과목명':'','학점':'','개설학기(2025~2026)':'','이수구분(시간표)':'','비고':'시간표에 없음' if not hit else '같은 이름 과목코드 여럿: '+' '.join(sorted(hit))})
    ok+=allfound
with open(EXT+'/시간표/마이크로디그리_과목코드_2026.csv','w',encoding='utf-8-sig',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(out[0].keys()),lineterminator='\n'); w.writeheader(); w.writerows(out)
print('MD',len(mds),'all courses coded',ok,'rows',len(out),'coded',sum(1 for o in out if o['과목코드']))
for m in mds: print(m['name'],'|',m['type'],'|',[ (c,'O' if len(idx.get(nk(c),{}))==1 else 'X') for c in m['courses']])
