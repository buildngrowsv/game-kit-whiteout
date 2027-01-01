import { Vector3 } from "three";
import type { WorldContext, WorldState } from "../../src/lib/game-studio/worlds/contract";
import { FourWheelCar, type CarInput } from "../../src/lib/game-studio/worlds/motion/vehicle";
import { clamp, gap, inGallery, nearestRoad, roadAt, roads, sites, type Site } from "./district";
import { barriers, cellStorm, collide, drivingHeight, ploughStop, roadProbe, slideBank, slideS, slideTime, type Circle } from "./surface";
import { Trail } from "./traces";
import { trafficAt } from "./spillway";
import { returningPlough } from "./spillway/traffic";

export type Action = "handoff"|"crew"|"tram"|"relay"|"return"|"heat"|"warm"|"switch"|"patrol";
export type News = "dispatch"|"avalanche"|"clear"|"onboard"|"evacuated"|"safe"|"cold"|"restored"|"win"|"recovered"|"powered"|"delayed";
export type Drive = CarInput & {interact?:boolean; recover?:boolean};
export type Dispatch = {
  passBy:"legacy"|"waiting"|"braking"|"hit"|"yielded"|"clear";
  time:number; plough:number; started:boolean; tramTime:number; crew:boolean; delivered:boolean; relay:boolean;
  returned:boolean; called:boolean; rescued:number; temperature:number; arrival:number; slide:boolean;
  warmed:boolean; brakeStart:number; stopDistance:number; shift:number; cargo:number; cargoRate:number; work:number;
  // 0: no patrol, 1: collect a party at lodge, 2: upper station, 3: infirmary
  patrol:number; trips:number; lastImpact:number; checkpointAt:number;
};
function fresh():Dispatch {
  return {passBy:"waiting",time:0,plough:180,started:false,tramTime:-1,crew:false,delivered:false,relay:false,returned:false,called:false,
    rescued:0,temperature:6.5,arrival:-1,slide:false,warmed:false,brakeStart:-1,stopDistance:0,shift:0,
    cargo:0,cargoRate:0,work:0,patrol:0,trips:0,lastImpact:-10,checkpointAt:0};
}
function restore(value:unknown):Dispatch|null {
  if(!value||typeof value!=="object") return null;
  const row=value as Record<keyof Dispatch,unknown>,state=fresh();
  for(const key of Object.keys(state) as (keyof Dispatch)[]) {
    const v=row[key];
    if(key==="passBy") {
      if(v===undefined) {state.passBy="legacy";continue;}
      if(!["legacy","waiting","braking","hit","yielded","clear"].includes(String(v))) return null;
    }
    if(typeof v!==typeof state[key] || (typeof v==="number"&& (!Number.isFinite(v)||Math.abs(v)>1e9))) return null;
    Object.assign(state,{[key]:v});
  }
  if(state.temperature<.1||state.temperature>7||state.time<0||state.tramTime>state.time||
    state.plough<0||state.plough>roads.valley.length+roads.pass.length||
    state.patrol<0||state.patrol>3||!Number.isInteger(state.patrol)||
    (state.crew&&!state.delivered)||(state.returned&&!state.crew)) return null;
  return state;
}
type Radio = {id:News;until:number};
export function createShift(ctx:Pick<WorldContext,"resume"|"config"|"checkpoint"|"emit"|"cue"|"seed">,fixed:Circle[]) {
  const saved=ctx.resume;
  const prior=saved?.edition===1 && saved.seed===ctx.seed ? restore(saved.dispatch):null;
  const state=prior??fresh(),trail=new Trail(),near=barriers(fixed);
  const snowLine=Number(ctx.config.snowLine);
  const tyres=ctx.config.tyres==="studs"?"studs":"winter";
  const car=new FourWheelCar(roadProbe(snowLine,state),{tyres,suspensionAxis:"vertical",wheelbase:2.4,radius:.32,track:1.44,
    trackLimit:29,maxSpeed:29,acceleration:5.2,mass:1148,centreHeight:.652});
  if(prior && car.restore(saved?.car) && Math.abs(car.position.x)<930 && car.position.z>-1890 && car.position.z<530) {
    trail.read(saved?.traces,saved?.cut);
  } else {
    Object.assign(state,fresh());
    car.reset(new Vector3(.82,0,0),0);
  }
  const p=car.position;
  let radio:Radio|null=null,dirty=false;
  let road=nearestRoad(p.x,p.z);
  let nearest:Site|null=null, distance=Infinity;
  let weather=cellStorm(p.x,p.z,state.time),collision=0;
  const dist=(id:Site)=>gap(p,sites[id]);
  const stops:Site[]=["clinic","crew","tram","relay","home","lodge"];
  function locate() {
    nearest=null; distance=Infinity;
    for(const id of stops) {
      const m=dist(id);
      if(m<distance) {nearest=id; distance=m;}
    }
  }
  locate();
  function snapshot():WorldState {
    return {edition:1,seed:ctx.seed,dispatch:{...state},car:car.snapshot(),traces:trail.pack(),cut:trail.cut,
      road:road.id,surface:car.wheels[0].surface,tyres,snowLine,dispatchSite:ctx.config.dispatch,
      // Preserve the FL/FR/RL/RR boundary through a diagonal seam. These
      // readings are derived on every solve, including after loading a save.
      wheelSurfaces:car.wheels.map(w=>w.surface),
      patches:car.wheels.map(w=>({position:w.point.toArray(),normal:w.normal.toArray(),hubOffset:w.hubOffset,contact:w.contact})),
      speed:car.speed,travellers:state.rescued};
  }
  function say(id:News) {
    radio={id,until:state.time+6};
    ctx.cue("radio",{intensity:state.relay?.06:.22+weather*.78});
  }
  function event(action:string) {
    dirty=true;
    ctx.emit("choice",{action,at:state.time,road:road.id,temperature:state.temperature,travellers:state.rescued});
  }
  function objective():Site|null {
    if(!state.delivered) return "clinic";
    if(!state.crew) return "crew";
    if(!state.returned) return "home";
    if(state.patrol) return state.patrol===1?"lodge":state.patrol===2?"relay":"clinic";
    if(state.tramTime<0) return "tram";
    if(!state.relay) return "relay";
    return "home";
  }
  function action():Action|null {
    if(distance>20 || !nearest) return null;
    if(nearest==="clinic"&&!state.delivered) return state.temperature<2?"warm":"handoff";
    if(nearest==="tram"&&state.tramTime<0) return "tram";
    if(nearest==="crew"&&state.delivered&&!state.crew) return "crew";
    if(nearest==="relay"&&!state.relay) return "relay";
    if(nearest==="home"&&state.crew&&!state.returned) return "return";
    if(!state.delivered && (nearest==="home"||nearest==="lodge"||nearest==="tram")&&state.temperature<5.9) return "heat";
    if(state.returned && nearest===objective() && (state.patrol||nearest==="home")) return state.patrol?"switch":"patrol";
    return null;
  }
  function act(job:Action) {
    event(job);
    switch(job) {
      case "heat": case "warm": state.temperature=6.5; state.warmed=true; say("safe"); break;
      case "handoff":
        state.arrival=state.time; state.delivered=true; state.cargo=0; state.cargoRate=0;
        ctx.cue("clinic"); say("evacuated"); break;
      case "crew": state.crew=true; state.rescued+=2; say("onboard"); break;
      case "tram": state.tramTime=0; state.rescued+=6; ctx.cue("tram"); say("powered"); break;
      case "relay": state.relay=true; say("restored"); break;
      case "return":
        state.returned=true; say("win"); ctx.emit("win",{seconds:state.time,arrival:state.arrival,
          rescued:state.rescued,tyres,snowLine,warmed:state.warmed}); break;
      case "patrol": state.patrol=1; say("dispatch"); break;
      case "switch":
        if(state.patrol===3) { state.patrol=0; state.trips++; state.rescued+=3; say("win"); }
        else { state.patrol++; say("onboard"); }
        break;
    }
  }
  function recover() {
    // Find a free patch in the direction of travel, without dropping through the hillside,
    // crossing a closure, or discarding the run, tracks or previous calls.
    const {id,s,yaw}=road;
    // A corner hit can spin the hatch through 180°. During the opening
    // rescue return the driver to the through lane, clear of the blade.
    const spun=id==="valley"&&s<40&&state.passBy==="hit"&&!state.delivered&&state.time-state.lastImpact<9;
    const sign=spun||Math.cos(yaw+car.yaw)>0?1:-1;
    const moving=trafficAt(state.time,state.slide,state.plough,state.passBy==="legacy");
    for(const delta of [0,-6,6,-12,12,-22,22,-32,32]) {
      const candidate=clamp(s+delta,1,roads[id].length-1);
      if(id==="pass"&&state.slide && ((s-slideS)*(candidate-slideS)<0||Math.abs(candidate-slideS)<10)) continue;
      const target=roadAt(id,candidate,sign*1.18);
      if(near(target).concat(moving).some(o=>gap(o,target)<o.r+2.15)) continue;
      car.reset(new Vector3(target.x,target.y,target.z),-target.yaw+(sign<0?Math.PI:0));
      state.brakeStart=-1; state.work=0; trail.cut=true; state.shift++;
      event("recover"); say("recovered"); return;
    }
    say("delayed");
  }
  function advanceWeather(dt:number) {
    const t=state.time;
    if(state.tramTime>=0) state.tramTime+=dt;
    const previous=state.slide;
    const clearedAt=state.tramTime>=0?Math.min(158,t-state.tramTime+28):158;
    state.slide=t>=slideTime && t<clearedAt;
    const limit=state.slide?ploughStop:roads.valley.length+roads.pass.length-10;
    state.plough=Math.min(limit,state.plough+dt*(state.slide?6:6.8));
    if(state.slide!==previous) {say(state.slide?"avalanche":"clear"); event(state.slide?"slide":"cleared");}
    if(!state.called && (ctx.config.dispatch==="ridge" ?
      road.id==="ridge"&&road.s>85&&road.distance<18 :
      road.id==="valley"&&road.s>92&&road.distance<14)) {
      state.called=true; say("dispatch"); event("radio");
    }
    weather=cellStorm(p.x,p.z,t);
    if(!state.delivered) {
      const before=state.temperature;
      // Insulation slows cooling under cover. Wind and elevation draw off heat.
      const loss=(inGallery(road)?.004:.009+weather*.009+Math.max(0,p.y)*.00011+Math.abs(car.speed)*.00028);
      state.temperature=clamp(before-dt*loss,.25,6.5);
      if(before>2.65 && state.temperature<=2.65) say("cold");
    }
  }
  function bladeContact(o:Circle,impulse:number) {
    if(o.vehicle!=="returnPlough"||state.passBy==="hit"||state.passBy==="legacy"||impulse<.25) return;
    state.passBy="hit"; event("bladeContact");
  }
  function approaching() {
    if(state.passBy!=="waiting"&&state.passBy!=="braking") return false;
    const truck=returningPlough(state.time,state.plough,false);
    if(!truck||gap(p,truck.blade)>32) return false;
    // The inner wing reaches the bumper before the truck is past. Keep
    // the oncoming warning until its rear wheels clear this car as well.
    return Math.cos(car.yaw+truck.yaw)<-.06;
  }
  function step(input:Drive,dt:number) {
    if(!state.started && (input.throttle||input.brake||input.interact||input.recover||input.handbrake||input.steer)) {
      state.started=true; ctx.emit("start",{tyres,snowLine}); dirty=true;
    }
    if(!state.started) return;
    state.time+=dt;
    advanceWeather(dt);
    const speed=Math.abs(car.speed);
    const work=state.work>0;
    if(input.recover) recover();
    if((input.brake||input.handbrake)&&speed>1 && state.brakeStart<0) state.brakeStart=car.distance;
    if(state.brakeStart>=0 && (speed<.32||(!input.brake&&!input.handbrake))) {
      if(speed<.32) state.stopDistance=car.distance-state.brakeStart;
      state.brakeStart=-1;
    }
    if(state.passBy==="waiting" && (input.brake||input.handbrake) && speed<2.2) state.passBy="braking";
    const turn=car.yawRate;
    const surge=weather*(inGallery(road)?0:.4+clamp(p.y/80));
    const wind=surge*Math.sin(state.time*1.73)*Math.min(1,speed*.12);
    let strike=0;
    // The chassis can move by a tyre width when the plough catches it.
    // Resolve the hit before the final suspension and trail samples, so
    // the visible hubs and the newly cut grooves share one contact point.
    car.step(work?{brake:1}:input,dt,()=>{
      car.velocity.x+=wind*dt*.68;
      strike=Math.max(collide(car,near(p)),collide(car,trafficAt(state.time,state.slide,state.plough,state.passBy==="legacy"),bladeContact),
        state.slide?collide(car,slideBank):0);
      road=nearestRoad(p.x,p.z);
      const floor=drivingHeight(p.x,p.z,road);
      if(p.y<floor-.24) { p.y=floor; car.velocity.y=Math.max(0,car.velocity.y); }
    });
    if(state.passBy==="waiting"||state.passBy==="braking") {
      const truck=returningPlough(state.time,state.plough,false);
      if(!truck || (p.x-truck.x)*Math.sin(truck.yaw)-(p.z-truck.z)*Math.cos(truck.yaw)<-5.6) {
        state.passBy=state.passBy==="braking"?"yielded":"clear";
        event(state.passBy==="yielded"?"bladeYield":"bladeClear");
      }
    }
    collision=clamp(collision-dt*2);
    if(strike>2.5 && state.time-state.lastImpact>.8) {
      state.lastImpact=state.time;
      collision=clamp(strike/12);
      ctx.cue("impact",{intensity:collision,position:[p.x,p.y,p.z]});
      if(!state.delivered) {
        state.temperature=Math.max(.25,state.temperature-.14*collision);
        state.cargoRate+=collision*(Math.sin(state.time)>0?.7:-.7);
      }
    }
    if(!state.delivered) {
      state.cargoRate+=(-31*state.cargo-5.4*state.cargoRate+turn*car.speed*.31+wind*.35)*dt;
      state.cargo=clamp(state.cargo+state.cargoRate*dt,-.152,.152);
    }
    if(Math.abs(p.x)>800||p.z>460||p.z< -1810||p.y< -100) recover();
    // Old western lane has a narrow packed rut outside the ploughed line.
    if(road.id==="lake"&&road.s>250&&road.s<530&&Math.abs(road.offset+1.2)<.32) {
      car.velocity.addScaledVector(rut.set(Math.cos(road.yaw),0,Math.sin(road.yaw)),dt*(-3*(road.offset+1.2)+Math.sin(road.s*3)*.9)*clamp(speed/4));
    }
    trail.record(car); locate();
    const job=action();
    if(!job||speed>1.6) state.work=0;
    else if(work) {
      state.work=Math.max(0,state.work-dt);
      if(!state.work) act(job);
    } else if(input.interact) {
      if(job==="warm"||job==="heat"||job==="tram"||job==="relay") state.work=job==="warm"?6:3;
      else act(job);
    }
    if(dirty||state.time-state.checkpointAt>=5) {
      dirty=false; state.checkpointAt=state.time; ctx.checkpoint(snapshot());
    }
  }
  const rut=new Vector3();
  return {car,state,trail,step,snapshot,objective,action,dist,snowLine,tyres,
    get bladeAhead(){return approaching();},get weather(){return weather;},get near(){return nearest;},get road(){return road;},get collision(){return collision;},
    get notice(){return radio && state.time<radio.until?radio.id:null;},
  };
}
export type Shift=ReturnType<typeof createShift>;
