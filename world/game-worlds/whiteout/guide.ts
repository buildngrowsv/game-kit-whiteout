import type { WorldContext } from "../../src/lib/game-studio/worlds/contract";
import { createWorldControls } from "../../src/lib/game-studio/worlds/engine/controls";
import { angle, clamp, gap, roadIds, roads, sites, type Site } from "./district";
import type { Shift, Drive } from "./shift";
import { freezeStation, icePatches } from "./surface";
import { messages } from "./dispatch";

const css=`
.wo{position:absolute;inset:0;overflow:hidden;user-select:none;color:#fff9ef;pointer-events:none;container-type:size;--a:#ffb461;--b:rgba(9,21,36,.86);--edge:clamp(12px,2.6cqw,42px);font:600 14px/1.2 system-ui,sans-serif;text-shadow:0 1px 4px #020e1caa}
.wo [hidden]{display:none!important}.wo button{cursor:pointer;color:inherit;background:var(--b);font:inherit;pointer-events:auto;touch-action:none;border:1px solid #e1ecfd45;border-radius:4px;min-height:42px;padding:4px 11px;box-shadow:0 3px 10px #06142222}
.wo button:focus-visible{outline:3px solid var(--a)}.wo button:hover,.wo button:active,.wo button[data-down]{background:#bb3a17;color:#fff}
.wo .mission{position:absolute;top:min(19px,var(--edge));left:var(--edge);max-width:min(60cqw,440px);background:linear-gradient(105deg,#0b1a2feb 20%,#152945a3);padding:9px 17px 11px;border-inline-start:4px solid #f86734;border-radius:2px}
.wo .channel,.wo .data{font:600 12px/1.2 ui-monospace,monospace;letter-spacing:.095em;color:#ffd193}
.wo .goal{display:flex;align-items:baseline;gap:14px;margin-top:5px}.wo .place{font-size:clamp(15px,1.29cqw,20px);letter-spacing:-.025em;font-weight:680}
.wo .metres{font:500 14px ui-monospace,monospace;white-space:nowrap}.wo .temp{font-variant-numeric:tabular-nums;letter-spacing:0;font-size:14px}
.wo .radio{position:absolute;left:50%;transform:translateX(-50%);top:var(--edge);background:var(--b);padding:10px 17px;border-radius:4px;text-align:center;max-width:30cqw;line-height:1.4;border-top:2px solid var(--a)}
.wo .nav{position:absolute;bottom:var(--edge);left:var(--edge);display:flex;align-items:flex-end;gap:7px;direction:ltr}
.wo .nav .tile{background:transparent;padding:0;border:none;display:grid;place-items:center;border-radius:50%;box-shadow:none;position:relative}
.wo canvas{width:clamp(118px,15cqw,201px);height:auto;display:block;pointer-events:none}
.wo .mapkey{position:absolute;bottom:0;right:0;line-height:24px;width:24px;background:#122639;border:1px solid #d9e5ef77;border-radius:50%;font:600 13px/24px ui-monospace,monospace}
.wo .nav[data-large]{z-index:3;left:50%;bottom:4%;transform:translateX(-50%);display:block}
.wo .nav[data-large] .tile{border-radius:6px;box-shadow:0 8px 50px #0005}.wo .nav[data-large] canvas{width:min(90cqw,66cqh);max-height:85cqh}.wo .nav[data-large] .mapkey{right:10px;bottom:10px}
.wo .speed{position:absolute;bottom:var(--edge);right:var(--edge);direction:ltr;min-width:116px;text-align:right;background:linear-gradient(115deg,#10213c00,#0a1b31b8 61%,#101f33c7);padding:10px 16px 12px;border-right:3px solid #ecf7ffbd}
.wo .v{font:550 clamp(34px,4.5cqw,62px)/.98 ui-monospace,monospace;letter-spacing:-.076em}
.wo .at{display:inline-block;margin-inline-end:11px;color:#bcecff;font-size:13px}.wo .units{color:var(--a);font-size:13px}.wo .gauge{height:4px;background:repeating-linear-gradient(90deg,#f97643 0 4px,transparent 4px 6px);margin:7px 0 6px;transform-origin:right}
.wo .help{position:absolute;bottom:var(--edge);left:50%;transform:translateX(-50%);display:flex;gap:8px;justify-content:center;width:max-content;max-width:53cqw;flex-wrap:wrap}
.wo .help button,.wo .hint{font-size:12px;font-weight:600;min-height:32px;display:flex;align-items:center;gap:6px;border-color:#dae5fa25;background:#0b1b30b8}
.wo .hint{padding:0 10px;border-radius:4px}.wo kbd{font:700 13px ui-monospace,monospace;color:#ffe0aa;direction:ltr}
.wo .use{position:absolute;bottom:23%;left:50%;transform:translateX(-50%);max-width:77cqw;background:#1e3445;border:1px solid #ffd694;color:#fff5d5;padding:10px 19px;font-size:16px}
.wo .stamp{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);border-radius:50%;background:#ea6427;color:#fff;font-size:19px;text-align:center;width:30px;line-height:30px;box-shadow:0 0 0 4px #ffb85b38;will-change:left,top}
.wo .pedals{position:absolute;inset:auto 12px 14px;display:none;justify-content:space-between;direction:ltr}
.wo .pad{display:flex;gap:7px}.wo .pad button{min-width:clamp(51px,12cqw,75px);min-height:clamp(53px,9cqh,83px);font-size:24px}.wo .pad .go{background:#ab3519df}
@container (width >= 1150px) and (height >= 640px) {
 .wo .mission{top:auto;left:auto;right:var(--edge);bottom:calc(var(--edge) + 124px);max-width:32cqw;border-inline-start:none;border-right:3px solid #f86734;text-align:right;background:linear-gradient(105deg,#0b1a2f94,#0b1a2fea)}
 .wo .goal{justify-content:flex-end}
 .wo .help{left:auto;right:calc(var(--edge) + 253px);transform:none;justify-content:flex-end;max-width:32cqw}
}
.wo .pad .go[data-down]{background:#eb6126;color:#fff;box-shadow:inset 0 0 0 2px #ffd19a,0 0 12px #ff903755}
.wo .help svg{width:22px;height:22px;margin:auto;color:#ffe0aa}
@container (width < 1150px) {
 .wo .radio{top:98px;max-width:67cqw;width:max-content;font-size:13px}.wo .channel,.wo .data{font-size:11px;letter-spacing:.03em}
 .wo .help{max-width:43cqw;gap:4px}.wo .mission{max-width:calc(100cqw - 112px);padding:7px 10px}
 .wo .metres{font-size:12px}.wo .place{font-size:15px}.wo .speed{min-width:73px;padding:6px 9px}.wo .goal{gap:7px}
}
@media (pointer:coarse){.wo .pedals{display:flex}.wo .nav:not([data-large]),.wo .speed{bottom:calc(30px + clamp(53px,9cqh,83px))}
 .wo .help{bottom:20px}.wo .hint,.wo .mapkey{display:none}.wo .help button{min-width:44px;min-height:44px;font-size:0;gap:0}.wo .help kbd{font-size:18px}
 .wo .use{bottom:34%}.wo .speed .data{max-width:27cqw;font-size:10px;overflow-wrap:anywhere}}
@container (width < 590px) {
 .wo .channel{font-size:10px}.wo .temp{font-size:12px}.wo .mission{padding:7px 9px}.wo .place{font-size:14px}
 .wo .at{display:block;margin:0;font-size:11px;max-width:25cqw}.wo canvas{width:98px}.wo .speed{min-width:61px}.wo .help{top:auto;bottom:104px;gap:5px}.wo .help button{min-height:40px;min-width:40px;padding:4px;font-size:0;gap:0}
 .wo .hint{font-size:0;gap:0}.wo .radio{max-width:81cqw}.wo .use{font-size:14px}.wo .goal{align-items:center}
}
@container (height < 510px) {
 .wo{--edge:9px}.wo .radio{top:76px;max-width:65cqw;font-size:12px;padding:5px 9px}
 .wo .help{bottom:12px}.wo .speed .data{display:none}.wo .v{font-size:26px}
 .wo canvas{width:92px}.wo .use{bottom:28%;font-size:13px;min-height:36px;padding:6px 10px}.wo .pad button{min-width:49px}
 .wo .mission{max-width:64cqw}.wo .hint{display:none}
}`;

