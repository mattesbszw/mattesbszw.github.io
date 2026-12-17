/*
 * Jumper-Verbindungsmodell (v0.3)
 * Ende = eindeutige Bauteilinstanz + Pin-ID. Es gibt keine Stecker-Geschlechter.
 * Knickpunkte liegen in Weltkoordinaten, Anschlüsse werden aus dem Bauteil berechnet.
 */
(() => {
  "use strict";
  const colors = Object.freeze([
    {id:"black",name:"Schwarz",hex:"#222830"},
    {id:"brown",name:"Braun",hex:"#8c5534"},
    {id:"red",name:"Rot",hex:"#dd3d42"},
    {id:"orange",name:"Orange",hex:"#ed861f"},
    {id:"yellow",name:"Gelb",hex:"#f4d43a"},
    {id:"green",name:"Grün",hex:"#259849"},
    {id:"blue",name:"Blau",hex:"#296fd1"},
    {id:"violet",name:"Violett",hex:"#9154bf"},
    {id:"gray",name:"Grau",hex:"#89949e"},
    {id:"white",name:"Weiß",hex:"#f8fafc"}
  ]);
  const colorById = id => colors.find(c=>c.id===id);
  function localToWorld(part,pin){
    const r=((part.rotation%360)+360)%360;
    let x=pin.x,y=pin.y;
    if(r===90){x=-pin.y;y=pin.x;}
    else if(r===180){x=-pin.x;y=-pin.y;}
    else if(r===270){x=pin.y;y=-pin.x;}
    return {x:part.x+x,y:part.y+y};
  }
  function worldToLocal(part,pt){
    return localToWorld({x:0,y:0,rotation:-part.rotation},{x:pt.x-part.x,y:pt.y-part.y});
  }
  function pinsFor(part){
    const d=window.CPSComponents[part.type];
    return d?(d.pinsFor?d.pinsFor(part.properties):d.pins):[];
  }
  // Sichtbarer lokaler Umfang, einschließlich verlängertem Anschlussende.
  function localBounds(part){
    const d=window.CPSComponents[part.type],b=d.boundsFor?d.boundsFor(part.properties):{left:-d.width/2,right:d.width/2,top:-d.height/2,bottom:d.height/2};
    const extent=d.flexibleLeads?d.pins.flatMap(pin=>d.routePoints(part.properties,pin.id)):d.leadDirections?pinsFor(part):[];
    for(const pin of extent){
      b.left=Math.min(b.left,pin.x-8);b.right=Math.max(b.right,pin.x+8);
      b.top=Math.min(b.top,pin.y-8);b.bottom=Math.max(b.bottom,pin.y+8);
    }
    return b;
  }
  function resolve(parts,endpoint){
    if(!endpoint)return null;
    const part=parts.find(p=>p.id===endpoint.partId);
    if(!part)return null;
    const def=window.CPSComponents[part.type],id=def.canonicalPinId?def.canonicalPinId(part.properties,endpoint.pinId):endpoint.pinId;
    const pin=pinsFor(part).find(p=>p.id===id);
    if(!pin)return null;
    return {...localToWorld(part,pin),part,pin};
  }
  const sameEndpoint=(a,b)=>a?.partId===b?.partId&&a?.pinId===b?.pinId;
  function samePhysicalEndpoint(parts,a,b){
    if(sameEndpoint(a,b))return true;
    if(!a||!b||a.partId!==b.partId)return false;
    const ar=resolve(parts,a),br=resolve(parts,b);
    return !!ar&&!!br&&ar.pin.id===br.pin.id;
  }
  function points(parts,wire){
    const a=resolve(parts,wire.from),b=resolve(parts,wire.to);
    return a&&b?[{x:a.x,y:a.y},...wire.bends,{x:b.x,y:b.y}]:null;
  }
  function path(points){
    return points?.map((p,i)=>(i?"L":"M")+p.x+" "+p.y).join(" ")||"";
  }
  window.CPSWiring=Object.freeze({colors,colorById,localToWorld,worldToLocal,pinsFor,localBounds,resolve,sameEndpoint,samePhysicalEndpoint,points,path});
})();
