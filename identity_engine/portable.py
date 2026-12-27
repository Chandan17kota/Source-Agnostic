"""Build the nine embedded explorer groups when compressed TSVs are unavailable."""
import json
from collections import Counter
from .groups import ROOT
from .golden import consolidate
from .graph import neighbourhood


def generate():
    rows=json.loads((ROOT/"demo-cases.json").read_text(encoding="utf8"))
    freq=Counter(i for row in rows for i in set(row["selectedIds"]))
    profiles=[]
    for row in rows:
        ids=list(dict.fromkeys(row["selectedIds"]))
        index={c["id"]:c for c in row["candidates"]}
        members=[{k:row[k] for k in ("id","name","address","country")}]
        for i in sorted(ids):
            c=index[i]
            # The original candidate samples do not carry an observed country.
            members.append(dict(id=i,name=c["name"],address=c["address"],country=c.get("country",""),shared=freq[i]>1))
        p=consolidate(members)
        p["candidates"]=[k for k in index if k not in ids]
        p["graph"]=neighbourhood(p)
        profiles.append(p)
    path=ROOT/"identity-sample.json"
    if not path.exists():
        path.write_text(json.dumps(profiles,ensure_ascii=False),encoding="utf8")
    return profiles


if __name__=="__main__":
    generate()
