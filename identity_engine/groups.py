"""S7. Validate the recorded links and materialize source-ordered groups."""
from pathlib import Path
import json
import duckdb

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "generated_data"


def scan(file):
    path = (ROOT / (file + ".tsv.gz")).as_posix().replace("'", "''")
    return f"""read_csv('{path}', delim='\\t', header=true, all_varchar=true,
        quote='"', escape='"', sample_size=4096, parallel=false)"""


def require(db, query, message):
    n = db.execute(query).fetchone()[0]
    if n:
        raise ValueError(f"{message} ({n})")


def build():
    OUT.mkdir(exist_ok=True)
    db = duckdb.connect(str(OUT/"stage.duckdb"))
    db.execute("SET threads=4; SET memory_limit='3GB'; SET preserve_insertion_order=false")
    metadata = json.loads((ROOT/"evidence-data.json").read_text(encoding="utf8"))
    counts = {x["key"]:x["rowCount"] for x in metadata["datasets"]}
    print("Indexing recorded links", flush=True)
    db.execute(f"""create or replace table predictions as
        select source1_entity_id as anchor, matched_entity_ids as targets
        from {scan("matching_results")}""")
    require(db,"select count(*)-count(distinct anchor) from predictions","Duplicate or missing anchors")
    db.execute("""create or replace table links as
        select anchor, target, count(*) over(partition by target)>1 as shared
        from (select distinct anchor, unnest(string_split(targets, ',')) target
        from predictions where coalesce(targets,'')<>'')""")
    sizes = db.execute("""select (select count(*) from predictions), count(*),
        count(distinct target), count(*) filter(shared) from links""").fetchone()
    print("Anchors, selected pairs, distinct targets, shared edges",sizes,flush=True)
    if sizes[0] != counts["test_source1"] or sizes[1]!=metadata["testOutputs"]["selectedLinks"]:
        raise ValueError("Output counts differ from evidence-data.json")
    db.execute("create or replace table members(anchor varchar,id varchar,name varchar,address varchar,country varchar,shared boolean)")
    for n in (1,2,3):
        key=f"test_source{n}"
        print("Joining",key,flush=True)
        db.execute(f"create or replace table raw as select * from {scan(key)}")
        require(db, f"select count(*) from raw where not starts_with(entity_id,'S{n}-')", "Invalid source ID")
        if db.execute("select count(*),count(distinct entity_id) from raw").fetchone() != (counts[key],)*2:
            raise ValueError(f"Invalid row count or duplicate IDs in {key}")
        relation="predictions" if n==1 else "links"
        shared="false" if n==1 else "shared"
        field="anchor" if n==1 else "target"
        db.execute(f"""insert into members select anchor,entity_id,coalesce(business_name,''),
            coalesce(business_address,''),coalesce(country,''),{shared}
            from raw join {relation} on entity_id={field}""")
    if db.execute("select count(*) from members").fetchone()[0] != sum(sizes[:2]):
        raise ValueError("Unresolved source IDs")
    db.execute("drop table raw")
    path=(OUT/"members.parquet").as_posix().replace("'","''")
    db.execute(f"""copy (select * from members order by anchor,id)
        to '{path}' (format parquet,compression zstd,row_group_size 16384)""")
    (OUT/"counts.json").write_text(json.dumps(dict(anchors=sizes[0],links=sizes[1],distinctTargets=sizes[2],sharedEdges=sizes[3])))
    db.close()
    print("Verified S7 groups", flush=True)


if __name__=="__main__":
    build()
