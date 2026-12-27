"""S9. Typed neighbourhood and replay steps from a single recorded identity."""
def neighbourhood(p):
    nodes=[dict(id=p["id"],kind="identity",label=p["title"],step=5)]
    edges=[]
    def edge(a,b,kind,step):
        edges.append(dict(start=a,end=b,kind=kind,step=step))
    for r in p["records"]:
        nodes.append(dict(id=r["id"],kind="record",label=r["name"],step=0))
        if r["id"]!=p["anchor"]:
            edge(p["anchor"],r["id"],"MATCHED_TO",1)
        edge(r["id"],p["id"],"MEMBER_OF",5)
    for i,name in enumerate(p["aliases"]):
        key=f"alias-{i}"
        nodes.append(dict(id=key,kind="alias",label=name,step=3))
        for r in p["records"]:
            if r["name"]==name:
                edge(r["id"],key,"HAS_ATTRIBUTE",3)
        edge(key,p["id"],"ALIAS_OF",5)
    for key,f in p["fields"].items():
        for i,opt in enumerate(f["options"]):
            node=f"{key}-{i}"
            selected=bool(set(opt["ids"])&set(f["ids"]))
            conflict=not selected or f["status"]=="Review"
            step=4 if conflict else 2
            nodes.append(dict(id=node,kind="attribute",field=key,label=opt["value"],conflict=conflict,step=step))
            for src in opt["ids"]:
                edge(src,node,"SUPPORTS" if selected else "CONFLICTS_WITH" if len(f["options"])>1 else "HAS_ATTRIBUTE",step)
                if selected and key in p["recovered"]:
                    edge(node,src,"RECOVERED_FROM",5)
            if selected:
                edge(p["id"],node,"HAS_ATTRIBUTE",5)
    for candidate in p.get("candidates",[]):
        nodes.append(dict(id=candidate,kind="candidate",label=candidate,step=1))
        edge(candidate,p["anchor"],"CANDIDATE_OF",1)
    steps=[dict(step=i,label=label) for i,label in enumerate([
        "Original source records","Recorded matches","Attribute evidence","Name variants",
        "Disagreements and withheld values","Consolidated profile","Final coverage"])
        if i==6 or any(n["step"]==i for n in nodes) or any(e["step"]==i for e in edges)]
    return dict(nodes=nodes,edges=edges,steps=steps)
