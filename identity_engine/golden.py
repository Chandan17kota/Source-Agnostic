"""S8. Conservative, extractive consolidation. Only observed values can win."""
import re
from collections import defaultdict
from functools import lru_cache
from rapidfuzz.fuzz import ratio, token_sort_ratio
from ML_MODEL_FILES.translit import to_latin

FIELDS = ("name", "address", "building", "country")
SUFFIX = re.compile(r"(?:\s+(?:llc|inc|pvt|private|ltd|limited|corp|corporation|sas|sarl|llp|plc))+$")
NUMBER = re.compile(r"^(?:(?:no\.?|house no\.?|building|bldg\.?|plot no\.?)\s*|#\s*)?([1-9]\d{0,4}[a-z]?)\s+(?![-/]|(?:floor|block|sector|unit|suite|km|mile|st floor)\b)(?=[^\W\d_])",re.I)
WORDS = {"rd":"road","ave":"avenue","blvd":"boulevard","dr":"drive","ln":"lane","hwy":"highway"}


def building(address):
    match = NUMBER.match(address.strip())
    return match[1] if match else ""


@lru_cache(32768)
def normalized(value, key):
    text=" ".join(re.findall(r"[^\W_]+",to_latin(value).casefold()))
    if key=="name":
        return SUFFIX.sub("",text) or text
    if key=="address":
        return " ".join(WORDS.get(w,w) for w in text.split())
    return text


def prepare(record):
    row=dict(record)
    row["source"]=row["id"].split("-")[0]
    row["building"]=building(row["address"])
    row["norm"]={k:normalized(row[k],k) for k in FIELDS}
    return row


def close(a,b,key):
    if key=="address":
        return token_sort_ratio(a,b)>=90
    if key=="name":
        return ratio(a,b)>=93
    return False


def choose(rows,key):
    anchor=rows[0]
    groups={}
    for r in rows:
        token=r["norm"][key]
        if not token:
            continue
        if token not in groups:
            token=next((x for x in groups if close(x,token,key)),token)
        groups.setdefault(token,[]).append(r)
    if not groups:
        return dict(value="",ids=[],reason="No usable value in these records.",status="Missing",options=[])
    voting={r["source"] for g in groups.values() for r in g}
    scored=[]
    for norm,items in groups.items():
        sources={r["source"] for r in items}
        rep=items[0]
        agreement=len(sources)/len(voting)
        quality=1 if key in ("building","country") else min(1,len(norm)/12)
        # Within-group coverage proxy, averaged once per contributing source.
        coverage=sum(sum(bool(r["norm"][key]) for r in rows if r["source"]==s) /
                     sum(r["source"]==s for r in rows) for s in sources)/len(sources)
        consistency=sum(any((not anchor["country"] or r["country"]==anchor["country"]) and
                            (not anchor["building"] or not r["building"] or r["building"]==anchor["building"])
                            for r in items if r["source"]==s) for s in sources)/len(sources)
        score=.40*agreement+.25*quality+.20*coverage+.15*consistency
        scored.append(dict(value=rep[key],ids=[r["id"] for r in items],sources=sorted(sources),
                           score=round(score,4),components=[round(x,3) for x in (agreement,quality,coverage,consistency)]))
    scored.sort(key=lambda v:-v["score"])
    best=scored[0]
    disputed=len(scored)>1
    reason=f'{len(best["sources"])} of {len(voting)} reporting sources support this value.'
    selected=True
    if disputed:
        if key in ("building","country") or best["score"]-scored[1]["score"]<.10 or len(best["sources"])<2:
            selected=False
            reason="Competing values. No safe selection."
        else:
            reason+=" Highest evidence score. Alternatives retained for review."
    if not anchor[key] and len(best["sources"])<2:
        selected=False
        reason="A missing field requires support from two sources."
    return dict(value=best["value"] if selected else "",ids=best["ids"] if selected else [],
                reason=reason,status="Review" if disputed or not selected else
                "Recovered" if not anchor[key] else "Supported" if len(best["sources"])>1 else "Single source",
                options=scored)


def consolidate(raw):
    """Input is a source-1 anchor followed by its recorded, deduplicated targets."""
    records=[prepare(r) for r in raw]
    a=records[0]
    if a["source"]!="S1" or any(r["source"] not in ("S2","S3") for r in records[1:]):
        raise ValueError("Expected one S1 anchor and only S2/S3 members")
    if len({r["id"] for r in records})!=len(records):
        raise ValueError("Duplicate membership")
    eligible=[r for r in records if not r.get("shared")]
    fields={k:choose(eligible,k) for k in FIELDS}
    issues=[]
    if len(records)!=len(eligible):
        issues.append("Shared target excluded")
    if any(len(fields[k]["options"])>1 for k in ("country","building")):
        issues.append("Critical disagreement")
    suffixes=set()
    for r in eligible:
        m=SUFFIX.search(" ".join(re.findall(r"\w+",r["name"].casefold())))
        if m:
            suffixes.add(m[0].strip().replace("private","pvt").replace("limited","ltd"))
    if len(suffixes)>1:
        issues.append("Legal suffix disagreement")
    def withhold(k,reason):
        fields[k].update(value="",ids=[],reason=reason,status="Review")
    if len(fields["country"]["options"])>1:
        for k in ("name","address","building"):
            if fields[k]["options"]:
                withhold(k,"Country conflict. Verify the identity first.")
    num=fields["building"]
    address=fields["address"]
    if num["value"] and not a["building"]:
        if not address["value"] or not set(num["ids"]).intersection(address["ids"]):
            withhold("building","No compatible selected address supports the number.")
    if address["value"] and building(address["value"]) and building(address["value"])!=num["value"]:
        withhold("address","The address contains an unverified building number.")
    recovered=[k for k,f in fields.items() if f["value"] and not a[k]]
    conflicts=[k for k,f in fields.items() if f["status"]=="Review"]
    status="Review" if issues or conflicts else "Recovered" if recovered else "Singleton" if len(records)==1 else "Resolved"
    return dict(id="GR-"+a["id"][3:],anchor=a["id"],country=a["country"],title=fields["name"]["value"] or a["name"] or a["id"],
                records=records,fields=fields,issues=issues,conflicts=conflicts,recovered=recovered,status=status,
                aliases=list(dict.fromkeys(r["name"] for r in eligible if r["name"] and r["name"]!=fields["name"]["value"])),
                sources=len({r["source"] for r in records}),before=sum(bool(a[k]) for k in FIELDS),
                after=sum(bool(f["value"]) for f in fields.values()))


def summary(p):
    return {k:p[k] for k in ("id","anchor","title","country","sources","before","after","status","conflicts","recovered")} | {"size":len(p["records"])}
