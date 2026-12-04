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
    const company=clean(card.dataset.ilCompany||card.querySelector(".il-vacancy-company")?.textContent||"");
    const salary=clean(card.dataset.ilSalary||card.querySelector(".career-salary")?.textContent||card.querySelector(".il-vacancy-salary")?.textContent||"");
    const schedule=clean(card.dataset.ilSchedule||"");
    const published=clean(card.dataset.ilPublished||"");
    return {card,title,region,district,place,company,salary,schedule,published,lat,lng,hasCoords:Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&!!(card.dataset.ilLatitude||card.dataset.latitude)&&!!(card.dataset.ilLongitude||card.dataset.longitude)};
  });
  function focusVacancy(item){
    item.card.scrollIntoView({behavior:"smooth",block:"center"});
    item.card.setAttribute("tabindex","-1");item.card.focus({preventScroll:true});
    item.card.style.outline="2px solid #a78bfa";setTimeout(()=>item.card.style.outline="",1800);
    if(item.hasCoords&&map)map.flyTo({center:[item.lng,item.lat],zoom:15,duration:900});
  }
  function renderSide(items){
    sideList.replaceChildren();
    const located=items.filter(item=>item.hasCoords);
    count.textContent=String(items.length);
    const locatedLabel=document.getElementById("ilJobMapLocatedCount");
    if(locatedLabel)locatedLabel.textContent=located.length+" ta xaritada belgilangan";
    if(!items.length){sideList.innerHTML='<div class="il-job-map-empty">Hozircha faol vakansiyalar topilmadi. Filtrlarni o‘zgartirib ko‘ring.</div>';return;}
    if(!located.length){
      const note=document.createElement("div");note.className="il-job-map-empty";
      note.textContent="Vakansiyalar ro‘yxati tayyor. Ish beruvchi aniq ish joyi koordinatasini kiritgach, e’lon xaritada ham paydo bo‘ladi.";
      sideList.append(note);
    }
    items.slice(0,80).forEach(item=>{
      const button=document.createElement("button");button.type="button";button.className="il-job-map-item";
      const title=document.createElement("strong");title.className="il-job-map-item-title";title.textContent=item.title;
      button.append(title);
      if(item.company){const company=document.createElement("span");company.className="il-job-map-item-company";company.textContent=item.company;button.append(company);}
      if(item.salary){const salary=document.createElement("span");salary.className="il-job-map-item-salary";salary.textContent=item.salary;button.append(salary);}
      const location=document.createElement("span");location.className="il-job-map-item-location";
      location.textContent=item.place||[item.district,item.region].filter(Boolean).join(" · ")||"Hudud aniqlashtirilmagan";
      button.append(location);
      const meta=[item.schedule,item.published].filter(Boolean).join(" · ");
      if(meta){const detail=document.createElement("span");detail.className="il-job-map-item-meta";detail.textContent=meta;button.append(detail);}
      const position=document.createElement("span");position.className="il-job-map-item-pin";
      position.textContent=item.hasCoords?"● Xaritada joylashuvi bor":"○ Aniq xarita nuqtasi kiritilmagan";
      button.append(position);
      button.addEventListener("click",()=>focusVacancy(item));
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
      const popupText=[item.title,item.company,item.salary,item.place||[item.district,item.region].filter(Boolean).join(", "),item.schedule].filter(Boolean).join("\n");
      const popup=new maplibregl.Popup({offset:18,closeButton:false}).setText(popupText);
      const marker=new maplibregl.Marker({element:el,anchor:"center"}).setLngLat([item.lng,item.lat]).setPopup(popup).addTo(map);
      el.addEventListener("click",()=>focusVacancy(item));
      markers.push(marker);
    });
    status.textContent=items.some(item=>item.hasCoords)?"Xaritada aniq koordinatasi mavjud vakansiyalar ko‘rsatilmoqda.":"Vakansiyalar ro‘yxati sinxron. Aniq koordinatalar hali kiritilmagan.";
  }
  function refresh(){
    const items=readCards();
    const signature=items.map(item=>[item.title,item.company,item.salary,item.schedule,item.published,item.region,item.district,item.place,item.lat,item.lng].join("|")).join(";");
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

  function initLocationPickers(scope=document){
    if(!window.maplibregl)return;
    const pickers=[];
    if(scope.matches?.("[data-il-location-picker]"))pickers.push(scope);
    scope.querySelectorAll?.("[data-il-location-picker]").forEach(item=>pickers.push(item));
    pickers.forEach(picker=>{
      if(picker.dataset.ilMapPickerReady==="true")return;
      picker.dataset.ilMapPickerReady="true";
      const openButton=picker.querySelector("[data-il-location-open]");
      const clearButton=picker.querySelector("[data-il-location-clear]");
      const mapWrap=picker.querySelector("[data-il-location-map-wrap]");
      const mapElement=picker.querySelector("[data-il-location-map]");
      const latitudeField=picker.querySelector("[data-il-location-lat]");
      const longitudeField=picker.querySelector("[data-il-location-lng]");
      const pickerStatus=picker.querySelector("[data-il-location-status]");
      if(!openButton||!mapWrap||!mapElement||!latitudeField||!longitudeField||!pickerStatus)return;
      let pickerMap=null,pickerMarker=null;
      const numericPoint=()=>{
        const lat=latitudeField.value.trim()===""?NaN:Number(latitudeField.value);
        const lng=longitudeField.value.trim()===""?NaN:Number(longitudeField.value);
        return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null;
      };
      const showPoint=point=>{
        if(!pickerMap||!point)return;
        if(!pickerMarker)pickerMarker=new maplibregl.Marker({color:"#9b7cff",draggable:true}).setLngLat([point.lng,point.lat]).addTo(pickerMap);
        else pickerMarker.setLngLat([point.lng,point.lat]);
        pickerMap.flyTo({center:[point.lng,point.lat],zoom:15,duration:500});
        pickerStatus.textContent="Tanlangan nuqta: "+point.lat.toFixed(6)+", "+point.lng.toFixed(6);
        pickerMarker.off("dragend",onMarkerDrag);
        pickerMarker.on("dragend",onMarkerDrag);
      };
      const onMarkerDrag=()=>{
        const point=pickerMarker?.getLngLat();
        if(!point)return;
        latitudeField.value=point.lat.toFixed(6);
        longitudeField.value=point.lng.toFixed(6);
        pickerStatus.textContent="Tanlangan nuqta: "+point.lat.toFixed(6)+", "+point.lng.toFixed(6);
        latitudeField.dispatchEvent(new Event("change",{bubbles:true}));
        longitudeField.dispatchEvent(new Event("change",{bubbles:true}));
      };
      const ensureMap=()=>{
        mapWrap.hidden=false;
        if(!pickerMap){
          pickerMap=new maplibregl.Map({container:mapElement,style:"https://tiles.openfreemap.org/styles/dark",center:[66.9597,39.6542],zoom:11,attributionControl:true});
          pickerMap.addControl(new maplibregl.NavigationControl({showCompass:false}),"top-right");
          pickerMap.on("click",event=>{
            const lat=event.lngLat.lat,lng=event.lngLat.lng;
            latitudeField.value=lat.toFixed(6);
            longitudeField.value=lng.toFixed(6);
            showPoint({lat,lng});
            latitudeField.dispatchEvent(new Event("change",{bubbles:true}));
            longitudeField.dispatchEvent(new Event("change",{bubbles:true}));
          });
          pickerMap.on("load",()=>{
            const existing=numericPoint();
            if(existing)showPoint(existing);
          });
          pickerMap.on("error",()=>{pickerStatus.textContent="Xarita qatlamini yuklashda muammo. Manzil maydoni saqlanadi; koordinatasiz davom etishingiz mumkin.";});
        }
        requestAnimationFrame(()=>pickerMap?.resize());
        const existing=numericPoint();
        if(existing&&pickerMap.loaded())showPoint(existing);
      };
      openButton.addEventListener("click",()=>{
        if(mapWrap.hidden)ensureMap();
        else{mapWrap.hidden=true;openButton.textContent="Xaritani qayta ochish";}
        if(!mapWrap.hidden)openButton.textContent="Xaritani yashirish";
      });
      clearButton?.addEventListener("click",()=>{
        latitudeField.value="";longitudeField.value="";
        if(pickerMarker){pickerMarker.remove();pickerMarker=null;}
        pickerStatus.textContent="Xarita nuqtasi tozalandi. Vakansiya hudud va manzil matni bilan joylanishi mumkin.";
        latitudeField.dispatchEvent(new Event("change",{bubbles:true}));
        longitudeField.dispatchEvent(new Event("change",{bubbles:true}));
      });
    });
  }
  function initMap(){
    if(!window.maplibregl){status.textContent="Xarita kutubxonasi yuklanmadi. Vakansiyalar ro‘yxati ishlashda davom etadi.";return;}
    initLocationPickers(document);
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
  const pickerObserver=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1)initLocationPickers(node);} )));
  pickerObserver.observe(document.body,{childList:true,subtree:true});
  ["jobSearch","jobLocationFilter","jobCategoryFilter","jobSalaryFilter","jobSort","jobFilter"].forEach(id=>document.getElementById(id)?.addEventListener("change",()=>setTimeout(refresh,0)));
  if(window.maplibregl){initMap();initLocationPickers(document);}
  else{
    const script=document.createElement("script");script.src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js";script.defer=true;
    script.onload=()=>{initMap();initLocationPickers(document);};script.onerror=()=>{status.textContent="Xarita kutubxonasi yuklanmadi. Vakansiyalar ro‘yxati ishlashda davom etadi.";};
    document.head.append(script);
  }
  refresh();
  window.IDEALAB_JOB_MAP={refresh};
})();
