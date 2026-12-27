"""Deterministic masking study on labelled training groups, independent of test outputs."""
from collections import defaultdict
from statistics import median
from time import perf_counter
import json
import duckdb
from ML_MODEL_FILES.translit import script_class
from .groups import ROOT, OUT, scan
from .golden import consolidate, normalized, prepare, FIELDS

METHODS=("Anchor only","First available","Majority vote","Most complete","Evidence weighted")


def experiments(rows):
    a=rows[0]
    for key in ("name","address"):
        expected=normalized(a[key],key)
        if not expected:
            continue
        masked=[{**a,key:""}]+rows[1:]
        for method in METHODS:
            start=perf_counter()
            if method=="Evidence weighted":
                value=consolidate(masked)["fields"][key]["value"]
            elif method=="Anchor only":
                value=masked[0][key]
            elif method=="First available":
                value=next((r[key] for r in masked if r[key]),"")
            elif method=="Most complete":
                best=max(map(prepare,masked),key=lambda r:sum(bool(r[k]) for k in FIELDS))
                value=best[key]
            else:
                votes=defaultdict(set)
                for r in masked:
                    if r[key]:
                        votes[normalized(r[key],key)].add(r["id"][:2])
                value=max(votes,key=lambda x:len(votes[x]),default="")
            ms=(perf_counter()-start)*1000
            yield method,key,bool(value),normalized(value,key)==expected,ms


def run():
    OUT.mkdir(exist_ok=True)
    db=duckdb.connect(config={"threads":3,"memory_limit":"2GB"})
    db.execute(f"""create table labels as select source1_entity_id as anchor, matched_entity_ids as ids
        from {scan("train_ground_truth")} where coalesce(matched_entity_ids,'')<>''
        order by md5(source1_entity_id),source1_entity_id limit 1000""")
    db.execute("create table needed as select anchor,anchor id from labels union select anchor,unnest(string_split(ids,',')) from labels")
    groups=defaultdict(list)
    for i in (1,2,3):
        print("Masking study, training source",i,flush=True)
        result=db.execute(f"""select anchor,id,coalesce(business_name,''),coalesce(business_address,''),country
            from {scan('train_source'+str(i))} join needed on entity_id=id order by anchor,id""")
        for anchor,entity,name,address,country in result.fetchall():
            groups[anchor].append(dict(id=entity,name=name,address=address,country=country))
    if sum(map(len,groups.values()))!=db.execute("select count(*) from needed").fetchone()[0]:
        raise ValueError("Incomplete training groups")
    stats=defaultdict(lambda:defaultdict(list))
    for rows in groups.values():
        assert rows[0]["id"].startswith("S1-")
        for method,key,covered,correct,elapsed in experiments(rows):
            for grp in ("All",key,rows[0]["country"],script_class(rows[0]["name"])):
                stats[grp][method].append((covered,correct,elapsed))
    report={}
    for group,methods in stats.items():
        report[group]=[]
        for method,results in methods.items():
            covered,correct,times=zip(*results)
            report[group].append(dict(method=method,n=len(times),filled=sum(covered),
                correct=sum(correct),medianMs=round(median(times),5)))
    print(report["All"],flush=True)
    (ROOT/"identity-evaluation.json").write_text(json.dumps(report,indent=2),encoding="utf8")


if __name__=="__main__":
    run()
