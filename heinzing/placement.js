/*
 * Direktstecken kleiner Bauteile. Geometrisch deckungsgleiche Anschlüsse
 * werden dem Kontaktloch einer Steckplatine zugeordnet (keine Simulation).
 */
(() => {
  "use strict";
  const D=window.CPSComponents,W=window.CPSWiring;
  const normalized=r=>((r%360)+360)%360;
  function localPoint(board,world){
    return W.localToWorld({x:0,y:0,rotation:normalized(-board.rotation)},{x:world.x-board.x,y:world.y-board.y});
  }
  function mount(part,parts){
    const d=D[part.type];if(!d?.mountable)return null;
    // Bei überlappenden Breadboards ist nur das oberste passende Board relevant.
    const boards=parts.filter(p=>D[p.type]?.category==="breadboard").reverse();
    for(const board of boards){
      const pins=D[board.type].pins;
      const contacts=W.pinsFor(part).map(pin=>{
        const local=localPoint(board,W.localToWorld(part,pin));
        const contact=pins.find(c=>c.x===local.x&&c.y===local.y);
        return contact?{pinId:pin.id,contactId:contact.id,label:contact.label,group:contact.group}:null;
      });
      if(contacts.every(Boolean)&&new Set(contacts.map(c=>c.contactId)).size===contacts.length)return {boardId:board.id,boardName:board.name,contacts};
    }
    return null;
  }
  // Flexible Fühler sind keine starren Steckbauteile. Jeder Aderkontakt
  // kann auf einem eigenen Board liegen; der Fühlerkörper bleibt unabhängig.
  function probeAnchors(parts){
    const anchors=new Map(),boards=parts.filter(p=>D[p.type].category==="breadboard").reverse();
    for(const p of parts.filter(p=>D[p.type].flexibleLeads)){
      const pins=new Map();
      for(const pin of W.pinsFor(p)){
        const world=W.localToWorld(p,pin);
        for(const board of boards){
          const local=localPoint(board,world),contact=D[board.type].pins.find(c=>c.x===local.x&&c.y===local.y);
          if(contact){pins.set(pin.id,{boardId:board.id,pinId:contact.id,boardName:board.name,label:contact.label});break;}
        }
      }
      anchors.set(p.id,pins);
    }
    return anchors;
  }
  function probeSnapshot(parts){
    return parts.filter(p=>D[p.type].flexibleLeads).map(p=>({part:p,pose:{x:p.x,y:p.y,rotation:p.rotation},properties:D[p.type].readProperties(p.properties)}));
  }
  function rebaseProbes(parts,snapshots,anchors,moving,groupMove){
    for(const {part,pose,properties} of snapshots){
      const def=D[part.type],bodyMoved=moving.has(part.id);
      if(!bodyMoved&&![...(anchors.get(part.id)?.values()||[])].some(a=>moving.has(a.boardId)))continue;
      for(const pin of def.pins){
        const route=properties.routes[pin.id],anchor=anchors.get(part.id)?.get(pin.id);
        const attached=anchor&&W.resolve(parts,{partId:anchor.boardId,pinId:anchor.pinId});
        const carryRoute=groupMove&&bodyMoved&&(!anchor||moving.has(anchor.boardId));
        // Bei Einzelbewegung bleiben alle bisherigen Aderknicke und Enden
        // ortsfest. Lediglich der erste Abschnitt zum Kabelmantel verändert sich.
        const endWorld=attached?{x:attached.x,y:attached.y}:carryRoute?W.localToWorld(part,route.end):W.localToWorld(pose,route.end);
        route.end=W.worldToLocal(part,endWorld);
        if(!carryRoute)route.bends=route.bends.map(b=>W.worldToLocal(part,W.localToWorld(pose,b)));
      }
      part.properties=def.rebaseProperties(properties);
    }
  }
  function transform(parts,part,x,y,rotation){
    const d=D[part.type],next=normalized(rotation),anchors=probeAnchors(parts),snapshots=probeSnapshot(parts),moving=new Set([part.id]);
    if(d.category==="breadboard"){
      const delta=normalized(next-part.rotation);
      for(const child of parts){
        if(!D[child.type].mountable||D[child.type].flexibleLeads||mount(child,parts)?.boardId!==part.id)continue;
        const pos=W.localToWorld({x,y,rotation:delta},{x:child.x-part.x,y:child.y-part.y});
        child.x=pos.x;child.y=pos.y;child.rotation=normalized(child.rotation+delta);moving.add(child.id);
      }
    }
    part.x=x;part.y=y;part.rotation=next;
    rebaseProbes(parts,snapshots,anchors,moving,false);
  }
  // Starr gesteckte Bauteile folgen dem Board; flexible Fühlerenden separat.
  function movingIds(parts,selectedIds){
    const moving=new Set(selectedIds);
    for(const child of parts){
      if(!D[child.type].mountable||D[child.type].flexibleLeads)continue;
      const mounted=mount(child,parts);
      if(mounted&&moving.has(mounted.boardId))moving.add(child.id);
    }
    return moving;
  }
  function translate(parts,wires,ids,dx,dy,anchors=probeAnchors(parts)){
    if(!dx&&!dy)return;
    const set=new Set(ids),snapshots=probeSnapshot(parts);
    const previous=wires.map(w=>[W.resolve(parts,w.from),W.resolve(parts,w.to)]);
    for(const p of parts)if(set.has(p.id)){p.x+=dx;p.y+=dy;}
    rebaseProbes(parts,snapshots,anchors,set,set.size>1);
    // Knicke folgen nur, wenn beide tatsächlichen Anschlusspositionen
    // gemeinsam um denselben Betrag gewandert sind.
    wires.forEach((w,i)=>{
      const [a,b]=previous[i],c=W.resolve(parts,w.from),d=W.resolve(parts,w.to);
      if(a&&b&&c&&d&&c.x-a.x===dx&&c.y-a.y===dy&&d.x-b.x===dx&&d.y-b.y===dy){
        for(const bend of w.bends){bend.x+=dx;bend.y+=dy;}
      }
    });
  }
  function bodyBounds(p){
    const b=W.localBounds(p),corners=[];
    for(const x of [b.left,b.right])for(const y of [b.top,b.bottom])corners.push(W.localToWorld(p,{x,y}));
    return {left:Math.min(...corners.map(v=>v.x)),right:Math.max(...corners.map(v=>v.x)),top:Math.min(...corners.map(v=>v.y)),bottom:Math.max(...corners.map(v=>v.y))};
  }
  function marqueeIds(parts,a,b){
    const l=Math.min(a.x,b.x),r=Math.max(a.x,b.x),t=Math.min(a.y,b.y),bottom=Math.max(a.y,b.y);
    // Vollständige Umfassung: man kann Kleinteile auf einem Breadboard
    // markieren, ohne deswegen automatisch das gesamte Board auszuwählen.
    return parts.filter(p=>{const box=bodyBounds(p);return box.left>=l&&box.right<=r&&box.top>=t&&box.bottom<=bottom;}).map(p=>p.id);
  }
  function drawOrder(parts){
    const layer=p=>D[p.type].category==="breadboard"?0:D[p.type].mountable?2:1;
    return [...parts].sort((a,b)=>layer(a)-layer(b));
  }
  window.CPSPlacement=Object.freeze({mount,probeAnchors,transform,movingIds,translate,bodyBounds,marqueeIds,drawOrder});
})();
