"""Materialize the searchable S8 summary. Full evidence is rebuilt on demand."""
from concurrent.futures import ProcessPoolExecutor
from itertools import groupby
import csv
import json
from pathlib import Path
import time
import duckdb
from .golden import consolidate
from .graph import neighbourhood
from .groups import OUT, ROOT, scan

COLS=("id","name","address","country","shared")
SCHEMA="anchor varchar,title varchar,country varchar,sources integer,n integer,status varchar,prior integer,filled integer,conflicts varchar,recovered varchar,keywords varchar"


def members(db, where="true", args=()):
    cursor=db.execute(f"""select anchor,id,name,address,country,shared
        from read_parquet('generated_data/members.parquet') where {where}
        order by anchor,id""",args)
    def stream():
        while batch:=cursor.fetchmany(16384):
            yield from batch
    for _, rows in groupby(stream(),lambda r:r[0]):
        yield [dict(zip(COLS,r[1:])) for r in rows]


def part(i):
    db=duckdb.connect(config={"threads":1,"memory_limit":"700MB"})
    file=OUT/f"part-{i}.csv"
    n=0
    with file.open("w",encoding="utf8",newline="") as f:
        writer=csv.writer(f)
        for raw in members(db,"anchor >= ? and anchor < ?",(f"S1-{i}",f"S1-{i+1}" if i<9 else "S2")):
            p=consolidate(raw)
            words=" ".join(r["id"]+" "+r["name"]+" "+r["norm"]["name"] for r in p["records"])
            writer.writerow([p["anchor"],p["title"],p["country"],p["sources"],len(raw),
                             p["status"],p["before"],p["after"]," ".join(p["conflicts"]),
                             " ".join(p["recovered"]),words.casefold()])
            n+=1
    print("Partition",i,n,flush=True)
    return n


def sample(db):
    demos=json.loads((ROOT/"demo-cases.json").read_text(encoding="utf8"))
    ids=[r["id"] for r in demos]
    for condition in ("recovered<>''","status='Resolved' and n>=3","status='Review' and n>=3",
                      "country='India' and regexp_matches(keywords,'[ऀ-ൿ]')","country='France' and n>=3"):
        ids.extend(a[0] for a in db.execute(f"select anchor from catalog where {condition} order by anchor limit 8").fetchall())
    ids=list(dict.fromkeys(ids))
    profiles={raw[0]["id"]:consolidate(raw) for raw in members(db,"anchor in (select unnest(?))",[ids])}
    for row in demos:
        p=profiles[row["id"]]
        assert set(row["selectedIds"])=={r["id"] for r in p["records"][1:]}
        p["candidates"]=[c["id"] for c in row["candidates"] if not c["selected"]]
    ordered=[profiles[i] for i in ids]
    for p in ordered:
        p["graph"]=neighbourhood(p)
    (ROOT/"identity-sample.json").write_text(json.dumps(ordered,ensure_ascii=False,separators=(",",":")),encoding="utf8")
    print("Portable profiles",len(ordered),flush=True)


def index_candidates(db):
    print("Indexing original candidate IDs",flush=True)
    db.execute(f"""copy (select source1_entity_id as anchor,candidate_entity_ids as ids
        from {scan('candidate_pairs')} order by anchor) to 'generated_data/candidates-building.parquet'
        (format parquet,compression zstd,row_group_size 8192)""")
    count=db.execute("select count(*) from 'generated_data/candidates-building.parquet'").fetchone()[0]
    if count!=json.loads((OUT/"counts.json").read_text())["anchors"]:
        raise ValueError("Candidate row count mismatch")
    (OUT/"candidates-building.parquet").replace(OUT/"candidates.parquet")


def build(resume=False):
    start=time.perf_counter()
    if not resume:
        with ProcessPoolExecutor(max_workers=4) as pool:
            count=sum(pool.map(part,range(10)))
    expected=json.loads((OUT/"counts.json").read_text())
    if not resume and count!=expected["anchors"]:
        raise ValueError("Incomplete groups")
    db=duckdb.connect(str(OUT/"identity_index.duckdb"))
    db.execute("set threads=4; set memory_limit='3GB'")
    db.execute(f"create or replace table catalog ({SCHEMA})")
    for i in range(10):
        if not (OUT/f"part-{i}.csv").stat().st_size:
            continue
        db.execute(f"""copy catalog from 'generated_data/part-{i}.csv' (format csv, auto_detect false, delim ',', quote '"', escape '"', header false, nullstr '__NULL__')""")
    if db.execute("select count(*) from catalog").fetchone()[0]!=expected["anchors"]:
        raise ValueError("Incomplete catalog")
    db.execute("create unique index anchor_idx on catalog(anchor)")
    db.execute("copy catalog to 'generated_data/identities.parquet' (format parquet,compression zstd)")
    sample(db)
    if not resume or not (OUT/"candidates.parquet").exists():
        index_candidates(db)
    print(db.execute("select status,count(*) from catalog group by status").fetchall())
    db.close()
    print("S8 elapsed",round(time.perf_counter()-start,1),flush=True)


if __name__=="__main__":
    import sys
    build("--resume" in sys.argv)
