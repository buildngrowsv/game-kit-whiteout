import * as T from "three";
import type { CreateWorld, WorldContext } from "../../src/lib/game-studio/worlds/contract";
import { createCellStream, watchWorldQuality } from "../../src/lib/game-studio/worlds/engine";
import { loadRescue } from "../../src/lib/game-studio/worlds/art";
import { createHighcountry, loadHighcountryCell, naturalColliders } from "./highcountry";
import { winterGear } from "./winter";
import { createSpillway, ploughPose } from "./spillway";
import { angle, clamp, inGallery, lerp, nearestRoad } from "./district";
import { barriers, drivingHeight } from "./surface";
import { returningPlough } from "./spillway/traffic";
import { createShift, type Shift, type Drive } from "./shift";
import { addTraces } from "./traces";
import { addHighways } from "./carriageway";
import { setSky } from "./squall";
import { fitOptics } from "./optics";
import { dashboard } from "./guide";

function sound(ctx:WorldContext,shift:Shift) {
  const {car,state}=shift;
  let next=-1, lastS=state.plough,lastTime=state.time;
  if(state.tramTime>=0) ctx.cue("tram",{intensity:0});
  else if(!state.delivered) ctx.cue("drive");
  if(state.delivered) ctx.cue("clinic",{intensity:0});
  return (command:Drive)=>{
    if(state.time<next) return;
    next=state.time+.082;
    const speed=clamp(Math.abs(car.speed)/28);
    const surface=car.wheels.reduce((sum,w)=>sum+(w.surface==="wet"?.035:w.surface==="slush"?.46:.96),0)/4;
    ctx.cue("motor",{intensity:speed,position:[car.position.x,car.position.y+.62,car.position.z]});
    const truck=ploughPose(state.plough);
    const ice=car.wheels.reduce((sum,w)=>sum+(w.surface==="blackIce"?.25:0),0);
    ctx.cue("ice",{intensity:surface});
    const road=shift.road;
    const shelter=road.id==="valley"?clamp(Math.min(road.s-39.5,212.5-road.s)/5):0;
    const pier=inGallery(road)?clamp((Math.abs((road.s-42)%12-6)-3.5)/2.5):0;
    ctx.cue("gallery",{intensity:shelter});
    ctx.cue("pier",{intensity:pier});
    ctx.cue("blackIce",{intensity:ice});
    const travel=(state.plough-lastS)/Math.max(.001,state.time-lastTime);
    lastS=state.plough;lastTime=state.time;
    ctx.cue("plough",{position:[truck.x,truck.y+1,truck.z],intensity:clamp(Math.abs(travel)/6.9)});
    const other=returningPlough(state.time,state.plough,state.passBy==="legacy");
    if(other) ctx.cue("returnBlade",{position:[other.blade.x,other.blade.y+.14,other.blade.z]});
    ctx.cue("returnPlough",other?{position:[other.x,other.y+1,other.z],intensity:clamp(Math.abs(other.speed)/6.9)}:{stop:true});
    ctx.cue("reverse",{intensity:car.speed<-.2?1:0});
    ctx.cue("brake",{intensity:clamp(command.brake||Number(!!command.handbrake))});
    ctx.cue("cargo",{intensity:clamp(Math.abs(state.cargo)/.152),stop:state.delivered});
    ctx.cue("throttle",{intensity:Math.abs(command.throttle??0)});
    ctx.cue("slip",{intensity:Math.max(...car.wheels.map(w=>w.slip))});
    ctx.cue("wind",{intensity:inGallery(shift.road)?.025:clamp(.13+.4*speed+.52*shift.weather)});
    if(!state.delivered&&state.tramTime<0)
      ctx.cue("pulse",{intensity:clamp(.1+speed*.47+shift.weather*.4+(state.slide?.18:0))});
  };
}

function readPose({car,state}:Shift) {
  return {p:car.position.clone(),yaw:car.yaw,pitch:car.pitch,roll:car.roll,speed:car.speed,t:state.time,cargo:state.cargo,
    plough:state.plough,patches:car.wheels.map(w=>({p:w.point.clone(),load:w.loadRatio})),
    spin:car.wheels.map(w=>w.spin),spring:car.wheels.map(w=>w.hubOffset),steer:car.wheels.map(w=>w.steer)};
}

