import re,csv,hashlib,unicodedata,json,sys
N=lambda s:unicodedata.normalize('NFC',s)
R=sys.argv[1]
txt=open(R+'/data-sources/school/PDF_텍스트/비교과프로그램/2026학년도_HS학생성공_비교과_교육과정_가이드북.md',encoding='utf-8').read().splitlines()
rows=list(csv.DictReader(open(R+'/data-sources/school/비교과프로그램/2026_비교과프로그램_연간목록.csv',encoding='utf-8-sig')))
hdr=re.compile(r'^\s*(?:\d+\s+)?([^\s].*?)\s{2,}(02-\d{3,4}-\d{4}.*)$')
cur=None; lines=[]
for ln in txt:
    m=hdr.match(ln)
    if m and '프로그램명' not in ln: cur=re.sub(r'\s+',' ',m.group(1)).strip(); continue
    lines.append((cur,re.sub(r'\s+',' ',ln).strip()))
def idOf(d,n): return 'p26-'+hashlib.sha1(f"{N(d).strip()}|{N(n).strip()}".encode()).hexdigest()[:8]
pos=0; res=[]
for i,x in enumerate(rows):
    nm=N(x['프로그램명']).strip(); found=None
    for j in range(pos,len(lines)):
        if lines[j][1].startswith(nm) or (len(nm)>12 and lines[j][1].startswith(nm[:12])):
            found=lines[j][0]; pos=j+1; break
    res.append((i,x['운영부서'],found,nm))
diff=[r for r in res if r[2] and r[2]!=r[1]]
nf=[r for r in res if not r[2]]
print('diff',len(diff),'notfound',len(nf))
for r in diff: print(r)
for r in nf[:20]: print('NF',r)
json.dump([{'row':i+2,'프로그램명':nm,'지금운영부서':o,'고친운영부서':f,'oldId':idOf(o,nm),'newId':idOf(f,nm)} for i,o,f,nm in diff],open(sys.argv[2],'w',encoding='utf-8'),ensure_ascii=False,indent=1)
