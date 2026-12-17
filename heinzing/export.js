/*
 * Export der gesamten Schaltung als SVG-Zwischenformat und transparente PNG-Datei.
 * Keine Kopie der Arbeitsfläche: Raster, Auswahlrahmen und Hover sind ausgeschlossen.
 */
(() => {
  "use strict";
  const s=window.CPSSvg,W=window.CPSWiring,M=window.CPSPlacement;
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
      group.append(d.render({properties:p.properties}));
      if(showLabels&&(!d.mountable||!M.mount(p,parts)))group.append(s("text",{class:"component-label",x:0,y:W.localBounds(p).top-17,fill:"#344b62",stroke:"#f8fafc","stroke-width":1.8,"paint-order":"stroke fill","stroke-linejoin":"round","font-family":"system-ui, sans-serif","font-size":12,"font-weight":600,"text-anchor":"middle"},p.name));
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
  window.CPSExport=Object.freeze({contentBounds,buildSvg,toPNG});
})();
