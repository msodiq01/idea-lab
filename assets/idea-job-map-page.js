/* IDEA LAB — standalone vacancy map and regional directory */
(() => {
"use strict";
const $=id=>document.getElementById(id),regionSelect=$("jobMapRegion"),districtSelect=$("jobMapDistrict"),sortSelect=$("jobMapSort"),searchInput=$("jobMapSearch"),vacancyList=$("jobMapVacancyList");
const countLabel=$("jobMapCount"),selectedTitle=$("jobMapSelectedTitle"),selectedMeta=$("jobMapSelectedMeta"),status=$("jobMapStatus"),mapCanvas=$("jobMapCanvas");
const originButton=$("jobMapChooseOrigin"),originClearButton=$("jobMapClearOrigin"),originStatus=$("jobMapOriginStatus");
const modeButtons=[...document.querySelectorAll("[data-job-map-mode]")];
const regions=[
{name:"Qoraqalpog‘iston Respublikasi",aliases:["qoraqalpogiston","karakalpakstan","nukus"],center:[59.6103,42.4619]},
{name:"Andijon viloyati",aliases:["andijon","andijan"],center:[72.3442,40.7821]},
{name:"Buxoro viloyati",aliases:["buxoro","bukhara"],center:[64.4286,39.7747]},
{name:"Jizzax viloyati",aliases:["jizzax","jizzakh"],center:[67.8422,40.1158]},
{name:"Qashqadaryo viloyati",aliases:["qashqadaryo","qarshi","kashkadarya"],center:[65.7892,38.8606]},
{name:"Navoiy viloyati",aliases:["navoiy","navoi"],center:[65.3792,40.0844]},
{name:"Namangan viloyati",aliases:["namangan"],center:[71.6726,40.9983]},
{name:"Samarqand viloyati",aliases:["samarqand","samarkand"],center:[66.9597,39.6542]},
{name:"Surxondaryo viloyati",aliases:["surxondaryo","termiz","termez"],center:[67.2783,37.2242]},
{name:"Sirdaryo viloyati",aliases:["sirdaryo","guliston","syrdarya"],center:[68.7811,40.4897]},
{name:"Toshkent viloyati",aliases:["toshkent viloyati","tashkent region","chirchiq","olmaliq","angren"],center:[69.5901,41.0150]},
{name:"Toshkent shahri",aliases:["toshkent shahri","tashkent city","tashkent","ташкент"],center:[69.2401,41.2995]},
{name:"Farg‘ona viloyati",aliases:["fargona","fergana","qoqon","margilon"],center:[71.7843,40.3864]},
{name:"Xorazm viloyati",aliases:["xorazm","urgench","urganch","khorezm"],center:[60.6310,41.5500]}
];
let jobs=[],map=null,markers=[],selectedRegion="",selectedDistrict="",mode="2d",origin=null,originMarker=null,choosingOrigin=false,jobLayerEventsBound=false,activeJobPopup=null;
const JOB_GEOJSON_SOURCE="jm-vacancy-points";
const normalize=v=>String(v??"").toLocaleLowerCase("uz-UZ").replace(/[’‘ʻ\u02bc\x60´]/g,"'").replace(/[^a-z0-9\u0400-\u04ff]+/g," ").trim();
const coord=(v,max)=>{if(v===null||v===undefined||v==="")return null;const n=Number(v);return Number.isFinite(n)&&Math.abs(n)<=max?n:null;};
function findRegion(value){const t=normalize(value);if(!t)return null;return regions.find(r=>normalize(r.name)===t||r.aliases.some(a=>t.includes(normalize(a))||normalize(a).includes(t)))||null;}
function dateLabel(value){if(!value)return "";const raw=String(value),d=new Date(raw);if(Number.isFinite(d.getTime())&&!/^Manba/i.test(raw))return d.toLocaleDateString("uz-UZ",{day:"2-digit",month:"2-digit",year:"numeric"});return raw.match(/\d{2}\.\d{2}\.\d{4}/)?.[0]||raw;}
function publishedTime(job){const raw=String(job.publishedRaw||job.date||"");const m=raw.match(/(\d{2})\.(\d{2})\.(\d{4})/);if(m)return new Date(Number(m[3]),Number(m[2])-1,Number(m[1])).getTime();const t=Date.parse(raw);return Number.isFinite(t)?t:0;}
function salaryValue(job){const raw=String(job.salary||"").toLocaleLowerCase("uz-UZ");const m=raw.match(/(\d{1,3}(?:[\s\u00a0]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)/);if(!m)return 0;const amount=Number(m[1].replace(/[\s\u00a0]/g,"").replace(",", "."));if(!Number.isFinite(amount))return 0;return /mln|million|млн/.test(raw)?amount*1000000:/ming|тыс/.test(raw)?amount*1000:amount;}
function distanceKm(job){if(!origin||job.latitude===null||job.longitude===null)return null;const rad=value=>value*Math.PI/180;const dLat=rad(job.latitude-origin.lat),dLng=rad(job.longitude-origin.lng);const a=Math.sin(dLat/2)**2+Math.cos(rad(origin.lat))*Math.cos(rad(job.latitude))*Math.sin(dLng/2)**2;return 6371.0088*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));}
function distanceText(job){const km=distanceKm(job);if(km===null)return "Aniq koordinata yo‘q — masofa hisoblanmadi";if(km<1)return "Tanlangan nuqtadan "+Math.round(km*1000)+" m";return "Tanlangan nuqtadan "+km.toFixed(1)+" km";}
function populateDistricts(){if(!districtSelect)return;const previous=selectedDistrict;districtSelect.replaceChildren(new Option(selectedRegion?"Barcha tuman / shahar / joy":"Avval hududni tanlang",""));const labels=[...new Set(jobs.filter(job=>!selectedRegion||job.regionInfo?.name===selectedRegion).map(job=>job.areaLabel).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"uz"));labels.forEach(label=>districtSelect.append(new Option(label,label)));districtSelect.disabled=!selectedRegion||!labels.length;if(previous&&labels.includes(previous)){selectedDistrict=previous;districtSelect.value=previous;}else{selectedDistrict="";districtSelect.value="";}}
function updateOriginUI(){const active=Boolean(origin);if(originButton){originButton.setAttribute("aria-pressed",String(choosingOrigin));originButton.textContent=choosingOrigin?"Xaritada nuqtani bosing…":active?"◎ Boshlang‘ich nuqtani o‘zgartirish":"◎ Xaritadan boshlang‘ich nuqta tanlash";}if(originClearButton)originClearButton.hidden=!active;if(originStatus)originStatus.textContent=active?"Tanlangan nuqta: "+origin.lat.toFixed(5)+", "+origin.lng.toFixed(5)+". Masofa faqat aniq koordinatali vakansiyalar uchun hisoblanadi.":"Masofani hisoblash uchun xaritada o‘zingiz tanlagan joyni bosing.";if(sortSelect){const nearest=sortSelect.querySelector('option[value="nearest"]');if(nearest)nearest.disabled=!active;if(!active&&sortSelect.value==="nearest")sortSelect.value="newest";}}
function clearOrigin(){origin=null;choosingOrigin=false;if(originMarker){originMarker.remove();originMarker=null;}if(map)map.getCanvas().style.cursor="";updateOriginUI();renderList();if(map)renderMarkers();}
function setOrigin(point){origin=point;choosingOrigin=false;if(map)map.getCanvas().style.cursor="";if(originMarker)originMarker.remove();const el=node("div","jm-origin-marker","◎");el.setAttribute("aria-label","Siz tanlagan boshlang‘ich nuqta");originMarker=new maplibregl.Marker({element:el,anchor:"center"}).setLngLat([point.lng,point.lat]).addTo(map);updateOriginUI();if(sortSelect)sortSelect.value="nearest";renderList();status.textContent="Boshlang‘ich nuqta belgilandi. Endi aniq koordinatali vakansiyalar masofa bo‘yicha saralanadi.";}
function internalJob(j,i){const region=String(j.region_label||""),district=String(j.district_label||""),loc=String(j.location_label||"");return{
uid:"idea-"+String(j.id||i),kind:"internal",title:String(j.title||"Lavozim ko‘rsatilmagan"),company:String(j.company_name||"Tashkilot"),salary:String(j.salary_label||"Maosh kelishiladi"),
region,district,location:loc,areaLabel:district||loc,address:[region,district,loc].filter(Boolean).join(" · ")||"Aniq manzil e’londa ko‘rsatilmagan",schedule:String(j.schedule_label||""),date:dateLabel(j.published_at),publishedRaw:String(j.published_at||""),dateLabel:"Joylangan sana",
description:String(j.description||""),phone:String(j.contact_phone||""),contactName:String(j.contact_name||""),sourceUrl:"",latitude:coord(j.latitude??j.lat,90),longitude:coord(j.longitude??j.lng,180),regionInfo:findRegion(region+" "+district+" "+loc),verified:true};}
function externalJob(j,i){const region=String(j.region||""),place=String(j.place||"");return{
uid:"external-"+i,kind:"external",title:String(j.title||"Lavozim ko‘rsatilmagan"),company:String(j.company||"Ish beruvchi ko‘rsatilmagan"),salary:String(j.pay||"Maosh manbada aniqlashtiriladi"),
region,district:"",location:place,areaLabel:place,address:[region,place].filter(Boolean).join(" · ")||"Aniq manzil manbada ko‘rsatilmagan",schedule:String(j.schedule||""),date:dateLabel(j.date),publishedRaw:String(j.date||""),dateLabel:/manba/i.test(String(j.date||""))?"Manba tekshirilgan":"E’lon sanasi",
description:String(j.details||""),phone:Array.isArray(j.contacts)?j.contacts.map(String):[],telegram:String(j.telegram||""),sourceUrl:String(j.source||""),latitude:coord(j.latitude??j.lat,90),longitude:coord(j.longitude??j.lng,180),regionInfo:findRegion(region+" "+place),verified:false};}
function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}
function addLink(parent,label,href,cls){if(!href)return;const a=node("a",cls,label);a.href=href;if(/^https:\/\//i.test(href)){a.target="_blank";a.rel="noopener noreferrer";}parent.append(a);}
function filtered(){const q=normalize(searchInput?.value||"");const items=jobs.filter(j=>(!selectedRegion||j.regionInfo?.name===selectedRegion)&&(!selectedDistrict||j.areaLabel===selectedDistrict)&&(!q||normalize([j.title,j.company,j.region,j.district,j.location,j.address,j.salary,j.schedule,j.description].join(" ")).includes(q)));const sort=sortSelect?.value||"newest";if(sort==="nearest"&&origin)return items.sort((a,b)=>(distanceKm(a)??Infinity)-(distanceKm(b)??Infinity));if(sort==="salary")return items.sort((a,b)=>salaryValue(b)-salaryValue(a)||publishedTime(b)-publishedTime(a));return items.sort((a,b)=>publishedTime(b)-publishedTime(a)||(a.kind===b.kind?a.title.localeCompare(b.title,"uz"):(a.kind==="internal"?-1:1)));}
function focusCard(job){const card=[...vacancyList.querySelectorAll("[data-job-uid]")].find(n=>n.dataset.jobUid===job.uid);if(card){card.scrollIntoView({behavior:"smooth",block:"center"});card.classList.add("is-highlighted");setTimeout(()=>card.classList.remove("is-highlighted"),1600);}}
function buildCard(j){const card=node("article","jm-vacancy-card");card.dataset.jobUid=j.uid;const top=node("div","jm-card-top");top.append(node("span",j.verified?"jm-source-badge is-platform":"jm-source-badge",j.verified?"IDEA LAB e’loni":"Tashqi e’lon"));if(!j.verified)top.append(node("span","jm-unverified","Ish beruvchi bilan qayta tasdiqlanmagan"));card.append(top,node("h3","jm-vacancy-title",j.title),node("p","jm-company",j.company),node("p","jm-salary",j.salary));
const adr=node("div","jm-card-address");adr.append(node("span","jm-address-label","ISH JOYI / MANZIL"),node("strong","",j.address));card.append(adr);
const meta=node("div","jm-card-meta");if(j.schedule)meta.append(node("span","",j.schedule));if(j.date)meta.append(node("span","",j.dateLabel+": "+j.date));if(origin)meta.append(node("span",distanceKm(j)===null?"jm-distance-muted":"jm-distance-value",distanceText(j)));card.append(meta);
if(j.description){const d=node("details","jm-card-details");d.append(node("summary","","Vazifalar va talablar"),node("p","",j.description));card.append(d);}
const actions=node("div","jm-card-actions");if(j.kind==="internal"){if(j.contactName)actions.append(node("span","jm-contact-name","Aloqa: "+j.contactName));if(j.phone)addLink(actions,"Qo‘ng‘iroq · "+j.phone,"tel:"+j.phone.replace(/[^0-9+]/g,""),"jm-action-link");addLink(actions,"Batafsil / ariza","career.html?mode=seeker#career-section","jm-action-primary");}
else{const phones=Array.isArray(j.phone)?j.phone:[];phones.slice(0,2).forEach(p=>addLink(actions,"Qo‘ng‘iroq · "+p,"tel:"+p.replace(/[^0-9+]/g,""),"jm-action-link"));if(!phones.length&&j.telegram)addLink(actions,"Telegram orqali bog‘lanish","https://t.me/"+encodeURIComponent(j.telegram),"jm-action-link");if(j.sourceUrl&&/^https:\/\//i.test(j.sourceUrl))addLink(actions,"Asl e’lonni ko‘rish",j.sourceUrl,"jm-action-primary");}card.append(actions);return card;}
function renderList(){const items=filtered();vacancyList.replaceChildren();countLabel.textContent=String(items.length);selectedTitle.textContent=selectedDistrict||selectedRegion||"O‘zbekiston bo‘yicha barcha hududlar";const exact=items.filter(j=>j.latitude!==null&&j.longitude!==null).length;selectedMeta.textContent=items.length+" ta e’lon · "+exact+" ta aniq koordinatali ish joyi"+(origin?" · masofa tanlangan nuqtadan":"");if(!items.length){vacancyList.append(node("div","jm-empty","Bu hudud, tuman yoki qidiruv bo‘yicha vakansiya topilmadi. Filtrlarni o‘zgartirib ko‘ring."));return;}items.forEach(j=>vacancyList.append(buildCard(j)));}
function clearMarkers(){markers.forEach(m=>m.remove());markers=[];}
function jobFeatureCollection(items){return{type:"FeatureCollection",features:items.filter(j=>j.latitude!==null&&j.longitude!==null).map(j=>({type:"Feature",geometry:{type:"Point",coordinates:[j.longitude,j.latitude]},properties:{uid:j.uid,title:j.title,company:j.company,salary:j.salary,address:j.address,schedule:j.schedule}}))};}
function bindJobLayerInteractions(){if(jobLayerEventsBound||!map||!map.getLayer("jm-job-clusters")||!map.getLayer("jm-job-points"))return;jobLayerEventsBound=true;
map.on("click","jm-job-clusters",event=>{const feature=event.features?.[0];if(!feature)return;const clusterId=feature.properties.cluster_id,source=map.getSource(JOB_GEOJSON_SOURCE);if(!source)return;source.getClusterExpansionZoom(clusterId,(error,zoom)=>{if(error)return;map.easeTo({center:feature.geometry.coordinates,zoom,duration:550});});});
map.on("click","jm-job-points",event=>{const feature=event.features?.[0];if(!feature)return;const job=jobs.find(item=>item.uid===feature.properties.uid);if(!job)return;focusCard(job);if(activeJobPopup)activeJobPopup.remove();activeJobPopup=new maplibregl.Popup({offset:16,closeButton:true}).setLngLat(feature.geometry.coordinates).setText([job.title,job.company,job.salary,job.address,job.schedule].filter(Boolean).join("\n")).addTo(map);});
["jm-job-clusters","jm-job-points"].forEach(layer=>{map.on("mouseenter",layer,()=>{map.getCanvas().style.cursor="pointer";});map.on("mouseleave",layer,()=>{if(!choosingOrigin)map.getCanvas().style.cursor="";});});}
function ensureJobLayers(){if(!map||!map.isStyleLoaded())return null;let source=map.getSource(JOB_GEOJSON_SOURCE);if(!source){map.addSource(JOB_GEOJSON_SOURCE,{type:"geojson",data:jobFeatureCollection([]),cluster:true,clusterMaxZoom:13,clusterRadius:48});source=map.getSource(JOB_GEOJSON_SOURCE);}
if(!map.getLayer("jm-job-clusters"))map.addLayer({id:"jm-job-clusters",type:"circle",source:JOB_GEOJSON_SOURCE,filter:["has","point_count"],paint:{"circle-color":["step",["get","point_count"],"#8d70ed",5,"#7059cf",20,"#5148a5"],"circle-radius":["step",["get","point_count"],18,5,22,20,27],"circle-stroke-color":"#e8ddff","circle-stroke-width":2,"circle-opacity":0.96}});
if(!map.getLayer("jm-job-cluster-count"))map.addLayer({id:"jm-job-cluster-count",type:"symbol",source:JOB_GEOJSON_SOURCE,filter:["has","point_count"],layout:{"text-field":["get","point_count_abbreviated"],"text-font":["Open Sans Bold","Arial Unicode MS Bold"],"text-size":11},paint:{"text-color":"#ffffff","text-halo-color":"#51408d","text-halo-width":0.8}});
if(!map.getLayer("jm-job-point-glow"))map.addLayer({id:"jm-job-point-glow",type:"circle",source:JOB_GEOJSON_SOURCE,filter:["!",["has","point_count"]],paint:{"circle-radius":13,"circle-color":"#a78bfa","circle-opacity":0.2,"circle-blur":0.35}});
if(!map.getLayer("jm-job-points"))map.addLayer({id:"jm-job-points",type:"circle",source:JOB_GEOJSON_SOURCE,filter:["!",["has","point_count"]],paint:{"circle-radius":7,"circle-color":"#9875f5","circle-stroke-color":"#d9fff9","circle-stroke-width":2,"circle-opacity":1}});
bindJobLayerInteractions();return source;}
function setRegion(name,move){selectedRegion=name||"";selectedDistrict="";if(regionSelect)regionSelect.value=selectedRegion;populateDistricts();renderList();if(map&&move&&selectedRegion){const r=regions.find(x=>x.name===selectedRegion);if(r)map.flyTo({center:r.center,zoom:7.1,duration:850});}if(map)renderMarkers();}
function renderMarkers(){if(!map)return;clearMarkers();if(activeJobPopup){activeJobPopup.remove();activeJobPopup=null;}const items=filtered();const source=ensureJobLayers();if(source)source.setData(jobFeatureCollection(items));
const groups=new Map();items.filter(j=>j.latitude===null||j.longitude===null).forEach(j=>{if(j.regionInfo){const k=j.regionInfo.name;groups.set(k,(groups.get(k)||0)+1);}});
groups.forEach((total,name)=>{const r=regions.find(x=>x.name===name);if(!r)return;const b=node("button","jm-region-marker",String(total));b.type="button";b.setAttribute("aria-label",name+" — "+total+" ta vakansiya. Hudud markazi taxminiy.");const pop=new maplibregl.Popup({offset:22,closeButton:false}).setText(name+"\n"+total+" ta vakansiya\nHudud markazi taxminiy; aniq ish manzili emas.");const m=new maplibregl.Marker({element:b,anchor:"center"}).setLngLat(r.center).setPopup(pop).addTo(map);b.addEventListener("click",()=>setRegion(name,true));markers.push(m);});
const n=items.filter(j=>j.latitude!==null&&j.longitude!==null).length;status.textContent=n?n+" ta aniq koordinatali ish joyi xaritada yaqin pinlar guruhlangan holda ko‘rsatilmoqda. Raqamli guruhni bossangiz, xarita kattalashadi. Hudud markazlari taxminiy.":"Hozircha aniq koordinatali ish joylari yo‘q. Yashil belgilar hududdagi e’lonlar sonini bildiradi; manzillar o‘ng tomonda ko‘rsatiladi."; }
function setMode(next){mode=next;modeButtons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.jobMapMode===mode)));if(!map)return;try{if(map.setProjection)map.setProjection({type:mode==="globe"?"globe":"mercator"});}catch(_){}if(mode==="3d")map.easeTo({pitch:55,bearing:-16,duration:700});else if(mode==="2d")map.easeTo({pitch:0,bearing:0,duration:700});else map.flyTo({center:[64.5,41.3],zoom:1.8,pitch:16,bearing:0,duration:900});}
function applyMapPalette(){
const layers=map.getStyle().layers||[];
layers.forEach(layer=>{
const id=(layer.id+" "+(layer["source-layer"]||"")).toLowerCase();
try{
if(layer.type==="background"&&layer.paint&&"background-color" in layer.paint)map.setPaintProperty(layer.id,"background-color","#0b1221");
if(layer.type==="fill"&&layer.paint&&"fill-color" in layer.paint){
let fill=null,outline=null;
if(/water/.test(id)){fill="#111f38";outline="#28466b";}
else if(/park|grass|wood|green/.test(id)){fill="#102b30";outline="#1b474a";}
else if(/building/.test(id)){fill="#202541";outline="#394163";}
else if(/landuse|landcover|residential|industrial/.test(id)){fill="#151d30";outline="#26344e";}
if(fill)map.setPaintProperty(layer.id,"fill-color",fill);
if(outline&&"fill-outline-color" in layer.paint)map.setPaintProperty(layer.id,"fill-outline-color",outline);
}
if(layer.type==="line"&&layer.paint&&"line-color" in layer.paint){
if(/waterway/.test(id))map.setPaintProperty(layer.id,"line-color","#245d78");
else if(/boundary/.test(id))map.setPaintProperty(layer.id,"line-color","#66549c");
else if(/transportation|road/.test(id))map.setPaintProperty(layer.id,"line-color",/motorway|trunk|major|primary/.test(id)?"#4c4774":"#303b58");
}
if(layer.type==="symbol"&&layer.paint&&"text-color" in layer.paint){
map.setPaintProperty(layer.id,"text-color","#c8d2e7");
if("text-halo-color" in layer.paint)map.setPaintProperty(layer.id,"text-halo-color","#0b1221");
if("text-halo-width" in layer.paint)map.setPaintProperty(layer.id,"text-halo-width",1.15);
}
}catch(_){}
});
}
function addAdministrativeBoundaries(){
if(!map||!map.isStyleLoaded())return;
const before=(map.getStyle().layers||[]).find(layer=>layer.type==="symbol")?.id;
const sources=[
{id:"jm-admin-adm2",url:"https://raw.githubusercontent.com/wmgeolab/geoBoundaries/9469f09/releaseData/gbOpen/UZB/ADM2/geoBoundaries-UZB-ADM2_simplified.geojson"},
{id:"jm-admin-adm1",url:"https://raw.githubusercontent.com/wmgeolab/geoBoundaries/9469f09/releaseData/gbOpen/UZB/ADM1/geoBoundaries-UZB-ADM1_simplified.geojson"}
];
sources.forEach(item=>{if(!map.getSource(item.id))map.addSource(item.id,{type:"geojson",data:item.url});});
if(!map.getLayer("jm-admin-district-fill"))map.addLayer({id:"jm-admin-district-fill",type:"fill",source:"jm-admin-adm2",paint:{"fill-color":"#8d70ed","fill-opacity":0.035}},before);
if(!map.getLayer("jm-admin-district-outline"))map.addLayer({id:"jm-admin-district-outline",type:"line",source:"jm-admin-adm2",paint:{"line-color":"#8f7bd0","line-width":["interpolate",["linear"],["zoom"],5,0.45,9,1.05,12,1.45],"line-opacity":0.72}},before);
if(!map.getLayer("jm-admin-district-labels"))map.addLayer({id:"jm-admin-district-labels",type:"symbol",source:"jm-admin-adm2",minzoom:7,layout:{"text-field":["coalesce",["get","shapeName"],["get","shapeName_en"],""],"text-size":["interpolate",["linear"],["zoom"],7,9,11,12],"text-font":["Open Sans Regular","Arial Unicode MS Regular"],"text-max-width":8,"text-allow-overlap":false},paint:{"text-color":"#d5cafa","text-halo-color":"#101629","text-halo-width":1.25}},before);
if(!map.getLayer("jm-admin-region-outline"))map.addLayer({id:"jm-admin-region-outline",type:"line",source:"jm-admin-adm1",paint:{"line-color":"#48dfd0","line-width":["interpolate",["linear"],["zoom"],4,1.1,8,2.1,11,2.8],"line-opacity":0.92}},before);
if(!map.getLayer("jm-admin-region-labels"))map.addLayer({id:"jm-admin-region-labels",type:"symbol",source:"jm-admin-adm1",minzoom:4,layout:{"text-field":["coalesce",["get","shapeName"],["get","shapeName_en"],""],"text-size":["interpolate",["linear"],["zoom"],4,10,8,14],"text-font":["Open Sans Bold","Arial Unicode MS Bold"],"text-max-width":9},paint:{"text-color":"#8cebe0","text-halo-color":"#0b1221","text-halo-width":1.5}},before);
if(!map.__jmBoundaryClickBound){map.__jmBoundaryClickBound=true;map.on("click","jm-admin-district-fill",event=>{const feature=event.features?.[0];if(!feature)return;const p=feature.properties||{},name=p.shapeName||p.shapeName_en||"Tuman / shahar";const popupText=name+"\nMa’muriy chegara: geoBoundaries ADM2 · 2020 ma’lumotlari\nBu chegara ish joyining aniq manzili emas.";new maplibregl.Popup({offset:12,closeButton:true}).setLngLat(event.lngLat).setText(popupText).addTo(map);status.textContent=name+" tumani/shahri chegarasi tanlandi. Vakansiyalar ro‘yxatini hudud filtri orqali toraytiring.";});map.on("mouseenter","jm-admin-district-fill",()=>{if(!choosingOrigin)map.getCanvas().style.cursor="pointer";});map.on("mouseleave","jm-admin-district-fill",()=>{if(!choosingOrigin)map.getCanvas().style.cursor="";});}
}
function initializeMap(){if(!window.maplibregl){status.textContent="Xarita kutubxonasi yuklanmadi. Vakansiyalar ro‘yxati ishlashda davom etadi.";return;}try{map=new maplibregl.Map({container:mapCanvas,style:"https://tiles.openfreemap.org/styles/dark",center:[64.5,41.3],zoom:5.15,attributionControl:true});map.addControl(new maplibregl.NavigationControl({showCompass:true}),"top-right");map.addControl(new maplibregl.AttributionControl({customAttribution:"Ma’muriy chegaralar: geoBoundaries · ADM2 OCHA 2020 · ADM1 OpenStreetMap 2017"}));
map.on("click",event=>{if(!choosingOrigin)return;setOrigin({lat:event.lngLat.lat,lng:event.lngLat.lng});});
map.on("load",()=>{try{applyMapPalette();addAdministrativeBoundaries();const layers=map.getStyle().layers||[],label=layers.find(x=>x.type==="symbol")?.id;if(map.getSource("openmaptiles")&&!map.getLayer("jm-3d-buildings"))map.addLayer({id:"jm-3d-buildings",source:"openmaptiles","source-layer":"building",type:"fill-extrusion",minzoom:13,paint:{"fill-extrusion-color":"#554681","fill-extrusion-height":["coalesce",["get","render_height"],["get","height"],8],"fill-extrusion-base":["coalesce",["get","render_min_height"],["get","min_height"],0],"fill-extrusion-opacity":0.78}},label);}catch(_){}ensureJobLayers();renderMarkers();status.textContent="Hududni tanlang yoki o‘ng tomondagi ro‘yxatdan vakansiya qidiring.";});
map.on("error",()=>status.textContent="Xarita qatlamini yuklashda muammo. Vakansiyalar ro‘yxati ishlashda davom etadi.");}catch(_){status.textContent="Xarita ochilmadi. Vakansiyalar ro‘yxati ishlashda davom etadi.";}}
function initRegions(){regions.forEach(r=>regionSelect.append(new Option(r.name,r.name)));populateDistricts();}
async function loadVacancies(){vacancyList.replaceChildren(node("div","jm-empty","Vakansiyalar yuklanmoqda…"));const all=[],data=window.IDEALAB_DATA;if(data&&typeof data.listPublicJobPosts==="function"){try{let offset=0,size=50;while(true){const response=await data.listPublicJobPosts({limit:size,offset});if(!response?.ok){status.textContent="IDEA LAB katalogini yuklab bo‘lmadi. Tashqi manbalardagi e’lonlar ko‘rsatiladi.";break;}const rows=Array.isArray(response.data)?response.data:[];rows.forEach((j,i)=>all.push(internalJob(j,offset+i)));if(rows.length<size)break;offset+=size;}}catch(_){status.textContent="Serverdagi vakansiyalarni yuklashda xatolik. Tashqi e’lonlar ham ko‘rsatiladi.";}}
const external=Array.isArray(window.IDEALAB_EXTERNAL_VACANCIES)?window.IDEALAB_EXTERNAL_VACANCIES:[],seen=new Set(all.map(j=>normalize(j.title+"|"+j.company+"|"+j.region)));external.map(externalJob).forEach(j=>{const k=normalize(j.title+"|"+j.company+"|"+j.region);if(!seen.has(k))all.push(j);});jobs=all;initRegions();const available=new Set(jobs.map(j=>j.regionInfo?.name).filter(Boolean));[...regionSelect.options].forEach(o=>{if(o.value&&!available.has(o.value))o.disabled=true;});renderList();if(map)renderMarkers();if(!jobs.length)vacancyList.replaceChildren(node("div","jm-empty","Hozircha ochiq vakansiya topilmadi."));}
regionSelect.addEventListener("change",()=>setRegion(regionSelect.value,true));districtSelect.addEventListener("change",()=>{selectedDistrict=districtSelect.value;renderList();if(map)renderMarkers();});
sortSelect.addEventListener("change",()=>{renderList();if(map)renderMarkers();});
searchInput.addEventListener("input",()=>{renderList();if(map)renderMarkers();});
originButton.addEventListener("click",()=>{if(!map){originStatus.textContent="Xarita hali tayyor emas. Birozdan keyin qayta bosing.";return;}choosingOrigin=!choosingOrigin;map.getCanvas().style.cursor=choosingOrigin?"crosshair":"";updateOriginUI();status.textContent=choosingOrigin?"Masofa hisoblanishi kerak bo‘lgan boshlang‘ich joyni xaritada bosing.":"Nuqta tanlash bekor qilindi.";});
originClearButton.addEventListener("click",clearOrigin);
document.querySelector("[data-job-map-reset]").addEventListener("click",()=>{searchInput.value="";selectedDistrict="";if(sortSelect)sortSelect.value="newest";setRegion("",false);clearOrigin();if(map)map.flyTo({center:[64.5,41.3],zoom:5.15,pitch:0,bearing:0,duration:800});});
modeButtons.forEach(b=>b.addEventListener("click",()=>setMode(b.dataset.jobMapMode)));updateOriginUI();loadVacancies();initializeMap();
})();