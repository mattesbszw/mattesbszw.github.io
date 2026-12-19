/*
 * Export der gesamten Schaltung als SVG-Zwischenformat und transparente PNG-Datei.
 * Keine Kopie der Arbeitsfläche: Raster, Auswahlrahmen und Hover sind ausgeschlossen.
 */
(() => {
  "use strict";
  const s=window.CPSSvg,W=window.CPSWiring,M=window.CPSPlacement;
  function nameLabel(p,b){
    if(p.type!=="ds18b20-probe")return {x:0,y:b.top-17};
    let x=0,y=b.top-17;
    if(p.rotation===90){x=b.left-17;y=(b.top+b.bottom)/2;}
    else if(p.rotation===270){x=b.right+17;y=(b.top+b.bottom)/2;}
    else if(p.rotation===180)y=b.bottom+17;
    return {x,y,transform:"rotate("+(-p.rotation)+" "+x+" "+y+")"};
  }
  function contentBounds(parts,wires,{showLabels=true}={}){
    const pts=[];
    for(const p of parts){
      const def=window.CPSComponents[p.type];
      // Konservativer Rand für den Bauteilnamen (12px Schrift), auch gedreht.
      const showName=showLabels&&(!def.mountable||!M.mount(p,parts));
      const b=W.localBounds(p),hw=showName?p.name.length*7+6:0;
      const left=Math.min(b.left-3,-hw),right=Math.max(b.right+3,hw);
      const top=b.top-(showName?32:5),bottom=b.bottom+5;
      for(const x of [left,right])for(const y of [top,bottom])pts.push(W.localToWorld(p,{x,y}));
      if(showName&&p.type==="ds18b20-probe"){
        const c=W.localToWorld(p,nameLabel(p,b));
        pts.push({x:c.x-hw,y:c.y-14},{x:c.x+hw,y:c.y+5});
      }
    }
    for(const wire of wires)for(const pt of W.points(parts,wire)||[])pts.push(pt);
    if(!pts.length)throw new Error("Die Schaltung enthält noch keine Bauteile.");
    let x1=Infinity,x2=-Infinity,y1=Infinity,y2=-Infinity;
    for(const p of pts){x1=Math.min(x1,p.x);x2=Math.max(x2,p.x);y1=Math.min(y1,p.y);y2=Math.max(y2,p.y);}
    const pad=18,x=Math.floor(x1-pad),y=Math.floor(y1-pad);
    return {x,y,width:Math.max(1,Math.ceil(x2+pad)-x),height:Math.max(1,Math.ceil(y2+pad)-y)};
  }
  function buildSvg(parts,wires,{showLabels=true}={}){
    const b=contentBounds(parts,wires,{showLabels});
    const scale=Math.min(2,8192/b.width,8192/b.height,Math.sqrt(30000000/(b.width*b.height)));
    const width=Math.max(1,Math.ceil(b.width*scale)),height=Math.max(1,Math.ceil(b.height*scale));
    const svg=s("svg",{width,height,viewBox:[b.x,b.y,b.width,b.height].join(" ")});
    const components=s("g",{"data-export-layer":"components"});
    for(const p of M.drawOrder(parts)){
      const d=window.CPSComponents[p.type],group=s("g",{transform:"translate("+p.x+" "+p.y+") rotate("+p.rotation+")"});
      group.append(d.render({properties:p.properties,rotation:p.rotation}));
      if(showLabels&&(!d.mountable||!M.mount(p,parts)))group.append(s("text",{class:"component-label",...nameLabel(p,W.localBounds(p)),fill:"#344b62",stroke:"#f8fafc","stroke-width":1.8,"paint-order":"stroke fill","stroke-linejoin":"round","font-family":"system-ui, sans-serif","font-size":12,"font-weight":600,"text-anchor":"middle"},p.name));
      components.append(group);
    }
    svg.append(components);
    const cables=s("g",{"data-export-layer":"wires"});
    for(const wire of wires){
      const pts=W.points(parts,wire),color=W.colorById(wire.color);if(!pts||!color)continue;
      const d=W.path(pts),attr={d,fill:"none","stroke-linecap":"round","stroke-linejoin":"round"};
      cables.append(s("path",{...attr,stroke:"#26323b","stroke-width":5.7,"stroke-opacity":.8}));
      cables.append(s("path",{...attr,stroke:color.hex,"stroke-width":3.8}));
      for(const pt of [pts[0],pts.at(-1)])cables.append(s("circle",{cx:pt.x,cy:pt.y,r:4.3,fill:color.hex,stroke:"#26323b","stroke-width":1.15}));
    }
    svg.append(cables);
    return {svg,width,height,bounds:b};
  }
  async function toPNG(parts,wires,{showLabels=true}={}){
    const {svg,width,height}=buildSvg(parts,wires,{showLabels});
    const xml=new XMLSerializer().serializeToString(svg);
    const url=URL.createObjectURL(new Blob([xml],{type:"image/svg+xml;charset=utf-8"}));
    try{
      const image=new Image();
      await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error("Das Schaltungsbild konnte nicht gerendert werden."));image.src=url;});
      const canvas=document.createElement("canvas");
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext("2d",{alpha:true});if(!ctx)throw new Error("PNG-Export wird von diesem Browser nicht unterstützt.");
      ctx.clearRect(0,0,width,height);ctx.drawImage(image,0,0,width,height);
      const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Die PNG-Datei konnte nicht erzeugt werden.")),"image/png"));
      return {blob,width,height};
    }finally{URL.revokeObjectURL(url);}
  }
  // LaTeX-Ausgabe für ab.informatik.cps.code.tex. Ausschließlich bekannte
  // Makros und Anschlussnamen; keine Benutzereingaben als TeX-Code.
  function toTEX(parts,wires){
    const D=window.CPSComponents,scale=.025,localScale=.02;
    const types=new Set(["esp32-dev-38","breadboard-30","resistor-220","resistor-4k7","led","push-button","dht11-3pin","ds18b20-to92","ds18b20-probe","lcd1602-i2c","oled128x32-i2c","neopixel"]);
    const selected=parts.filter(p=>types.has(p.type));
    const byId=new Map(selected.map(p=>[p.id,p]));
    // Eindeutige, TikZ-taugliche Präfixe aus den tatsächlichen Instanznamen.
    const prefixes=new Map(),usedPrefixes=new Set();
    function safePrefix(value,fallback){
      return String(value??"").replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue")
        .replace(/Ä/g,"Ae").replace(/Ö/g,"Oe").replace(/Ü/g,"Ue").replace(/ß/g,"ss")
        .normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
        .replace(/[^A-Za-z0-9-]+/g,"-").replace(/^-+|-+$/g,"")||fallback;
    }
    selected.forEach((p,i)=>{
      const base=safePrefix(p.name,"p"+(i+1));let name=base,n=2;
      while(usedPrefixes.has(name))name=base+"-"+n++;
      usedPrefixes.add(name);prefixes.set(p.id,name);
    });
    const firstESP=selected.find(p=>p.type==="esp32-dev-38");
    const origin=firstESP||selected[0]||{x:0,y:0};
    const controllers=[],out=[],coords=new Map(),usedCoords=new Set(),draw=[],special=[],jumpers=[];
    const key=(partId,pinId)=>partId+":"+pinId;
    const refs=new Map();
    const fmt=n=>String(Number(n.toFixed(4)));
    const xy=pt=>"("+fmt(pt.x)+","+fmt(pt.y)+")";
    const angle=p=>(360-p.rotation)%360;
    const rot=(a,pt)=>{const r=a*Math.PI/180;return {x:Math.cos(r)*pt.x-Math.sin(r)*pt.y,y:Math.sin(r)*pt.x+Math.cos(r)*pt.y};};
    // Der Makro-Ursprung (untere linke Ecke) des ersten ESP liegt bei (0,0),
    // unabhängig von seiner Position oder Drehung im Editor.
    const originOffset=firstESP?rot(angle(firstESP),{x:-1.6,y:-2.95}):{x:0,y:0};
    const world=pt=>({x:(pt.x-origin.x)*scale-originOffset.x,y:-(pt.y-origin.y)*scale-originOffset.y});
    const local=(p,dx,dy)=>{const c=world(p),v=rot(angle(p),{x:dx,y:dy});return {x:c.x+v.x,y:c.y+v.y};};
    const free=(p,pin)=>local(p,pin.x*localScale,-pin.y*localScale);
    const line=(list,command,args,optional="")=>list.push("    \\"+command+args.map(a=>"{"+a+"}").join("")+optional);
    const scope=(list,options,fn)=>{list.push("    \\begin{scope}["+options+"]");fn();list.push("    \\end{scope}");};
    // Position direkt an das Makro geben, falls keine Transformation nötig ist.
    function placed(list,at,a,sy,fn){
      const theta=(Number(fmt(a))+360)%360,stretch=Number(fmt(sy)),position=xy(at);
      if(theta===0&&stretch===1){fn(position);return;}
      const options=[];
      if(position!=="(0,0)")options.push("shift={"+position+"}");
      if(theta!==0)options.push("rotate="+theta);
      if(stretch!==1)options.push("yscale="+stretch);
      scope(list,options.join(","),()=>fn("(0,0)"));
    }
    function comment(list,p,named=false){
      // Originalname nur innerhalb einer einzeiligen TeX-Kommentarzeile.
      // Steuerzeichen und ^^-Sequenzen dürfen keine neue Eingabezeile erzeugen.
      const name=String(p.name??prefixes.get(p.id)).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g," ").replace(/\^/g,"~");
      if(!named||name!==prefixes.get(p.id))list.push("    % "+name);
    }
    const useName=name=>{usedCoords.add(name);return name;};
    const set=(p,id,name,pt,direct=false,isSpecial=false)=>refs.set(key(p.id,id),{name,pt,direct,isSpecial});
    const get=(p,id)=>refs.get(key(p.id,id));
    const declare=(p,pin,pt,isSpecial=false)=>{
      const name=prefixes.get(p.id)+"-"+pin.id;
      coords.set(name,"    \\coordinate ("+name+") at "+xy(pt)+";");
      set(p,pin.id,name,pt,false,isSpecial);
    };
    const contact=(p,pin,anchor,isSpecial=false)=>{
      const r=refs.get(key(anchor.boardId,anchor.pinId||anchor.contactId));
      if(r)set(p,pin.id,r.name,r.pt,true,isSpecial);
      return !!r;
    };
    // Heinzing 90° entspricht 0° im horizontalen LaTeX-Makro.
    // Keine Spiegelung: die Kontaktidentität, nicht die Zählrichtung, bleibt erhalten.
    for(const p of selected.filter(p=>p.type==="breadboard-30")){
      const name=prefixes.get(p.id),rails={LP:"TP",LM:"TM",RP:"BP",RM:"BM"};
      const ys={a:5.55,b:5.2,c:4.85,d:4.5,e:4.15,f:3.45,g:3.1,h:2.75,i:2.4,j:2.05,LP:6.8,LM:6.3,RP:1.15,RM:.65};
      const a=(90+angle(p))%360,c=world(p),off=rot(a,{x:7.95,y:3.8});
      const at={x:c.x-off.x,y:c.y-off.y};
      comment(out,p,true);
      line(out,"Breadboard",[name,xy(at),D[p.type].rows],a?"["+a+"]":"");
      for(const pin of D[p.type].pins){
        const id=pin.kind==="rail"?rails[pin.rail]+pin.row:pin.row+pin.column;
        const x=.45+.5*(pin.row-1),y=ys[pin.rail||pin.column],v=rot(a,{x,y});
        set(p,pin.id,name+"-"+id,{x:at.x+v.x,y:at.y+v.y},true);
      }
    }
    const espAliases={SP:"SP",SN:"SN","3V3":"V3V3",V5:"V5",EN:"EN",GND:"GND",TXD:"TXD",RXD:"RXD",SD0:"SD0",SD1:"SD1",SD2:"SD2",SD3:"SD3",CLK:"CLK",CMD:"CMD"};
    for(const p of selected.filter(p=>p.type==="esp32-dev-38")){
      const name=prefixes.get(p.id);
      comment(controllers,p,true);
      placed(controllers,local(p,-1.6,-2.95),angle(p),1,at=>line(controllers,"ESPBoard",[name,at]));
      for(const pin of D[p.type].pins){
        const suffix=pin.label==="GND"?(pin.side==="left"?"GNDL":pin.id==="R01"?"GNDRone":"GNDRtwo"):
          /^G\d+$/.test(pin.label)?"GPIO"+pin.label.slice(1):espAliases[pin.label];
        // Nutzer ergänzt die beiden fehlenden GPIOs in der Makrobibliothek.
        const x=pin.side==="left"?-1.42:1.42,y=2.5-.3*(Number(pin.id.slice(1))-1);
        set(p,pin.id,name+"-"+suffix,local(p,x,y));
      }
    }
    // LCD mit eigenem Pinpräfix. Ist es gesteckt, richte seine intrinsische
    // Stiftleiste anhand der tatsächlich benutzten Breadboard-Kontakte aus.
    for(const p of selected.filter(p=>p.type==="lcd1602-i2c")){
      const name=prefixes.get(p.id),m=M.mount(p,parts),pins=D[p.type].pins;
      let c=world(p),a=angle(p),sy=1,start=null;
      if(m){
        const first=refs.get(key(m.boardId,m.contacts[0].contactId)),last=refs.get(key(m.boardId,m.contacts[3].contactId));
        if(first&&last){start=first;const dx=last.pt.x-first.pt.x,dy=last.pt.y-first.pt.y;
          a=(Math.atan2(dy,dx)*180/Math.PI+90+360)%360;sy=Math.hypot(dx,dy)/1.2;
          const offset=rot(a,{x:-.42-3.6,y:(2.36-1.55)*sy});
          c={x:first.pt.x-offset.x,y:first.pt.y-offset.y};
        }
      }
      const delta=rot(a,{x:-3.6,y:-1.55*sy});
      comment(out,p,true);
      placed(out,{x:c.x+delta.x,y:c.y+delta.y},a,sy,at=>line(out,"BBLCD",[name,at,"",""],"[off]"));
      pins.forEach((pin,i)=>{
        if(start&&contact(p,pin,{boardId:m.boardId,contactId:m.contacts[i].contactId}))return;
        const v=rot(a,{x:-4.02,y:(.81-.4*i)*sy});
        set(p,pin.id,name+"-"+pin.id,{x:c.x+v.x,y:c.y+v.y});
      });
    }
    const isSpecial=p=>p.type==="ds18b20-probe"||p.type==="neopixel";
    const supportedPin=(p,pin)=>p.type!=="neopixel"||["VCC","DI","GND"].includes(pin.id);
    // Komponentenkontakte entweder auf echte Stecklöcher abbilden oder als
    // eigene benannte Koordinaten definieren, bevor Makros diese verwenden.
    const probes=M.probeAnchors(parts);
    for(const p of selected.filter(p=>!["esp32-dev-38","breadboard-30","lcd1602-i2c"].includes(p.type))){
      const m=M.mount(p,parts);
      for(const pin of W.pinsFor(p)){
        if(!supportedPin(p,pin))continue;
        const anchor=p.type==="ds18b20-probe"?probes.get(p.id)?.get(pin.id):m&&{boardId:m.boardId,contactId:m.contacts.find(c=>c.pinId===pin.id)?.contactId};
        if(anchor&&contact(p,pin,anchor,isSpecial(p)))continue;
        let pt=free(p,pin);
        // NeoPixel-Makros haben feste, angelötete Adern: unverdrahtete
        // Anschlüsse bleiben als kurze freie Leitungen am realen Makroende.
        if(p.type==="neopixel"){
          const ring=D.neopixel.readProperties(p.properties).variant==="ring",i=["VCC","DI","GND"].indexOf(pin.id);
          pt=ring?local(p,[-.42,0,.42][i],-3.0):local(p,-4.05,[.35,0,-.35][i]);
        }
        declare(p,pin,pt,isSpecial(p));
      }
    }
    const resolved=e=>{
      const p=byId.get(e.partId);if(!p)return;
      // Ring kann in älteren Dateien die Aliasnamen der Versorgungsanschlüsse besitzen.
      const id=D[p.type].canonicalPinId?D[p.type].canonicalPinId(p.properties,e.pinId):e.pinId;
      return get(p,id);
    };
    const valid=wires.filter(w=>resolved(w.from)&&resolved(w.to));
    const consumed=new Set(),effective=new Map();
    const target=(p,id)=>{
      const base=get(p,id);
      if(!base)return;
      if(!base.direct){
        const wire=valid.find(w=>!consumed.has(w.id)&&[w.from,w.to].some(e=>{
          if(resolved(e)!==base)return false;
          const other=resolved(e===w.from?w.to:w.from);return other&&!other.isSpecial;
        }));
        if(wire){
          const other=resolved(resolved(wire.from)===base?wire.to:wire.from);
          consumed.add(wire.id);effective.set(base,other);return useName(other.name);
        }
      }
      return useName(base.name);
    };
    for(const p of selected){
      const names=(...ids)=>ids.map(id=>useName(get(p,id).name));
      if(!["esp32-dev-38","breadboard-30","lcd1602-i2c"].includes(p.type))comment(isSpecial(p)?special:draw,p);
      switch(p.type){
        case "resistor-220":case "resistor-4k7":line(draw,"BBResistor",[...names("1","2"),D[p.type].resistanceOhms]);break;
        case "led":draw.push("    \\BBLED["+D.led.readProperties(p.properties).color+"]"+names("A","K").map(x=>"{"+x+"}").join(""));break;
        case "push-button":line(draw,"BBButton",names("L1","R1","L2","R2"));break;
        case "dht11-3pin":line(draw,"BBDHTSensor",names("GND","DATA","VCC"));break;
        case "ds18b20-to92":line(draw,"BBDSensorTO",names("GND","DQ","VDD"));break;
        case "oled128x32-i2c":line(draw,"BBOLED",[...names("SDA","SCK","VCC","GND"),"",""],"[off]");break;
        case "ds18b20-probe":{
          const start=free(p,{x:0,y:-45}),split=free(p,{x:0,y:42});
          const a=(270+angle(p))%360;
          special.push("    \\BBDSensor"+(a?"["+a+"]":"")+[xy(start),xy(split),target(p,"VCC"),target(p,"DQ"),target(p,"GND")].map(x=>"{"+x+"}").join(""));
          break;
        }
        case "neopixel":{
          const ring=D.neopixel.readProperties(p.properties).variant==="ring";
          const at=ring?world(p):local(p,-3.325,-.67);
          placed(special,at,angle(p),1,pos=>line(special,ring?"BBNeoPixelRing":"BBNeoPixelStrip",[pos,target(p,"VCC"),target(p,"DI"),target(p,"GND")]));
          break;
        }
      }
    }
    for(const w of valid){
      if(consumed.has(w.id))continue;
      const a=resolved(w.from),b=resolved(w.to),from=(effective.get(a)||a).name,to=(effective.get(b)||b).name;
      if(from===to)continue;
      useName(from);useName(to);
      // Das Arbeitsblatt-Layout wird nachbearbeitet: keine Editor-Knickpunkte exportieren.
      jumpers.push("    \\Jumper["+w.color+"]{"+from+"}{"+to+"}");
    }
    const declared=[...coords].filter(([name])=>usedCoords.has(name)).map(([,value])=>value);
    const groups=[[...controllers,...out],declared,[...draw,...special],jumpers].filter(group=>group.length);
    return ["\\begin{schaltung}",...groups.flatMap((group,i)=>i?["",...group]:group),"\\end{schaltung}",""].join("\n");
  }
  window.CPSExport=Object.freeze({contentBounds,buildSvg,toPNG,toTEX,nameLabel});
})();
