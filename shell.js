const routes = {
  overview:["Overview","M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"],
  explorer:["Record explorer","M19 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0M16 16l6 6"],
  golden:["Golden Records","M4 3h16v18H4zM8 8h8M8 12h4M11 16l2 2 4-4"],
  graph:["Identity Graph","M3 3h6v6H3zM15 3h6v6h-6zM9 15h6v6H9zM6 9l6 6 6-6"],
  pipeline:["ML pipeline","M3 3h6v6H3zM15 15h6v6h-6zM9 6h6q3 0 3 3v6M3 15h6v6H3zM6 9v6"],
  evaluation:["Evaluation","M3 3v18h18M8 16v-5M13 16V6M18 16V9"],
  evidence:["Dataset explorer","M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0"]
};
const symbols={menu:"M3 5h18M3 12h18M3 19h18",link:"M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",layers:"M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"};
function icon(key){
  return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+(symbols[key]||routes[key][1])+'"/></svg>';
}
document.body.insertAdjacentHTML("afterbegin",`
  <aside id="rail">
    <a class="wordmark" href="index.html"><svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true"><rect fill="#2563eb" width="36" height="36" rx="10"/><path stroke="white" stroke-width="2" d="M10 11l16 7-16 7z" fill="none"/><g fill="white"><circle cx="10" cy="11" r="3.6"/><circle cx="26" cy="18" r="3.6"/><circle cx="10" cy="25" r="3.6"/></g></svg><span>Entity<span>Studio</span></span></a>
    <nav>${Object.entries(routes).map(([id,[title]])=>
      (id==="overview"||id==="pipeline"?'<div class="caps">'+(id==="overview"?"Workspace":"Research")+'</div>':"")+
      '<a href="'+("#"+id)+'" title="'+title+'" data-route="'+id+'">'+icon(id)+'<span>'+title+'</span></a>').join("")}</nav>
  </aside>
  <header id="mast"><button id="toggleNav" title="Toggle sidebar" aria-label="Toggle sidebar">${icon("menu")}</button>
    <span class="crumb">Workspace &nbsp; / &nbsp;</span><strong id="context"></strong>
    <span id="sourceMode" class="badge">Recorded artifacts</span>
  </header>`);
document.querySelectorAll("[data-icon]").forEach(el=>el.insertAdjacentHTML("afterbegin",icon(el.dataset.icon)));
const narrow = matchMedia("(max-width: 840px)");
const collapse=()=>{
  document.body.classList.toggle(narrow.matches?"showNav":"mini");
  window.dispatchEvent(new Event("resize"));
};
document.getElementById("toggleNav").onclick=collapse;
document.addEventListener("click",e=>{
  if(!e.target.closest("#toggleNav"))document.body.classList.remove("showNav");
});
function showRoute(){
  const hash=location.hash.slice(1);
  const id=Object.hasOwn(routes,hash)?hash:"overview";
  document.querySelectorAll("[data-route]").forEach(a=>{
    if(a.dataset.route===id)a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  });
  document.getElementById("context").textContent=routes[id][0];
  document.title=routes[id][0]+" · Entity Studio";
  setTab(id);
  if(id==="graph"||id==="golden")identityLab.enter(id);
  window.scrollTo(0,0);
}
window.addEventListener("hashchange",showRoute);
document.addEventListener("DOMContentLoaded",showRoute);
