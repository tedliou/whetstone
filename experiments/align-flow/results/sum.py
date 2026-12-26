import csv,json,collections,subprocess
plan={x['id']:x for x in json.load(open('plan.json'))};B=127400
rows=list(csv.DictReader(open('log.csv')));arm=collections.defaultdict(lambda:collections.defaultdict(list))
per=collections.defaultdict(lambda:[0,0,0])
for r in rows:
  a=plan[r['id']]['a'];s={'ask1':'questions','flow1':'questions','flow2':'settle','lite2':'settle'}.get(r['stage'],r['stage'])
  arm[a][s].append((int(r['ms'])/1000,(int(r['tokens'])-B)/1000,int(r['tools'])))
for a in ['raw','ask','flow','lite']:
  print(a,{s:(len(v),round(sum(x[0] for x in v)/len(v)),round(sum(x[1] for x in v)/len(v))) for s,v in arm[a].items()}, 'mean total s',round(sum(x[0] for v in arm[a].values() for x in v)/9),'k tokens',round(sum(x[1] for v in arm[a].values() for x in v)/9))
import re
for a in ['raw','ask','flow','lite']:
  out=[]
  for i,x in plan.items():
    if x['a']!=a: continue
    g=lambda *c:subprocess.run(['git','-C',f'runs/{i}/repo',*c],capture_output=True,text=True).stdout
    base='origin/main' if False else g('rev-list','--max-parents=1','main').split()[0]
    start=g('merge-base','HEAD','main').strip() if a in('flow','lite') else subprocess.run(['git','-C',f'start/{x["p"]}','rev-parse','main'],capture_output=True,text=True).stdout.strip()
    t=p=d=0
    for l in g('diff','--numstat',start,'HEAD').splitlines():
      n,_,f=l.split('\t')
      if n=='-' or f=='SPEC.md':continue
      if re.match(r'tests?/',f):t+=int(n)
      elif f.endswith('.md'):d+=int(n)
      else:p+=int(n)
    out.append((x['p'],p,t,d))
  print(a,'product,test,doc lines avg',[round(sum(o[k] for o in out)/9) for k in(1,2,3)],{q:[round(sum(o[k] for o in out if o[0]==q)/3) for k in(1,2,3)] for q in('leave','shop','game')})
