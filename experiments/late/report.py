import json, sys
import numpy as np
R=[json.loads(l) for l in open(sys.argv[1])]
ok=[r for r in R if r["fresh"] is not None]
print("measured",len(R),"dead or crowded by 4700:",len(R)-len(ok))
for b in (False,True):
    f=np.array([r["fresh"] for r in ok if r["bred"]==b and r["name"]!="C9"])
    print("bred" if b else "random",len(f),"quantiles 25 50 75 90 99 max",np.quantile(f,[.25,.5,.75,.9,.99,1]).round(3),"exactly 0:",round((f==0).mean(),2),"above .3:",int((f>.3).sum()),"above .5:",int((f>.5).sum()))
g=sorted((r for r in ok if r["things"]>=5 and r["big"]<.5 and r["alive"]<=.03*65536 and r["end"]>40),key=lambda r:-r["fresh"])
for r in g[:24]: print(r["name"],r["fresh"],"alive",r["a1000"],r["alive"],"things",r["things"],round(r["big"],2),r["category"],"bred" if r["bred"] else "random")
json.dump(g[:24],open(sys.argv[1].replace(".jsonl","-top.json"),"w"))
