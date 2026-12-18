/*
 * Bauteilbibliothek (v0.1)
 * Alle Positionen sind relativ zum Mittelpunkt des Bauteils.
 * Die IDs L01...L19 und R01...R19 sind stabil und eindeutig – auch bei wiederholten GND-Pins.
 * Pinbelegung: Benutzervorgabe, Micro-USB unten.
 */
(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  function s(tag, attrs = {}, content = null) {
    const el = document.createElementNS(NS, tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (content !== null) el.textContent = content;
    return el;
  }

  const left = ["3V3","EN","SP","SN","G34","G35","G32","G33","G25","G26","G27","G14","G12","GND","G13","SD2","SD3","CMD","V5"];
  // Benutzervorgabe: rechte Seite von unten nach oben.
  const rightBottomUp = ["CLK","SD0","SD1","G15","G2","G0","G4","G16","G17","G5","G18","G19","GND","G21","RXD","TXD","G22","G23","GND"];
  const right = [...rightBottomUp].reverse();
  const pinY = i => -180 + i*20;
  // Didaktische Einstufung für den klassischen ESP32 (nicht S2/S3/C3).
  // Quellen: ESP-IDF GPIO Summary, ESP32-DevKitC V4 User Guide und esptool Boot Mode Selection.
  // https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html
  // https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html
  // https://docs.espressif.com/projects/esptool/en/latest/esp32/advanced-topics/boot-mode-selection.html
  const espPinCategories=Object.freeze({
    regular:{label:"Reguläre I/O",boardColor:"#a1e4b7",ink:"#17643b"},
    input:{label:"Nur Eingang",boardColor:"#9dd6ff",ink:"#1769a8"},
    caution:{label:"Mit Vorsicht",boardColor:"#ffce87",ink:"#975709"},
    avoid:{label:"Meiden / reserviert",boardColor:"#ffaaa7",ink:"#a52d30"},
    neutral:{label:"Versorgung / EN",boardColor:"#d0dbe0",ink:"#586f80"}
  });
  const espGpioAliases={SP:36,SN:39,TXD:1,RXD:3,SD0:7,SD1:8,SD2:9,SD3:10,CMD:11,CLK:6};
  const espAdc1=new Set([32,33,34,35,36,39]),espAdc2=new Set([0,2,4,12,13,14,15,25,26,27]);
  const espBootNotes={
    0:"GPIO 0: LOW beim Reset kann den Download-Modus aktivieren.",
    2:"GPIO 2: Für den seriellen Download LOW oder offen lassen.",
    5:"GPIO 5: Strapping-Pin; sein Pegel beim Reset beeinflusst die Startkonfiguration.",
    15:"GPIO 15: LOW beim Reset unterdrückt die ROM-Bootmeldungen."
  };
  function espPinInfo(label){
    const gpio=/^G\d+$/.test(label)?Number(label.slice(1)):espGpioAliases[label];
    if(gpio===undefined){
      const details={"3V3":"3,3-V-Versorgung; kein GPIO.",V5:"5-V-Versorgungsanschluss; kein GPIO.",GND:"Masse / gemeinsames Bezugspotential.",EN:"Chip Enable / Reset; LOW hält den ESP32 im Reset."};
      return {gpio:null,category:"neutral",status:label==="EN"?"Enable / Reset":"Versorgung",mode:"Kein gewöhnlicher GPIO",pull:"",adc:"",note:details[label],warning:""};
    }
    const adc=espAdc1.has(gpio)?"ADC1 · analoger Eingang":espAdc2.has(gpio)?"ADC2 · Analogmessung bei WLAN eingeschränkt":"";
    const info={gpio,category:"regular",status:"Reguläre I/O",mode:"Digitaler Ein- und Ausgang",pull:"Interner Pull-up und Pull-down verfügbar",adc,note:"",warning:""};
    if(gpio>=34){
      Object.assign(info,{category:"input",status:"Nur Eingang",mode:"Digitaler Eingang · keine Ausgabe",pull:"Kein interner Pull-up oder Pull-down",note:"Bei Bedarf externen Pull-up/Pull-down verwenden.",warning:"Nur Eingang; kein interner Pull-up/Pull-down."});
    }else if(gpio>=6&&gpio<=11){
      Object.assign(info,{category:"avoid",status:"Flash reserviert",mode:"Intern für SPI-Flash belegt",pull:"",adc:"",note:"Nicht als freien GPIO verwenden.",warning:"Für den Flash-Speicher reserviert; besser nicht verwenden."});
    }else if(gpio===12){
      Object.assign(info,{category:"avoid",status:"Startkritisch",note:"HIGH beim Reset kann auf 1,8 V Flash-Spannung umschalten; bei 3,3-V-Flash sind Startprobleme möglich.",warning:"HIGH beim Reset kann bei 3,3-V-Flash Startprobleme verursachen."});
    }else if(Object.hasOwn(espBootNotes,gpio)){
      Object.assign(info,{category:"caution",status:"Strapping-Pin",note:espBootNotes[gpio],warning:espBootNotes[gpio]});
    }else if(gpio===1||gpio===3){
      const note=gpio===1?"UART0 TX: serielle Ausgabe und Programmierung.":"UART0 RX: serieller Empfang und Programmierung.";
      Object.assign(info,{category:"caution",status:"Serielle Schnittstelle",note,warning:"Wird normalerweise für UART0 und Programmierung verwendet."});
    }else if(gpio===21||gpio===22){
      info.note="Typischer I²C-"+(gpio===21?"SDA":"SCL")+"-Anschluss (Arduino Generic ESP32).";
    }else if(gpio===25||gpio===26){
      info.note="Zusätzlich DAC"+(gpio===25?"1":"2")+" (analoges Ausgangssignal).";
    }
    return info;
  }
  const pins = [
    ...left.map((label,i)=>({id:"L"+String(i+1).padStart(2,"0"),label,side:"left",x:-100,y:pinY(i),info:espPinInfo(label)})),
    ...right.map((label,i)=>({id:"R"+String(i+1).padStart(2,"0"),label,side:"right",x:100,y:pinY(i),info:espPinInfo(label)}))
  ];
  const esp32 = {
    type:"esp32-dev-38",
    name:"ESP32 Dev Module",
    instancePrefix:"ESP32",
    category:"controller",
    description:"38 Pins · Micro-USB",
    width:220,
    height:480,
    pins,
    pinCategories:espPinCategories,
    render({thumbnail=false}={}) {
      const g = s("g",{"font-family":"ui-monospace, SFMono-Regular, Consolas, monospace"});
      const add = (tag,attrs,text=null) => {const e=s(tag,attrs,text);g.append(e);return e;};
      // Eigenständige, abstrahierte Darstellung des Boards; keine maßstäbliche Kopie.
      add("rect",{x:-108,y:-238,width:216,height:474,rx:9,fill:"#17272b",stroke:"#0b1518","stroke-width":2});
      add("rect",{x:-107,y:-235,width:214,height:463,rx:7,fill:"#243a3e"});
      for (const x of [-92,92]) for (const y of [-221,221]) {
        add("circle",{cx:x,cy:y,r:6,fill:"#738987",stroke:"#18292b","stroke-width":2});
        add("circle",{cx:x,cy:y,r:3.5,fill:"#0f1d22"});
      }
      add("rect",{x:-48,y:-225,width:96,height:169,rx:2,fill:"#152227",stroke:"#506563"});
      add("rect",{x:-44,y:-220,width:88,height:50,rx:1,fill:"#242a28"});
      add("path",{d:"M-36 -182V-211H-26V-186H-15V-211H-4V-186H7V-211H18V-186H30V-211H36",fill:"none",stroke:"#aa9563","stroke-width":2.5,"stroke-linejoin":"round"});
      add("rect",{x:-43,y:-167,width:86,height:106,rx:2,fill:"#b5bec2",stroke:"#77868b","stroke-width":1.5});
      add("rect",{x:-40,y:-164,width:80,height:100,rx:1.5,fill:"#c5ced1"});
      add("text",{x:0,y:-131,fill:"#35464e","font-size":13,"font-weight":700,"text-anchor":"middle"},"ESP32");
      add("text",{x:0,y:-112,fill:"#596973","font-size":9,"text-anchor":"middle"},"DEV MODULE");
      add("text",{x:0,y:-92,fill:"#64747b","font-size":8,"text-anchor":"middle"},"38-PIN");
      // Kleine abstrahierte Platinenmerkmale.
      for (let i=0;i<5;i++){
        add("rect",{x:-30+i*12,y:-43,width:7,height:5,rx:1,fill:"#b3a68c"});
        add("rect",{x:-30+i*12,y:-32,width:7,height:4,rx:1,fill:"#708482"});
      }
      add("rect",{x:-19,y:5,width:38,height:31,rx:3,fill:"#0e1b21",stroke:"#3a4b51"});
      for (let i=0;i<6;i++) for(const y of [2,35]) add("rect",{x:-15+i*6,y,width:3,height:6,fill:"#a3b2b2"});
      add("text",{x:0,y:24,fill:"#74868c","font-size":8,"text-anchor":"middle"},"USB");
      for (let i=0;i<5;i++) {
        add("rect",{x:-32,y:55+i*12,width:8,height:5,rx:1,fill:"#a8b5a9"});
        add("rect",{x:24,y:55+i*12,width:8,height:5,rx:1,fill:"#a8b5a9"});
      }
      add("rect",{x:-20,y:75,width:40,height:23,rx:2,fill:"#162428",stroke:"#526364"});
      for(const x of [-47,47]){
        add("rect",{x:x-10,y:180,width:20,height:22,rx:3,fill:"#a0aaad",stroke:"#758285"});
        add("circle",{cx:x,cy:191,r:6,fill:"#18252b"});
      }
      if(!thumbnail){
        add("text",{x:-47,y:174,"text-anchor":"middle","font-size":8,fill:"#d1d9d4"},"EN");
        add("text",{x:47,y:174,"text-anchor":"middle","font-size":8,fill:"#d1d9d4"},"BOOT");
      }
      // Micro-USB in der Mitte der Unterkante.
      add("rect",{x:-24,y:204,width:48,height:35,rx:3,fill:"#bac6ca",stroke:"#65787f","stroke-width":1.3});
      add("path",{d:"M-19 227H19L15 236H-15Z",fill:"#71848b",stroke:"#53656b"});
      add("path",{d:"M-13 229H13L11 234H-11Z",fill:"#17252b"});

      for (const pin of pins) {
        const pg = s("g",{"class":"esp-contact","data-pin-id":pin.id,"data-pin-label":pin.label,"data-pin-category":pin.info.category,"aria-label":pin.label+" · "+pin.info.status});
        pg.append(s("rect",{x:pin.x-5.5,y:pin.y-6.1,width:11,height:12.2,rx:1.3,fill:"#101e22",stroke:"#526364","stroke-width":0.8}));
        pg.append(s("circle",{class:"esp-pin-pad",cx:pin.x,cy:pin.y,r:4.2,fill:"#d6bf84",stroke:"#947f50","stroke-width":0.75}));
        pg.append(s("circle",{cx:pin.x,cy:pin.y,r:1.9,fill:"#26363a"}));
        if(!thumbnail) pg.append(s("text",{x:pin.side==="left"?-88:88,y:pin.y+3.3,"text-anchor":pin.side==="left"?"start":"end","font-size":10,fill:espPinCategories[pin.info.category].boardColor,"font-weight":650},pin.label));
        if(!thumbnail) pg.append(s("rect",{x:pin.x-9,y:pin.y-9,width:18,height:18,fill:"transparent"}));
        g.append(pg);
      }
      return g;
    }
  };

  /*
   * Breadboard-Definition: 10 Kontakte pro Reihe plus vier Stromschienen.
   * Eine Kontaktgruppe ist nur innerhalb einer Bauteilinstanz leitend.
   * Die +/− Zeichen markieren die Schienen, verbinden sie NICHT miteinander.
   */
  function createBreadboard(rows) {
    const pitch = 20;
    const width = 366;
    const height = rows*pitch+56;
    const letters = "abcdefghij".split("");
    const railDefs = [
      {id:"LP",name:"Links +",side:"left",sign:"+",x:-160,color:"#d45653"},
      {id:"LM",name:"Links −",side:"left",sign:"−",x:-140,color:"#487fb7"},
      {id:"RP",name:"Rechts +",side:"right",sign:"+",x:140,color:"#d45653"},
      {id:"RM",name:"Rechts −",side:"right",sign:"−",x:160,color:"#487fb7"}
    ];
    const pinY=i=>(i-Math.floor(rows/2))*pitch;
    const colX=i=>i<5?-100+i*pitch:20+(i-5)*pitch;
    const pins=[];
    const internalNets=[];
    for(let i=0;i<rows;i++){
      const n=i+1;
      for(const side of ["a-e","f-j"]){
        const id="row-"+n+"-"+side, label="Reihe "+n+" · "+side;
        const cols=side==="a-e"?letters.slice(0,5):letters.slice(5);
        const pinIds=cols.map(l=>l+n);
        internalNets.push({id,label,pinIds});
        for(const letter of cols){
          pins.push({id:letter+n,label:letter+n,x:colX(letters.indexOf(letter)),y:pinY(i),group:id,kind:"terminal",row:n,column:letter});
        }
      }
    }
    for(const rail of railDefs){
      const id="rail-"+rail.id, label="Stromschiene "+rail.name;
      const pinIds=Array.from({length:rows},(_,i)=>rail.id+(i+1));
      internalNets.push({id,label,pinIds});
      for(let i=0;i<rows;i++)pins.push({id:pinIds[i],label:rail.name+" "+(i+1),x:rail.x,y:pinY(i),group:id,kind:"rail",row:i+1,rail:rail.id});
    }

    return {
      type:"breadboard-"+rows, name:"Breadboard "+rows, instancePrefix:"BB"+rows, category:"breadboard",
      description:rows+" Reihen · "+pins.length+" Kontakte", rows, width, height, pins, internalNets,
      render({thumbnail=false}={}){
        const g=s("g",{"font-family":"ui-monospace, SFMono-Regular, Consolas, monospace"});
        const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
        const top=-height/2, bottom=height/2, yFirst=pinY(0), yLast=pinY(rows-1);
        // Helle, eigenständig gezeichnete Kunststoff-Steckplatine.
        add("rect",{x:-width/2+1,y:top+2,width:width-2,height:height-3,rx:9,fill:"#c2c9ca",stroke:"#909da3","stroke-width":1.5});
        add("rect",{x:-width/2+3,y:top+2,width:width-6,height:height-8,rx:7,fill:"#f8f8f3",stroke:"#e3e3da"});
        for(const x of [-170,130])add("rect",{x,y:top+9,width:40,height:height-22,rx:3,fill:"#eef0ed",stroke:"#dce1dd"});
        add("rect",{x:-124,y:top+9,width:248,height:height-22,rx:4,fill:"#fbfbf7",stroke:"#e2e4df"});
        // Unterbrechung der terminalen Kontaktgruppen in der Mitte.
        add("rect",{x:-9,y:top+10,width:18,height:height-24,rx:2,fill:"#cbd1d0",stroke:"#b8c2c4"});
        add("rect",{x:-5,y:top+12,width:10,height:height-28,rx:1,fill:"#dfe3df"});
        for(const rail of railDefs){
          // Markierungen parallel zur Stromschiene, nicht über den Löchern.
          const lineX=rail.x+(rail.x<0?-8:8);
          add("line",{x1:lineX,y1:yFirst-10,x2:lineX,y2:yLast+10,stroke:rail.color,"stroke-width":1.8,"stroke-linecap":"round"});
          if(!thumbnail){
            for(const y of [yFirst-17,yLast+20])add("text",{x:rail.x,y,fill:rail.color,"font-size":13,"font-weight":700,"text-anchor":"middle"},rail.sign);
          }
        }
        if(!thumbnail){
          for(let i=0;i<10;i++){
            for(const y of [yFirst-17,yLast+20])add("text",{x:colX(i),y,fill:"#697579","font-size":10,"font-weight":600,"text-anchor":"middle"},letters[i]);
          }
          for(let i=0;i<rows;i++){
            for(const x of [-119,119])add("text",{x,y:pinY(i)+3.5,fill:"#68777d","font-size":9,"text-anchor":"middle"},String(i+1));
          }
        }
        const groups=new Map(internalNets.map(net=>[net.id,net]));
        for(const pin of pins){
          const pg=s("g",{"class":"breadboard-contact","data-pin-id":pin.id,"data-pin-label":pin.label,"data-contact-group":pin.group,"data-contact-name":groups.get(pin.group).label});
          if(!thumbnail)pg.append(s("title",{},pin.label+" · "+groups.get(pin.group).label));
          pg.append(s("rect",{class:"contact-well",x:pin.x-5,y:pin.y-5,width:10,height:10,rx:1.55,fill:"#dadfdc",stroke:"#b9c3c0","stroke-width":0.65}));
          pg.append(s("rect",{class:"contact-hole",x:pin.x-3,y:pin.y-3,width:6,height:6,rx:0.6,fill:"#68777b",stroke:"#526065","stroke-width":0.55}));
          // Unsichtbare größere Trefferfläche für komfortable Auswahl.
          if(!thumbnail)pg.append(s("rect",{x:pin.x-8,y:pin.y-8,width:16,height:16,fill:"transparent"}));
          g.append(pg);
        }
        return g;
      }
    };
  }
  // Kleine Bauteile: Kontaktpunkte liegen exakt im gleichen 20er Raster wie
  // die Steckplatine. Die Polung ist beschriftet statt nur über die Optik codiert.
  const ledColors=Object.freeze([
    {id:"red",name:"Rot",body:"#db3b39",shade:"#8f2628",light:"#ffa0a1"},
    {id:"yellow",name:"Gelb",body:"#efd041",shade:"#aa841a",light:"#fff3ad"},
    {id:"green",name:"Grün",body:"#42a947",shade:"#247538",light:"#b2ecad"},
    {id:"blue",name:"Blau",body:"#337bdc",shade:"#20529a",light:"#a2c9ff"},
    {id:"white",name:"Weiß",body:"#faf9f2",shade:"#9aa9b1",light:"#ffffff"}
  ]);
  const ledDefault=Object.freeze({color:"red"});
  function readLedProperties(props){
    if(props===undefined)return {...ledDefault};
    if(!props||typeof props!=="object"||Array.isArray(props)||!ledColors.some(c=>c.id===props.color))throw new Error("Unbekannte LED-Farbe.");
    return {color:props.color};
  }
  function smallPin(pin,thumbnail){
    const pg=s("g",{class:"small-contact","data-pin-id":pin.id,"data-pin-label":pin.label,"aria-label":pin.label});
    pg.append(s("circle",{class:"small-pin-pad",cx:pin.x,cy:pin.y,r:4.7,fill:"#d5dce0",stroke:"#596c76","stroke-width":1.1}));
    pg.append(s("circle",{cx:pin.x,cy:pin.y,r:2.1,fill:"#586970"}));
    if(!thumbnail)pg.append(s("rect",{x:pin.x-8,y:pin.y-8,width:16,height:16,fill:"transparent"}));
    return pg;
  }
  const led={
    type:"led",name:"LED",instancePrefix:"LED",category:"led",mountable:true,width:86,height:72,
    description:"5 Farben · Anode / Kathode",colors:ledColors,defaultProperties:ledDefault,readProperties:readLedProperties,
    pins:[{id:"A",label:"A (+)",name:"Anode (+)",x:0,y:-20},{id:"K",label:"K (−)",name:"Kathode (−)",x:0,y:0}],
    render({thumbnail=false,properties=ledDefault}={}){
      const c=ledColors.find(c=>c.id===properties?.color)||ledColors[0];
      const g=s("g",{"font-family":"ui-monospace, SFMono-Regular, Consolas, monospace","data-led-color":c.id});
      const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
      // Perspektivisch vereinfachte 5-mm-LED mit sichtbaren seitlichen Beinchen.
      for(const pin of this.pins){
        add("path",{d:"M-19 "+pin.y+" H0",stroke:"#65717a","stroke-width":4.3,"stroke-linecap":"round",fill:"none"});
        add("path",{d:"M-19 "+pin.y+" H0",stroke:"#cdd6d9","stroke-width":2.4,"stroke-linecap":"round",fill:"none"});
      }
      add("path",{d:"M-13 -33 Q-43 -34 -43 -10 Q-43 14 -13 13 L-10 10 V-30 Z",fill:c.shade,stroke:"#41515c","stroke-width":1});
      add("path",{d:"M-15 -29 Q-39 -29 -39 -10 Q-39 9 -15 9 Z",fill:c.body,stroke:c.shade,"stroke-width":0.8});
      add("path",{d:"M-34 -21 Q-29 -27 -22 -23",stroke:c.light,"stroke-width":3,"stroke-linecap":"round",fill:"none",opacity:.9});
      add("rect",{x:-15,y:-32,width:7,height:44,rx:2,fill:c.body,stroke:c.shade,"stroke-width":1});
      // Pol-Markierung am Kathodenbein.
      if(!thumbnail){
        for(const pin of this.pins)add("text",{x:9,y:pin.y+2.7,"font-size":9,"font-weight":700,stroke:"#ffffff","stroke-width":2,"paint-order":"stroke fill","stroke-linejoin":"round",fill:"#334551","pointer-events":"none"},pin.id==="A"?"+":"−");
      }
      for(const pin of this.pins)g.append(smallPin(pin,thumbnail));
      return g;
    }
  };
  // Veränderliche Anschlussenden: Längen in ganzen Breadboard-Rasterabständen.
  const LEAD_STEP=20,MAX_LEAD_STEPS=30;
  function extendable(pins,directions){
    const defaults=Object.freeze(Object.fromEntries(pins.map(pin=>[pin.id,0])));
    function readProperties(props){
      if(props===undefined)return {extensions:{...defaults}};
      if(!props||typeof props!=="object"||Array.isArray(props))throw new Error("Ungültige Anschlusslängen.");
      const ext=props.extensions;
      if(ext===undefined)return {extensions:{...defaults}};
      if(!ext||typeof ext!=="object"||Array.isArray(ext)||Object.keys(ext).some(id=>!Object.hasOwn(defaults,id)))throw new Error("Ungültige Anschlusslängen.");
      const values={...defaults};
      for(const pin of pins){
        if(!Object.hasOwn(ext,pin.id))continue;
        const n=ext[pin.id];
        if(!Number.isInteger(n)||n<0||n>MAX_LEAD_STEPS)throw new Error("Ungültige Verlängerung bei Anschluss "+pin.label+".");
        values[pin.id]=n;
      }
      return {extensions:values};
    }
    function pinsFor(props){
      const ext=readProperties(props).extensions;
      return pins.map(pin=>({...pin,x:pin.x+directions[pin.id].x*ext[pin.id]*LEAD_STEP,y:pin.y+directions[pin.id].y*ext[pin.id]*LEAD_STEP}));
    }
    function withExtension(props,id,steps){
      if(!Object.hasOwn(defaults,id)||!Number.isFinite(steps))throw new Error("Ungültige Anschlussverlängerung.");
      const result=readProperties(props);
      result.extensions[id]=Math.max(0,Math.min(MAX_LEAD_STEPS,Math.round(steps)));
      return result;
    }
    return {leadDirections:directions,leadStep:LEAD_STEP,maxLeadSteps:MAX_LEAD_STEPS,defaultProperties:{extensions:defaults},readProperties,pinsFor,withExtension};
  }
  function createResistor(type,value,display,short,bands){
    const pins=[{id:"1",label:"1",name:"Anschluss 1",x:0,y:-40},{id:"2",label:"2",name:"Anschluss 2",x:0,y:40}];
    return {
      type,name:"Widerstand "+display,instancePrefix:"R",category:"resistor",mountable:true,width:96,height:100,
      description:display+" · 4 Farbringe",resistanceOhms:value,resistanceDisplay:display,bandColors:bands,
      pins,...extendable(pins,{"1":{x:0,y:-1},"2":{x:0,y:1}}),
      render({thumbnail=false,properties}={}){
        const g=s("g",{"font-family":"ui-monospace, SFMono-Regular, Consolas, monospace","data-resistance-ohms":String(value)});
        const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
        const ends=this.pinsFor(properties),leadPath="M0 "+ends[0].y+" V"+ends[1].y;
        add("path",{d:leadPath,stroke:"#677780","stroke-width":4.2,"stroke-linecap":"round",fill:"none","data-resistor-lead":"true"});
        add("path",{d:leadPath,stroke:"#cbd4d8","stroke-width":2.3,"stroke-linecap":"round",fill:"none"});
        add("rect",{x:-12,y:-27,width:24,height:54,rx:9,fill:"#d2b185",stroke:"#8e7155","stroke-width":1.1});
        add("rect",{x:-9,y:-23,width:18,height:46,rx:6,fill:"#e5c9a1"});
        // Vier Farbringe, goldener Toleranzring (5 % als Darstellungskonvention).
        [-16,-6,4,16].forEach((y,i)=>add("rect",{x:-11.5,y,width:23,height:5.5,rx:.5,fill:bands[i],stroke:"#806c5922","stroke-width":.5,"data-resistor-band":i+1}));
        if(!thumbnail)add("text",{x:16,y:4,"font-size":9,"font-weight":600,fill:"#4a4136",stroke:"#fff","stroke-width":2,"paint-order":"stroke fill","stroke-linejoin":"round","pointer-events":"none"},short);
        for(const pin of ends)g.append(smallPin(pin,thumbnail));
        return g;
      }
    };
  }
  const resistor220=createResistor("resistor-220",220,"220 Ω","220Ω",["#c8423c","#c8423c","#815230","#bd9b42"]);
  const resistor4700=createResistor("resistor-4k7",4700,"4,7 kΩ","4,7kΩ",["#e9cd38","#784ea7","#c8423c","#bd9b42"]);

  // 4-poliger Schließer: in Grundorientierung e/f-Spalten über dem Mittelsteg,
  // Kontaktabstand 2 Reihen. Jede Seite ist intern paarweise verbunden.
  const button={
    type:"push-button",name:"Taster",instancePrefix:"SW",category:"switch",mountable:true,width:70,height:70,
    description:"4 Pins · Schließer",
    note:"Je zwei Anschlüsse einer Seite sind intern verbunden. Tastendruck wird nicht simuliert.",
    pins:[
      {id:"L1",label:"L1",name:"Links 1",x:-20,y:-20,group:"left"},
      {id:"L2",label:"L2",name:"Links 2",x:-20,y:20,group:"left"},
      {id:"R1",label:"R1",name:"Rechts 1",x:20,y:-20,group:"right"},
      {id:"R2",label:"R2",name:"Rechts 2",x:20,y:20,group:"right"}
    ],
    internalNets:[{id:"left",label:"Links",pinIds:["L1","L2"]},{id:"right",label:"Rechts",pinIds:["R1","R2"]}],
    render({thumbnail=false}={}){
      const g=s("g",{"data-part-graphic":"push-button"});
      const add=(tag,attrs)=>{const node=s(tag,attrs);g.append(node);return node;};
      for(const pin of this.pins){
        add("rect",{x:pin.x-5,y:pin.y-5,width:10,height:10,rx:1.6,fill:"#aeb9bd",stroke:"#667984"});
      }
      add("rect",{x:-24,y:-24,width:48,height:48,rx:4,fill:"#242d34",stroke:"#111c22","stroke-width":1.3});
      add("rect",{x:-21,y:-21,width:42,height:42,rx:3.5,fill:"#aeb9bd",stroke:"#727e85","stroke-width":1});
      add("rect",{x:-16.5,y:-16.5,width:33,height:33,rx:4,fill:"#323c43",stroke:"#5f6e75"});
      add("circle",{cx:0,cy:1.5,r:13.6,fill:"#141b21",stroke:"#0b1216","stroke-width":1});
      add("circle",{cx:0,cy:0,r:11.2,fill:"#343c43",stroke:"#4d5a62","stroke-width":1});
      add("path",{d:"M-7 -4 Q-4 -9 3 -8",fill:"none",stroke:"#56636b","stroke-width":1.3,"stroke-linecap":"round"});
      for(const pin of this.pins)g.append(smallPin(pin,thumbnail));
      return g;
    }
  };

  function metalLead(g,x,y1,y2){
    g.append(s("path",{d:"M"+x+" "+y1+" V"+y2,stroke:"#687982","stroke-width":4.7,"stroke-linecap":"round",fill:"none"}));
    g.append(s("path",{d:"M"+x+" "+y1+" V"+y2,stroke:"#c5cfd4","stroke-width":2.7,"stroke-linecap":"round",fill:"none"}));
  }
  function sensorPin(id,label,name,x,y,short=label){
    return {id,label,name,x,y,short};
  }
  function sensorPinLabels(g,pins,thumbnail,offsetY=-11,color="#344b62"){
    if(!thumbnail)for(const pin of pins)g.append(s("text",{x:pin.x,y:pin.y+offsetY,"font-family":"ui-monospace, SFMono-Regular, Consolas, monospace","font-size":7.8,"font-weight":700,"text-anchor":"middle",fill:color,stroke:"#f8fafc","stroke-width":1.7,"paint-order":"stroke fill","stroke-linejoin":"round","pointer-events":"none"},pin.short));
    for(const pin of pins)g.append(smallPin(pin,thumbnail));
  }
  // Gehäuse der DHT11-Sensoren: Front mit Lüftungsgitter, separat drehbar.
  function dhtHousing(x,y,angle){
    const g=s("g",{transform:"translate("+x+" "+y+") rotate("+angle+")","data-sensor-rotation":angle,"font-family":"system-ui, sans-serif"});
    const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
    add("rect",{x:-49,y:-52,width:98,height:104,rx:5,fill:"#2188bf",stroke:"#14577a","stroke-width":1.7});
    add("rect",{x:-46,y:-49,width:92,height:98,rx:4,fill:"#45a8d7",stroke:"#72bfe3","stroke-width":.8});
    add("rect",{x:-41,y:-43,width:82,height:78,rx:3,fill:"#268ac3",stroke:"#1f72a1","stroke-width":.7});
    for(let row=0;row<5;row++)for(let col=0;col<6;col++){
      const xx=-37+col*13,yy=-39+row*14;
      add("rect",{x:xx,y:yy,width:9,height:10,rx:.6,fill:"#154e6b",stroke:"#67b9de","stroke-width":.7});
      add("rect",{x:xx+1.5,y:yy+1.6,width:6,height:6.7,rx:.5,fill:"#10384d"});
    }
    add("text",{x:0,y:45,"font-size":9,"font-weight":700,"text-anchor":"middle",fill:"#e6f4fb"},"DHT11");
    return g;
  }
  const dhtBare={
    type:"dht11-4pin",name:"DHT11 · 4 Pins",instancePrefix:"DHT11",category:"sensor",mountable:true,width:130,height:160,
    description:"DHT11 ohne Trägerplatine · 4 Pins",
    note:"Frontansicht mit Anschlussbeinen unten. UNUSED ist nicht verwendet.",
    pins:[
      sensorPin("VCC","VCC","VCC",-40,60),
      sensorPin("DATA","DATA","DATA",-20,60),
      sensorPin("UNUSED","UNUSED","UNUSED (nicht verwendet)",0,60,"NC"),
      sensorPin("GND","GND","GND",20,60)
    ],
    render({thumbnail=false}={}){
      const g=s("g",{"data-part-graphic":"dht11-4pin"});
      for(const pin of this.pins)metalLead(g,pin.x,26,pin.y);
      g.append(dhtHousing(-10,-24,0));
      sensorPinLabels(g,this.pins,thumbnail);
      return g;
    }
  };
  const dhtModule={
    type:"dht11-3pin",name:"DHT11 · Modul",instancePrefix:"DHT11",category:"sensor",mountable:true,width:124,height:186,
    description:"DHT11 auf Trägerplatine · 3 Pins",
    note:"Sensorgehäuse um 180° gedreht; Anschlussleiste unten: GND, DATA, VCC.",
    pins:[
      sensorPin("GND","GND","GND",-20,80),
      sensorPin("DATA","DATA","DATA",0,80),
      sensorPin("VCC","VCC","VCC",20,80)
    ],
    render({thumbnail=false}={}){
      const g=s("g",{"data-part-graphic":"dht11-3pin","font-family":"system-ui, sans-serif"});
      const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
      add("rect",{x:-56,y:-89,width:112,height:164,rx:4,fill:"#1d6c56",stroke:"#174d42","stroke-width":1.6});
      add("rect",{x:-52,y:-86,width:104,height:156,rx:3,fill:"#2d876c",stroke:"#50ab91","stroke-width":.9});
      for(const x of [-43,43]){add("circle",{cx:x,cy:-76,r:5,fill:"#c3ab73",stroke:"#42645a"});add("circle",{cx:x,cy:-76,r:2.7,fill:"#23443f"});}
      // Beim Modul zeigen die Sensorbeinchen nach oben; Gehäuse entsprechend rotiert.
      for(const x of [-30,-10,10,30])metalLead(g,x,-72,-58);
      g.append(dhtHousing(0,-16,180));
      add("rect",{x:-40,y:39,width:18,height:7,rx:1,fill:"#d3b88f",stroke:"#8a765a"});
      add("rect",{x:23,y:38,width:12,height:10,rx:1.5,fill:"#172e37",stroke:"#4c6972"});
      for(const pin of this.pins)metalLead(g,pin.x,61,pin.y);
      add("rect",{x:-31,y:55,width:62,height:13,rx:2,fill:"#26363d",stroke:"#12262c"});
      for(const pin of this.pins)add("rect",{x:pin.x-3,y:57,width:6,height:8,rx:1,fill:"#c9b17a",stroke:"#74643c"});
      sensorPinLabels(g,this.pins,thumbnail,-25);
      return g;
    }
  };
  const ds18b20={
    type:"ds18b20-to92",name:"DS18B20 · TO-92",instancePrefix:"DS18B20",category:"sensor",mountable:true,width:86,height:112,
    description:"1-Wire-Temperatursensor · TO-92",
    note:"Flache Gehäuseseite nach vorne, Anschlüsse unten: GND, DQ, VDD.",
    pins:[
      sensorPin("GND","GND","GND (Pin 1)",-20,40),
      sensorPin("DQ","DQ","DQ / DATA (Pin 2)",0,40),
      sensorPin("VDD","VDD","VDD (Pin 3)",20,40)
    ],
    render({thumbnail=false}={}){
      const g=s("g",{"data-part-graphic":"ds18b20-to92","font-family":"ui-monospace, SFMono-Regular, Consolas, monospace"});
      const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
      for(const pin of this.pins)metalLead(g,pin.x,8,pin.y);
      add("path",{d:"M-30 13 V-25 Q-30 -48 0 -49 Q30 -48 30 -25 V13 Z",fill:"#18232a",stroke:"#172025","stroke-width":1.4});
      add("path",{d:"M-24 10 V-32 Q0 -42 24 -32 V10 Z",fill:"#35424b",stroke:"#56636a","stroke-width":.8});
      add("path",{d:"M-20 -33 Q0 -40 20 -33",stroke:"#74828a","stroke-width":1.2,fill:"none"});
      add("text",{x:0,y:-15,"font-size":9,"font-weight":700,"text-anchor":"middle",fill:"#d7e2e5"},"DS18");
      add("text",{x:0,y:-3,"font-size":9,"font-weight":700,"text-anchor":"middle",fill:"#d7e2e5"},"B20");
      sensorPinLabels(g,this.pins,thumbnail,-12);
      return g;
    }
  };
  const probePins=[
    sensorPin("GND","GND","GND · schwarz",-20,120),
    sensorPin("VCC","VCC","VCC · rot",0,120),
    sensorPin("DQ","DQ","DQ · gelb",20,120)
  ];
  // Flexible Adern: relative Knickpunkte und freie, rastergebundene Anschlussenden.
  // Alte v0.8-Verlängerungen werden verlustfrei in die neue Geometrie übernommen.
  function flexibleProbe(pins){
    const legacy=extendable(pins,Object.fromEntries(pins.map(pin=>[pin.id,{x:0,y:1}])));
    const defaultRoute=pin=>({end:{x:pin.x,y:pin.y},bends:[]});
    const lookup=id=>{const pin=pins.find(p=>p.id===id);if(!pin)throw new Error("Unbekannte Ader.");return pin;};
    function validPoint(pt,step){
      if(!pt||typeof pt!=="object"||Array.isArray(pt)||![pt.x,pt.y].every(n=>Number.isInteger(n)&&Math.abs(n)<=2000000&&n%step===0))throw new Error("Ungültige Aderposition.");
      return {x:pt.x,y:pt.y};
    }
    function readProperties(props){
      if(props!==undefined&&(!props||typeof props!=="object"||Array.isArray(props)))throw new Error("Ungültige Aderführung.");
      const routes=props?.routes;
      if(routes===undefined){
        const {extensions}=legacy.readProperties(props);
        return {routes:Object.fromEntries(pins.map(pin=>{const route=defaultRoute(pin);route.end.y+=extensions[pin.id]*20;
          // Bei alten Verlängerungsdaten die damalige Aderform beibehalten.
          if(props?.extensions!==undefined)route.bends.push({x:pin.x,y:80});
          return [pin.id,route];}))};
      }
      if(!routes||typeof routes!=="object"||Array.isArray(routes)||Object.keys(routes).some(id=>!pins.some(p=>p.id===id)))throw new Error("Ungültige Aderführung.");
      return {routes:Object.fromEntries(pins.map(pin=>{
        const route=routes[pin.id];
        if(route===undefined)return [pin.id,defaultRoute(pin)];
        if(!route||!Array.isArray(route.bends)||route.bends.length>100)throw new Error("Ungültige Aderknicke.");
        return [pin.id,{end:validPoint(route.end,20),bends:route.bends.map(b=>validPoint(b,10))}];
      }))};
    }
    function routePoints(props,id){
      const pin=lookup(id),route=readProperties(props).routes[id];
      return [{x:pin.x/5,y:42},...route.bends,route.end];
    }
    function pinsFor(props){
      const routes=readProperties(props).routes;
      return pins.map(pin=>({...pin,...routes[pin.id].end}));
    }
    function snapped(pt,step){
      return validPoint({x:Math.max(-10000,Math.min(10000,Math.round(pt.x/step)*step)),y:Math.max(-10000,Math.min(10000,Math.round(pt.y/step)*step))},step);
    }
    function withRouteEnd(props,id,point){lookup(id);const p=readProperties(props);p.routes[id].end=snapped(point,20);return p;}
    function withRouteBend(props,id,index,point){lookup(id);const p=readProperties(props),b=p.routes[id].bends;if(Number.isInteger(index)&&index>=0&&index<b.length)b[index]=snapped(point,10);return p;}
    function withInsertedBend(props,id,index,point){lookup(id);const p=readProperties(props),b=p.routes[id].bends;if(Number.isInteger(index)&&index>=0&&index<=b.length&&b.length<100)b.splice(index,0,snapped(point,10));return p;}
    function withoutBend(props,id,index){lookup(id);const p=readProperties(props),b=p.routes[id].bends;if(Number.isInteger(index)&&index>=0&&index<b.length)b.splice(index,1);return p;}
    function rebaseProperties(props){
      // Bei Bewegung weit entfernt liegender Fühlerkörper dürfen die relativen
      // Koordinaten größer als der interaktive Griffbereich sein.
      const round=(pt,step)=>({x:Math.round(pt.x/step)*step,y:Math.round(pt.y/step)*step});
      return readProperties({routes:Object.fromEntries(pins.map(pin=>{
        const route=props.routes[pin.id];return [pin.id,{end:round(route.end,20),bends:route.bends.map(b=>round(b,10))}];
      }))});
    }
    function resetRoute(props,id){const p=readProperties(props);p.routes[id]=defaultRoute(lookup(id));return p;}
    return {flexibleLeads:true,readProperties,pinsFor,routePoints,withRouteEnd,withRouteBend,withInsertedBend,withoutBend,resetRoute,rebaseProperties};
  }
  const dsProbe={
    type:"ds18b20-probe",name:"DS18B20 · Edelstahlfühler",instancePrefix:"DS18B20P",category:"sensor",mountable:true,width:106,height:280,defaultRotation:270,
    description:"Temperaturfühler · 3 farbige Adern",
    note:"Schwarze Ader = GND; rote Ader = VCC; gelbe Ader = DQ. Kabellänge symbolisch verkürzt.",
    pins:probePins,...flexibleProbe(probePins),
    render({thumbnail=false,properties,rotation=0}={}){
      const g=s("g",{"data-part-graphic":"ds18b20-probe","font-family":"ui-monospace, SFMono-Regular, Consolas, monospace"});
      const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
      // Schwarzer Mantel und Knickschutz; die Kabellänge ist didaktisch verkürzt.
      add("path",{d:"M0 -47 C0 -22 -12 -9 -12 7 S0 21 0 42",stroke:"#20282f","stroke-width":12,"stroke-linecap":"round",fill:"none"});
      add("path",{d:"M-3 -45 C-3 -21 -15 -9 -15 7 S-3 21 -3 41",stroke:"#44515a","stroke-width":2.4,"stroke-linecap":"round",fill:"none"});
      // Zylindrische Edelstahl-Schutzhülse, ohne behauptete Maßhaltigkeit.
      add("rect",{x:-17,y:-127,width:34,height:85,rx:9,fill:"#8c9da6",stroke:"#526774","stroke-width":1.4});
      add("rect",{x:-13,y:-125,width:26,height:80,rx:7,fill:"#c2cdd2",stroke:"#a1aeb5","stroke-width":.6});
      add("rect",{x:-10,y:-120,width:5,height:70,rx:2,fill:"#e8eef0"});
      add("rect",{x:5,y:-120,width:5,height:70,rx:2,fill:"#9daeb7"});
      add("path",{d:"M-15 -118 H15 M-15 -48 H15",stroke:"#6f8089","stroke-width":.9,fill:"none"});
      if(!thumbnail)add("text",{x:0,y:-85,transform:"rotate("+([180,270].includes(rotation)?90:-90)+" 0 -85)","text-anchor":"middle","font-size":8,"font-weight":700,fill:"#405562"},"DS18B20");
      add("rect",{x:-9,y:-45,width:18,height:13,rx:3,fill:"#26343b",stroke:"#151f25"});
      add("rect",{x:-7,y:-33,width:14,height:5,rx:1,fill:"#394953"});
      const branches=[
        {x:-20,id:"GND",color:"#22282e"},
        {x:0,id:"VCC",color:"#dd3d42"},
        {x:20,id:"DQ",color:"#f0d13f"}
      ];
      const ends=this.pinsFor(properties);
      for(const branch of branches){
        const points=this.routePoints(properties,branch.id),end=points.at(-1),d=points.map((pt,i)=>(i?"L":"M")+pt.x+" "+pt.y).join(" ");
        add("path",{d,stroke:"#3b4851","stroke-width":5.5,"stroke-linecap":"round","stroke-linejoin":"round",fill:"none"});
        add("path",{d,stroke:branch.color,"stroke-width":3.6,"stroke-linecap":"round","stroke-linejoin":"round",fill:"none","data-probe-pin":branch.id});
        // Blankes Ende folgt der letzten nicht entarteten Strecke, auch nach Drehung.
        const prev=points.slice(0,-1).reverse().find(p=>p.x!==end.x||p.y!==end.y);
        if(prev){
          const dx=end.x-prev.x,dy=end.y-prev.y,len=Math.hypot(dx,dy),ratio=Math.min(15,len)/len;
          const tip="M"+(end.x-dx*ratio)+" "+(end.y-dy*ratio)+" L"+end.x+" "+end.y;
          add("path",{d:tip,stroke:"#687982","stroke-width":4.7,"stroke-linecap":"round",fill:"none"});
          add("path",{d:tip,stroke:"#c5cfd4","stroke-width":2.7,"stroke-linecap":"round",fill:"none"});
        }
      }
      add("rect",{x:-6,y:36,width:12,height:10,rx:2,fill:"#20282e",stroke:"#4b5862","stroke-width":.7});
      // Horizontale, gut lesbare Aderbeschriftungen auch bei 270°.
      if(!thumbnail)for(const pin of ends){
        const side=rotation===270?-1:rotation===90?1:0;
        add("text",{x:side*10,y:side?3:-9,transform:"translate("+pin.x+" "+pin.y+") rotate("+(-rotation)+")","font-size":7.8,"font-weight":700,"text-anchor":side<0?"end":side>0?"start":"middle",fill:"#344b62",stroke:"#f8fafc","stroke-width":1.7,"paint-order":"stroke fill","stroke-linejoin":"round","pointer-events":"none"},pin.short);
      }
      for(const pin of ends)g.append(smallPin(pin,thumbnail));
      return g;
    }
  };
  // Originale, didaktische Modulansichten. Nur die vier I²C-Stiftkontakte
  // sind Anschlussziele; die 16 Lötstellen des LCD sind reine Grafik.
  function displayHeader(g,pins,thumbnail){
    const x=pins[0].x,y=pins[0].y;
    g.append(s("rect",{x:x-10,y:y-10,width:20,height:80,rx:2,fill:"#1e2d32",stroke:"#122126"}));
    for(const pin of pins){
      g.append(s("rect",{x:pin.x-5,y:pin.y-5,width:10,height:10,rx:1,fill:"#c4b38a",stroke:"#776948"}));
      if(!thumbnail)g.append(s("text",{x:pin.x+16,y:pin.y+3.1,"font-family":"ui-monospace, SFMono-Regular, Consolas, monospace","font-size":9,"font-weight":700,fill:"#edf5f1","pointer-events":"none"},pin.label));
      g.append(smallPin(pin,thumbnail));
    }
  }
  function mountingHole(add,x,y){
    add("circle",{cx:x,cy:y,r:8,fill:"#c6ac69",stroke:"#344d50","stroke-width":.7});
    add("circle",{cx:x,cy:y,r:5,fill:"#dce4e7",stroke:"#667b7c","stroke-width":.8});
  }
  const lcd1602={
    type:"lcd1602-i2c",name:"LCD1602 · I²C",instancePrefix:"LCD1602",category:"display",mountable:true,width:500,height:220,
    description:"Zeichen-LCD · 16 × 2 · I²C",
    note:"Frontansicht; links GND, VCC, SDA, SCL von oben nach unten. Die I²C-Platine sitzt hinten; 16 Lötstellen sind oben sichtbar.",
    pins:["GND","VCC","SDA","SCL"].map((id,i)=>sensorPin(id,id,id,-240,-40+i*20)),
    render({thumbnail=false}={}){
      const g=s("g",{"data-part-graphic":"lcd1602-i2c","font-family":"ui-monospace, SFMono-Regular, Consolas, monospace"});
      const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
      add("rect",{x:-248,y:-109,width:496,height:218,rx:5,fill:"#24704a",stroke:"#194b36","stroke-width":1.5});
      add("rect",{x:-244,y:-105,width:488,height:210,rx:4,fill:"#358859",stroke:"#54a379","stroke-width":.8});
      for(const x of [-231,231])for(const y of [-92,92])mountingHole(add,x,y);
      for(let i=0;i<16;i++){
        const x=-150+i*20;
        add("circle",{cx:x,cy:-88,r:6.4,fill:"#b4a16f",stroke:"#296147","stroke-width":.8,"data-lcd-solder":i+1});
        add("circle",{cx:x,cy:-88,r:3.7,fill:"#c6d1d1",stroke:"#899694","stroke-width":.7});
      }
      add("rect",{x:-183,y:-70,width:399,height:146,rx:6,fill:"#20292a",stroke:"#122022","stroke-width":1.7});
      add("rect",{x:-171,y:-58,width:375,height:122,rx:3,fill:"#3a4445",stroke:"#58605d"});
      add("rect",{x:-157,y:-44,width:347,height:94,rx:2,fill:"#1d4893",stroke:"#142d5c","stroke-width":2});
      add("rect",{x:-151,y:-38,width:335,height:82,rx:1,fill:"#2357ad"});
      // Schwach sichtbare Zeichenfelder, keine simulierte Anzeige.
      for(let r=0;r<2;r++)for(let c=0;c<16;c++)add("rect",{x:-145+c*20.8,y:-32+r*39,width:17.2,height:33,rx:.5,fill:"#2d62b5"});
      if(!thumbnail)add("text",{x:16,y:92,"text-anchor":"middle","font-size":10,"font-weight":700,fill:"#e0f1df"},"LCD1602 · I²C");
      displayHeader(g,this.pins,thumbnail);
      return g;
    }
  };
  const oled128={
    type:"oled128x32-i2c",name:"OLED 128 × 32 · I²C",instancePrefix:"OLED",category:"display",mountable:true,width:280,height:112,
    description:"OLED · 128 × 32 Pixel · I²C",
    note:"Blaue Trägerplatine, links SDA, SCK, VCC, GND von oben nach unten. Rechts sichtbares oranges Flexband.",
    pins:["SDA","SCK","VCC","GND"].map((id,i)=>sensorPin(id,id,id,-120,-40+i*20)),
    render({thumbnail=false}={}){
      const g=s("g",{"data-part-graphic":"oled128x32-i2c","font-family":"ui-monospace, SFMono-Regular, Consolas, monospace"});
      const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
      add("rect",{x:-139,y:-55,width:278,height:110,rx:5,fill:"#175c99",stroke:"#144574","stroke-width":1.5});
      add("rect",{x:-135,y:-51,width:270,height:102,rx:4,fill:"#267dc1",stroke:"#4599cf","stroke-width":.8});
      for(const y of [-42,42]){add("circle",{cx:126,cy:y,r:6.5,fill:"#c5b07c",stroke:"#1f5979"});add("circle",{cx:126,cy:y,r:4,fill:"#dce4e7",stroke:"#748a96"});}
      add("rect",{x:88,y:-28,width:39,height:56,rx:2,fill:"#d86e23",stroke:"#9c471b","data-oled-flex":"true"});
      for(let i=0;i<7;i++)add("path",{d:"M91 "+(-21+i*7)+" H124",stroke:"#f5b04c","stroke-width":1.3,fill:"none"});
      add("rect",{x:120,y:-29,width:7,height:58,rx:1,fill:"#8c501d"});
      add("rect",{x:119,y:-30,width:6,height:60,rx:1,fill:"#2b3541"});
      add("rect",{x:-75,y:-39,width:182,height:78,rx:4,fill:"#202b38",stroke:"#111a24","stroke-width":1.3});
      add("rect",{x:-70,y:-33,width:171,height:66,rx:2,fill:"#121a24",stroke:"#45556c","stroke-width":.8});
      add("rect",{x:-65,y:-22,width:160,height:40,rx:1,fill:"#0b1118",stroke:"#25313f","data-oled-active":"128x32"});
      add("path",{d:"M-64 -20 H94",stroke:"#3a4958","stroke-width":.7,fill:"none"});
      if(!thumbnail)add("text",{x:12,y:49,"text-anchor":"middle","font-size":8,"font-weight":700,fill:"#e4f3fc"},"128 × 32");
      displayHeader(g,this.pins,thumbnail);
      return g;
    }
  };
  // Schematische 128x64-Variante: horizontale Stiftleiste oben, aktiver Bereich 2:1.
  const oled128x64={
    type:"oled128x64-i2c",name:"OLED 128 × 64 · I²C",instancePrefix:"OLED",category:"display",mountable:true,width:220,height:200,
    description:"OLED · 128 × 64 Pixel · I²C",
    note:"Frontansicht; oben GND, VCC, SCL, SDA von links nach rechts.",
    pins:["GND","VCC","SCL","SDA"].map((id,i)=>sensorPin(id,id,id,-40+i*20,-80)),
    render({thumbnail=false}={}){
      const g=s("g",{"data-part-graphic":"oled128x64-i2c","font-family":"ui-monospace, SFMono-Regular, Consolas, monospace"});
      const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
      add("rect",{x:-109,y:-99,width:218,height:198,rx:5,fill:"#175c99",stroke:"#144574","stroke-width":1.5});
      add("rect",{x:-105,y:-95,width:210,height:190,rx:4,fill:"#267dc1",stroke:"#4599cf","stroke-width":.8});
      for(const x of [-95,95])for(const y of [-85,85])mountingHole(add,x,y);
      add("rect",{x:-50,y:-90,width:80,height:20,rx:2,fill:"#1e2d32",stroke:"#122126"});
      for(const pin of this.pins){
        add("rect",{x:pin.x-5,y:pin.y-5,width:10,height:10,rx:1,fill:"#c4b38a",stroke:"#776948"});
        if(!thumbnail)add("text",{x:pin.x,y:-60,"font-size":8.5,"font-weight":700,"text-anchor":"middle",fill:"#edf5f1","pointer-events":"none"},pin.label);
        g.append(smallPin(pin,thumbnail));
      }
      add("rect",{x:-25,y:61,width:50,height:15,rx:2,fill:"#d86e23",stroke:"#9c471b","data-oled-flex":"true"});
      for(let i=0;i<8;i++)add("path",{d:"M"+(-21+i*6)+" 62 V74",stroke:"#f5b04c","stroke-width":1.3,fill:"none"});
      add("rect",{x:-91,y:-48,width:182,height:116,rx:4,fill:"#202b38",stroke:"#111a24","stroke-width":1.3});
      add("rect",{x:-85,y:-41,width:170,height:102,rx:2,fill:"#121a24",stroke:"#45556c","stroke-width":.8});
      add("rect",{x:-80,y:-30,width:160,height:80,rx:1,fill:"#0b1118",stroke:"#25313f","data-oled-active":"128x64"});
      add("path",{d:"M-79 -28 H79",stroke:"#3a4958","stroke-width":.7,fill:"none"});
      if(!thumbnail)add("text",{x:0,y:87,"text-anchor":"middle","font-size":9,"font-weight":700,fill:"#e4f3fc"},"128 × 64");
      return g;
    }
  };
  // Eigenständige Frontansicht eines Ultraschallmoduls mit vier Rasterkontakten.
  function ultrasonicModule(model,labels,note){
    const type=model.toLowerCase(),pins=labels.map((id,i)=>sensorPin(id,id,id,(i-Math.floor(labels.length/2))*20,80));
    return {
      type,name:model+" · Ultraschall",instancePrefix:model,category:"sensor",mountable:true,width:340,height:176,
      description:"Ultraschallsensor · "+labels.length+" Pins",note,pins,
      render({thumbnail=false}={}){
        const g=s("g",{"data-part-graphic":type,"font-family":"ui-monospace, SFMono-Regular, Consolas, monospace"});
        const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
        add("rect",{x:-168,y:-87,width:336,height:151,rx:5,fill:"#195693",stroke:"#103f70","stroke-width":1.5});
        add("rect",{x:-164,y:-83,width:328,height:143,rx:4,fill:"#2475b2",stroke:"#4c98c5","stroke-width":.8});
        for(const x of [-154,154])for(const y of [-73,50])mountingHole(add,x,y);
        for(const [x,side] of [[-89,"T"],[89,"R"]]){
          add("circle",{cx:x,cy:-12,r:58,fill:"#8f9ea8",stroke:"#4c626e","stroke-width":1.7,"data-ultrasonic-transducer":side});
          add("circle",{cx:x,cy:-14,r:54,fill:"#c3ced4",stroke:"#e1e8ec","stroke-width":1.8});
          add("circle",{cx:x,cy:-14,r:43,fill:"#78868f",stroke:"#5f727d","stroke-width":1.8});
          add("circle",{cx:x,cy:-14,r:39.5,fill:"#263943",stroke:"#9daab0","stroke-width":1.2});
          // Feines Lochgitter innerhalb des Schallwandlers.
          for(let yy=-34;yy<=34;yy+=6)for(let xx=-34;xx<=34;xx+=6)if(xx*xx+yy*yy<36*36)
            add("circle",{cx:x+xx,cy:-14+yy,r:1.75,fill:"#687b84"});
          add("path",{d:"M"+(x-40)+" -47 A52 52 0 0 1 "+(x+40)+" -47",fill:"none",stroke:"#eff5f5","stroke-width":1.5,"stroke-linecap":"round"});
          if(!thumbnail)add("text",{x,y:49,"text-anchor":"middle","font-size":9,"font-weight":700,fill:"#e3f1fa"},side);
        }
        add("rect",{x:-16,y:-73,width:32,height:12,rx:3,fill:"#c2cbd1",stroke:"#738590","stroke-width":.8});
        add("rect",{x:-12,y:-39,width:24,height:22,rx:2,fill:"#1d303d",stroke:"#546a77","stroke-width":.7});
        for(const x of [-16,13])for(const y of [-36,-30,-24,-18])add("rect",{x,y,width:4,height:3,fill:"#b8c5c6"});
        if(!thumbnail)add("text",{x:0,y:18,"text-anchor":"middle","font-size":8,"font-weight":700,fill:"#e3f1fa"},model);
        for(const pin of pins)metalLead(g,pin.x,60,pin.y);
        add("rect",{x:pins[0].x-10,y:49,width:pins.length*20,height:15,rx:2,fill:"#24343c",stroke:"#15252e"});
        for(const pin of pins)add("rect",{x:pin.x-3,y:52,width:6,height:8,rx:1,fill:"#c9b17a",stroke:"#74643c"});
        // Abwechselnde Labelhöhe sorgt bei langen Pin-Namen für Lesbarkeit.
        if(!thumbnail)for(const [i,pin] of pins.entries())add("text",{x:pin.x,y:i%2?34:44,"text-anchor":"middle","font-size":8,"font-weight":700,fill:"#e9f4f9",stroke:"#185887","stroke-width":1.3,"paint-order":"stroke fill","pointer-events":"none"},pin.label);
        for(const pin of pins)g.append(smallPin(pin,thumbnail));
        return g;
      }
    };
  }
  const hcSr04=ultrasonicModule("HC-SR04",["VCC","TRIG","ECHO","GND"],"Frontansicht mit Anschlussleiste unten: VCC, TRIG, ECHO, GND von links nach rechts. Direkt steckbar oder mit Jumpern anschließbar.");
  // HC-SR501, Linsenseite. Die Rückansicht im Herstellerdatenblatt
  // zeigt VCC / OUT / GND; von vorn mit Stiften unten entsprechend gespiegelt.
  const hcSr501={
    type:"hc-sr501",name:"HC-SR501 · PIR",instancePrefix:"HC-SR501",category:"sensor",mountable:true,width:246,height:218,
    description:"Passiv-Infrarot-Bewegungssensor · 3 Pins",
    note:"Linsenseite vorne, Stifte unten: GND, OUT, VCC von links nach rechts. Rückansicht gemäß Herstellerdatenblatt gespiegelt.",
    pins:[sensorPin("GND","GND","GND",-20,100),sensorPin("OUT","OUT","OUT",0,100),sensorPin("VCC","VCC","VCC",20,100)],
    render({thumbnail=false}={}){
      const g=s("g",{"data-part-graphic":"hc-sr501","font-family":"ui-monospace, SFMono-Regular, Consolas, monospace"});
      const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
      add("rect",{x:-121,y:-102,width:242,height:183,rx:5,fill:"#246747",stroke:"#184d37","stroke-width":1.5});
      add("rect",{x:-117,y:-98,width:234,height:175,rx:4,fill:"#33835b",stroke:"#58a378","stroke-width":.9});
      for(const x of [-106,106])for(const y of [-87,65])mountingHole(add,x,y);
      for(const x of [-95,95]){
        add("rect",{x:x-10,y:-44,width:20,height:12,rx:2,fill:"#22363b",stroke:"#47615c"});
        add("rect",{x:x-7,y:21,width:14,height:13,rx:2,fill:"#beaa82",stroke:"#7f765e"});
      }
      // Weiße, facettierte Fresnel-Kuppel; keine nachgebildete Sensorfunktion.
      add("circle",{cx:0,cy:-17,r:84,fill:"#d5dfe0",stroke:"#778c92","stroke-width":1.5,"data-pir-lens":"true"});
      add("circle",{cx:0,cy:-17,r:79.5,fill:"#f1f5f4",stroke:"#f9fcfb","stroke-width":1.8});
      const polar=(r,a)=>[+(r*Math.cos(a)).toFixed(2),+(-17+r*Math.sin(a)).toFixed(2)];
      const poly=pts=>pts.map(p=>p.join(",")).join(" ");
      const shades=["#e5eaea","#f3f6f5","#e9eeee","#dfe7e7"];
      for(let ring=0;ring<3;ring++){
        const inner=[0,24,51][ring],outer=[24,51,78][ring],n=[6,12,16][ring],offset=ring*Math.PI/n;
        for(let i=0;i<n;i++){
          const a=offset+i*2*Math.PI/n,b=offset+(i+1)*2*Math.PI/n;
          const vertices=inner===0?[polar(0,a),polar(outer,a),polar(outer,b)]:[polar(inner,a),polar(outer,a),polar(outer,b),polar(inner,b)];
          add("polygon",{points:poly(vertices),fill:shades[(i+ring*2)%shades.length],stroke:"#c6d1d2","stroke-width":.75,"stroke-linejoin":"round","data-pir-facet":ring+"-"+i});
        }
      }
      add("circle",{cx:0,cy:-17,r:78,fill:"none",stroke:"#f8fbfa","stroke-width":1.4});
      for(const pin of this.pins)metalLead(g,pin.x,77,pin.y);
      add("rect",{x:-30,y:68,width:60,height:14,rx:2,fill:"#203a38",stroke:"#142d27"});
      for(const pin of this.pins)add("rect",{x:pin.x-3,y:71,width:6,height:8,rx:1,fill:"#c3ae7b",stroke:"#766842"});
      if(!thumbnail)add("text",{x:-93,y:52,"font-size":8,"font-weight":700,fill:"#eaf5e9","text-anchor":"middle"},"PIR");
      sensorPinLabels(g,this.pins,thumbnail);
      return g;
    }
  };

  // Ein Bauteil, zwei Bauformen. Linke Versorgungspins und die Datenpins
  // behalten ihre IDs. Die beiden rechten Stromkontakte des Streifens
  // bleiben als Alias des jeweiligen Ringkontakts auflösbar.
  const neoStripPins=[
    sensorPin("VCC","VCC","VCC · links",-200,-20),sensorPin("DI","DI","DI · Dateneingang",-200,0),sensorPin("GND","GND","GND · links",-200,20),
    sensorPin("VCC_R","VCC","VCC · rechts",200,-20),sensorPin("DO","DO","DO · Datenausgang",200,0),sensorPin("GND_R","GND","GND · rechts",200,20)
  ];
  const neoRingPins=[
    sensorPin("VCC","VCC","VCC",-40,140),sensorPin("DI","DI","DI · Dateneingang",-20,140),
    sensorPin("DO","DO","DO · Datenausgang",0,140),sensorPin("GND","GND","GND",20,140)
  ];
  function pixelPackage(x,y,angle,index){
    const g=s("g",{transform:"translate("+x+" "+y+") rotate("+angle+")","data-neopixel-led":index+1});
    const add=(tag,attrs)=>g.append(s(tag,attrs));
    // Unbeleuchtetes RGB-LED-Gehäuse, Lötpads und Polmarke.
    for(const xx of [-13,10])for(const yy of [-9,-1,7])add("rect",{x:xx,y:yy,width:3,height:4,rx:.5,fill:"#a6afb4"});
    add("rect",{x:-11.8,y:-12,width:23.6,height:24,rx:2.5,fill:"#e6e5d9",stroke:"#a1a99e","stroke-width":.8});
    add("rect",{x:-8.5,y:-8.5,width:17,height:17,rx:2,fill:"#faf9ed",stroke:"#bbc0b5","stroke-width":.7});
    add("circle",{cx:0,cy:0,r:6.7,fill:"#d6d6c6",stroke:"#b1b8aa","stroke-width":.7});
    for(const [xx,c] of [[-3.1,"#d3908d"],[0,"#91b49b"],[3.1,"#8d9eb8"]])add("rect",{x:xx-1,y:-1.6,width:2,height:3.2,rx:.4,fill:c});
    add("path",{d:"M6.5 11 H10.5 V7",fill:"none",stroke:"#828e88","stroke-width":1});
    return g;
  }
  function neoPad(g,pin,thumbnail,labelAttrs){
    g.append(s("rect",{x:pin.x-7,y:pin.y-7,width:14,height:14,rx:2,fill:"#ba9f5c",stroke:"#7f6942","stroke-width":.9}));
    g.append(s("circle",{cx:pin.x,cy:pin.y,r:4.7,fill:"#26363e",stroke:"#d3be81","stroke-width":.7}));
    if(!thumbnail)g.append(s("text",{...labelAttrs,"font-family":"ui-monospace, SFMono-Regular, Consolas, monospace","font-size":8.4,"font-weight":700,fill:"#eff3ed","pointer-events":"none"},pin.label));
    g.append(smallPin(pin,thumbnail));
  }
  const neopixel={
    type:"neopixel",name:"NeoPixel",instancePrefix:"NEO",category:"neopixel",mountable:true,width:440,height:92,
    description:"Adressierbare RGB-LEDs · 2 Bauformen",
    variants:[{id:"strip",label:"8-LED-Streifen"},{id:"ring",label:"12-LED-Ring"}],
    pins:neoStripPins,
    readProperties(props){
      if(props!==undefined&&(!props||typeof props!=="object"||Array.isArray(props)))throw new Error("Ungültige NeoPixel-Eigenschaften.");
      const variant=props?.variant===undefined?"strip":props.variant;
      if(!["strip","ring"].includes(variant))throw new Error("Unbekannte NeoPixel-Bauform.");
      return {variant};
    },
    pinsFor(props){return this.readProperties(props).variant==="ring"?neoRingPins:neoStripPins;},
    canonicalPinId(props,id){return this.readProperties(props).variant==="ring"?({VCC_R:"VCC",GND_R:"GND"}[id]||id):id;},
    boundsFor(props){return this.readProperties(props).variant==="ring"?{left:-116,right:116,top:-116,bottom:149}:{left:-220,right:220,top:-46,bottom:46};},
    noteFor(props){return this.readProperties(props).variant==="ring"?"12 LEDs · unten VCC, DI, DO, GND. Die rechten Versorgungspins des Streifens werden hier mit VCC bzw. GND zusammengeführt.":"8 LEDs · links VCC, DI, GND; rechts VCC, DO, GND. Die Versorgungspins beider Seiten können separat belegt werden.";},
    render({thumbnail=false,properties}={}){
      const variant=this.readProperties(properties).variant,pins=this.pinsFor(properties);
      const g=s("g",{"data-part-graphic":"neopixel","data-neopixel-variant":variant,"font-family":"ui-monospace, SFMono-Regular, Consolas, monospace"});
      const add=(tag,attrs,text=null)=>{const e=s(tag,attrs,text);g.append(e);return e;};
      if(variant==="strip"){
        add("rect",{x:-218,y:-44,width:436,height:88,rx:5,fill:"#202f32",stroke:"#111f22","stroke-width":1.5});
        add("rect",{x:-214,y:-40,width:428,height:80,rx:4,fill:"#34474a",stroke:"#586966","stroke-width":.7});
        for(const y of [-30,30])add("path",{d:"M-186 "+y+" H186",stroke:"#617269","stroke-width":1.5,fill:"none"});
        for(let i=0;i<8;i++){
          const x=-126+i*36;
          if(i<7)add("rect",{x:x+16,y:-27,width:8,height:5,rx:.8,fill:"#aa9676",stroke:"#756e5e","stroke-width":.5});
          g.append(pixelPackage(x,0,0,i));
        }
        if(!thumbnail)for(let i=0;i<7;i++){
          const x=-108+i*36;
          add("path",{d:"M"+(x-3)+" 25 H"+(x+3)+" M"+x+" 22 L"+(x+3)+" 25 L"+x+" 28",fill:"none",stroke:"#c9d6cb","stroke-width":1,"stroke-linecap":"round","stroke-linejoin":"round"});
        }
        for(const pin of pins)neoPad(g,pin,thumbnail,{x:pin.x+(pin.x<0?12:-12),y:pin.y+2.9,"text-anchor":pin.x<0?"start":"end"});
      }else{
        // Annular circuit board: the center remains transparent in PNG export.
        const annulus=(r1,r2)=>"M"+(-r1)+" 0 A"+r1+" "+r1+" 0 1 0 "+r1+" 0 A"+r1+" "+r1+" 0 1 0 "+(-r1)+" 0 Z M"+(-r2)+" 0 A"+r2+" "+r2+" 0 1 1 "+r2+" 0 A"+r2+" "+r2+" 0 1 1 "+(-r2)+" 0 Z";
        add("rect",{x:-51,y:91,width:82,height:57,rx:4,fill:"#26383b",stroke:"#14262a","stroke-width":1.1});
        add("path",{d:annulus(112,60),"fill-rule":"evenodd",fill:"#26383b",stroke:"#14262a","stroke-width":1.5});
        add("path",{d:annulus(108,64),"fill-rule":"evenodd",fill:"#34474a",stroke:"#586966","stroke-width":.7});
        for(let i=0;i<12;i++){
          const deg=-75+i*30,a=deg*Math.PI/180,r=85,x=+(Math.cos(a)*r).toFixed(2),y=+(Math.sin(a)*r).toFixed(2);
          g.append(pixelPackage(x,y,deg+90,i));
          const gap=(deg+15)*Math.PI/180;
          add("rect",{x:+(Math.cos(gap)*98).toFixed(2)-3,y:+(Math.sin(gap)*98).toFixed(2)-2,width:6,height:4,rx:.7,fill:"#b7a481"});
        }
        for(const pin of pins)neoPad(g,pin,thumbnail,{x:pin.x,y:pin.y-12,"text-anchor":"middle"});
      }
      return g;
    }
  };
  window.CPSComponents = Object.freeze({
    "esp32-dev-38":esp32,
    "breadboard-30":createBreadboard(30),
    "led":led,
    "push-button":button,
    "dht11-3pin":dhtModule,
    "dht11-4pin":dhtBare,
    "ds18b20-to92":ds18b20,
    "ds18b20-probe":dsProbe,
    "hc-sr04":hcSr04,
    "hc-sr501":hcSr501,
    "neopixel":neopixel,
    "lcd1602-i2c":lcd1602,
    "oled128x32-i2c":oled128,
    "oled128x64-i2c":oled128x64,
    "resistor-220":resistor220,
    "resistor-4k7":resistor4700
  });
  window.CPSSvg = s;
})();
