"""Local-only read API for the generated identity catalog."""
import csv
import io
import json
import re
from functools import lru_cache
from typing import Literal

import duckdb
from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.responses import FileResponse
from openpyxl import Workbook
from pydantic import BaseModel, Field
from .catalog import members
from .golden import consolidate, FIELDS
from .graph import neighbourhood
from .groups import ROOT, OUT

app=FastAPI(title="Business identity catalog")
@lru_cache(1)
def connection():
    return duckdb.connect(str(OUT/"identity_index.duckdb"),read_only=True,config={"threads":3,"memory_limit":"2GB"})


class Filters(BaseModel):
    q:str=Field("",max_length=200)
    country:str=""
    status:str=""
    sources:int=Field(0,ge=0,le=3)
    conflict:str=""
    recovery:bool=False
    sort:Literal["id","complete","incomplete","largest"]="id"
    page:int=Field(1,ge=1,le=10000000)
    limit:int=Field(12,ge=1,le=500)


def query(f):
    where=["true"]
    args=[]
    for field in ("country","status","sources"):
        if val:=getattr(f,field):
            where.append(field+"=?")
            args.append(val)
    if f.conflict:
        where.append("contains(conflicts,?)")
        args.append(f.conflict)
    if f.recovery:
        where.append("recovered<>''")
    if re.fullmatch(r"(?:gr|s1)-\d+",f.q.strip(),re.I):
        where.append("anchor=?")
        args.append("S1-"+f.q.strip()[3:])
    elif f.q.strip():
        where.append("contains(keywords,?)")
        args.append(re.sub("^gr-","s1-",f.q.strip().casefold()))
    order={"id":"anchor","complete":"filled desc,anchor","incomplete":"filled,anchor","largest":"n desc,anchor"}[f.sort]
    return " and ".join(where),args,order


@app.get("/api/identities")
def identities(f:Filters=Query()):
    where,args,order=query(f)
    with connection().cursor() as cur:
        total=cur.execute("select count(*) from catalog where "+where,args).fetchone()[0]
        data=cur.execute(f"""select anchor,title,country,sources,n,status,prior,filled,conflicts,recovered
            from catalog where {where} order by {order} limit ? offset ?""",
            args+[f.limit,(f.page-1)*f.limit]).fetchall()
    rows=[dict(id="GR-"+a[3:],anchor=a,title=t,country=c,sources=s,size=n,status=v,before=b,after=h,
               conflicts=(x or "").split(),recovered=(y or "").split()) for a,t,c,s,n,v,b,h,x,y in data]
    return dict(total=total,items=rows)


@app.get("/api/statistics")
@lru_cache(1)
def statistics():
    with connection().cursor() as cur:
        n,b,a,r,v,m=cur.execute("""select count(*),sum(prior),sum(filled),
           sum(case when coalesce(recovered,'')='' then 0 else len(string_split(recovered,' ')) end),
           count(*) filter(status='Review'),sum(n) from catalog""").fetchone()
    return dict(total=n,before=b,after=a,recovered=r,review=v,members=m)


@lru_cache(128)
def profile(key):
    if not re.fullmatch(r"(GR|S1)-\d+",key):
        raise HTTPException(404,"Unknown identity")
    anchor="S1-"+key[3:]
    with connection().cursor() as cur:
        rows=next(members(cur,"anchor=?",[anchor]),None)
        if not rows:
            raise HTTPException(404,"Unknown identity")
        p=consolidate(rows)
        if (OUT/"candidates.parquet").exists():
            result=cur.execute("select ids from 'generated_data/candidates.parquet' where anchor=?",[anchor]).fetchone()
            selected={r["id"] for r in rows}
            p["candidates"]=[x for x in result[0].split(",") if x and x not in selected] if result and result[0] else []
    return p


@app.get("/api/identities/{key}")
@app.get("/api/golden-records/{key}")
def get_profile(key:str):
    return profile(key)


@app.get("/api/golden-records/{key}/provenance")
def provenance(key:str):
    return profile(key)["fields"]


@app.get("/api/golden-records/{key}/conflicts")
def conflicts(key:str):
    p=profile(key)
    return dict(issues=p["issues"],fields={k:p["fields"][k] for k in p["conflicts"]})


@app.get("/api/graph/{key}")
def graph(key:str):
    return neighbourhood(profile(key))


@app.get("/api/graph/{key}/formation")
def formation(key:str):
    return graph(key)["steps"]


Format=Literal["json","csv","xlsx"]


def download(profiles,fmt):
    if fmt=="json":
        return Response(json.dumps(profiles,ensure_ascii=False),media_type="application/json",
                        headers={"Content-Disposition":"attachment; filename=identities.json"})
    rows=[["id","anchor","status",*FIELDS,"aliases","conflicts","evidence_ids"]]
    for p in profiles:
        rows.append([p["id"],p["anchor"],p["status"],*[p["fields"][k]["value"] for k in FIELDS],
                     " | ".join(p["aliases"]),", ".join(p["issues"]+p["conflicts"]),
                     json.dumps({k:f["ids"] for k,f in p["fields"].items()})])
    rows=[["'"+v if v.lstrip().startswith(("=","+","-","@")) else v for v in row] for row in rows]
    if fmt=="xlsx":
        output=io.BytesIO()
        book=Workbook()
        for row in rows:
            book.active.append(row)
        book.active.freeze_panes="A2"
        book.save(output)
        mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        content=output.getvalue()
    else:
        output=io.StringIO()
        csv.writer(output).writerows(rows)
        mime="text/csv"
        content=output.getvalue().encode("utf-8-sig")
    return Response(content,media_type=mime,headers={"Content-Disposition":f"attachment; filename=identities.{fmt}"})


@app.get("/api/export/{key}")
def export_one(key:str,fmt:Format="json"):
    return download([profile(key)],fmt)


@app.post("/api/export")
def export_many(f:Filters,fmt:Format="csv"):
    ids=[p["anchor"] for p in identities(f)["items"]]
    if not ids:
        raise HTTPException(404,"Empty page")
    with connection().cursor() as cur:
        by_id={raw[0]["id"]:consolidate(raw) for raw in members(cur,"anchor in (select unnest(?))",[ids])}
    return download([by_id[k] for k in ids],fmt)


@app.get("/")
def home():
    return FileResponse(ROOT/"index.html")


@app.get("/{asset:path}")
def static(asset:str):
    if asset not in {"index.html","app.js","styles.css","ui.css","shell.js","dashboard.js",
                     "identity.js","identity.css","network.js","demo-cases.json","evidence-data.json",
                     "identity-sample.json","identity-evaluation.json","assets/plus-jakarta-sans.woff2",
                     "assets/inter.woff2","assets/jetbrains-mono.woff2"}:
        raise HTTPException(404)
    return FileResponse(ROOT/asset)
