/* Compteur d'utilisation commun aux outils du réseau AGE Nord & Est.
   Une ligne : <script src="compteur.js" data-outil="Nom de l'outil"></script>
   et, à l'endroit où le choix de la zone doit s'afficher : <span data-compteur-zone></span>
   Chaque ouverture et chaque action envoyée par Compteur.envoyer(action, détail) s'inscrit dans
   l'onglet « Journal outils » de la feuille de suivi. Rien n'est envoyé hors ligne, depuis une copie locale
   (localhost, 127.0.0.1), avec ?test=1, ni depuis un appareil du responsable du réseau (?moi=1). */
(function(){
  "use strict";
  var LOG_URL="https://script.google.com/macros/s/AKfycbxkod-rsXcU3mQ9Fmu_6TIOg_21jwe9BknK4e2urNbTYYCt6_vxY2UywOj30iXP0VWM/exec";
  var OPTIONS='<option value="">Choisissez votre zone…</option><optgroup label="Hauts-de-France"><option value="alexandre-plataux">Alexandre Plataux · Mœuvres</option><option value="francis-lefebvre">Francis Lefebvre · Valenciennes</option><option value="julien-meskini">Julien Meskini · Saint-Nicolas</option></optgroup><optgroup label="Île-de-France"><option value="david-taieb">David Taieb · Boulogne-Billancourt</option><option value="johanna-raoulas">Johanna Raoulas · Asnières-sur-Seine</option><option value="louis-da-sylva">Louis Da Sylva · Garancières</option><option value="mathias-leblanc">Mathias Leblanc · Fontainebleau</option><option value="quentin-kazmierczak">Quentin Kazmierczak · Savigny-sur-Orge</option><option value="renaud-de-valon">Renaud de Valon · Paris</option><option value="thomas-demont">Thomas Demont · Châtenay-Malabry</option></optgroup><optgroup label="Grand Est"><option value="doran-ur">Doran Ur · Strasbourg</option><option value="karine-pogrzeba">Karine Pogrzeba · Vigny</option><option value="maurice-neff">Maurice Neff · Brumath</option><option value="steve-isler">Steve Isler · Saint-Avold</option><option value="vincent-ferry">Vincent Ferry · Lunéville</option></optgroup><optgroup label="Bourgogne-Franche-Comté"><option value="denis-blanquart">Denis Blanquart · Lavans-lès-Dole</option><option value="marion-peudpiece">Marion Peudpiece · Dijon</option><option value="nicolas-patron">Nicolas Patron · Dijon</option><option value="stephane-chevaux">Stéphane Chevaux · Dijon</option></optgroup><option value="__autre">Autre zone</option>';
  var sc=document.currentScript, outil=(sc&&sc.getAttribute("data-outil"))||document.title||"Outil";
  var ls={get:function(k){try{return localStorage.getItem(k)||"";}catch(e){return "";}},set:function(k,v){try{localStorage.setItem(k,v);}catch(e){}},del:function(k){try{localStorage.removeItem(k);}catch(e){}}};
  var ss={get:function(k){try{return sessionStorage.getItem(k)||"";}catch(e){return "";}},set:function(k,v){try{sessionStorage.setItem(k,v);}catch(e){}}};
  var P=new URLSearchParams(location.search);

  // Appareils du responsable du réseau : ?moi=1 les exclut du comptage une fois pour toutes, ?moi=0 les y remet
  if(P.has("moi")){
    if(P.get("moi")==="0") ls.del("compteur_off"); else ls.set("compteur_off","1");
    P.delete("moi");
    try{ var q=P.toString(); history.replaceState(null,"",location.pathname+(q?"?"+q:"")+location.hash); }catch(e){}
  }
  var local=/^(localhost|127\.0\.0\.1|\[::1\]|.*\.local)$/i.test(location.hostname)||location.hostname==="";
  var actif=/^https?:$/.test(location.protocol)&&!local&&P.get("test")!=="1"&&ls.get("compteur_off")!=="1";

  // Choix de la zone, commun à tous les outils de la page des agents
  var css=document.createElement("style");
  css.textContent=".cz{font:inherit;font-size:12.5px;font-weight:600;color:#1A283E;background:#fff;border:1px solid #C9C1BC;border-radius:9px;padding:6px 8px;max-width:230px}.cz.cz-vide{border-color:#E2250C;box-shadow:0 0 0 2px rgba(226,37,12,.15)}@media print{.cz{display:none!important}}";
  document.head.appendChild(css);
  var zs=document.createElement("select");
  zs.className="cz"; zs.id="compteur-zone"; zs.setAttribute("aria-label","Votre zone"); zs.innerHTML=OPTIONS;
  var place=document.querySelector("[data-compteur-zone]");
  if(place) place.appendChild(zs);
  function connu(v){ return !!v&&Array.prototype.some.call(zs.options,function(o){return o.value===v;}); }
  var pa=(P.get("agent")||"").replace(/^agent-/,""), perso=connu(pa);
  var memo=ls.get("zone_agent")||ls.get("perin_zone");
  zs.value=perso?pa:connu(memo)?memo:"";
  function marquer(){ zs.classList.toggle("cz-vide",!zs.value); }
  marquer();
  function zone(){ return zs.value?zs.options[zs.selectedIndex].textContent:"Non précisée"; }

  function envoyer(action,detail){
    try{
      if(!actif) return;
      var id=ls.get("vc3_dev"); if(!id){ id=Math.random().toString(36).slice(2,8); ls.set("vc3_dev",id); }
      fetch(LOG_URL,{method:"POST",mode:"no-cors",keepalive:true,headers:{"Content-Type":"text/plain;charset=utf-8"},
        body:JSON.stringify({outil:outil,action:action||"Ouverture",detail:detail||"",zone:zone(),appareil:id,lien:perso?"personnel":"général"})}).catch(function(){});
    }catch(e){}
  }
  // Une ouverture par visite : envoyée dès que la zone est connue, au plus tard après 20 s ou en quittant la page
  var cle="compteur_vu_"+outil, ouvert=ss.get(cle)==="1";
  function ouvrir(){ if(ouvert) return; ouvert=true; ss.set(cle,"1"); envoyer("Ouverture",""); }
  zs.addEventListener("change",function(){ ls.set("zone_agent",zs.value); if(zs.value&&zs.value!=="__autre") ls.set("perin_zone",zs.value); marquer(); if(zs.value) ouvrir(); });
  if(zs.value) ouvrir(); else setTimeout(ouvrir,20000);
  addEventListener("pagehide",ouvrir);
  document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="hidden") ouvrir(); });

  window.Compteur={ envoyer:function(action,detail){ ouvrir(); envoyer(action,detail); }, zone:zone, actif:function(){ return actif; } };
})();
