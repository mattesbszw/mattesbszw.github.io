/*
 * Versionierte CPS-Schaltungsdateien. Es werden nur Projektdaten gespeichert,
 * nie DOM, Vorschau, Auswahlzustand oder Browser-spezifische Daten.
 */
(() => {
  "use strict";
  const FORMAT="cps-circuit-editor", VERSION=1;
  const DEFAULT_NAME="Neue Schaltung";
  const normalizeName=name=>typeof name==="string"&&name.trim()?name.trim().slice(0,80):DEFAULT_NAME;
  const coordinate=n=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=1000000;
  const idIs=(id,prefix)=>typeof id==="string"&&new RegExp("^"+prefix+"-[1-9][0-9]{0,8}$").test(id);
  const object=o=>!!o&&typeof o==="object"&&!Array.isArray(o);
  function fail(msg){throw new Error(msg);}
  function partData(p){
    const value={id:p.id,type:p.type,name:p.name,x:p.x,y:p.y,rotation:p.rotation};
    const def=window.CPSComponents[p.type];
    if(def?.readProperties)value.properties=def.readProperties(p.properties);
    return value;
  }
  function make(name,parts,wires){
    return {format:FORMAT,schemaVersion:VERSION,name:normalizeName(name),
      parts:parts.map(partData),
      wires:wires.map(w=>({id:w.id,color:w.color,from:{partId:w.from.partId,pinId:w.from.pinId},to:{partId:w.to.partId,pinId:w.to.pinId},bends:w.bends.map(b=>({x:b.x,y:b.y}))}))};
  }
  function stringify(name,parts,wires){return JSON.stringify(make(name,parts,wires),null,2)+"\n";}
  function parse(text){
    let raw;try{raw=JSON.parse(text);}catch{fail("Die Datei enthält kein gültiges JSON.");}
    if(!object(raw)||raw.format!==FORMAT)fail("Das ist keine CPS-Schaltungsdatei.");
    if(raw.schemaVersion!==VERSION)fail("Diese Dateiversion wird noch nicht unterstützt.");
    if(!Array.isArray(raw.parts)||!Array.isArray(raw.wires))fail("Die Bauteile oder Kabel fehlen.");
    if(raw.parts.length>300||raw.wires.length>3000)fail("Die Schaltung ist für diese Version zu groß.");
    const partMap=new Map(),wireIds=new Set(),parts=[],wires=[];
    for(const p of raw.parts){
      if(!object(p)||!idIs(p.id,"part")||partMap.has(p.id))fail("Eine Bauteil-ID ist ungültig oder doppelt.");
      if(typeof p.type!=="string"||!Object.hasOwn(window.CPSComponents,p.type))fail("Unbekanntes Bauteil: "+String(p.type).slice(0,80)+".");
      if(typeof p.name!=="string"||!p.name.trim()||p.name.length>60||!coordinate(p.x)||!coordinate(p.y)||![0,90,180,270].includes(p.rotation))fail("Ungültige Eigenschaften bei "+p.id+".");
      const copy=partData(p);
      parts.push(copy);partMap.set(copy.id,copy);
    }
    function endpoint(e,wireId){
      if(!object(e)||typeof e.partId!=="string"||typeof e.pinId!=="string")fail("Ungültiger Anschluss bei "+wireId+".");
      const p=partMap.get(e.partId);
      if(!p||!window.CPSComponents[p.type].pins.some(pin=>pin.id===e.pinId))fail("Anschluss von "+wireId+" wurde nicht gefunden.");
      return {partId:e.partId,pinId:e.pinId};
    }
    for(const w of raw.wires){
      if(!object(w)||!idIs(w.id,"wire")||wireIds.has(w.id))fail("Eine Kabel-ID ist ungültig oder doppelt.");
      if(typeof w.color!=="string"||!window.CPSWiring.colorById(w.color))fail("Unbekannte Kabelfarbe bei "+w.id+".");
      const from=endpoint(w.from,w.id),to=endpoint(w.to,w.id);
      if(window.CPSWiring.sameEndpoint(from,to))fail("Ein Kabel verbindet einen Anschluss mit sich selbst.");
      if(!Array.isArray(w.bends)||w.bends.length>500||w.bends.some(b=>!object(b)||!coordinate(b.x)||!coordinate(b.y)))fail("Ungültige Knickpunkte bei "+w.id+".");
      wires.push({id:w.id,color:w.color,from,to,bends:w.bends.map(b=>({x:b.x,y:b.y}))});
      wireIds.add(w.id);
    }
    return make(raw.name,parts,wires);
  }
  function nextId(items,prefix){return items.reduce((next,item)=>Math.max(next,Number(item.id.slice(prefix.length+1))+1),1);}
  function filename(name,ext){
    let base=normalizeName(name).replace(/[<>:"/\\|?*\x00-\x1f]/g,"-").replace(/[. ]+$/g,"").trim();
    if(!base||base===DEFAULT_NAME)base="CPS-Schaltung";
    return base.slice(0,80)+"."+ext;
  }
  window.CPSProjects=Object.freeze({FORMAT,VERSION,DEFAULT_NAME,normalizeName,make,stringify,parse,nextId,filename});
})();
