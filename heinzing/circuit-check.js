/*
 * Entwurfsprüfung: Leitungsnetze und konservative Plausibilitätsregeln.
 * Keine Simulation, kein Rückschluss auf das ESP32-Programm.
 */
(() => {
  "use strict";
  const D=window.CPSComponents,W=window.CPSWiring,M=window.CPSPlacement;
  const uniq=values=>[...new Set(values)];
  const key=(partId,pinId)=>partId+":"+pinId;
  const ep=(partId,pinId)=>({partId,pinId});
  function buildNets(parts,wires){
    const byId=new Map(parts.map(p=>[p.id,p]));
    const nodes=new Map(),parent=new Map(),rank=new Map(),touched=new Set();
    function canonical(e){
      const p=byId.get(e.partId);if(!p)return null;
      const d=D[p.type],id=d.canonicalPinId?d.canonicalPinId(p.properties,e.pinId):e.pinId;
      return nodes.get(key(p.id,id));
    }
    function root(k){
      let r=k;while(parent.get(r)!==r)r=parent.get(r);
      while(k!==r){const next=parent.get(k);parent.set(k,r);k=next;}return r;
    }
    function union(a,b,external=false){
      const x=canonical(a),y=canonical(b);if(!x||!y)return;
      if(external){touched.add(x.key);touched.add(y.key);}
      let u=root(x.key),v=root(y.key);if(u===v)return;
      if(rank.get(u)<rank.get(v))[u,v]=[v,u];
      parent.set(v,u);if(rank.get(u)===rank.get(v))rank.set(u,rank.get(u)+1);
    }
    for(const part of parts)for(const pin of W.pinsFor(part)){
      const k=key(part.id,pin.id);nodes.set(k,{key:k,part,pin,partId:part.id,pinId:pin.id});parent.set(k,k);rank.set(k,0);
    }
    for(const p of parts){
      const d=D[p.type];
      const groups=(d.internalNets||[]).map(n=>n.pinIds);
      // Alle GND-Pins desselben Controllers liegen intern auf Masse.
      if(d.category==="controller")groups.push(d.pins.filter(x=>x.label==="GND").map(x=>x.id));
      // Durchgehende Versorgungsschienen des NeoPixel-Streifens.
      if(p.type==="neopixel"&&d.readProperties(p.properties).variant==="strip")groups.push(["VCC","VCC_R"],["GND","GND_R"]);
      for(const ids of groups)for(const id of ids.slice(1))union(ep(p.id,ids[0]),ep(p.id,id));
    }
    const probes=M.probeAnchors(parts);
    for(const p of parts){
      if(D[p.type].flexibleLeads){
        for(const [id,a] of probes.get(p.id)||[])union(ep(p.id,id),ep(a.boardId,a.pinId),true);
      }else{
        const mount=M.mount(p,parts);
        if(mount)for(const c of mount.contacts)union(ep(p.id,c.pinId),ep(mount.boardId,c.contactId),true);
      }
    }
    for(const wire of wires)union(wire.from,wire.to,true);
    const nets=new Map();
    for(const node of nodes.values()){
      const id=root(node.key);
      if(!nets.has(id))nets.set(id,{id,nodes:[],active:[],functional:[],wires:[],rails:new Set(),gpios:[]});
      const n=nets.get(id);n.nodes.push(node);
      if(touched.has(node.key))n.active.push(node);
      if(D[node.part.type].category!=="breadboard")n.functional.push(node);
      if(D[node.part.type].category==="controller"){
        if(["3V3","V5","GND"].includes(node.pin.label))n.rails.add(node.pin.label);
        if(node.pin.info?.gpio!==null&&node.pin.info?.gpio!==undefined)n.gpios.push(node);
      }
    }
    const net=e=>{const n=canonical(e);return n?nets.get(root(n.key)):null;};
    for(const wire of wires){const n=net(wire.from);if(n&&net(wire.to)===n)n.wires.push(wire);}
    const connected=(p,id)=>!!net(ep(p.id,id))?.functional.some(v=>v.partId!==p.id);
    return {nets:[...nets.values()],net,connected,byId};
  }
  const pos=n=>!!(n?.rails.has("3V3")||n?.rails.has("V5"));
  const gnd=n=>!!n?.rails.has("GND");
  const conflict=n=>!!n&&(n.rails.has("3V3")&&n.rails.has("V5")||pos(n)&&gnd(n));
  const gpio=n=>n?.gpios||[];
  const labelGpio=n=>gpio(n).map(v=>v.part.name+" · GPIO "+v.pin.info.gpio).join(", ");
  function check(parts,wires){
    const graph=buildNets(parts,wires),issues=[];
    const net=(p,id)=>graph.net(ep(p.id,id));
    function emit(level,code,title,detail,ps=[],ns=[],specific=[]){
      const nets=uniq(ns.filter(Boolean)),nodes=nets.flatMap(n=>n.active), endpoints=[...specific,...nodes.map(n=>ep(n.partId,n.pinId))];
      const distinct=new Map(endpoints.map(e=>[key(e.partId,e.pinId),e]));
      issues.push({id:code+"-"+issues.length,code,level,title,detail,partIds:uniq(ps.map(p=>p.id)),endpoints:[...distinct.values()],wireIds:uniq(nets.flatMap(n=>n.wires.map(w=>w.id)))});
    }
    for(const n of graph.nets){
      if(conflict(n)){
        const labels=["3V3","V5","GND"].filter(v=>n.rails.has(v)).map(v=>v==="V5"?"5 V":v);
        emit("error","power-short",labels.join(" und ")+" verbunden","Direkte Verbindung unterschiedlicher Versorgungspotenziale. Prüfe Jumper und Steckkontakte.",[],[n]);
      }
      if(n.rails.has("V5")&&n.gpios.length&&!conflict(n)){
        emit("error","gpio-5v","5 V direkt am ESP32-GPIO",labelGpio(n)+" – GPIOs sind nicht für 5 V ausgelegt.",[],[n]);
      }
      if(n.gpios.length>1&&n.active.length){
        emit("warning","gpio-linked","Mehrere GPIOs direkt verbunden",labelGpio(n)+". Prüfe die Pinmodi im Programm; gleichzeitig aktive Ausgänge können kollidieren.",[],[n]);
      }
    }
    const resistors=parts.filter(p=>D[p.type].category==="resistor").map(p=>({p,a:net(p,"1"),b:net(p,"2"),ohms:D[p.type].resistanceOhms})).filter(r=>r.a&&r.b&&r.a!==r.b);
    const resAdj=new Map();
    for(const r of resistors)for(const [a,b] of [[r.a,r.b],[r.b,r.a]]){
      if(!resAdj.has(a))resAdj.set(a,[]);resAdj.get(a).push({other:b,r});
    }
    const source=n=>!!n&&(n.rails.size>0||n.gpios.length>0);
    function throughRes(n){
      const seen=new Set(),queue=n?[n]:[];
      while(queue.length){const a=queue.pop();if(seen.has(a))continue;seen.add(a);
        if(source(a))return a;
        for(const x of resAdj.get(a)||[])if(!seen.has(x.other))queue.push(x.other);
      }return null;
    }
    function reachableRails(n){
      const seen=new Set(),rails=new Set(),queue=n?[n]:[];
      while(queue.length){const a=queue.pop();if(seen.has(a))continue;seen.add(a);
        for(const r of a.rails)rails.add(r);
        for(const x of resAdj.get(a)||[])if(!seen.has(x.other))queue.push(x.other);
      }return rails;
    }
    const displayTypes=new Set(["lcd1602-i2c","oled128x32-i2c","oled128x64-i2c"]);
    const dsTypes=new Set(["ds18b20-to92","ds18b20-probe"]);
    const buses=new Map(),oneWire=new Map();
    const requiresOutput=new Set(["SDA","SCL","SCK","DQ","DATA","TRIG","DI"]);
    for(const p of parts){
      const d=D[p.type],pins=W.pinsFor(p);
      if(d.category==="controller"){
        for(const pin of pins){
          const n=net(p,pin.id);if(!pin.info||!n?.active.length||!n.active.some(v=>v.partId===p.id&&v.pinId===pin.id))continue;
          const i=pin.info;if(["avoid","caution"].includes(i.category))emit("warning","gpio-role",p.name+" · GPIO "+i.gpio,i.warning||i.note,[p],[n],[ep(p.id,pin.id)]);
          else if(i.category==="input"){
            const needs=n.functional.some(v=>v.partId!==p.id&&(requiresOutput.has(v.pinId)||D[v.part.type].category==="led"))||
              (resAdj.get(n)||[]).some(x=>!source(x.other)&&x.other.functional.some(v=>D[v.part.type].category==="led"));
            if(needs)emit("warning","gpio-input-only",p.name+" · GPIO "+i.gpio+" nur Eingang","Die verbundene Komponente benötigt möglicherweise einen Ausgang. Kein interner Pull-up/Pull-down.",[p],[n]);
            else emit("info","gpio-input-only",p.name+" · GPIO "+i.gpio+" nur Eingang","Bei Bedarf externen Pull-up/Pull-down vorsehen.",[p],[n]);
          }
        }
        continue;
      }
      if(d.category==="breadboard")continue;
      const connected=pins.some(pin=>graph.connected(p,pin.id));
      if(!connected){emit("info","unconnected",p.name+" nicht angeschlossen","Keine elektrische Verbindung zu einem anderen Bauteil erkannt.",[p]);continue;}
      const supply=pins.find(pin=>["VCC","VDD"].includes(pin.id)),ground=pins.find(pin=>pin.id==="GND");
      if(supply&&ground){
        const v=net(p,supply.id),g=net(p,ground.id);
        const parasite=dsTypes.has(p.type)&&gnd(v)&&gnd(g)&&v===g;
        if(!conflict(v)&&!conflict(g)){
          if(parasite)emit("info","parasite",p.name+" · VDD an GND","Parasite-Power ist möglich, erfordert aber eine passende Versorgung und Ansteuerung.",[p],[v,g]);
          else if(v===g)emit("error","module-short",p.name+" · VCC und GND verbunden","Beide Versorgungspins liegen im selben Netz.",[p],[v]);
          else if(gnd(v)||pos(g))emit("warning","power-reversed",p.name+" · Versorgung prüfen","VCC/GND scheinen vertauscht oder falsch verbunden.",[p],[v,g]);
          else if(!pos(v)||!gnd(g))emit("warning","power-missing",p.name+" · Versorgung nicht erkannt",(!pos(v)?supply.label+" ohne erkennbare Versorgung. ":"")+(!gnd(g)?"GND ohne erkennbare Masseverbindung.":""),[p],[v,g],[ep(p.id,supply.id),ep(p.id,ground.id)]);
        }
        if(!dsTypes.has(p.type)&&!displayTypes.has(p.type)){
          const required=pins.filter(pin=>["DATA","TRIG","ECHO","OUT","DI"].includes(pin.id));
          const missing=required.filter(pin=>!gpio(net(p,pin.id)).length&&!graph.connected(p,pin.id));
          if(missing.length)emit("info","signal-missing",p.name+" · Signalanschluss offen",missing.map(pin=>pin.label).join(", ")+" nicht elektrisch verbunden.",[p],[],missing.map(pin=>ep(p.id,pin.id)));
        }
      }
      if(p.type==="led"){
        const a=net(p,"A"),k=net(p,"K");
        if(a===k){emit("warning","led-short",p.name+" · Anode und Kathode verbunden","Die LED ist elektrisch überbrückt.",[p],[a]);continue;}
        if(!graph.connected(p,"A")||!graph.connected(p,"K"))emit("info","led-open",p.name+" · LED-Anschluss offen","Anode und Kathode müssen in den Stromkreis eingebunden sein.",[p],[a,k],[ep(p.id,"A"),ep(p.id,"K")]);
        else if(!conflict(a)&&!conflict(k)){
          const ar=reachableRails(a),kr=reachableRails(k);
          if(ar.has("GND")&&!ar.has("3V3")&&!ar.has("V5")&&(kr.has("3V3")||kr.has("V5"))&&!kr.has("GND"))
            emit("warning","led-reversed",p.name+" · LED möglicherweise verpolt","Anode führt zu GND, Kathode zur positiven Versorgung.",[p],[a,k]);
          const sa=throughRes(a),sk=throughRes(k);
          if(source(a)&&source(k))emit("warning","led-resistor",p.name+" · Kein Vorwiderstand erkannt","Beide LED-Pins liegen ohne erkennbaren Serienwiderstand an GPIOs oder Versorgung.",[p],[a,k]);
          else if(!sa||!sk)emit("info","led-path",p.name+" · LED-Strompfad prüfen","Ein vollständiger Strompfad mit Vorwiderstand ist nicht eindeutig erkennbar.",[p],[a,k]);
        }
      }
      if(p.type==="push-button"){
        const l=net(p,"L1"),r=net(p,"R1");
        if(l!==r&&l&&r&&((pos(l)&&gnd(r))||(gnd(l)&&pos(r))||(l.rails.has("3V3")&&r.rails.has("V5"))||(l.rails.has("V5")&&r.rails.has("3V3"))))
          emit("warning","button-short",p.name+" · Kurzschluss beim Drücken","Der Taster würde unterschiedliche Versorgungspotenziale direkt verbinden.",[p],[l,r]);
      }
      if(displayTypes.has(p.type)){
        const sda=net(p,"SDA"),clockId=pins.some(x=>x.id==="SCK")?"SCK":"SCL",scl=net(p,clockId);
        if(sda===scl){emit("error","i2c-short",p.name+" · SDA und SCL verbunden","Daten- und Taktleitung müssen getrennte Netze sein.",[p],[sda]);continue;}
        if(!graph.connected(p,"SDA")||!graph.connected(p,clockId)){
          emit("info","i2c-open",p.name+" · I²C-Anschluss offen","SDA und SCL müssen elektrisch verbunden sein.",[p],[sda,scl],[ep(p.id,"SDA"),ep(p.id,clockId)]);continue;
        }
        const id=sda.id+"|"+scl.id;
        if(!buses.has(id))buses.set(id,{sda,scl,parts:[]});buses.get(id).parts.push(p);
      }
      if(dsTypes.has(p.type)){
        const dq=net(p,"DQ");
        if(!graph.connected(p,"DQ")){emit("info","onewire-open",p.name+" · Datenleitung offen","DQ ist nicht elektrisch verbunden.",[p],[dq],[ep(p.id,"DQ")]);continue;}
        if(!oneWire.has(dq.id))oneWire.set(dq.id,{dq,parts:[]});oneWire.get(dq.id).parts.push(p);
      }
    }
    for(const b of buses.values()){
      const {sda,scl,parts:ps}=b,ns=[sda,scl];
      const aa=gpio(sda),bb=gpio(scl);
      if(aa.length===1&&bb.length===1&&aa[0].partId===bb[0].partId){
        const a=aa[0].pin.info.gpio,b=bb[0].pin.info.gpio;
        if(a===22&&b===21)emit("warning","i2c-reversed","I²C-Standardpins vertauscht","SDA an GPIO 22, SCL an GPIO 21. Bei eigener Konfiguration ist dies möglich.",ps,ns);
        else if(a!==21||b!==22)emit("info","i2c-nonstandard","I²C weicht vom Standard ab","SDA: GPIO "+a+" · SCL: GPIO "+b+". Standard: GPIO 21 / 22.",ps,ns);
      }else if(!aa.length||!bb.length)emit("warning","i2c-controller","I²C-Verbindung zum ESP32 prüfen","Nicht für beide Busleitungen ist ein ESP-GPIO erkennbar.",ps,ns);
      if(ns.some(n=>pos(n)||gnd(n))&&!ns.some(conflict))emit("warning","i2c-rail","I²C-Leitung direkt an Versorgung","Prüfe, ob SDA oder SCL unbeabsichtigt an einer Versorgungsschiene liegt.",ps,ns);
      const lcd=ps.filter(p=>p.type==="lcd1602-i2c"),oled=ps.filter(p=>p.type!=="lcd1602-i2c");
      if(lcd.length>1)emit("info","lcd-address","Mehrere LCDs am selben I²C-Bus",lcd.map(p=>p.name).join(", ")+": Die Displays benötigen unterschiedliche I²C-Adressen.",lcd,ns);
      if(oled.length>1)emit("warning","oled-address","Mehrere OLEDs am selben I²C-Bus",oled.map(p=>p.name).join(", ")+": Bei unseren Modulen sind die I²C-Adressen nicht veränderbar; bei gleicher Adresse ist keine individuelle Ansteuerung möglich.",oled,ns);
    }
    const activeBuses=[...buses.values()].filter(b=>gpio(b.sda).length&&gpio(b.scl).length);
    if(activeBuses.length>1)emit("info","i2c-multiple","Mehrere I²C-Busse ("+activeBuses.length+")","Das ist möglich. Prüfe, ob sich die Verdrahtung durch einen gemeinsamen Bus vereinfachen lässt.",activeBuses.flatMap(b=>b.parts),activeBuses.flatMap(b=>[b.sda,b.scl]));
    for(const {dq,parts:ps} of oneWire.values()){
      if(!gpio(dq).length)emit("warning","onewire-controller","1-Wire-Bus ohne erkannten ESP-GPIO",ps.map(p=>p.name).join(", ")+": Prüfe die DQ-Verbindung.",ps,[dq]);
      if((pos(dq)||gnd(dq))&&!conflict(dq))emit("warning","onewire-rail","DQ direkt mit Versorgung verbunden","Die Datenleitung muss ihren Pegel ändern können.",ps,[dq]);
      const pullups=(resAdj.get(dq)||[]).filter(x=>pos(x.other)&&!gnd(x.other));
      if(!pullups.length)emit("warning","onewire-pullup","1-Wire: Kein Pull-up erkannt",ps.map(p=>p.name).join(", ")+": Ein gemeinsamer Pull-up von DQ zur positiven Versorgung ist üblich (4,7 kΩ).",ps,[dq]);
      else{
        const total=1/pullups.reduce((sum,x)=>sum+1/x.r.ohms,0);
        if(pullups.some(x=>x.other.rails.has("V5"))&&gpio(dq).length)emit("warning","onewire-5v","1-Wire-Pull-up auf 5 V","Am ESP32-Bus Pull-up zur 3,3-V-Versorgung bzw. passende Pegelanpassung verwenden.",ps,[dq,...pullups.map(x=>x.other)]);
        if(total<1000)emit("warning","onewire-pullup-value","1-Wire: Pull-up sehr niederohmig","Erkannter Ersatzwiderstand ca. "+Math.round(total)+" Ω; üblich sind 4,7 kΩ.",ps,[dq,...pullups.map(x=>x.other)]);
      }
    }
    const activeOne=[...oneWire.values()].filter(b=>gpio(b.dq).length);
    if(activeOne.length>1)emit("info","onewire-multiple","Mehrere 1-Wire-Busse ("+activeOne.length+")","Mehrere DS18B20 können auch einen gemeinsamen Datenbus nutzen.",activeOne.flatMap(b=>b.parts),activeOne.map(b=>b.dq));
    if(!parts.some(p=>D[p.type].category==="controller")&&parts.length)emit("info","no-controller","Kein ESP32 erkannt","Prüfung der Versorgung und Signalzuordnung ist eingeschränkt.");
    if(!parts.some(p=>!["controller","breadboard"].includes(D[p.type].category))&&!wires.length)emit("info","empty","Noch keine vollständige Schaltung","Füge Bauteile hinzu und verbinde sie.");
    const severity={error:0,warning:1,info:2};return issues.sort((a,b)=>severity[a.level]-severity[b.level]);
  }
  window.CPSCircuitCheck=Object.freeze({buildNets,check});
})();
