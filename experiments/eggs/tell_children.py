from common import *
from collections import defaultdict
import statistics as st
R=[json.loads(l) for l in open(OUT/"children.jsonl")]
P={r["parent"]:r for r in R if r["way"]=="parent"}
G=defaultdict(list)
for r in R: G[r["parent"],r["way"],r["flips"]].append(r)
def last(r): return bool(r.get("later")) and len(r["later"])==3 and (r["later"][2][1] or 0)>0
print("lasting: still new shapes at ticks 2900 to 3000 and at most 8 % alive")
for k,v in sorted(G.items()):
    p=P.get(k[0],{})
    print(f"{k[0]:15}{k[1]:7}{k[2]:2} n {len(v):3} hatch {sum(r['hatches'] for r in v):3} good {sum(bool(r.get('good')) for r in v):3} same as parent until 236 {sum(r.get('look')==p.get('look') for r in v if 'look' in r):3} lasting {sum(map(last,v)):3}", k[1]=="parent" and (v[0].get("fresh"),v[0].get("later")) or "")
