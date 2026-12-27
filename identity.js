const identityLab=(()=>{
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const fmt=n=>n.toLocaleString("en-US"), percent=x=>x==null?"—":(x*100).toFixed(1)+"%";
  const fields={name:"Business name",address:"Address",building:"Building number",country:"Country"};
  const keys=Object.keys(fields);
  const tag=s=>'<span class="idTag '+s.split(" ")[0]+'">'+esc(s)+'</span>';
  const table=(headers,rows)=>'<div class="idTable"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join("")+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
  async function json(url){
    const res=await fetch(url);
    if(!res.ok)throw Error("Data unavailable");
    return res.json();
  }
  let sample=[],full=false,available=false,selected="GR-308234508",detail=false,page=1,current=[],profile,autoplay=false,rev=0,graphRev=0,exportSingle=false;
  const ready=json("identity-sample.json").then(list=>{
    sample=list;
    $('identityOverview').textContent=list.length+" example profiles · "+list.reduce((n,p)=>n+p.recovered.length,0)+" fields recovered · "+list.filter(p=>p.status==="Review").length+" need review";
    updateStats();
  }).catch(()=>{$("scope").textContent="Portable profiles unavailable. Run the catalog builder.";});
  async function apiCheck(){try{const stats=await json("api/statistics");available=true;return stats;}catch{available=false;return null;}}
  function updateStats(stats){
    const s=stats||{total:sample.length,review:sample.filter(p=>p.status==="Review").length,
      recovered:sample.reduce((n,p)=>n+p.recovered.length,0),before:sample.reduce((n,p)=>n+p.before,0),after:sample.reduce((n,p)=>n+p.after,0)};
    $("goldStats").innerHTML=[["Identities",fmt(s.total)],["Fields recovered",fmt(s.recovered)],["Completeness",percent(s.before/(s.total*4))+" → "+percent(s.after/(s.total*4))],["Needs review",fmt(s.review)]].map(([label,value])=>'<div class="box"><span>'+label+'</span><strong>'+value+'</strong></div>').join("");
    $("scope").textContent=(stats?"Full recorded test index":"Curated sample · "+sample.length+" recorded identities")+" · Completeness compares four fields before and after consolidation. Withheld values count as empty.";
  }
  function filters(){
    return {q:$("goldSearch").value.trim(),country:$("goldCountry").value,status:$("goldStatus").value,sources:+$("goldSources").value,
      conflict:$("goldConflict").value,recovery:$("onlyRecovery").checked,sort:$("goldSort").value,limit:12,page};
  }
  function matches(p,q){
    return [p.id,...p.records.flatMap(r=>[r.id,r.name,r.norm.name])].some(s=>s.toLowerCase().includes(q.toLowerCase()));
  }
  async function search(f){
    if(full)return json("api/identities?"+new URLSearchParams(f));
    let items=sample.filter(p=>matches(p,f.q)&&(!f.country||f.country===p.country)&&(!f.status||f.status===p.status)&&
      (!f.sources||p.sources===f.sources)&&(!f.conflict||p.conflicts.includes(f.conflict))&&(!f.recovery||p.recovered.length));
    const val=p=>({complete:-p.after,incomplete:p.after,largest:-p.records.length,id:0})[f.sort];
    items.sort((a,b)=>val(a)-val(b)||a.id.localeCompare(b.id));
    return {items:items.slice((f.page-1)*f.limit,f.page*f.limit),total:items.length};
  }
  async function list(){
    const token=++rev;
    $("goldList").hidden=false;$("profile").hidden=true;$("exportPage").disabled=true;
    $("pageInfo").textContent="";$("pageNext").disabled=$("pagePrev").disabled=true;
    $("goldResults").textContent="Finding identities…";
    try{
      const result=await search(filters());
      if(token!==rev)return;
      current=result.items;
      $("goldResults").innerHTML=current.length?table(["Identity / anchor label","Country","Sources","Records","Complete","Status",""],
        current.map(p=>['<button class="textLink" data-id="'+p.id+'">'+esc(p.title)+'</button><small>'+p.id+'</small>',esc(p.country),p.sources,p.size??p.records.length,
        p.after+" / 4",tag(p.status),'<button class="action" data-id="'+p.id+'" data-view="graph">Graph ↗</button>'])):"<p>No identity found in this scope. Try another filter or switch to the full index.</p>";
      $("pageInfo").textContent=fmt(result.total)+" identities · Page "+page+" of "+Math.max(1,Math.ceil(result.total/12));
      $("pagePrev").disabled=page<=1;$("pageNext").disabled=page*12>=result.total;
      $("exportPage").disabled=!current.length;
    }catch{$("goldResults").textContent="Could not load records. Check the local index service.";}
  }
  function inspect(p){
    const panel=$("profile");
    panel.innerHTML=`<div class="idRow"><button class="textLink" id="backList">← All Golden Records</button>
      <div class="actions"><button class="action" id="exportOne">Export profile ↓</button><button class="action blue" id="toGraph">Open Identity Graph →</button></div></div>
      <article class="box"><div class="caps">${p.id} · ${p.records.length} records · ${p.sources} sources</div>
      <h2>${esc(p.title)} ${tag(p.status)}</h2>
      <p>${p.fields.name.value?"":"Using the anchor name as a label until review. "}${p.aliases.length?"Name variants · "+p.aliases.map(esc).join(" / "):"No additional name variants."}</p>
      <div class="idParts"><div id="fieldCards">${keys.map(k=>{
        const f=p.fields[k];
        return '<button data-field="'+k+'"><span>'+fields[k]+'</span><b>'+esc(f.value||"—")+'</b>'+tag(f.status)+'</button>';
      }).join("")}</div><aside id="reason"></aside></div>
      <p>Building numbers are tentative extractions from the start of an address. Evidence scores are ranking heuristics, not probabilities.</p></article>
      <article class="box"><div class="idRow"><div class="actions" id="subNav"><button class="action" data-tabid="compare">Source comparison</button><button class="action" data-tabid="proof">Provenance</button><button class="action" data-tabid="issues">Review flags (${p.conflicts.length+p.issues.length})</button></div><label><input type="checkbox" id="normalized"> Normalized text</label></div><div id="subBody"></div></article>`;
    let active=p.recovered[0]||p.conflicts[0]||"name",tab="compare";
    function show(){
      const f=p.fields[active];
      panel.querySelectorAll("[data-field]").forEach(el=>el.setAttribute("aria-pressed",el.dataset.field===active));
      panel.querySelectorAll("[data-tabid]").forEach(el=>el.setAttribute("aria-pressed",el.dataset.tabid===tab));
      $("reason").innerHTML='<div class="caps">'+fields[active]+'</div><h3>'+esc(f.value||"Value withheld")+'</h3><p>'+esc(f.reason)+'</p>'+
        f.ids.map(id=>'<span class="idTag Supported">'+id+'</span>').join(" ")+
        (f.options.length?'<p>Top evidence score · '+f.options[0].score.toFixed(3)+'</p>':"");
      $("normalized").parentElement.hidden=tab!=="compare";
      if(tab==="compare")$("subBody").innerHTML=table(["Original record",...Object.values(fields)],p.records.map(r=>[
        '<b>'+r.id+'</b>'+(r.shared?" · Excluded":""),...keys.map(k=>'<span class="'+(active===k&&f.ids.includes(r.id)?"idSupport":"")+'">'+esc(($("normalized").checked?r.norm:r)[k]||"—")+'</span>')]));
      if(tab==="proof")$("subBody").innerHTML="<p>Evidence score = 40% agreement + 25% format quality + 20% source coverage + 15% compatibility. Scores are calculated on the selected identity only.</p>"+table(["Field","Candidate value","Contributing records","Components in order","Score"],keys.flatMap(k=>p.fields[k].options.map(v=>[fields[k],esc(v.value),v.ids.join(", "),v.components.join(" · "),v.score.toFixed(3)])));
      if(tab==="issues")$("subBody").innerHTML=p.issues.map(x=>'<p>'+esc(x)+'</p>').join("")+p.conflicts.map(k=>'<p><b>'+fields[k]+'</b> · '+esc(p.fields[k].reason)+'<br>'+p.fields[k].options.map(o=>esc(o.value)+" ("+o.sources.join(", ")+")").join(" / ")+'</p>').join("")||"<p>No review flags.</p>";
    }
    panel.querySelectorAll("[data-field]").forEach(btn=>btn.onmouseenter=btn.onfocus=btn.onclick=()=>{active=btn.dataset.field;show();});
    $("subNav").onclick=e=>{if(e.target.dataset.tabid){tab=e.target.dataset.tabid;show();}};
    $("normalized").onchange=show;
    $("toGraph").onclick=()=>open(p.id,"graph");
    $("backList").onclick=()=>{detail=false;$("exportPage").hidden=false;list();};
    $("exportOne").onclick=()=>download(true);
    show();
  }

  async function populatePicker(){
    const token=++graphRev;
    const result=await search({...filters(),q:$("graphSearch").value.trim(),country:"",status:"",sources:0,conflict:"",recovery:false,page:1,limit:40});
    if(token!==graphRev)return;
    const picker=$("graphPicker");
    picker.replaceChildren();
    if(!result.items.some(p=>p.id===selected))picker.add(new Option("Select a result ("+result.total+")",""));
    result.items.forEach(p=>picker.add(new Option(p.title+" · "+p.id,p.id,false,p.id===selected)));
  }
  async function enter(view){
    await ready;
    const token=++rev;
    if(view==="golden"){
      $("exportPage").hidden=detail;$("goldList").hidden=detail;$("profile").hidden=!detail;
      if(!detail)return list();
    }
    const target=$(view==="graph"?"graphWorkspace":"profile");
    target.textContent="Loading evidence…";
    try{
      const local=sample.find(p=>p.id===selected);
      const p=full?await json("api/golden-records/"+selected):local;
      if(!p)throw Error();
      if(token!==rev)return;
      profile=p;
      if(view==="golden")inspect(p);
      else{
        const g=p.graph||await json("api/graph/"+selected);
        if(token!==rev)return;
        await populatePicker();
        if(token!==rev)return;
        renderIdentityGraph(p,g,autoplay,esc);
        autoplay=false;
      }
    }catch{target.textContent="Identity unavailable in the current dataset. Open Golden Records to change scope.";}
  }
  function open(id,view="golden",play=false){
    selected=id.replace(/^S1-/,"GR-");detail=true;autoplay=play;
    $("graphSearch").value="";
    if(location.hash==="#"+view){enter(view);window.scrollTo(0,0);}
    else location.hash=view;
  }
  async function find(id){
    const stats=await apiCheck();
    if(stats){ full=true;$("coverage").value="full";updateStats(stats); }
    detail=false;page=1;
    document.querySelectorAll("#goldList select").forEach(el=>el.selectedIndex=0);
    $("onlyRecovery").checked=false;$("goldSearch").value=id;
    location.hash="golden";
  }
  function download(single){
    exportSingle=single;
    $("downloadDialog").querySelector('[data-fmt="xlsx"]').hidden=!full;
    $("exportHint").textContent=(single?"Current profile. ":"Current filtered page. ")+(full?"Full index · JSON includes field evidence.":"Portable sample · Excel is available with the full index.");
    $("downloadDialog").showModal();
  }
  $("dismiss").onclick=()=>$("downloadDialog").close();
  $("downloadDialog").onclick=async e=>{
    const type=e.target.dataset.fmt;if(!type)return;
    try{
      let blob;
      if(full){
        const res=exportSingle?await fetch("api/export/"+profile.id+"?fmt="+type):
          await fetch("api/export?fmt="+type,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(filters())});
        if(!res.ok)throw Error();
        blob=await res.blob();
      }else{
        const list=exportSingle?[profile]:current;
        const csv=x=>'"'+String(x).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"';
        const rows=[["id","anchor","status",...keys,"aliases","conflicts","evidence_ids"],...list.map(p=>[p.id,p.anchor,p.status,...keys.map(k=>p.fields[k].value),p.aliases.join(" | "),[...p.issues,...p.conflicts].join(", "),JSON.stringify(Object.fromEntries(keys.map(k=>[k,p.fields[k].ids])))])];
        blob=new Blob([type==="json"?JSON.stringify(list,null,2):"\uFEFF"+rows.map(r=>r.map(csv).join(",")).join("\r\n")],{type:type==="json"?"application/json":"text/csv"});
      }
      const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=(exportSingle?profile.id:"golden-records")+"."+type;a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),1000);$("downloadDialog").close();
    }catch{$("exportHint").textContent="Export failed. Check the local service and try again.";}
  };
  $("coverage").onchange=async()=>{
    const stats=await apiCheck();
    if($("coverage").value==="full"&&!available){
      $("coverage").value="sample";$("scope").textContent="Full index unavailable. Start the FastAPI service to access it. Showing the portable sample.";return;
    }
    full=$("coverage").value==="full";page=1;detail=false;
    if(!full&&!sample.some(p=>p.id===selected))selected="GR-308234508";
    updateStats(full?stats:null);enter("golden");
  };
  $("goldList").onclick=e=>{
    const btn=e.target.closest("[data-id]");
    if(btn)open(btn.dataset.id,btn.dataset.view);
  };
  $("pagePrev").onclick=()=>{page--;list();};
  $("pageNext").onclick=()=>{page++;list();};
  let debounce;
  $("goldList").oninput=()=>{clearTimeout(debounce);page=1;$("exportPage").disabled=true;debounce=setTimeout(list,250);};
  $("graphSearch").oninput=()=>{clearTimeout(debounce);debounce=setTimeout(populatePicker,250);};
  $("graphPicker").onchange=e=>{if(e.target.value)open(e.target.value,"graph");};
  $("graphBrowse").onclick=()=>{detail=false;location.hash="golden";};
  $("graphProfile").onclick=()=>open(selected);
  $("watchHome").onclick=()=>open("GR-308234508","graph",true);
  $("exportPage").onclick=()=>download(false);
  window.addEventListener("hashchange",()=>{clearTimeout(debounce);if(location.hash!=="#graph")window.stopFormation?.();});
  json("identity-evaluation.json").then(report=>{
    const picker=$("studySlice");
    Object.keys(report).forEach(key=>picker.add(new Option(key,key)));
    picker.onchange=()=>{
      const rows=report[picker.value];
      $("studyData").innerHTML='<p>Held-out name or address · '+fmt(rows[0].n)+' masking trials. Agreement measures normalized reconstruction of the original text, not factual accuracy.</p>'+
        table(["Strategy","Filled","Coverage","Correct / filled","Agreement when filled","Median ms"],rows.map(r=>[r.method,fmt(r.filled),percent(r.filled/r.n),r.correct+" / "+r.filled,percent(r.filled?r.correct/r.filled:null),r.medianMs]))+
        '<details><summary>Method and limitations</summary><p>1,000 labelled training groups with matches, ordered by a stable hash. One anchor field was hidden at a time. Baselines and the evidence rule use the same group. Times measure selection in Python, excluding disk and network. A method that abstains often may have high agreement on a smaller subset.</p></details>';
    };picker.onchange();
  }).catch(()=>{$("studyData").textContent="Run the masking study to view measured results.";});
  return {enter,open,find};
})();
