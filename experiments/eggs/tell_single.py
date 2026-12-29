import json, collections, sys
R=[json.loads(l) for l in open("scratchpad/single-fresh.jsonl")]
for k in ("random","graft"):
    G=[r for r in R if r["kind"]==k]; ok=[r for r in G if r["fresh"] is not None]
    pos=[r for r in ok if r["fresh"]>0]
    print(k,len(G),"too dense/dead at 512:",len(G)-len(ok),"pure machines:",len(ok)-len(pos),"fresh>1%:",sum(r["fresh"]>.01 for r in ok), "fresh>0 in last quarter",sum(r["parts"][3]>0 for r in ok))
    print("  parents",collections.Counter(r.get("parent") for r in G).most_common(8)) if k=="graft" else None
seen=set(); o=[]
for r in sorted((r for r in R if r["fresh"] and r["parts"][3]>0),key=lambda r:-r["fresh"]):
    o.append(r)
print(len(o))
for r in o[:40]: print(r["kind"],r.get("parent"),r.get("egg"),r.get("mirrored"),round(r.get("density",0),2),"fresh",round(r["fresh"],4),r["parts"],r["pops"],r["box"],r["rule"][-1])
json.dump(o,open("scratchpad/single-top.json","w"))
