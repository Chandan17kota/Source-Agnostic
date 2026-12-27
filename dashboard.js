const byId=id=>document.getElementById(id);
function populateOverview(cases){
  const item=cases.find(c=>c.selectedIds.length>=6);
  if(!item)return;
  function openCase(c){

    state.query=searchInput.value="";
    document.querySelector(".rail-filter").click();
    document.querySelector(".country-chip").click();
    state.activeId=c.id;
    state.candidateMode="all";
    document.querySelector(".candidate-filter").click();
    renderCaseList();
    location.hash="explorer";
  }
  const matches=item.candidates.filter(c=>c.selected);
  const canvas=byId("constellation");
  canvas.onclick=e=>{e.preventDefault();openCase(item);};
  const points=[[90,46],[383,43],[422,142],[370,241],[110,241],[70,142]];
  const safe=s=>node("span","",s).innerHTML;
  const links=matches.map((c,i)=>{
    const [x,y]=points[i];
    return `<path class="orbit" d="M246 142L${x} ${y}" style="animation-delay:-${i*.6}s"/>`;
  }).join("");
  canvas.innerHTML=`<svg viewBox="0 0 492 289" role="img" aria-label="Six recorded links for Zephos Future">
    <g fill="none" stroke="#dbe9ff"><circle cx="246" cy="142" r="118"/><circle cx="246" cy="142" r="84"/></g>
    ${links}<circle cx="246" cy="142" r="65" fill="#2563eb" opacity=".08"/>
    <circle cx="246" cy="142" r="56" fill="#2563eb"/>
    <g text-anchor="middle" fill="white"><text x="246" y="128" font-size="10">SOURCE 1</text><text x="246" y="147" font-size="13" font-weight="700">${safe(item.name)}</text><text x="246" y="165" font-size="11">${matches.length} links</text></g>
    ${matches.map((c,i)=>{
      const [x,y]=points[i];
      return `<g transform="translate(${x} ${y})"><title>${safe(c.id)}</title><rect x="-68" y="-23" width="136" height="46" rx="11" fill="#fff" stroke="#c8dcff"/><circle cx="-54" cy="-8" r="3" fill="#2563eb"/><text x="-46" y="-4" fill="#2563eb" font-size="10">${safe(c.source)}</text><text x="-57" y="12" fill="#182d51" font-size="10.5" font-weight="600">${safe(c.name)}</text></g>`;
    }).join("")}</svg>`;
  for(const c of [item,...['zero','one','many'].map(k=>cases.find(c=>c!==item&&outcomeOf(c)===k)).filter(Boolean)]){
    const btn=node("button","sample");
    btn.append(node("span","initial",c.name.slice(0,1)),node("strong","",c.name),node("span","",c.country),node("span","",outcomeLabel(c)),node("span","","→"));
    btn.onclick=()=>openCase(c);
    byId("samples").append(btn);
  }
}
function populateStats(o,total){
  const metrics=[["evidence","Source records",formatted(total),"Training and test sets"],["layers","Candidate pairs",formatted(o.candidateIds),"Recorded test candidates"],["link","Selected links",formatted(o.selectedLinks),"Final test output"],["evaluation","Macro F₀.₅","0.968","Reported public score"]];
  byId("totals").innerHTML=metrics.map(([symbol,title,value,desc])=>`<a class="box" href="#${symbol==="layers"||symbol==="link"?"explorer":symbol}"><div>${icon(symbol)}${title}</div><strong>${value}</strong><span>${desc}</span></a>`).join("");
  byId("distribution").innerHTML=[["No links",o.emptyPredictions],["One link",o.oneLinkPredictions],["2–3 links",o.twoOrThreeLinkPredictions],["4+ links",o.fourOrMoreLinkPredictions]].map(([label,count])=>{
    const share=(100*count/o.matchingRows).toFixed(1)+"%";
    return `<div class="share" title="${formatted(count)} businesses"><span>${label}</span><strong>${share}</strong><div><i style="width:${share}"></i></div></div>`;
  }).join("")+'<small>'+formatted(o.matchingRows)+' test records from source 1</small>';
}

const stages=[["Normalize","Raw names and addresses","Normalized text, scripts and tokens"],["Label","Training links","Stratified training and evaluation splits"],["Block","Normalized records","Word and character retrieval, capped at 50"],["Features","Candidate pairs","Similarity, overlap and reverse competition"],["XGBoost","Pair features","Stage-one scores"],["BGE","Pairs inside the fitted score band","Cross-encoder logits and fitted combiner"],["Inference","Test candidates","Combined test scores"],["LightGBM","Scores and sibling features","Final scores and exclusive selection"]];
let stageTimer;
function traceStage(i,play=false){
  clearTimeout(stageTimer);
  const cards=document.querySelectorAll(".stage-card");
  const [title,input,output]=stages[i];
  byId("pipelineSteps").querySelectorAll("button").forEach((el,j)=>el.setAttribute("aria-pressed",i===j));
  byId("stageInfo").innerHTML='<div class="caps">Documented step '+(i+1)+' / 8</div><h3>'+title+'</h3><p>'+input+' → '+output+'</p>'+cards[i].querySelector(".stage-body").innerHTML;
  if(play&&i<7)stageTimer=setTimeout(()=>traceStage(i+1,true),2400);
  byId("playPipeline").textContent=play&&i<7?"Pause trace":"▶ Trace pipeline";
}
stages.forEach(([name],i)=>{
  const btn=node("button","",name);
  btn.onclick=()=>traceStage(i);
  byId("pipelineSteps").append(btn);
});
byId("playPipeline").onclick=e=>{
  if(e.currentTarget.textContent==="Pause trace"){
    clearTimeout(stageTimer);
    e.currentTarget.textContent="▶ Trace pipeline";
  }else traceStage(0,true);
};
traceStage(0);
