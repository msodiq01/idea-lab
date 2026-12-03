/* IDEA LAB — first-visit welcome sequence */
(()=>{
 "use strict";
 const overlay=document.getElementById("il-welcome");
 if(!overlay)return;
 let alreadySeen=false;
 try{alreadySeen=sessionStorage.getItem("ilWelcomeSeen")==="1"}catch(_){}
 if(alreadySeen){overlay.hidden=true;return}
 const finish=()=>{
  if(overlay.classList.contains("is-leaving"))return;
  try{sessionStorage.setItem("ilWelcomeSeen","1")}catch(_){}
  overlay.classList.add("is-leaving");
  document.body.classList.remove("il-welcome-open");
  window.setTimeout(()=>{overlay.hidden=true},800);
 };
 document.body.classList.add("il-welcome-open");
 overlay.querySelectorAll("[data-il-welcome-close]").forEach(button=>button.addEventListener("click",finish));
 window.setTimeout(finish,10000);
})();