const allKeys=["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowLeft","ArrowDown","ArrowRight","Space","KeyR","KeyC","KeyE","KeyM"];
const icon={clinic:"+",home:"⌂",tram:"◇",crew:"✦",slide:"×",lodge:"△",relay:"⌁"};
const places=Object.keys(sites) as Site[];
function clock(time:number) {
  const m=16*60+41+Math.floor(time/18);
  return String(Math.floor(m/60)%24).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
}

export function dashboard(ctx:WorldContext,shift:Shift) {
  const words=messages(ctx.locale);
  const {car,state}=shift;
  const doc=ctx.hud.ownerDocument;
  const root=doc.createElement("div");root.className="wo";
  const sheet=doc.createElement("style"); sheet.textContent=css; root.appendChild(sheet);
  function make<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,parent:HTMLElement=root,label="") {
    const el=doc.createElement(tag);
    el.className=cls; el.textContent=label; parent.appendChild(el); return el;
  }
  const mission=make("div","mission"),channel=make("div","channel",mission);
  const time=make("bdi","",channel),temp=make("bdi","temp",channel);
  const goal=make("div","goal",mission),place=make("span","place",goal),metres=make("bdi","metres",goal);
  place.setAttribute("aria-live","polite");metres.setAttribute("aria-hidden","true");
  const radio=make("div","radio");radio.setAttribute("role","status");
  const speed=make("div","speed");
  const surface=make("span","at",speed);
  const velocity=make("span","v",speed);make("span","units",speed," km/h");
  const gauge=make("div","gauge",speed),data=make("div","data",speed);
  const nav=make("div","nav"),help=make("div","help"),touch=make("div","pedals");
  const left=make("div","pad",touch),right=make("div","pad",touch);
  const directions=make("span","hint",help);
  make("kbd","",directions,"WASD");make("span","",directions,words.drive);
  const input=createWorldControls(ctx,{keys:allKeys});
  const held=new Set<string>(),pressed=new Set<string>();
  function button(parent:HTMLElement,code:string,label:string,symbol:string,cls="",long=false) {
    const b=make("button",cls,parent);
    b.type="button";b.setAttribute("aria-label",label);b.title=label;
    if(symbol) make("kbd","",b,symbol);
    if(long) make("span","",b,label);
    b.onpointerdown=e=>{
      if(e.button!==0) return;
      e.preventDefault();ctx.canvas.focus({preventScroll:true});b.setPointerCapture(e.pointerId);
      held.add(code);pressed.add(code);b.dataset.down="";
    };
    b.onlostpointercapture=b.onpointerup=b.onpointercancel=()=>{held.delete(code);delete b.dataset.down;};
    b.onclick=e=>{if(e.detail===0) {pressed.add(code);ctx.canvas.focus({preventScroll:true});}};
    return b;
  }
  const map=button(nav,"KeyM",words.map,"","tile");
  const plot=make("canvas","",map);
  const draw=plot.getContext("2d")!;
  make("span","mapkey",map,"M");
  const coarse=doc.defaultView?.matchMedia("(pointer:coarse)").matches;
  const view=button(help,"KeyC",words.camera,coarse?"":"C","",true);
  const returnToRoad=button(help,"KeyR",words.recover,coarse?"":"R","",true);
  if(coarse) {
    function pictogram(parent:HTMLElement,d:string) {
      const ns="http://www.w3.org/2000/svg",icon=doc.createElementNS(ns,"svg");
      icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");
      const path=doc.createElementNS(ns,"path");path.setAttribute("d",d);
      path.setAttribute("stroke","currentColor");path.setAttribute("fill","none");
      path.setAttribute("stroke-width","1.9");path.setAttribute("stroke-linejoin","round");
      icon.appendChild(path);parent.insertBefore(icon,parent.firstChild);
    }
    pictogram(view,"M3 7H7L9 4H15L17 7H21V20H3Z M16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13Z");
    pictogram(returnToRoad,"M3 3V10H10 M3.5 10A9 9 0 1 1 6 19 M9 17L11 11 M15 17L13 11");
  }
  button(left,"KeyA",words.left,"◀");button(left,"KeyD",words.right,"▶");
  button(right,"Space",words.park,"P");button(right,"KeyS",words.brake,"▼");button(right,"KeyW",words.gas,"▲","go");
  const use=button(root,"KeyE",words.use,"","use");
  const marker=make("div","stamp");marker.setAttribute("aria-hidden","true");
  ctx.hud.appendChild(root);
  let large=false,last=-1,reverse=0,service=false;
  const down=(code:string)=>pressed.delete(code)||held.has(code)||input.down(code);
  const edge=(code:string)=>pressed.delete(code)||input.pressed(code);
  function reset() {
    pressed.clear();held.clear();input.reset(); reverse=0;service=false;
    for(const b of root.querySelectorAll("[data-down]")) b.removeAttribute("data-down");
  }
  ctx.canvas.addEventListener("worldcontrolreset",reset,{signal:ctx.signal});
  function read(dt:number) {
    if(edge("KeyM")) {large=!large;nav.toggleAttribute("data-large",large);last=-1;}
    const change=edge("KeyC"),drag=input.drag();
    const up=down("KeyW")||down("ArrowUp"),back=down("KeyS")||down("ArrowDown");
    const turn=Number(down("KeyD")||down("ArrowRight"))-Number(down("KeyA")||down("ArrowLeft"));
    // Keep a braking press latched through zero. In particular a stutter
    // in the frame that finally stops the wheels must not become reverse.
    if(!back) service=false;
    else if(reverse===0&&Math.abs(car.speed)>.4) service=true;
    reverse=back&&!service&&car.speed<.4?reverse+dt:0;
    const brake=(back&&reverse<.46)||(up&&car.speed<-.38);
    const command:Drive={throttle:brake?0:up?1:back?-.69:0,steer:turn,brake:brake?1:0,
      handbrake:down("Space"),interact:edge("KeyE"),recover:edge("KeyR")};
    return {command,change,drag};
  }
  function chart() {
    const w=large?640:360,h=large?828:360,size=large?.418:.82;
    if(plot.width!==w||plot.height!==h) {plot.width=w;plot.height=h;}
    const yaw=large?0:car.yaw,c=Math.cos(yaw),s=Math.sin(yaw),x0=large?50:car.position.x,z0=large?-649:car.position.z;
    const project=(x:number,z:number)=>[w*.5+size*((x-x0)*c-(z-z0)*s),h*(large?.5:.625)+size*((z-z0)*c+(x-x0)*s)] as [number,number];
    draw.clearRect(0,0,w,h);draw.save();draw.beginPath();
    if(large) draw.rect(0,0,w,h); else draw.arc(w/2,h/2,w/2-4,0,Math.PI*2);
    draw.fillStyle=large?"#0e2136f7":"#0e2135d9";draw.fill();draw.lineWidth=2;draw.strokeStyle="#e1f3ff8a";draw.stroke();draw.clip();
    draw.beginPath();
    for(let j=-2000;j<900;j+=100) {
      draw.moveTo(...project(j,-2000));draw.lineTo(...project(j,900));
      draw.moveTo(...project(-900,j));draw.lineTo(...project(900,j));
    }
    draw.strokeStyle="#5d789b55";draw.lineWidth=1;draw.stroke();
    draw.beginPath();draw.ellipse(...project(-154,-112),112*size,225*size,yaw,0,Math.PI*2);
    draw.fillStyle="#21577c";draw.fill();
    for(const id of roadIds) {
      draw.beginPath();
      for(const p of roads[id].nodes) draw.lineTo(...project(p.x,p.z));
      draw.strokeStyle=id==="ridge"?"#a5b2ca":id==="pass"&&state.slide?"#c5765a":"#deedf7";
      draw.lineWidth=large?4:8;draw.lineJoin="round";draw.stroke();
    }
    const target=shift.objective();
    for(const key of places) {
      if(key==="slide"&&!state.slide ||key==="crew"&&state.crew) continue;
      const v=sites[key], [x,y]=project(v.x,v.z);
      const col=key==="slide"?"#ff4c2f":key===target?"#ffad58":(key==="tram"&&state.tramTime>=0||key==="relay"&&state.relay)?"#72eac5":"#fcfbf4";
      draw.beginPath();draw.arc(x,y,large?16:21,0,Math.PI*2);
      draw.fillStyle=col;draw.fill();draw.strokeStyle="#081822";draw.lineWidth=3;draw.stroke();
      draw.fillStyle="#0c1930";draw.font=large?"bold 25px system-ui":"bold 32px system-ui";draw.textAlign="center"; draw.textBaseline="middle";draw.fillText(icon[key],x,y);
      if(large) {
        draw.fillStyle=col;draw.font="bold 19px system-ui";
        draw.textAlign=key==="tram"||key==="crew"?"right":"left";
        const start=x+(draw.textAlign==="right"?-23:23);
        draw.strokeStyle="#081929";draw.lineWidth=5;const space=(draw.textAlign==="right"?start:w-start)-12;draw.strokeText(words[key],start,y,space);draw.fillText(words[key],start,y,space);
      }
    }
    draw.translate(...project(car.position.x,car.position.z));draw.rotate(yaw-car.yaw);
    draw.beginPath();draw.moveTo(0,-21);draw.lineTo(-13,14);draw.lineTo(0,9);draw.lineTo(13,14);draw.closePath();
    draw.strokeStyle="#fff";draw.lineWidth=4;draw.fillStyle="#ec4522";draw.fill();draw.stroke();
    draw.restore();
    if(!large&&target) {
      const v=sites[target];
      const head=Math.atan2(v.x-x0,z0-v.z)+yaw;
      draw.save();draw.translate(180,180);draw.rotate(head);draw.fillStyle="#ffac57";draw.beginPath();
      draw.moveTo(0,-179);draw.lineTo(13,-153);draw.lineTo(-13,-153);draw.fill();draw.restore();
    }
  }
  function put(el:HTMLElement,v:string) { if(el.textContent!==v) el.textContent=v; }
  function update() {
    const p=car.position,job=shift.action(),target=shift.objective(),v=Math.abs(car.speed);
    put(velocity,(car.speed<-.45?"−":"")+Math.round(v*3.6));
    if(state.time-last<.08&&last>=0) return;
    last=state.time;
    put(time,"VAL SEREIN   "+clock(state.time)+"  /  ");
    put(temp,!state.delivered?state.temperature.toFixed(1)+" °C":"✦ "+state.rescued);
    temp.style.color=state.temperature<2.7&&!state.delivered?"#ff9069":"#fff7e2";
    const destination=target&&sites[target];
    put(place,!state.delivered?words.med:target?words[target]:words.win);
    put(metres,destination?Math.round(gap(p,destination))+" m":"");
    gauge.style.transform="scaleX("+clamp(.06+v/28)+")";
    const ice=car.wheels.some(w=>w.surface==="blackIce"||w.surface==="ice");
    const stop=state.stopDistance>.1&&v<1;
    const road=shift.road;
    const sign=Math.sign(Math.cos(car.yaw+road.yaw)*car.speed);
    const station=freezeStation(road.s,road.offset);
    const entry=road.id==="valley"&&road.distance<5.5&&!ice&&v>.19?
      Math.min(...icePatches.map(([a,b])=>sign>0?a-station:station-b).filter(n=>n>=0)):Infinity;
    const ahead=entry<Math.max(14,v*1.29);
    put(surface,ice?words.ice:"");
    surface.hidden=!ice;
    put(data,stop?words.stopping+"  "+state.stopDistance.toFixed(1)+" m":
      ahead?"⚠ "+words.ice+"  "+Math.ceil(entry)+" m":"");
    data.hidden=!stop&&!ahead;
    const call=shift.notice,blade=shift.bladeAhead;
    radio.hidden=!call&&!blade;
    if(blade) put(radio,"⚠  "+words.blade);
    else if(call) put(radio,"▥  "+words[call]);
    directions.hidden=state.time>5;
    use.hidden=!job;
    if(job) {
      const action=job==="crew"?words.crewAction:job==="tram"?words.tramAction:job==="relay"?words.relayAction:words[job];
      const label=state.work>0?action+"  "+Math.ceil(state.work)+" s":v>1.6?words.stop+"  ·  "+action:(coarse?"":"E  /  ")+action;
      put(use,label);use.setAttribute("aria-label",label);
    }
    marker.hidden=true;
    if(destination&&!job&&!large&&gap(p,destination)<134) {
      const yaw=Math.atan2(destination.x-p.x,p.z-destination.z);
      const diff=angle(yaw+car.yaw);
      if(Math.abs(diff)<.48&&target) {
        marker.hidden=false;marker.style.left=(50+diff*78)+"%";put(marker,icon[target]);
      }
    }
    chart();
  }
  return {read,update,reset,dispose(){input.dispose();root.remove();}};
}
