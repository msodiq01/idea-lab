/* IDEA LAB 3D Job Map — consumes only real coordinates supplied by vacancy records. */
(() => {
  "use strict";
  const root=document.getElementById("ilJobMap");
  const list=document.getElementById("jobList");
  if(!root||!list)return;
  const canvas=document.getElementById("ilJobMapCanvas");
  const sideList=document.getElementById("ilJobMapList");
  const count=document.getElementById("ilJobMapCount");
  const status=document.getElementById("ilJobMapStatus");
  const mapModeButtons=[...root.querySelectorAll("[data-il-map-mode]")];
  let map=null,markers=[],mode="2d",lastSignature="";
  const clean=value=>String(value||"").trim();
  const readCards=()=>[...list.querySelectorAll(":scope > .card")].map(card=>{
    const title=clean(card.dataset.ilTitle||card.querySelector("h3")?.textContent||"Vakansiya");
    const region=clean(card.dataset.ilRegion);
    const district=clean(card.dataset.ilDistrict);
    const place=clean(card.dataset.ilLocation||card.querySelector(".il-vacancy-meta-item")?.textContent||"");
    const lat=Number(card.dataset.ilLatitude||card.dataset.latitude);
    const lng=Number(card.dataset.ilLongitude||card.dataset.longitude);
    return {card,title,region,district,place,lat,lng,hasCoords:Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&!!(card.dataset.ilLatitude||card.dataset.latitude)&&!!(card.dataset.ilLongitude||card.dataset.longitude)};
  });
  function renderSide(items){
    sideList.replaceChildren();
    const located=items.filter(item=>item.hasCoords);
    count.textContent=String(items.length);
    if(!items.length){sideList.innerHTML='<div class="il-job-map-empty">Hozircha faol vakansiyalar topilmadi. Filtrlarni o‘zgartirib ko‘ring.</div>';return;}
    if(!located.length){
      const note=document.createElement("div");note.className="il-job-map-empty";
      note.textContent="Vakansiyalar ro‘yxati tayyor. Hozirgi e’lonlarda aniq GPS koordinatalari saqlanmagan, shu sabab xaritada soxta pin qo‘yilmadi. Ish beruvchi xaritadan manzil tanlash funksiyasi keyingi integratsiya bosqichida ulanadi.";
      sideList.append(note);
    }
    items.slice(0,80).forEach(item=>{
      const button=document.createElement("button");button.type="button";button.className="il-job-map-item";
      const title=document.createElement("strong");title.textContent=item.title;
      const meta=document.createElement("span");meta.textContent=[item.district,item.region].filter(Boolean).join(" · ")||"Hudud aniqlashtirilmagan";
      const position=document.createElement("span");position.textContent=item.hasCoords?"Aniq manzil koordinatasi mavjud":"Aniq manzil belgilanmagan";
      button.append(title,meta,position);
      button.addEventListener("click",()=>{
        item.card.scrollIntoView({behavior:"smooth",block:"center"});
        item.card.setAttribute("tabindex","-1");item.card.focus({preventScroll:true});
        item.card.style.outline="2px solid #a78bfa";setTimeout(()=>item.card.style.outline="",1800);
        if(item.hasCoords&&map)map.flyTo({center:[item.lng,item.lat],zoom:15,duration:900});
      });
      sideList.append(button);
    });
  }
  function clearMarkers(){markers.forEach(marker=>marker.remove());markers=[];}
  function renderMarkers(items){
    if(!map)return;
    clearMarkers();
    items.filter(item=>item.hasCoords).forEach(item=>{
      const el=document.createElement("button");el.type="button";el.className="il-job-map-marker";
      el.setAttribute("aria-label",item.title);el.textContent="•";
      el.style.cssText="width:28px;height:28px;border:2px solid #fff;border-radius:50%;background:#8b5cf6;color:white;font-size:23px;line-height:12px;box-shadow:0 0 0 5px rgba(139,92,246,.2),0 0 22px rgba(139,92,246,.8);cursor:pointer";
      const popup=new maplibregl.Popup({offset:18,closeButton:false}).setText(item.title+" · "+[item.district,item.region].filter(Boolean).join(", "));
      const marker=new maplibregl.Marker({element:el,anchor:"center"}).setLngLat([item.lng,item.lat]).setPopup(popup).addTo(map);
      el.addEventListener("click",()=>{item.card.scrollIntoView({behavior:"smooth",block:"center"});});
      markers.push(marker);
    });
    status.textContent=items.some(item=>item.hasCoords)?"Xaritada aniq koordinatasi mavjud vakansiyalar ko‘rsatilmoqda.":"Vakansiyalar ro‘yxati sinxron. Aniq koordinatalar hali kiritilmagan.";
  }
  function refresh(){
    const items=readCards();
    const signature=items.map(item=>[item.title,item.region,item.district,item.lat,item.lng].join("|")).join(";");
    if(signature===lastSignature)return;
    lastSignature=signature;
    renderSide(items);renderMarkers(items);
  }
  function setMode(next){
    mode=next;
    mapModeButtons.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.ilMapMode===mode)));
    if(map){
      try{if(typeof map.setProjection==="function")map.setProjection({type:mode==="globe"?"globe":"mercator"});}catch(_){}
      if(mode==="3d"){map.easeTo({pitch:58,bearing:-18,duration:700});}
      else if(mode==="2d"){map.easeTo({pitch:0,bearing:0,duration:700});}
      else {map.flyTo({center:[66.9597,39.6542],zoom:1.7,pitch:18,bearing:0,duration:900});}
    }
  }
  mapModeButtons.forEach(button=>button.addEventListener("click",()=>setMode(button.dataset.ilMapMode)));
  function initMap(){
    if(!window.maplibregl){status.textContent="Xarita kutubxonasi yuklanmadi. Vakansiyalar ro‘yxati ishlashda davom etadi.";return;}
    try{
      map=new maplibregl.Map({container:canvas,style:"https://tiles.openfreemap.org/styles/dark",center:[66.9597,39.6542],zoom:10,pitch:0,attributionControl:true});
      map.addControl(new maplibregl.NavigationControl({showCompass:true}),"top-right");
      map.on("load",()=>{
        try{
          const layers=map.getStyle().layers||[];
          const labelLayer=layers.find(layer=>layer.type==="symbol")?.id;
          if(map.getSource("openmaptiles")&&!map.getLayer("il-3d-buildings")){
            map.addLayer({id:"il-3d-buildings",source:"openmaptiles","source-layer":"building",type:"fill-extrusion",minzoom:13,paint:{"fill-extrusion-color":"#65558d","fill-extrusion-height":["coalesce",["get","render_height"],["get","height"],8],"fill-extrusion-base":["coalesce",["get","render_min_height"],["get","min_height"],0],"fill-extrusion-opacity":0.72}},labelLayer);
          }
        }catch(_){}
        refresh();setMode(mode);
      });
      map.on("error",()=>{status.textContent="Xarita qatlamini yuklashda muammo. Vakansiyalar ro‘yxati saqlanadi.";});
    }catch(_){status.textContent="Xarita ochilmadi. Vakansiyalar ro‘yxati ishlashda davom etadi.";}
  }
  const observer=new MutationObserver(()=>refresh());
  observer.observe(list,{childList:true,subtree:true});
  ["jobSearch","jobLocationFilter","jobCategoryFilter","jobSalaryFilter","jobSort","jobFilter"].forEach(id=>document.getElementById(id)?.addEventListener("change",()=>setTimeout(refresh,0)));
  if(window.maplibregl)initMap();
  else{
    const script=document.createElement("script");script.src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js";script.defer=true;
    script.onload=initMap;script.onerror=()=>{status.textContent="Xarita kutubxonasi yuklanmadi. Vakansiyalar ro‘yxati ishlashda davom etadi.";};
    document.head.append(script);
  }
  refresh();
  window.IDEALAB_JOB_MAP={refresh};
})();
