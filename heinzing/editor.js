(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const defs=window.CPSComponents, s=window.CPSSvg, W=window.CPSWiring, P=window.CPSProjects, X=window.CPSExport, M=window.CPSPlacement;
  const stage=$("stage"), scene=$("scene"), wireLayer=$("wire-layer"), preview=$("wire-preview"), selectionLayer=$("selection-layer"), leadLayer=$("lead-layer");
  const GRID=20, BEND_GRID=10;
  const DHT_VARIANTS=["dht11-3pin","dht11-4pin"], OLED_VARIANTS=["oled128x32-i2c","oled128x64-i2c"], DS_VARIANTS=["ds18b20-probe","ds18b20-to92"];
  const state={parts:[],wires:[],selectedIds:new Set(),selectedWire:null,nextId:1,nextWireId:1,zoom:1,mode:"edit",color:"black",showLabels:true};
  let viewport={width:1050,height:720},camera={x:0,y:0};
  let drag=null, draft=null, activeContact=null, espHover=null, initialResize=true;
  let checkSnapshot=null, checkResults=null, checkStale=false, highlightedIssue=null;
  let savedSnapshot="", hasFile=false, messageTimer=null, pinAdviceTimer=null;
  const snap=(n,step=GRID)=>Math.round(n/step)*step;
  const chosen=()=>state.selectedIds.size===1?state.parts.find(p=>state.selectedIds.has(p.id)):undefined;
  const selectedParts=()=>state.parts.filter(p=>state.selectedIds.has(p.id));
  const chosenWire=()=>state.wires.find(w=>w.id===state.selectedWire);
  const getDef=p=>defs[p.type];

  for(const button of document.querySelectorAll(".part-card[data-part]")){
    const def=defs[button.dataset.part];
    const rotation=def.defaultRotation||0,w=rotation%180?def.height:def.width,h=rotation%180?def.width:def.height;
    const thumb=s("svg",{viewBox:[-w/2-5,-h/2-5,w+10,h+10].join(" "),"aria-hidden":"true"});
    const graphic=def.render({thumbnail:true,rotation});
    if(rotation)graphic.setAttribute("transform","rotate("+rotation+")");
    thumb.append(graphic);
    button.querySelector(".part-thumb").append(thumb);
  }
  const swatches=[];
  for(const color of W.colors){
    const button=document.createElement("button");
    button.setAttribute("class","wire-swatch");button.type="button";button.style.backgroundColor=color.hex;
    button.setAttribute("title",color.name);button.setAttribute("aria-label",color.name);
    button.setAttribute("data-color",color.id);
    button.addEventListener("click",()=>chooseColor(color.id));
    $("wire-colors").append(button);swatches.push({button,color});
    const option=document.createElement("option");option.value=color.id;option.textContent=color.name;
    $("selected-wire-color").append(option);
  }
  for(const color of defs.led.colors){
    const option=document.createElement("option");option.value=color.id;option.textContent=color.name;$("led-color").append(option);
  }
  function setView(){
    const w=viewport.width/state.zoom,h=viewport.height/state.zoom;
    stage.setAttribute("viewBox",[camera.x-w/2,camera.y-h/2,w,h].join(" "));
    $("zoom-label").textContent=Math.round(state.zoom*100)+" %";
    $("zoom-out").disabled=state.zoom<=0.1;$("zoom-in").disabled=state.zoom>=2.5;
  }
  function setZoom(z){state.zoom=Math.round(Math.max(.1,Math.min(2.5,z))*100)/100;setView();clearContact();}
  function worldPoint(clientX,clientY){
    const p=stage.createSVGPoint();p.x=clientX;p.y=clientY;
    return p.matrixTransform(stage.getScreenCTM().inverse());
  }
  function bounds(p){
    const b=M.bodyBounds(p);
    return {left:b.left-26,right:b.right+26,top:b.top-26,bottom:b.bottom+26};
  }
  function allBounds(includeWires=true){
    if(!state.parts.length)return null;
    const boxes=state.parts.map(bounds);
    if(includeWires)for(const w of state.wires)for(const pt of w.bends)boxes.push({left:pt.x-20,right:pt.x+20,top:pt.y-20,bottom:pt.y+20});
    return {left:Math.min(...boxes.map(b=>b.left)),right:Math.max(...boxes.map(b=>b.right)),top:Math.min(...boxes.map(b=>b.top)),bottom:Math.max(...boxes.map(b=>b.bottom))};
  }
  function fitAll(){
    const b=allBounds();
    if(!b){camera={x:0,y:0};setZoom(1);return;}
    camera={x:(b.left+b.right)/2,y:(b.top+b.bottom)/2};
    const z=Math.min(1,(viewport.width-16)/(b.right-b.left),(viewport.height-16)/(b.bottom-b.top));
    setZoom(Math.floor(z*100)/100);
  }
  function fitIfNeeded(){
    const b=allBounds();if(!b)return;
    const hw=viewport.width/state.zoom/2,hh=viewport.height/state.zoom/2;
    if(b.left<camera.x-hw+8||b.right>camera.x+hw-8||b.top<camera.y-hh+8||b.bottom>camera.y+hh-8)fitAll();
  }

  function addPart(type,x=0,y=0,rotation=defs[type].defaultRotation||0,properties){
    const n=state.nextId++,p={id:"part-"+n,type,name:defs[type].instancePrefix+"-"+n,x:snap(x),y:snap(y),rotation};
    if(defs[type].readProperties)p.properties=defs[type].readProperties(properties);
    draft=null;state.mode="edit";state.parts.push(p);state.selectedIds=new Set([p.id]);state.selectedWire=null;
    render();return p;
  }
  function autoAdd(type,rotation=defs[type].defaultRotation||0,properties){
    const b=allBounds(false),local=M.bodyBounds({type,x:0,y:0,rotation,properties});
    const x=b?Math.ceil((b.right-local.left+36)/GRID)*GRID:snap(camera.x);
    const y=b?snap((b.top+b.bottom-local.top-local.bottom)/2):snap(camera.y);
    addPart(type,x,y,rotation,properties);fitIfNeeded();
  }

  function setMode(mode){
    hidePinAdvice();draft=null;state.mode=mode;state.selectedIds.clear();state.selectedWire=null;selectionLayer.replaceChildren();render();
  }
  function toggleMode(){if(draft?.replug){cancelDraft();return;}setMode(state.mode==="wire"?"edit":"wire");}
  function chooseColor(id){
    if(!W.colorById(id))return;
    state.color=id;
    const wire=chosenWire();
    if(wire){wire.color=id;renderWires();renderInspector();renderMode();return;}
    if(state.mode!=="wire"){setMode("wire");return;}
    if(draft)draft.color=id;
    renderPreview();renderMode();
  }
  function renderMode(){
    const wiring=state.mode==="wire",box=state.mode==="box";
    if(wiring)stage.classList.add("wiring");else stage.classList.remove("wiring");
    if(box)stage.classList.add("box-selecting");else stage.classList.remove("box-selecting");
    $("box-select").setAttribute("aria-pressed",String(box));
    $("wire-toggle").setAttribute("aria-pressed",wiring?"true":"false");
    $("wire-toggle-label").textContent=wiring?"Verkabeln beenden":"Verkabeln";
    const color=W.colorById(chosenWire()?.color||draft?.color||state.color);
    for(const entry of swatches)entry.button.setAttribute("aria-pressed",String(entry.color.id===color.id));
    $("wire-color-label").textContent="Kabelfarbe: "+color.name;
    $("wire-hint").textContent=chosenWire()?"Farbe wählen oder einen Endgriff zum Umstecken anklicken.":wiring?(draft?.replug?"Neuen Anschluss wählen. Esc stellt die alte Verbindung wieder her.":draft?"Zielanschluss oder Knickpunkt anklicken. Esc bricht ab.":"Startanschluss anklicken."):"Verbindungsmodus aktivieren und zwei Anschlüsse anklicken.";
    $("wire-instruction").hidden=!wiring&&!box;
    $("wire-instruction-text").textContent=box?"Rahmen um Bauteile ziehen · Esc = Abbruch":draft?.replug?"Neuen Pin wählen · Esc = ursprüngliche Verbindung":draft?"Zielpin anklicken · Freier Klick = Knickpunkt · Esc = Abbruch":"Startpin anklicken";
  }

  function defaultContactText(){if(state.mode==="box")return "Rahmen um Bauteile ziehen";return state.mode==="wire"?(draft?"Zielpin oder Knickpunkt wählen":"Startpin wählen"):"Raster: 20 · Ziehen zum Verschieben";}
  function clearContact(){
    if(activeContact){for(const pin of activeContact.nodes)pin.classList.remove("connected-contact");activeContact=null;}
    if(espHover){espHover.classList.remove("esp-hover");espHover=null;}
    $("pin-tooltip").hidden=true;$("contact-detail").hidden=true;
    $("contact-status").textContent=defaultContactText();
  }
  // Ein Kabel kann einen Pin optisch überdecken. Für die Hover-Anzeige wird ggf.
  // unter der Kabel-Hitfläche nach dem eigentlichen Pin gesucht.
  function pinAtEvent(e){
    let node=e.target.closest("[data-pin-id]");
    if(node?.closest(".component"))return node;
    if(typeof document.elementsFromPoint==="function"&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)){
      for(const el of document.elementsFromPoint(e.clientX,e.clientY)){
        // Nicht durch den Körper eines darüberliegenden Bauteils hindurch verbinden.
        const comp=el.closest(".component");
        if(comp){node=el.closest("[data-pin-id]");return node?.closest(".component")===comp?node:null;}
      }
    }
    return null;
  }
  function endpointFor(node){
    if(!node)return null;
    const comp=node.closest(".component");
    return comp?{partId:comp.dataset.id,pinId:node.dataset.pinId}:null;
  }
  function showTooltip(pin,e,part){
    if(espHover!==pin){clearContact();espHover=pin;pin.classList.add("esp-hover");}
    const def=getDef(part),definition=W.pinsFor(part).find(p=>p.id===pin.dataset.pinId),info=definition?.info;
    $("pin-tooltip-label").textContent=def.category==="neopixel"?(definition?.name||pin.dataset.pinLabel):pin.dataset.pinLabel;
    const mounted=M.mount(part,state.parts);
    const contact=mounted?.contacts.find(c=>c.pinId===pin.dataset.pinId);
    $("pin-tooltip-board").textContent=part.name+(contact?" · "+mounted.boardName+" "+contact.label:"");
    const tooltip=$("pin-tooltip"),details=$("pin-tooltip-details");
    details.hidden=!info;
    if(info){
      tooltip.classList.add("extended");
      const category=$("pin-tooltip-category");category.textContent=(info.gpio!==null?"GPIO "+info.gpio+" · ":"")+info.status;
      category.style.color=def.pinCategories[info.category].boardColor;
      for(const [id,value] of [["pin-tooltip-mode",info.mode],["pin-tooltip-pull",info.pull],["pin-tooltip-adc",info.adc],["pin-tooltip-note",info.note]]){
        const node=$(id);node.textContent=value;node.hidden=!value;
      }
    }else tooltip.classList.remove("extended");
    tooltip.hidden=false;
    const box=stage.getBoundingClientRect();
    const x=e.clientX-box.left,y=e.clientY-box.top;
    const tw=tooltip.offsetWidth||105,th=tooltip.offsetHeight||57;
    const maxX=Math.max(8,box.width-tw-8),maxY=Math.max(8,box.height-th-8);
    const left=Math.max(8,Math.min(maxX,x+14+tw<=box.width?x+14:x-tw-14));
    const top=Math.max(8,Math.min(maxY,y+16+th<=box.height?y+16:y-th-12));
    tooltip.style.left=left+"px";tooltip.style.top=top+"px";
    $("contact-status").textContent=part.name+" · "+pin.dataset.pinLabel;
  }
  function highlightContact(e,node){
    if(!node){if(activeContact||espHover)clearContact();return;}
    const comp=node.closest(".component"),part=state.parts.find(p=>p.id===comp?.dataset.id);
    if(!part)return;
    if(getDef(part).category!=="breadboard"){showTooltip(node,e,part);return;}
    const id=node.dataset.contactGroup;
    if(!id){if(activeContact||espHover)clearContact();return;}
    const key=comp.dataset.id+":"+id;
    if(activeContact?.key===key)return;
    clearContact();
    const nodes=Array.from(comp.querySelectorAll("[data-contact-group]")).filter(n=>n.dataset.contactGroup===id);
    for(const n of nodes)n.classList.add("connected-contact");
    activeContact={key,nodes};
    const label=node.dataset.contactName+" · "+nodes.length+" verbundene Kontakte";
    $("contact-status").textContent=label;
    if(chosen()?.id===comp.dataset.id){$("contact-detail").textContent=label;$("contact-detail").hidden=false;}
  }

  function renderScene(){
    clearContact();scene.replaceChildren();
    for(const p of M.drawOrder(state.parts)){
      const def=getDef(p),active=state.selectedIds.has(p.id),b=W.localBounds(p);
      const group=s("g",{"class":"component","data-id":p.id,transform:"translate("+p.x+" "+p.y+") rotate("+p.rotation+")",role:"group","aria-label":p.name});
      if(active)group.append(s("rect",{x:b.left-7,y:b.top-7,width:b.right-b.left+14,height:b.bottom-b.top+14,rx:11,fill:"#d5e9fb","fill-opacity":.4,stroke:"#287ecb","stroke-width":1.6,"stroke-dasharray":"5 4","pointer-events":"none"}));
      group.append(def.render({properties:p.properties,rotation:p.rotation}));
      if(state.showLabels&&(!def.mountable||active||!M.mount(p,state.parts)))
        group.append(s("text",{class:"component-label",...X.nameLabel(p,b),fill:active?"#145b9d":"#60788c","font-family":"system-ui, sans-serif","font-size":12,"font-weight":600,"text-anchor":"middle","pointer-events":"none"},p.name));
      scene.append(group);
    }
    $("empty").hidden=state.parts.length!==0;
  }
  function drawPath(group,pts,color,{selected=false,isDraft=false}={}){
    const d=W.path(pts),attr={d,fill:"none","stroke-linecap":"round","stroke-linejoin":"round","vector-effect":"non-scaling-stroke","pointer-events":"none"};
    if(selected)group.append(s("path",{...attr,stroke:"#55a5ed","stroke-width":10,"stroke-opacity":.65,class:"wire-decoration"}));
    group.append(s("path",{...attr,stroke:"#26323b","stroke-width":5.7,"stroke-opacity":isDraft ? .5 : .8,class:"wire-decoration"}));
    group.append(s("path",{...attr,stroke:color.hex,"stroke-width":3.8,"stroke-opacity":isDraft ? .85 : 1,class:"wire-decoration"}));
    if(!isDraft)group.append(s("path",{...attr,stroke:"transparent","stroke-width":14,"pointer-events":"stroke",class:"wire-hit"}));
    for(const pt of [pts[0],pts[pts.length-1]])group.append(s("circle",{cx:pt.x,cy:pt.y,r:4.3,fill:color.hex,stroke:"#26323b","stroke-width":1.15,"vector-effect":"non-scaling-stroke","pointer-events":"none",class:"wire-decoration"}));
  }
  function renderWires(){
    wireLayer.replaceChildren();
    const ordered=state.wires.filter(w=>w.id!==state.selectedWire);
    const selected=chosenWire();if(selected)ordered.push(selected);
    for(const wire of ordered){
      if(draft?.replug?.wireId===wire.id)continue;
      const pts=W.points(state.parts,wire),color=W.colorById(wire.color);if(!pts||!color)continue;
      const active=wire.id===state.selectedWire;
      const g=s("g",{class:"wire","data-wire-id":wire.id,role:"group","aria-label":"Jumper-Kabel "+color.name});
      drawPath(g,pts,color,{selected:active});
      if(active)wire.bends.forEach((b,index)=>{
        g.append(s("circle",{cx:b.x,cy:b.y,r:5.7,fill:"#fff",stroke:"#1769ba","stroke-width":1.6,"vector-effect":"non-scaling-stroke","pointer-events":"none",class:"wire-decoration"}));
        g.append(s("circle",{cx:b.x,cy:b.y,r:10,fill:"transparent",class:"bend-hit","data-bend-index":index}));
      });
      if(active){
        for(const [side,pt] of [["from",pts[0]],["to",pts.at(-1)]]){
          const handle=s("g",{class:"wire-end-handle","data-wire-end":side});
          handle.append(s("title",{},(side==="from"?"Start":"Ziel")+"anschluss umstecken"));
          handle.append(s("circle",{cx:pt.x,cy:pt.y,r:7.5,fill:"#fff",stroke:"#1769ba","stroke-width":1.8,"vector-effect":"non-scaling-stroke","pointer-events":"none"}));
          handle.append(s("circle",{cx:pt.x,cy:pt.y,r:3.5,fill:color.hex,"pointer-events":"none"}));
          handle.append(s("circle",{cx:pt.x,cy:pt.y,r:10,fill:"transparent",class:"wire-end-hit"}));
          g.append(handle);
        }
      }
      wireLayer.append(g);
    }
  }
  function renderPreview(){
    preview.replaceChildren();if(!draft)return;
    const start=W.resolve(state.parts,draft.from);if(!start)return;
    const pts=[{x:start.x,y:start.y},...draft.bends,draft.cursor||{x:start.x,y:start.y}];
    const g=s("g",{class:"wire-draft","pointer-events":"none"});
    drawPath(g,pts,W.colorById(draft.color),{isDraft:true});
    g.append(s("circle",{cx:start.x,cy:start.y,r:8,fill:"none",stroke:"#1769ba","stroke-width":2,"vector-effect":"non-scaling-stroke","pointer-events":"none"}));
    for(const pt of draft.bends)g.append(s("circle",{cx:pt.x,cy:pt.y,r:3.3,fill:"#fff",stroke:"#1769ba","stroke-width":1,"pointer-events":"none"}));
    preview.append(g);
  }
  function endpointText(ep){
    const r=W.resolve(state.parts,ep);return r?r.part.name+" · "+(getDef(r.part).category==="neopixel"?r.pin.name:r.pin.label):"—";
  }
  function renderLeadHandles(){
    leadLayer.replaceChildren();
    const p=chosen();if(!p||state.mode!=="edit")return;
    const def=getDef(p);if(!def.leadDirections&&!def.flexibleLeads)return;
    if(def.flexibleLeads){
      // Transparente Trefferflächen über den Adern; Knick- und Endgriffe
      // werden zuletzt gezeichnet und haben damit Vorrang.
      for(const pin of def.pins){
        const points=def.routePoints(p.properties,pin.id).map(pt=>W.localToWorld(p,pt));
        const hit=s("path",{d:W.path(points),fill:"none",stroke:"transparent","stroke-width":12,"stroke-linecap":"round","stroke-linejoin":"round","vector-effect":"non-scaling-stroke",class:"route-hit","data-route-part":p.id,"data-route-pin":pin.id});
        hit.append(s("title",{},pin.name+" · Ziehen für neuen Knickpunkt"));
        leadLayer.append(hit);
      }
      const props=def.readProperties(p.properties);
      for(const pin of def.pins)props.routes[pin.id].bends.forEach((b,index)=>{
        const pt=W.localToWorld(p,b);
        const g=s("g",{class:"route-bend","data-route-part":p.id,"data-route-pin":pin.id,"data-route-bend":index});
        g.append(s("title",{},"Knickpunkt ziehen · Rechtsklick zum Entfernen"));
        g.append(s("circle",{cx:pt.x,cy:pt.y,r:4.7,fill:"#fff",stroke:"#1769ba","stroke-width":1.5,"vector-effect":"non-scaling-stroke","pointer-events":"none"}));
        g.append(s("circle",{cx:pt.x,cy:pt.y,r:8,fill:"transparent",class:"route-bend-hit"}));
        leadLayer.append(g);
      });
    }
    for(const pin of W.pinsFor(p)){
      const world=W.localToWorld(p,pin),dir=def.leadDirections?.[pin.id];
      const cursor=def.flexibleLeads?"move":(p.rotation%180?dir.y:dir.x)?"ew-resize":"ns-resize";
      const g=s("g",{class:"lead-handle","data-lead-part":p.id,"data-lead-pin":pin.id,style:"cursor:"+cursor});
      g.append(s("title",{},(pin.name||pin.label)+(def.flexibleLeads?" · Anschlussende frei ziehen":" · zum Verlängern ziehen")));
      g.append(s("circle",{class:"lead-ring",cx:world.x,cy:world.y,r:8.5,"vector-effect":"non-scaling-stroke","pointer-events":"none"}));
      g.append(s("circle",{cx:world.x,cy:world.y,r:9.5,fill:"transparent",class:"lead-handle-hit"}));
      leadLayer.append(g);
    }
  }
  function changeRoute(part,properties){
    if(JSON.stringify(part.properties)===JSON.stringify(properties))return;
    part.properties=properties;render();
  }
  function closestSegment(points,point){
    let best=0,distance=Infinity;
    for(let i=0;i<points.length-1;i++){
      const a=points[i],b=points[i+1],dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
      const t=len?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/len)):0;
      const dist=(point.x-a.x-dx*t)**2+(point.y-a.y-dy*t)**2;
      if(dist<distance){distance=dist;best=i;}
    }
    return best;
  }
  function changeExtension(part,pinId,steps){
    const d=getDef(part);if(!d.withExtension||!Number.isFinite(steps))return;
    const props=d.withExtension(part.properties,pinId,steps);
    if(part.properties?.extensions?.[pinId]===props.extensions[pinId])return;
    part.properties=props;render();
  }
  function renderLeadFields(part){
    const d=getDef(part),container=$("lead-fields");
    $("lead-details").hidden=!d.leadDirections&&!d.flexibleLeads;
    container.replaceChildren();if(!d.leadDirections&&!d.flexibleLeads)return;
    const props=d.readProperties(part.properties);
    $("lead-title").textContent=d.flexibleLeads?"Aderführung":"Anschlusslängen";
    $("lead-help").textContent=d.flexibleLeads?"Enden frei ziehen. Die Aderenden bleiben beim Verschieben der Hülse am Platz. An einer Ader ziehen für Knickpunkte; Rechtsklick entfernt sie.":"Verlängerung je Anschluss in Rasterabständen. Alternativ die blauen Griffe auf der Arbeitsfläche ziehen.";
    if(d.flexibleLeads){
      for(const pin of d.pins){
        const row=document.createElement("div");row.className="lead-field";
        const label=document.createElement("span"),reset=document.createElement("button");
        label.textContent=pin.name||pin.label;
        reset.type="button";reset.className="lead-reset";reset.textContent="Zurücksetzen";
        reset.setAttribute("data-route-reset",pin.id);
        reset.setAttribute("aria-label",pin.label+" zurücksetzen");
        reset.addEventListener("click",()=>changeRoute(part,d.resetRoute(part.properties,pin.id)));
        row.append(label,reset);container.append(row);
      }
      return;
    }
    for(const pin of d.pins){
      const row=document.createElement("div");row.className="lead-field";
      const label=document.createElement("label"),input=document.createElement("input"),id="lead-length-"+pin.id;
      label.setAttribute("for",id);label.textContent=pin.name||pin.label;
      input.id=id;input.type="number";input.min="0";input.max=String(d.maxLeadSteps);input.step="1";input.value=String(props.extensions[pin.id]);
      input.setAttribute("data-lead-input",pin.id);
      input.addEventListener("change",()=>{
        const n=input.valueAsNumber;
        if(!Number.isFinite(n)){input.value=String(props.extensions[pin.id]);return;}
        changeExtension(part,pin.id,n);
        // Bei begrenztem oder gerundetem Wert auch die sichtbare Zahl korrigieren.
        input.value=String(d.readProperties(part.properties).extensions[pin.id]);
        fitIfNeeded();
      });
      row.append(label,input);container.append(row);
    }
  }
  function renderInspector(){
    renderProjectStatus();
    const p=chosen(),wire=chosenWire(),group=selectedParts(),multiple=group.length>1;
    $("rotate").disabled=!p;$("duplicate").disabled=!p;$("delete").disabled=!group.length&&!wire;
    $("no-selection").hidden=!!group.length||!!wire||state.mode!=="edit";
    $("details").hidden=!p;$("wire-details").hidden=!wire;$("group-details").hidden=!multiple;
    const info=state.parts.length+" "+(state.parts.length===1?"Bauteil":"Bauteile")+" · "+state.wires.length+" Kabel";
    $("status").textContent=info+(p?" · "+p.name+" ausgewählt":multiple?" · "+group.length+" Bauteile ausgewählt":wire?" · Kabel ausgewählt":"");
    if(multiple){
      $("group-title").textContent=group.length+" Bauteile ausgewählt";
      const list=$("group-list");list.replaceChildren();
      for(const part of group){const row=document.createElement("div"),name=document.createElement("strong"),sub=document.createElement("small");name.textContent=part.name;sub.textContent=getDef(part).name;row.append(name,sub);list.append(row);}
      return;
    }
    if(wire){
      $("selected-wire-id").textContent="Kabel "+wire.id.replace("wire-","");
      $("selected-wire-color").value=wire.color;
      $("selected-wire-preview").style.backgroundColor=W.colorById(wire.color).hex;
      $("wire-from").textContent=endpointText(wire.from);$("wire-to").textContent=endpointText(wire.to);return;
    }
    if(!p)return;
    $("selected-name").textContent=p.name;$("selected-type").textContent=getDef(p).description;
    if(document.activeElement!==$("instance-name"))$("instance-name").value=p.name;
    $("position-x").value=p.x;$("position-y").value=p.y;$("rotation").value=p.rotation;
    const def=getDef(p);
    renderLeadFields(p);
    $("controller-details").hidden=def.category!=="controller";$("breadboard-details").hidden=def.category!=="breadboard";
    $("led-details").hidden=def.category!=="led";$("neopixel-details").hidden=def.category!=="neopixel";$("resistor-details").hidden=def.category!=="resistor";
    $("dht11-details").hidden=!DHT_VARIANTS.includes(p.type);$("ds18b20-details").hidden=!DS_VARIANTS.includes(p.type);$("oled-details").hidden=!OLED_VARIANTS.includes(p.type);
    $("small-part-details").hidden=!def.mountable;
    if(def.mountable){
      const note=def.noteFor?def.noteFor(p.properties):def.note;
      $("part-note").hidden=!note;$("part-note").textContent=note||"";
      if(def.category==="resistor")$("resistor-display").textContent=def.resistanceDisplay;
      if(def.category==="led"){
        const c=def.colors.find(c=>c.id===p.properties.color)||def.colors[0];
        $("led-color").value=c.id;$("led-color-preview").style.backgroundColor=c.body;
      }
      if(def.category==="neopixel")$("neopixel-variant").value=def.readProperties(p.properties).variant;
      if(DHT_VARIANTS.includes(p.type))$("dht11-variant").value=p.type;
      if(DS_VARIANTS.includes(p.type))$("ds18b20-variant").value=p.type;
      if(OLED_VARIANTS.includes(p.type))$("oled-variant").value=p.type;
      const mounted=M.mount(p,state.parts), container=$("small-part-pins"),anchors=def.flexibleLeads?M.probeAnchors(state.parts).get(p.id):null;container.replaceChildren();
      for(const pin of W.pinsFor(p)){
        const row=document.createElement("div");row.className="small-part-pin";
        const title=document.createElement("strong");title.textContent=pin.name||pin.label;
        const contact=document.createElement("span");contact.textContent=anchors?.has(pin.id)?anchors.get(pin.id).boardName+" · "+anchors.get(pin.id).label:mounted?.contacts.find(c=>c.pinId===pin.id)?.label||"—";
        row.append(title,contact);container.append(row);
      }
      const status=$("mount-status");
      status.textContent=anchors?anchors.size+" von "+def.pins.length+" Adern auf Breadboard-Kontakten":mounted?"Eingesteckt: "+mounted.boardName:"Alle Anschlüsse auf passende Breadboard-Kontakte ziehen.";
      if(mounted||anchors?.size)status.classList.add("mounted");else status.classList.remove("mounted");
      return;
    }
    if(def.category==="breadboard"){
      $("bb-row-count").textContent=def.rows+" Reihen";$("bb-pin-count").textContent=def.pins.length;
      $("bb-group-count").textContent=def.rows*2;$("bb-rail-count").textContent=def.rows;return;
    }
    if($("pin-list").dataset.type!==p.type){
      const list=$("pin-list");list.replaceChildren();list.dataset.type=p.type;
      const legend=$("pin-legend");legend.replaceChildren();
      for(const [key,category] of Object.entries(def.pinCategories||{})){
        const item=document.createElement("div"),dot=document.createElement("span"),label=document.createElement("span");
        item.className="pin-legend-item";item.setAttribute("data-pin-category",key);dot.className="pin-legend-dot";dot.style.backgroundColor=category.ink;
        label.textContent=category.label;item.append(dot,label);legend.append(item);
      }
      const createRow=(a,b)=>{
        const row=document.createElement("div");row.className="pin-row";
        for(const v of [a,b]){
          const span=document.createElement("span");span.textContent=typeof v==="string"?v:v.label;
          if(v.info){
            span.className="pin-cell";span.setAttribute("data-pin-category",v.info.category);span.style.color=def.pinCategories[v.info.category].ink;
            const title=[v.label,v.info.gpio!==null?"GPIO "+v.info.gpio:"",v.info.status,v.info.mode,v.info.pull,v.info.adc,v.info.note].filter(Boolean).join(" · ");
            span.setAttribute("title",title);span.setAttribute("aria-label",title);
          }
          row.append(span);
        }
        list.append(row);
      };
      createRow("Links","Rechts");
      const l=def.pins.filter(pin=>pin.side==="left"),r=def.pins.filter(pin=>pin.side==="right");l.forEach((pin,i)=>createRow(pin,r[i]));
    }
  }
  function render(){renderScene();renderWires();renderLeadHandles();renderPreview();renderInspector();renderMode();}
  function selectMany(ids){state.selectedIds=new Set(ids);state.selectedWire=null;render();}
  function select(id){selectMany(id?[id]:[]);}
  function selectWire(id){state.selectedIds.clear();state.selectedWire=id;render();}
  function moveSelected(dx,dy){
    if(!state.selectedIds.size)return;
    M.translate(state.parts,state.wires,M.movingIds(state.parts,state.selectedIds),dx,dy);render();
  }
  function drawMarquee(a,b){
    selectionLayer.replaceChildren();
    selectionLayer.append(s("rect",{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y),fill:"#2d84d4","fill-opacity":.12,stroke:"#287ecb","stroke-width":1.5,"stroke-dasharray":"5 3","vector-effect":"non-scaling-stroke","pointer-events":"none"}));
  }
  function startMarquee(e){
    e.preventDefault();const start=worldPoint(e.clientX,e.clientY);
    selectMany([]);drag={marquee:true,start,current:start};
    stage.focus();stage.setPointerCapture(e.pointerId);stage.classList.add("box-selecting");drawMarquee(start,start);
  }
  function rotate(){const p=chosen();if(!p)return;M.transform(state.parts,p,p.x,p.y,(p.rotation+90)%360);render();}
  function duplicate(){const p=chosen();if(p)autoAdd(p.type,p.rotation,p.properties);}
  function remove(){
    if(chosenWire()){state.wires=state.wires.filter(w=>w.id!==state.selectedWire);state.selectedWire=null;render();return;}
    if(!state.selectedIds.size)return;
    const ids=state.selectedIds;
    state.parts=state.parts.filter(p=>!ids.has(p.id));
    state.wires=state.wires.filter(w=>!ids.has(w.from.partId)&&!ids.has(w.to.partId));
    state.selectedIds=new Set();render();
  }

  function hidePinAdvice(){
    if(pinAdviceTimer!==null){clearTimeout(pinAdviceTimer);pinAdviceTimer=null;}
    $("pin-advice").hidden=true;
  }
  function showPinAdvice(endpoints){
    hidePinAdvice();
    const notes=[],seen=new Set();let severity="input";
    for(const endpoint of endpoints){
      const resolved=W.resolve(state.parts,endpoint),info=resolved?.pin.info;
      if(!info?.warning)continue;
      const key=endpoint.partId+":"+endpoint.pinId;if(seen.has(key))continue;seen.add(key);
      if(info.category==="avoid")severity="avoid";else if(info.category==="caution"&&severity!=="avoid")severity="caution";
      notes.push((info.category==="input"?"Hinweis: ":"Vorsicht: ")+resolved.part.name+" · "+resolved.pin.label+" – "+info.warning);
    }
    if(!notes.length)return;
    const el=$("pin-advice");el.setAttribute("data-level",severity);el.textContent=notes.join("\n");el.hidden=false;
    pinAdviceTimer=setTimeout(()=>{el.hidden=true;pinAdviceTimer=null;},6500);
  }
  function beginReplug(wire,side){
    if(!wire||!["from","to"].includes(side))return false;
    const fixed=side==="from"?wire.to:wire.from,loose=wire[side],r=W.resolve(state.parts,loose);
    if(!r)return false;
    // Das Original bleibt bis zum erneuten Einstecken unverändert im Modell.
    // Beim Lösen des Startendes wird seine Knickfolge für die Vorschau umgedreht.
    const bends=wire.bends.map(b=>({...b}));if(side==="from")bends.reverse();
    draft={from:{...fixed},color:wire.color,bends,cursor:{x:r.x,y:r.y},replug:{wireId:wire.id,side}};
    state.mode="wire";state.selectedIds.clear();state.selectedWire=null;
    render();stage.focus();return true;
  }
  function finishWire(endpoint){
    if(!draft||!endpoint||W.samePhysicalEndpoint(state.parts,draft.from,endpoint))return false;
    const firstEndpoint=draft.from;
    if(draft.replug){
      const {wireId,side}=draft.replug,wire=state.wires.find(w=>w.id===wireId);
      if(!wire)return false;
      wire[side]={...endpoint};wire.color=draft.color;
      wire.bends=draft.bends.map(b=>({...b}));if(side==="from")wire.bends.reverse();
      draft=null;state.mode="edit";state.selectedWire=wireId;render();showPinAdvice([firstEndpoint,endpoint]);return true;
    }
    state.wires.push({id:"wire-"+state.nextWireId++,color:draft.color,from:draft.from,to:endpoint,bends:draft.bends});
    draft=null;renderWires();renderPreview();renderInspector();renderMode();showPinAdvice([firstEndpoint,endpoint]);return true;
  }
  function cancelDraft(){
    const wireId=draft?.replug?.wireId;draft=null;hidePinAdvice();
    if(wireId){state.mode="edit";state.selectedWire=wireId;render();}
    else{renderPreview();renderMode();clearContact();}
  }
  function clickWireMode(e,pin){
    const endpoint=endpointFor(pin);
    if(endpoint){
      const r=W.resolve(state.parts,endpoint);if(!r)return;
      if(!draft){draft={from:endpoint,color:state.color,bends:[],cursor:{x:r.x,y:r.y}};renderPreview();renderMode();showPinAdvice([endpoint]);return;}
      finishWire(endpoint);return;
    }
    if(draft){
      const pt=worldPoint(e.clientX,e.clientY),bend={x:snap(pt.x,BEND_GRID),y:snap(pt.y,BEND_GRID)};
      const last=draft.bends.at(-1)||W.resolve(state.parts,draft.from);
      if(!last||last.x!==bend.x||last.y!==bend.y)draft.bends.push(bend);
      draft.cursor=bend;renderPreview();
    }
  }

  for(const button of document.querySelectorAll(".part-card[data-part]")){
    const type=button.dataset.part;
    button.addEventListener("click",()=>autoAdd(type));
    button.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",type);e.dataTransfer.effectAllowed="copy";});
  }
  stage.addEventListener("dragover",e=>{e.preventDefault();e.dataTransfer.dropEffect="copy";stage.classList.add("drop-target");});
  stage.addEventListener("dragleave",()=>stage.classList.remove("drop-target"));
  stage.addEventListener("drop",e=>{
    e.preventDefault();stage.classList.remove("drop-target");
    const type=e.dataTransfer.getData("text/plain");if(!Object.hasOwn(defs,type))return;
    const pt=worldPoint(e.clientX,e.clientY);addPart(type,pt.x,pt.y);
  });
  stage.addEventListener("pointerdown",e=>{
    if(e.button!==0&&e.button!==1)return;
    clearContact();
    const el=e.target.closest(".component");
    if(e.button===1||(!el&&e.shiftKey)){
      e.preventDefault();
      drag={pan:true,startClientX:e.clientX,startClientY:e.clientY,cameraX:camera.x,cameraY:camera.y};
      stage.setPointerCapture(e.pointerId);stage.classList.add("dragging");return;
    }
    if(state.mode==="wire"){e.preventDefault();stage.focus();clickWireMode(e,pinAtEvent(e));return;}
    if(state.mode==="box"){startMarquee(e);return;}
    const lead=e.target.closest("[data-lead-pin]");
    if(lead&&chosen()?.id===lead.dataset.leadPart){
      e.preventDefault();drag={leadPartId:lead.dataset.leadPart,leadPinId:lead.dataset.leadPin};
      stage.focus();stage.setPointerCapture(e.pointerId);stage.classList.add("dragging");return;
    }
    const route=e.target.closest("[data-route-pin]");
    if(route&&chosen()?.id===route.dataset.routePart&&getDef(chosen()).flexibleLeads){
      const p=chosen(),d=getDef(p),pinId=route.dataset.routePin;
      const local=W.worldToLocal(p,worldPoint(e.clientX,e.clientY)),bendIndex=route.dataset.routeBend;
      e.preventDefault();
      drag={routePartId:p.id,routePinId:pinId,bendIndex:bendIndex===undefined?closestSegment(d.routePoints(p.properties,pinId),local):Number(bendIndex),insert:bendIndex===undefined,startClientX:e.clientX,startClientY:e.clientY};
      stage.focus();stage.setPointerCapture(e.pointerId);stage.classList.add("dragging");return;
    }
    const wireEl=e.target.closest("[data-wire-id]"),bendEl=e.target.closest("[data-bend-index]");
    if(wireEl){
      e.preventDefault();const id=wireEl.dataset.wireId,end=e.target.closest("[data-wire-end]");
      if(end&&chosenWire()?.id===id&&beginReplug(chosenWire(),end.dataset.wireEnd)){
        drag={replug:true,startClientX:e.clientX,startClientY:e.clientY};
        stage.setPointerCapture(e.pointerId);stage.classList.add("dragging");return;
      }
      selectWire(id);stage.focus();
      if(bendEl){drag={wireId:id,bendIndex:Number(bendEl.dataset.bendIndex)};stage.setPointerCapture(e.pointerId);stage.classList.add("dragging");}
      return;
    }
    if(!el){startMarquee(e);return;}
    e.preventDefault();
    const id=el.dataset.id;
    if(e.shiftKey){
      const ids=new Set(state.selectedIds);
      if(ids.has(id))ids.delete(id);else ids.add(id);
      selectMany(ids);stage.focus();return;
    }
    const pt=worldPoint(e.clientX,e.clientY);
    if(!state.selectedIds.has(id))select(id);
    drag={group:true,movingIds:M.movingIds(state.parts,state.selectedIds),anchors:M.probeAnchors(state.parts),startX:pt.x,startY:pt.y,dx:0,dy:0};
    stage.setPointerCapture(e.pointerId);stage.focus();stage.classList.add("dragging");
  });
  stage.addEventListener("pointermove",e=>{
    if(!drag){
      const pin=pinAtEvent(e);highlightContact(e,pin);
      if(draft){
        const resolved=W.resolve(state.parts,endpointFor(pin));
        const pt=resolved||worldPoint(e.clientX,e.clientY);
        draft.cursor={x:pt.x,y:pt.y};renderPreview();
      }
      return;
    }
    if(drag.replug){
      if(!draft)return;
      const pin=pinAtEvent(e),r=W.resolve(state.parts,endpointFor(pin)),pt=r||worldPoint(e.clientX,e.clientY);
      highlightContact(e,pin);draft.cursor={x:pt.x,y:pt.y};renderPreview();return;
    }
    if(drag.marquee){drag.current=worldPoint(e.clientX,e.clientY);drawMarquee(drag.start,drag.current);return;}
    if(drag.pan){const scale=state.zoom;camera.x=drag.cameraX-(e.clientX-drag.startClientX)/scale;camera.y=drag.cameraY-(e.clientY-drag.startClientY)/scale;setView();return;}
    if(drag.leadPartId){
      const p=state.parts.find(p=>p.id===drag.leadPartId);if(!p)return;
      const d=getDef(p),local=W.worldToLocal(p,worldPoint(e.clientX,e.clientY));
      if(d.flexibleLeads){changeRoute(p,d.withRouteEnd(p.properties,drag.leadPinId,local));return;}
      const base=d.pins.find(pin=>pin.id===drag.leadPinId),dir=d.leadDirections[drag.leadPinId];
      const steps=((local.x-base.x)*dir.x+(local.y-base.y)*dir.y)/d.leadStep;
      changeExtension(p,base.id,steps);return;
    }
    if(drag.routePartId){
      const p=state.parts.find(p=>p.id===drag.routePartId);if(!p)return;
      const d=getDef(p),local=W.worldToLocal(p,worldPoint(e.clientX,e.clientY));
      if(drag.insert){
        if(Math.hypot(e.clientX-drag.startClientX,e.clientY-drag.startClientY)<3)return;
        if(d.readProperties(p.properties).routes[drag.routePinId].bends.length>=100)return;
        changeRoute(p,d.withInsertedBend(p.properties,drag.routePinId,drag.bendIndex,local));
        drag.insert=false;
      }else changeRoute(p,d.withRouteBend(p.properties,drag.routePinId,drag.bendIndex,local));
      return;
    }
    if(drag.wireId){
      const w=state.wires.find(w=>w.id===drag.wireId);if(!w)return;
      const pt=worldPoint(e.clientX,e.clientY);w.bends[drag.bendIndex]={x:snap(pt.x,BEND_GRID),y:snap(pt.y,BEND_GRID)};renderWires();renderProjectStatus();return;
    }
    if(drag.group){
      const pt=worldPoint(e.clientX,e.clientY),dx=snap(pt.x-drag.startX),dy=snap(pt.y-drag.startY);
      if(dx===drag.dx&&dy===drag.dy)return;
      M.translate(state.parts,state.wires,drag.movingIds,dx-drag.dx,dy-drag.dy,drag.anchors);drag.dx=dx;drag.dy=dy;render();
    }
  });
  function endDrag(commit,e){
    const finished=drag;drag=null;stage.classList.remove("dragging");selectionLayer.replaceChildren();
    if(finished?.replug){
      if(!commit){cancelDraft();return;}
      if(Number.isFinite(e?.clientX)&&Number.isFinite(e?.clientY)&&Math.hypot(e.clientX-finished.startClientX,e.clientY-finished.startClientY)>=4){
        const endpoint=endpointFor(pinAtEvent(e));if(endpoint)finishWire(endpoint);
      }
      return;
    }
    if(finished?.marquee){
      const b=commit&&Number.isFinite(e?.clientX)&&Number.isFinite(e?.clientY)?worldPoint(e.clientX,e.clientY):finished.current;
      state.mode="edit";
      if(commit&&Math.abs(b.x-finished.start.x)*state.zoom>=3&&Math.abs(b.y-finished.start.y)*state.zoom>=3)selectMany(M.marqueeIds(state.parts,finished.start,b));
      else selectMany([]);
    }else if(state.mode!=="box")stage.classList.remove("box-selecting");
  }
  stage.addEventListener("pointerup",e=>endDrag(true,e));
  stage.addEventListener("pointercancel",e=>endDrag(false,e));
  stage.addEventListener("lostpointercapture",e=>{if(drag)endDrag(false,e);});
  stage.addEventListener("pointerleave",clearContact);
  stage.addEventListener("contextmenu",e=>{
    const b=e.target.closest("[data-route-bend]"),p=chosen();
    if(state.mode!=="edit"||!b||!p||p.id!==b.dataset.routePart)return;
    e.preventDefault();const d=getDef(p);changeRoute(p,d.withoutBend(p.properties,b.dataset.routePin,Number(b.dataset.routeBend)));
  });
  stage.addEventListener("dblclick",e=>{if(state.mode==="edit"&&!e.target.closest(".component")&&!e.target.closest("[data-wire-id]")&&!e.target.closest("[data-route-pin]")&&!e.target.closest("[data-lead-pin]"))fitAll();});
  stage.addEventListener("wheel",e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();setZoom(state.zoom*(e.deltaY>0?.9:1.1));},{passive:false});

  $("wire-toggle").addEventListener("click",toggleMode);
  $("box-select").addEventListener("click",()=>setMode(state.mode==="box"?"edit":"box"));
  $("selected-wire-color").addEventListener("change",e=>chooseColor(e.target.value));
  $("replug-from").addEventListener("click",()=>beginReplug(chosenWire(),"from"));
  $("replug-to").addEventListener("click",()=>beginReplug(chosenWire(),"to"));
  $("rotate").addEventListener("click",rotate);$("duplicate").addEventListener("click",duplicate);$("delete").addEventListener("click",remove);
  $("show-labels").checked=state.showLabels;
  $("show-labels").addEventListener("change",e=>{state.showLabels=e.target.checked;renderScene();});
  $("zoom-in").addEventListener("click",()=>setZoom(state.zoom+.15));$("zoom-out").addEventListener("click",()=>setZoom(state.zoom-.15));
  $("zoom-reset").addEventListener("click",()=>setZoom(1));$("fit-view").addEventListener("click",fitAll);
  $("instance-name").addEventListener("change",e=>{const p=chosen();if(!p)return;p.name=e.target.value.trim()||p.name;e.target.value=p.name;render();});
  for(const [id,key] of [["position-x","x"],["position-y","y"]])$(id).addEventListener("change",e=>{const p=chosen();if(!p)return;const n=e.target.valueAsNumber;if(Number.isFinite(n)){const dx=key==="x"?snap(n)-p.x:0,dy=key==="y"?snap(n)-p.y:0;moveSelected(dx,dy);}else render();});
  $("rotation").addEventListener("change",e=>{const p=chosen();if(!p)return;M.transform(state.parts,p,p.x,p.y,Number(e.target.value));render();});
  $("led-color").addEventListener("change",e=>{const p=chosen();if(!p||getDef(p).category!=="led")return;p.properties=getDef(p).readProperties({color:e.target.value});render();});
  $("neopixel-variant").addEventListener("change",e=>{
    const p=chosen();if(!p||getDef(p).category!=="neopixel")return;
    p.properties=getDef(p).readProperties({variant:e.target.value});render();fitIfNeeded();
  });
  // Bauformen nutzen die bisherigen Typ-IDs. Alte Dateien bleiben dadurch lesbar,
  // und das Umschalten ändert nur den Typ sowie ggf. den Namen eines logischen Pins.
  // Prüfe alle betroffenen Kabel vorab, damit keines unbemerkt verloren geht.
  function switchPartVariant(newType,types,pinAliases={}){
    const p=chosen();if(!p||!types.includes(p.type)||!types.includes(newType)||p.type===newType)return;
    const ds=DS_VARIANTS.includes(p.type);
    if(ds&&(p.type==="ds18b20-probe"?M.probeAnchors(state.parts).get(p.id)?.size:M.mount(p,state.parts))){
      renderInspector();showMessage("Bitte zuerst die direkt gesteckten Anschlüsse vom Breadboard lösen.",true);return;
    }
    const targetPins=new Set(defs[newType].pins.map(pin=>pin.id)),updates=[];
    for(const wire of state.wires)for(const endpoint of [wire.from,wire.to]){
      if(endpoint.partId!==p.id)continue;
      const newPin=Object.hasOwn(pinAliases,endpoint.pinId)?pinAliases[endpoint.pinId]:endpoint.pinId;
      if(!targetPins.has(newPin)){
        renderInspector();showMessage("Bitte zuerst das Kabel am nicht vorhandenen Anschluss "+endpoint.pinId+" entfernen oder umstecken.",true);return;
      }
      updates.push([endpoint,newPin]);
    }
    if(ds){
      p.rotation=(p.rotation-(defs[p.type].defaultRotation||0)+(defs[newType].defaultRotation||0)+360)%360;
      // Die frei geführten Adern gehören nur zum Edelstahlfühler.
      delete p.properties;if(defs[newType].readProperties)p.properties=defs[newType].readProperties();
    }
    p.type=newType;for(const [endpoint,pinId] of updates)endpoint.pinId=pinId;
    render();fitIfNeeded();
  }
  $("dht11-variant").addEventListener("change",e=>switchPartVariant(e.target.value,DHT_VARIANTS));
  $("ds18b20-variant").addEventListener("change",e=>switchPartVariant(e.target.value,DS_VARIANTS,{VDD:"VCC",VCC:"VDD"}));
  $("oled-variant").addEventListener("change",e=>switchPartVariant(e.target.value,OLED_VARIANTS,{SCK:"SCL",SCL:"SCK"}));

  function projectName(){return P.normalizeName($("project-name").value);}
  function snapshot(){return P.stringify(projectName(),state.parts,state.wires);}
  function isDirty(){return savedSnapshot!==""&&snapshot()!==savedSnapshot;}
  function renderProjectStatus(){
    invalidateCheck();
    const dirty=isDirty(),el=$("project-status");
    el.textContent=dirty?"Ungespeichert":hasFile?"Gespeichert":"Neue Datei";
    if(dirty)el.classList.add("dirty");else el.classList.remove("dirty");
  }
  // Prüfergebnisse sind temporärer Editor-Zustand, nicht Teil der .heinz-Datei.
  const checkColors={error:"#ad3035",warning:"#a56a11",info:"#1769ba"};
  function checkIcon(kind){
    const paths={error:"M12 8v5m0 3h.01",warning:"M12 9v4m0 3h.01",info:"M12 11v5m0-8h.01",success:"m8 12 3 3 5-6",arrow:"m9 6 6 6-6 6"};
    const icon=s("svg",{viewBox:"0 0 24 24","aria-hidden":"true"});
    if(kind==="warning")icon.append(s("path",{d:"M10.3 4.5a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3z"}));
    else if(kind!=="arrow")icon.append(s("circle",{cx:12,cy:12,r:9}));
    icon.append(s("path",{d:paths[kind]}));return icon;
  }
  function clearCheckHighlight(){highlightedIssue=null;$("check-layer").replaceChildren();}
  function highlightCheckIssue(issue){
    if(highlightedIssue===issue.id){clearCheckHighlight();updateCheckSelection();return;}
    clearCheckHighlight();highlightedIssue=issue.id;
    const layer=$("check-layer"),color=checkColors[issue.level],pts=[];
    const outline={"stroke":color,"stroke-width":2,"stroke-dasharray":"6 4",fill:"none","vector-effect":"non-scaling-stroke"};
    for(const id of issue.partIds){
      const p=state.parts.find(x=>x.id===id);if(!p)continue;
      const b=M.bodyBounds(p);layer.append(s("rect",{x:b.left-9,y:b.top-9,width:b.right-b.left+18,height:b.bottom-b.top+18,rx:9,...outline}));
      pts.push({x:(b.left+b.right)/2,y:(b.top+b.bottom)/2});
    }
    for(const id of issue.wireIds){
      const w=state.wires.find(x=>x.id===id),points=w&&W.points(state.parts,w);if(!points)continue;
      layer.append(s("path",{d:W.path(points),fill:"none",stroke:color,"stroke-opacity":.28,"stroke-width":11,"stroke-linecap":"round","stroke-linejoin":"round","vector-effect":"non-scaling-stroke"}));
      layer.append(s("path",{d:W.path(points),...outline}));pts.push(...points);
    }
    for(const endpoint of issue.endpoints){
      const p=W.resolve(state.parts,endpoint);if(!p)continue;
      layer.append(s("circle",{cx:p.x,cy:p.y,r:9,fill:"none",stroke:color,"stroke-width":2.5,"vector-effect":"non-scaling-stroke"}));pts.push(p);
    }
    // Nur bei verdeckter oder außerhalb liegender Fundstelle die Ansicht verschieben.
    if(pts.length){
      const panel=$("check-panel").getBoundingClientRect(),dock=$("check-run").getBoundingClientRect();
      const stageBox=stage.getBoundingClientRect(),x=(Math.min(...pts.map(p=>p.x))+Math.max(...pts.map(p=>p.x)))/2,y=(Math.min(...pts.map(p=>p.y))+Math.max(...pts.map(p=>p.y)))/2;
      const sx=(x-camera.x)*state.zoom+viewport.width/2,sy=(y-camera.y)*state.zoom+viewport.height/2;
      const blocked=sx>=panel.left-stageBox.left&&sy>=panel.top-stageBox.top&&sy<=dock.bottom-stageBox.top;
      if(sx<20||sx>viewport.width-20||sy<20||sy>viewport.height-20||blocked){
        camera.x=x+(blocked?Math.min(viewport.width*.2,160)/state.zoom:0);camera.y=y;setView();
      }
    }
    updateCheckSelection();
  }
  function updateCheckSelection(){
    for(const row of $("check-results").children)row.setAttribute("aria-pressed",String(row.dataset.issueId===highlightedIssue));
  }
  function renderCheckPanel(){
    const summary=$("check-summary"),results=$("check-results"),note=$("check-note");
    summary.replaceChildren();results.replaceChildren();note.hidden=false;
    if(checkStale){
      const msg=document.createElement("span");msg.setAttribute("class","check-stale");msg.textContent="Schaltung geändert – bitte erneut prüfen.";summary.append(msg);note.hidden=true;return;
    }
    if(!checkResults){note.hidden=true;return;}
    if(!checkResults.length){
      const ok=document.createElement("span");ok.setAttribute("class","check-success");ok.append(checkIcon("success"));
      const t=document.createElement("span");t.textContent="Keine Auffälligkeiten gefunden";ok.append(t);summary.append(ok);
      note.textContent="Plausibilitätsprüfung, keine Simulation.";return;
    }
    for(const [level,singular,plural] of [["error","Fehler","Fehler"],["warning","Warnung","Warnungen"],["info","Hinweis","Hinweise"]]){
      const n=checkResults.filter(i=>i.level===level).length,badge=document.createElement("span");
      badge.setAttribute("class","check-count check-"+level);badge.append(checkIcon(level));
      const t=document.createElement("span");t.textContent=n+" "+(n===1?singular:plural);badge.append(t);summary.append(badge);
    }
    for(const issue of checkResults){
      const button=document.createElement("button");button.type="button";button.setAttribute("class","check-item check-"+issue.level);
      button.setAttribute("data-check-code",issue.code);button.setAttribute("data-issue-id",issue.id);button.setAttribute("aria-pressed",String(highlightedIssue===issue.id));
      button.setAttribute("aria-label",({error:"Fehler",warning:"Warnung",info:"Hinweis"})[issue.level]+": "+issue.title);
      const content=document.createElement("span");content.setAttribute("class","check-item-text");
      const title=document.createElement("strong"),detail=document.createElement("small");title.textContent=issue.title;detail.textContent=issue.detail;content.append(title,detail);
      button.append(checkIcon(issue.level),content);
      if(issue.partIds.length||issue.endpoints.length||issue.wireIds.length){
        const arrow=checkIcon("arrow");arrow.setAttribute("class","check-arrow");button.append(arrow);
        button.addEventListener("click",()=>highlightCheckIssue(issue));
      }else button.disabled=true;
      results.append(button);
    }
    note.textContent="Meldung anklicken, um die Fundstelle zu markieren. Keine Simulation.";
  }
  function invalidateCheck(){
    if(checkSnapshot===null||checkSnapshot===snapshot())return;
    checkSnapshot=null;checkResults=null;checkStale=true;clearCheckHighlight();renderCheckPanel();
  }
  $("check-run").addEventListener("click",()=>{
    if(!ensureNoDraft())return;
    if(!window.CPSCircuitCheck){showMessage("Prüfmodul nicht geladen. Bitte lade die Seite neu.",true);return;}
    try{
      clearCheckHighlight();checkResults=window.CPSCircuitCheck.check(state.parts,state.wires);checkSnapshot=snapshot();checkStale=false;
      $("check-panel").hidden=false;$("check-run").setAttribute("aria-expanded","true");renderCheckPanel();
    }catch(error){showMessage("Schaltungsprüfung fehlgeschlagen: "+error.message,true);}
  });
  $("check-collapse").addEventListener("click",()=>{
    $("check-panel").hidden=true;$("check-run").setAttribute("aria-expanded","false");clearCheckHighlight();renderCheckPanel();
  });
  function showMessage(text,error=false){
    const el=$("file-message");el.textContent=text;el.hidden=false;
    if(error)el.classList.add("error");else el.classList.remove("error");
    if(messageTimer!==null)clearTimeout(messageTimer);
    messageTimer=setTimeout(()=>{el.hidden=true;messageTimer=null;},error?9000:4500);
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=name;a.style.display="none";document.body.append(a);
    try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  }
  function ensureNoDraft(){
    if(draft){showMessage("Bitte das begonnene Kabel zuerst verbinden oder mit Esc abbrechen.",true);return false;}
    return true;
  }
  function saveProject(){
    if(!ensureNoDraft())return;
    try{
      const data=snapshot();P.parse(data); // Auch selbst erzeugte Dateien auf Konsistenz prüfen.
      download(new Blob([data],{type:"application/json;charset=utf-8"}),P.filename(projectName(),"heinz"));
      savedSnapshot=data;hasFile=true;renderProjectStatus();showMessage(".heinz-Download gestartet.");
    }catch(error){showMessage("Speichern fehlgeschlagen: "+error.message,true);}
  }
  async function loadProject(file){
    if(!file)return;
    try{
      if(file.size>10000000)throw new Error("Die Datei ist zu groß.");
      const project=P.parse(await file.text());
      if((isDirty()||draft)&&!window.confirm("Die aktuelle Schaltung enthält ungespeicherte Änderungen. Trotzdem laden?"))return;
      // Erst nach vollständiger Validierung und ggf. Bestätigung austauschen.
      hidePinAdvice();draft=null;drag=null;state.mode="edit";state.selectedIds.clear();state.selectedWire=null;selectionLayer.replaceChildren();
      state.parts=project.parts;state.wires=project.wires;
      state.nextId=P.nextId(state.parts,"part");state.nextWireId=P.nextId(state.wires,"wire");
      $("project-name").value=project.name;hasFile=true;savedSnapshot=snapshot();
      stage.classList.remove("dragging");render();fitAll();showMessage("Schaltung geladen.");
    }catch(error){showMessage("Laden fehlgeschlagen: "+error.message,true);}
  }
  async function exportPNG(){
    if(!ensureNoDraft())return;
    if(!state.parts.length){showMessage("Platziere zuerst ein Bauteil.",true);return;}
    const button=$("export-png");button.disabled=true;
    const project=P.make(projectName(),state.parts,state.wires);
    try{
      const result=await X.toPNG(project.parts,project.wires,{showLabels:state.showLabels});
      download(result.blob,P.filename(project.name,"png"));
      showMessage("PNG-Download gestartet · "+result.width+" × "+result.height+" px");
    }catch(error){showMessage("PNG-Export fehlgeschlagen: "+error.message,true);}
    finally{button.disabled=false;}
  }
  $("open-project").addEventListener("click",()=>$("project-file").click());
  $("project-file").addEventListener("change",e=>{const file=e.target.files?.[0];e.target.value="";if(file)return loadProject(file);});
  $("save-project").addEventListener("click",saveProject);
  $("export-png").addEventListener("click",exportPNG);
  $("export-tex").addEventListener("click",()=>{
    if(!state.parts.length){showMessage("Die Schaltung enthält noch keine Bauteile.",true);return;}
    try{
      const project=P.make(projectName(),state.parts,state.wires);
      download(new Blob([X.toTEX(project.parts,project.wires)],{type:"text/plain;charset=utf-8"}),P.filename(project.name,"tex"));
      showMessage("TEX-Download gestartet");
    }catch(error){showMessage("TEX-Export fehlgeschlagen: "+error.message,true);}
  });
  $("project-name").addEventListener("input",renderProjectStatus);
  $("project-name").addEventListener("change",()=>{$("project-name").value=projectName();renderProjectStatus();});
  window.addEventListener("beforeunload",e=>{if(isDirty()||draft){e.preventDefault();e.returnValue="";}});
  window.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==="s"){e.preventDefault();saveProject();return;}
    if(e.target.matches("input,textarea,select")||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==="Escape"){
      if(drag?.marquee){endDrag(false,e);return;}
      if(draft){drag=null;stage.classList.remove("dragging");cancelDraft();}
      else if(state.mode!=="edit")setMode("edit");else select(null);return;
    }
    if(state.mode==="wire"){
      if(e.key==="Backspace"&&draft){e.preventDefault();draft.bends.pop();renderPreview();}
      return;
    }
    if(state.mode==="box")return;
    if(e.key==="Delete"||e.key==="Backspace"){if(state.selectedIds.size||chosenWire()){e.preventDefault();remove();}return;}
    if(!state.selectedIds.size)return;
    const actions={r:rotate,R:rotate,ArrowLeft:()=>moveSelected(-GRID,0),ArrowRight:()=>moveSelected(GRID,0),ArrowUp:()=>moveSelected(0,-GRID),ArrowDown:()=>moveSelected(0,GRID)};
    if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]();}
  });
  const observer=new ResizeObserver(()=>{
    const rect=stage.getBoundingClientRect();if(!rect.width||!rect.height)return;
    viewport={width:rect.width,height:rect.height};if(initialResize){initialResize=false;fitIfNeeded();}setView();
  });
  observer.observe(stage);setView();addPart("esp32-dev-38",0,0);savedSnapshot=snapshot();renderProjectStatus();
})();