const create:CreateWorld=async ctx=>{
  const {scene,camera}=ctx;
  const texture=new T.TextureLoader();
  const [hero,tile,cloud,sluice,cirque]=await Promise.all([loadRescue(ctx),texture.loadAsync(ctx.asset("tarmac")),texture.loadAsync(ctx.asset("serein")),
    texture.loadAsync(ctx.asset("sluice")),texture.loadAsync(ctx.asset("cirque"))]);
  if(ctx.signal.aborted) {hero.dispose();tile.dispose();cloud.dispose();sluice.dispose();cirque.dispose();ctx.signal.throwIfAborted();}
  const focus=new T.Vector3();
  const sky=setSky(ctx,cloud,focus);
  const land=createHighcountry(scene,Number(ctx.config.snowLine),cirque);
  const unwatch=watchWorldQuality(ctx,land.setQuality);
  const route=addHighways(scene,tile,Number(ctx.config.snowLine));
  const cargo=hero.root.getObjectByName("cargo");
  const towns=createSpillway(scene,sluice,Number(ctx.config.snowLine),cargo);
  const solid=[...towns.colliders,...naturalColliders()];
  const near=barriers(solid),rails=barriers(route.colliders);
  const shift=createShift(ctx,solid.concat(route.colliders));
  const {car,state}=shift;
  const stream=createCellStream({scene,cellSize:40,signal:ctx.signal,load:cell=>loadHighcountryCell(cell,cirque),height:drivingHeight,
    near:53,mid:99,far:148,lookAhead:1.25,maxBytes:14*1024*1024,maxCells:68,maxConcurrent:3});
  const guide=dashboard(ctx,shift);
  const mix=sound(ctx,shift);
  const marked=addTraces(scene,shift.trail,tile,shift.snowLine);
  const reduced=ctx.canvas.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion:reduce)").matches;
  scene.add(hero.root);
  const tread=winterGear(hero.root,tile,shift);
  const reflect=fitOptics(hero.root.getObjectByName("body")??hero.root,tile);
  const driver=hero.root.getObjectByName("driverHead");
  const chase=new T.Vector3(),target=new T.Vector3(),axis=new T.Vector3(),right=new T.Vector3(),probe=new T.Vector3();
  let mode=0, orbit=0, elevation=0, lastDrag=-5, displayTime=state.time;
  let follow=car.yaw,prevFollow=follow,brake=false,previous=readPose(shift);
  let width=0,height=0,clearance=0,lensTime=state.time;
  let glance=0,lastGlance=0;
  camera.near=.095;camera.far=5200;camera.fov=51;camera.updateProjectionMatrix();

  function cameraStep(now:number,yaw:number,pitch:number,speed:number) {
    const view=lerp(prevFollow,follow,now)+orbit+(mode===3?Math.PI:0);
    const portrait=width<height;
    const {id,s}=shift.road;
    const u=id==="valley"?clamp(Math.min(s-27,226-s)/15):0;
    const shelter=u*u*(3-2*u);
    const lift=mode===2?lerp(6.55,2.89,shelter):mode===1?1.26:mode===3?2.08:portrait?3.23:1.936;
    const dist=(mode===2?lerp(10.4,6.2,shelter):mode===1?5.13:mode===3?5.86:5.59)+clamp(Math.abs(speed)/21)*(mode===3?.46:1.45)+(portrait?2.7:0);
    const time=lerp(previous.t,state.time,now);
    const rig=returningPlough(time,state.plough,state.passBy==="legacy");
    const lateral=Math.abs(Math.sin(orbit));
    // Settle closer to the driver as the oncoming vehicle occupies our
    // shoulder. Keep the wing end above and to the left of the roof box.
    // The boom follows their physical separation through a stop or retreat.
    let passing=0;
    if(rig&&mode===0&&rig.speed>0&&!reduced&&Math.hypot(focus.x-rig.x,focus.z-rig.z)<43) {
      const dx=focus.x-rig.x,dz=focus.z-rig.z;
      const c=Math.cos(rig.yaw),s=Math.sin(rig.yaw);
      const along=dx*s-dz*c;
      const near=clamp((37-along)/18)*clamp((along+24)/17);
      const across=clamp((15-Math.abs(dx*c+dz*s))/7);
      passing=near*near*(3-2*near)*across*(1-lateral)*clamp(-Math.cos(yaw+rig.yaw)*1.5);
    }
    const side=mode===0?(portrait?.78:1.36)*(1-lateral)*(1-shelter)*(1-passing*1.211):0;
    axis.set(-Math.sin(view),0,-Math.cos(view));
    right.set(Math.cos(view),0,-Math.sin(view));
    const slope=Math.sin(pitch)*Math.cos(view-yaw);
    chase.copy(focus).addScaledVector(axis,-dist).addScaledVector(right,side);
    chase.y+=lift+elevation*dist-slope*dist*.65+passing*(portrait?.18:.412);
    // Shorten the boom before an orbit can carry the lens into a pier, tree or snowbank.
    target.copy(focus);target.y+=1.06;
    // The plough can cross the boom during a spin. Sweep its cab against
    // the focus-to-lens segment, reserving room for the shoulder and beacon.
    // Never move the truck or turn off its depth test for a clear view.
    let liftOver=0;
    if(rig&&Math.abs(focus.x-rig.x)<26&&Math.abs(focus.z-rig.z)<26) {
      const dx=chase.x-focus.x,dz=chase.z-focus.z;
      const length2=Math.max(1,dx*dx+dz*dz);
      for(const part of rig.colliders) {
        const f=clamp(((part.x-focus.x)*dx+(part.z-focus.z)*dz)/length2);
        if(f<.07)continue;
        const dist=Math.hypot(focus.x+dx*f-part.x,focus.z+dz*f-part.z);
        const coverage=clamp((part.r+1.03-dist)/1.13)*clamp((f-.07)*5.5);
        const required=part.r>.88?3.94:1.84;
        liftOver=Math.max(liftOver,coverage*Math.min(6.94,1.06+(required-1.06)/Math.max(.25,f)));
      }
    }
    const interval=Math.max(0,time-lensTime);
    lensTime=time;
    clearance=Math.max(liftOver,clearance*Math.exp(-4.04*interval));
    chase.y=Math.max(chase.y,focus.y+clearance);
    let aboveRail=0;
    for(let k=2;k<=15;k++) {
      const t=k/15;
      probe.lerpVectors(target,chase,t);
      // A single centre ray can miss half a pier at the edge of the body
      // silhouette. Probe the full tapered corridor back to the rear glass.
      const margin=.25+.71*(1-t);
      if(rails(probe).some(o=>(probe.x-o.x)**2+(probe.z-o.z)**2<(o.r+.42)**2)) {
        aboveRail=Math.max(aboveRail,(1.08-.29*(1-t))/t);
      }
      if(near(probe).some(o=>(probe.x-o.x)**2+(probe.z-o.z)**2<(o.r+margin)**2)) {
        chase.lerpVectors(target,chase,Math.max(.34,t-.086)); break;
      }
    }
    chase.y=Math.max(chase.y,drivingHeight(chase.x,chase.z)+.57,
      focus.y+Math.min(aboveRail,3.13));
    const cameraRoad=nearestRoad(chase.x,chase.z);
    if(inGallery(cameraRoad)) chase.y=Math.min(chase.y,cameraRoad.y+3.43);
    if(!reduced) chase.y+=shift.collision*.086*Math.sin(state.time*73)+.006*Math.sin(state.time*29)*clamp(Math.abs(speed)/12);
    camera.position.copy(chase);
    const look=mode===2?5.6:mode===1?8.4:10;
    target.copy(focus).addScaledVector(axis,look).addScaledVector(right,side*.475);
    target.y+=(mode===2?.54:mode===1?1.31:1.16)+slope*look*.72-elevation*look*.64;
    if(orbit!==0) target.y+=elevation*.48;
    // The boom retracts beside a pier. Aim through the cabin on short and
    // broadside views so that the patch of road under each tyre remains in frame.
    const short=clamp((dist-Math.hypot(chase.x-focus.x,chase.z-focus.z))*.4);
    const reframe=Math.max(lateral**4*.82,short,clamp((clearance-lift)*.25)*.79);
    probe.copy(focus);probe.y+=.9;
    target.lerp(probe,reframe);
    camera.lookAt(target);camera.updateMatrixWorld();
  }

  return {
    resize(w,h) {
      width=w;height=h;camera.fov=w<h?66:51;camera.updateProjectionMatrix();
    },
    step(dt) {
      previous=readPose(shift);prevFollow=follow;
      lastGlance=glance;
      const {change,drag,command}=guide.read(dt);
      if(change) {mode=(mode+1)%4;orbit=elevation=0;}
      if(drag.x||drag.y) {
        orbit=angle(orbit-drag.x*2*Math.PI/Math.max(410,width));
        elevation=clamp(elevation+drag.y*.0038,-.17,.56);
        lastDrag=displayTime;
      }
      shift.step(command,dt);
      sky.step(shift,dt);
      route.step(shift,dt);
      displayTime+=dt;
      if(displayTime-lastDrag>2&&Math.abs(car.speed)>2) {
        orbit*=Math.exp(-dt*3);elevation*=Math.exp(-dt*3);
      }
      brake=!!(command.handbrake||command.brake||state.work);
      mix(command);
      // Check the wing mirror while backing, turn briefly towards an
      // approaching blade and return to the bend. The neck lags the eyes.
      const checkMirror=clamp(-car.speed*.56);
      const headTurn=-.71*checkMirror+(1-checkMirror)*(shift.bladeAhead?.241:0);
      glance+=clamp((headTurn-glance)*(1-Math.exp(-dt*6.82)),-2.19*dt,2.19*dt);
      if(previous.p.distanceTo(car.position)>1.8||command.recover) {
        previous=readPose(shift);
        follow=prevFollow=car.yaw;orbit=elevation=clearance=glance=lastGlance=0;
      } else {
        // In the wet the tail can swing further than the direction of
        // travel. Follow the contact path for a moment before settling.
        const pace=clamp((car.speed-2)/7);
        const travel=Math.atan2(-car.velocity.x,-car.velocity.z);
        const drift=clamp(angle(travel-car.yaw),-.34,.34);
        const look=car.yaw+drift*pace*(reduced?.34:.65);
        follow+=angle(look-follow)*(1-Math.exp(-dt*lerp(7.8,4.41,pace)));
      }
    },
    frame(a) {
      const time=lerp(previous.t,state.time,a);
      const yaw=lerp(previous.yaw,car.yaw,a),pitch=lerp(previous.pitch,car.pitch,a),roll=lerp(previous.roll,car.roll,a);
      const speed=lerp(previous.speed,car.speed,a);
      focus.lerpVectors(previous.p,car.position,a);
      cameraStep(a,yaw,pitch,speed);
      hero.root.position.copy(focus);
      // The body pivots at its own centre of mass. Knuckle heights come
      // from the wheel patches and stay independent as the chassis rolls.
      hero.root.rotation.set(0,yaw,0,"YXZ");
      const wheelLoad=car.wheels.map((w,i)=>lerp(previous.patches[i].load,w.loadRatio,a));
      tread.frame(wheelLoad);
      hero.pose({time:displayTime,pitch,roll,lights:1,brake:brake?1:0,cargo:lerp(previous.cargo,state.cargo,a),
        wheelLoad,
        suspension:car.wheels.map((w,i)=>lerp(previous.spring[i],w.hubOffset,a)),
        wheelSteer:car.wheels.map((w,i)=>lerp(previous.steer[i],w.steer,a)),
        wheelSpin:car.wheels.map((w,i)=>lerp(previous.spin[i],w.spin,a))});
      if(driver) {
        driver.rotation.y+=lerp(lastGlance,glance,a);
        // The rig nods under brake pressure. Release that nod as the
        // suspension comes to rest even if the parking brake stays set.
        if(brake) driver.rotation.x+=.128*(1-clamp(Math.abs(speed)*.24));
      }
      if(cargo) cargo.visible=!state.delivered;
      hero.lod(camera.position.distanceTo(focus));
      reflect.frame(shift,displayTime,brake,camera);
      route.update(shift,brake,time,focus,yaw,previous.patches,a);
      land.update(focus.x,focus.z,displayTime);
      towns.update({...state,time,x:focus.x,z:focus.z,plough:lerp(previous.plough,state.plough,a)});
      sky.frame(shift,displayTime,focus,yaw,time);marked(car);
      stream.update(focus,car.velocity,camera);
      guide.update();
    },
    snapshot:shift.snapshot,
    pause(paused) {if(paused) guide.reset();},
    dispose() {
      unwatch();stream.dispose();guide.dispose();sky.dispose();reflect.dispose();tread.dispose();hero.dispose();tile.dispose();sluice.dispose();cirque.dispose();
      const handles=new Set<T.Material|T.BufferGeometry|T.Texture>();
      scene.traverse(item=>{
        if(item instanceof T.InstancedMesh) item.dispose();
        if(item instanceof T.Mesh || item instanceof T.Points || item instanceof T.Line || item instanceof T.Sprite) {
          handles.add(item.geometry);
          for(const material of Array.isArray(item.material)?item.material:[item.material]) {
            handles.add(material);
            for(const v of Object.values(material)) if(v instanceof T.Texture) handles.add(v);
            if(material instanceof T.ShaderMaterial) for(const field of Object.values(material.uniforms))
              if(field.value instanceof T.Texture) handles.add(field.value);
          }
        }
      });
      for(const h of handles) h.dispose();
    },
  };
};
export default create;
