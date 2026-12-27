function renderIdentityGraph(p,graph,autoplay,esc){
  window.stopFormation?.();
  const $=id=>document.getElementById(id);
  const root=$("graphWorkspace");
  const colors={MATCHED_TO:"#2663eb",MEMBER_OF:"#7896d0",HAS_ATTRIBUTE:"#83a5db",SUPPORTS:"#06936c",
    CONFLICTS_WITH:"#d24150",ALIAS_OF:"#6c79d9",RECOVERED_FROM:"#009abd",CANDIDATE_OF:"#97a6bb"};
  const records=new Map(p.records.map(r=>[r.id,r]));
  root.innerHTML=`<div class="idRow"><div><div class="caps">${p.id} · ${p.records.length} recorded members</div><h3>${esc(p.title)}</h3></div>
    <div class="actions"><select id="graphMode" aria-label="Graph mode"><option>Identity</option><option>Evidence</option><option>Conflicts</option></select>
    <select id="layout" aria-label="Layout"><option>Layers</option><option>Orbit</option></select>
    <button id="expandGraph" class="action" title="Fullscreen">⛶</button></div></div>
    <div class="idTools filters">${["S1","S2","S3"].map(s=>'<label><input checked type="checkbox" value="'+s+'">'+s+'</label>').join("")}
    <select id="fieldFilter" aria-label="Attribute"><option value="">All attributes</option><option>name</option><option>address</option><option>building</option><option>country</option></select>
    <select id="edgeFilter" aria-label="Relationship"><option value="">All relationships</option>${Object.keys(colors).filter(k=>graph.edges.some(e=>e.kind===k)).map(k=>'<option>'+k+'</option>').join("")}</select>
    <label><input type="checkbox" id="candidates" ${p.candidates?.length?"":"disabled"}> Candidate IDs (${p.candidates?.length||0})</label>
    </div>
    <div class="graphMain"><div class="canvas"><svg id="map" xmlns="http://www.w3.org/2000/svg" aria-label="Business identity network"></svg>
    <div id="zoomTools" class="actions"><button class="action" id="minus">−</button><button class="action" id="plus">+</button><button class="action" id="fit">Fit</button><button class="action" id="resetMap">Reset</button></div></div>
    <aside id="inspectNode"></aside></div>
    <div id="mapLegend"></div>
    <div id="formation" class="idRow"><div id="stepCopy" aria-live="polite"></div>
    <div class="actions"><button class="action" id="startAgain" title="Replay">↻</button><button class="action" id="stepBack">Back</button><button class="action blue" id="pauseMap">▶ Play</button><button class="action" id="stepNext">Next</button>
    <select id="speed" aria-label="Playback speed"><option value="5000">0.5×</option><option value="2500" selected>1×</option><option value="1250">2×</option></select></div></div>
    <div class="idRow"><small>Recorded predictions · candidates never contribute to a profile</small><div class="actions"><button class="textLink" id="saveSVG">SVG ↓</button><button class="textLink" id="savePNG">PNG ↓</button></div></div>`;
  const svg=$("map"), pos=new Map(), hidden=new Set(), steps=graph.steps;
  let zoom=1,pan=[0,0],drag,idx=steps.length-1,focus=null,chosen=p.id,clock=null,playing=false,visible=[],edges=[];
  let width=900,height=540;
  const selectedSources=()=>[...root.querySelectorAll('.filters input[value]:checked')].map(el=>el.value);
  function inspect(id){
    const n=visible.find(node=>node.id===id);
    chosen=n?.id;
    const row=records.get(chosen);
    const links=edges.filter(e=>e.start===chosen||e.end===chosen);
    const attribute=n?.field?p.fields[n.field]:null;
    $("inspectNode").innerHTML=n?`<div class="caps">${esc(n.field||n.kind)}</div><h3>${esc(n.label)}</h3>
      <small>${esc(n.id)}</small>
      <p>${row?esc(row.address||"Missing address")+" · "+esc(row.country):attribute?esc(attribute.reason):
        n.kind==="identity"?p.after+"/4 selected fields · "+p.status:n.kind==="candidate"?"Retrieved only. Excluded from the consolidated profile.":"Original name variant"}</p>
      ${attribute?'<p>Reported by '+esc(attribute.options[Number(n.id.split("-")[1])].ids.join(", "))+'</p>':""}
      <div class="actions"><button id="isolate" class="action">${focus?"Show all":"Isolate links"}</button><button id="fold" class="action">${hidden.has(chosen)?"Expand":"Collapse"}</button></div>
      <div class="edgeList">${links.map(e=>'<div><i style="background:'+colors[e.kind]+'"></i>'+e.kind.replaceAll("_"," ").toLowerCase()+' · '+esc(e.start===chosen?e.end:e.start)+'</div>').join("")}</div>`:"<p>No nodes in this view. Adjust filters or select Identity.</p>";
    if(!n)return;
    $("isolate").onclick=()=>{focus=focus?null:chosen;draw();};
    $("fold").onclick=()=>{if(hidden.has(chosen))hidden.delete(chosen);else hidden.add(chosen);draw();};
    svg.querySelectorAll("[data-node]").forEach(el=>el.classList.toggle("selectedNode",el.dataset.node===chosen));
    svg.querySelectorAll("[data-pair]").forEach(el=>el.classList.toggle("bright",el.dataset.pair.split("|").includes(chosen)));
  }
  function layout(){
    const main=visible.filter(n=>n.kind==="record");
    const rest=visible.filter(n=>!["record","identity"].includes(n.kind));
    width=900;height=540;
    if($("layout").value==="Orbit"){
      const radius=Math.max(180,(visible.length-1)*36);
      width=2*radius+240;height=2*radius+130;
      pos.set(p.id,[width/2,height/2]);
      [...main,...rest].forEach((n,i,all)=>{
        const angle=i*2*Math.PI/all.length-Math.PI/2;
        pos.set(n.id,[width/2+radius*Math.cos(angle),height/2+radius*Math.sin(angle)]);
      });
    }else{
      pos.set(p.id,[450,64]);
      let top=visible.some(n=>n.kind==="identity")?200:84;
      for(const group of [main,rest]){
        group.forEach((n,i)=>{
          const row=Math.floor(i/4);
          const count=Math.min(group.length-row*4,4);
          pos.set(n.id,[(i%4+.5)*width/count,top+row*105]);
        });
        top+=Math.ceil(group.length/4)*105+40;
      }
      height=Math.max(420,top-50);
    }
    zoom=1;pan=[0,0];
  }
  function transform(){
    svg.setAttribute("viewBox",[width/2-width/(2*zoom)-pan[0],height/2-height/(2*zoom)-pan[1],width/zoom,height/zoom].join(" "));
  }
  function paint(reveal=false){
    transform();
    const paths=edges.map(e=>{
      const [x,y]=pos.get(e.start),[u,v]=pos.get(e.end);
      const bend=y===v?-70:0;
      return `<path class="${reveal?"reveal":""}" d="M${x} ${y} Q${(x+u)/2+bend*.3} ${(y+v)/2+bend} ${u} ${v}" data-pair="${e.start}|${e.end}" fill="none" stroke="${colors[e.kind]}" stroke-width="2" stroke-dasharray="${["CONFLICTS_WITH","ALIAS_OF","CANDIDATE_OF","RECOVERED_FROM"].includes(e.kind)?"6 4":"none"}"><title>${e.kind}</title></path>`;
    }).join("");
    const nodes=visible.map(n=>{
      const [x,y]=pos.get(n.id),prime=n.kind==="identity";
      const recovered=n.field&&p.recovered.includes(n.field);
      const fill=prime?"#2563eb":n.conflict?"#fff1f2":recovered?"#e2fbff":n.kind==="record"?"#fff":"#edf5ff";
      const line=prime?"#1956cb":n.conflict?"#df5461":recovered?"#009abd":"#afcaf6";
      const t=n.kind==="record"?n.id:prime?"GOLDEN RECORD":(n.field||n.kind).toUpperCase();
      return `<g class="${reveal?"reveal":""}" role="button" tabindex="0" data-node="${n.id}" transform="translate(${x} ${y})"><title>${esc(n.label)}</title>
        <rect x="-97" y="-33" rx="13" width="194" height="66" fill="${fill}" stroke="${line}" stroke-width="1.8"/>
        <text y="-8" text-anchor="middle" font-size="12" font-weight="600" fill="${prime?"#e7f2ff":"#3b629d"}">${t}${hidden.has(n.id)?" +":""}</text>
        <text y="15" text-anchor="middle" font-size="14" font-weight="650" fill="${prime?"#fff":"#122950"}">${esc(n.label.slice(0,21))}${n.label.length>21?"…":""}</text></g>`;
    }).join("");
    svg.innerHTML='<rect x="-20000" y="-20000" width="40000" height="40000" fill="#f5f9ff"/><g font-family="Inter, Arial, sans-serif">'+paths+nodes+'</g>';
  }
  function draw(){
    const step=steps[idx].step,mode=$("graphMode").value,field=$("fieldFilter").value,relation=$("edgeFilter").value,sources=selectedSources();
    let eligible=graph.nodes.filter(n=>{
      if(n.step>step)return false;
      if(["candidate","record"].includes(n.kind))return sources.includes(n.id.slice(0,2))&&(n.kind==="record"||$("candidates").checked);
      if(n.kind==="identity")return true;
      if(n.kind==="alias")return mode!=="Conflicts"&&(!field||field==="name")&&(mode==="Evidence"||idx<steps.length-1);
      return mode!=="Identity"&&(!field||field===n.field)&&(mode!=="Conflicts"||n.conflict);
    });
    const allowed=new Set(eligible.map(n=>n.id));
    edges=graph.edges.filter(e=>e.step<=step&&allowed.has(e.start)&&allowed.has(e.end)&&(!relation||relation===e.kind));
    if(mode==="Conflicts"){
      const flagged=new Set(eligible.filter(n=>n.conflict).map(n=>n.id));
      edges=edges.filter(e=>flagged.has(e.start)||flagged.has(e.end));
    }
    if(focus)edges=edges.filter(e=>e.start===focus||e.end===focus);
    edges=edges.filter(e=>!hidden.has(e.start)&&!hidden.has(e.end));
    const connected=new Set(edges.flatMap(e=>[e.start,e.end]));
    visible=eligible.filter(n=>connected.has(n.id)||hidden.has(n.id)||(!relation&&!focus&&mode!=="Conflicts"&&["identity","record"].includes(n.kind)));
    layout();paint(true);inspect(visible.some(n=>n.id===chosen)?chosen:visible[0]?.id);
    $("mapLegend").innerHTML=[...new Set(edges.map(e=>e.kind))].map(k=>'<span><i style="background:'+colors[k]+'"></i>'+k.replaceAll("_"," ").toLowerCase()+'</span>').join("")||"No relationships in the current view";
    $("stepCopy").textContent=(idx+1)+" / "+steps.length+" · "+steps[idx].label+(step===6?" · "+p.recovered.length+" recovered · "+p.conflicts.length+" fields for review":"");
    $("stepBack").disabled=idx===0;$("stepNext").disabled=idx===steps.length-1;
  }

  function pause(){
    clearTimeout(clock);playing=false;
    if($("pauseMap"))$("pauseMap").textContent="▶ Play";
  }
  window.stopFormation=pause;
  function tick(){
    if(!playing)return;
    if(idx===steps.length-1){pause();return;}
    clock=setTimeout(()=>{idx++;focus=null;chosen=null;draw();tick();},+$("speed").value);
  }
  function reset(){
    hidden.clear();focus=null;chosen=p.id;
    $("fieldFilter").value=$("edgeFilter").value="";
    $("candidates").checked=false;
    root.querySelectorAll(".filters input[value]").forEach(el=>el.checked=true);
    $("layout").selectedIndex=0;
  }
  function play(restart){
    pause();
    if(restart||idx===steps.length-1){
      reset();idx=0;$("graphMode").value="Evidence";draw();
    }
    playing=true;$("pauseMap").textContent="Pause";tick();
  }
  $("watch").onclick=$("startAgain").onclick=()=>{root.scrollIntoView({block:"center"});play(true);};
  $("pauseMap").onclick=()=>playing?pause():play(false);
  $("stepBack").onclick=()=>{pause();$("graphMode").value="Evidence";idx--;draw();};
  $("stepNext").onclick=()=>{pause();idx++;draw();};
  $("speed").onchange=()=>{if(playing){clearTimeout(clock);tick();}};
  $("resetMap").onclick=()=>{pause();idx=steps.length-1;reset();$("graphMode").value="Identity";draw();};
  root.querySelectorAll(".filters input,.filters select,#layout,#graphMode").forEach(el=>el.onchange=()=>{
    pause();idx=steps.length-1;hidden.clear();focus=null;
    if(el.id==="fieldFilter"||el.id==="edgeFilter")$("graphMode").value="Evidence";
    if(el.id==="graphMode")$("edgeFilter").value="";
    if($("edgeFilter").value==="CANDIDATE_OF")$("candidates").checked=true;
    draw();
  });
  $("fit").onclick=draw;
  $("plus").onclick=()=>{zoom=Math.min(12,zoom*1.3);transform();};
  $("minus").onclick=()=>{zoom=Math.max(.5,zoom/1.3);transform();};
  $("expandGraph").onclick=()=>document.fullscreenElement?document.exitFullscreen():root.requestFullscreen();
  const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  svg.onpointerdown=e=>{
    const id=e.target.closest("[data-node]")?.dataset.node;
    if(id)inspect(id);
    drag={id,x:e.clientX,y:e.clientY,start:point(e),was:id?pos.get(id):pan};
    svg.setPointerCapture(e.pointerId);
  };
  svg.onpointermove=e=>{
    if(!drag)return;
    if(drag.id){const pt=point(e);pos.set(drag.id,[drag.was[0]+pt.x-drag.start.x,drag.was[1]+pt.y-drag.start.y]);paint();}
    else{const scale=svg.getScreenCTM().a;pan=[drag.was[0]+(e.clientX-drag.x)/scale,drag.was[1]+(e.clientY-drag.y)/scale];transform();}
  };
  svg.onpointerup=svg.onpointercancel=()=>{drag=null;};
  svg.onkeydown=e=>{if(e.key==="Enter"||e.key===" ")inspect(e.target.dataset.node);};
  function save(blob,ext){
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=p.id+"."+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  async function exportMap(png){
    const copy=svg.cloneNode(true);
    copy.setAttribute("width","1600");copy.setAttribute("height","1000");
    const src=new Blob([new XMLSerializer().serializeToString(copy)],{type:"image/svg+xml;charset=utf-8"});
    if(!png)return save(src,"svg");
    const img=new Image();img.src=URL.createObjectURL(src);
    await img.decode();
    const canvas=document.createElement("canvas");canvas.width=1600;canvas.height=1000;
    canvas.getContext("2d").drawImage(img,0,0);
    URL.revokeObjectURL(img.src);canvas.toBlob(blob=>save(blob,"png"));
  }
  $("saveSVG").onclick=()=>exportMap(false);$("savePNG").onclick=()=>exportMap(true);
  if(autoplay)$("watch").click();else draw();
}
