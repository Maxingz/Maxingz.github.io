import * as THREE from 'three';

const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const {clamp,lerp,smoothstep}=THREE.MathUtils;
const M=()=>new THREE.Matrix4();

// Shared with each interceptor’s attack run. Impact points are in ship coordinates.
const fighterAttacks=[
  [.41,0,V(-15.41,2.18,44.92)], [1.48,0,V(-15.09,2.08,43.5)],
  [2.57,0,V(-26.25,4.95,43.38)], [4.75,1,V(-29.31,-2.51,7.85)],
  [5.86,1,V(-29.31,-3.56,9.33)], [6.95,1,V(-27.18,-4.3,8.64)],
  [7.96,1,V(-18.63,-9.25,10.9)],
  [5.02,2,V(-15,-4.25,-41.25)]
];

// Entry points sampled on the interceptor's armour, fins and nacelles.
// Keys are salvo launch times in milliseconds. They only locate hits
// confirmed by the seeded schedule and a successful mount solution.
const strikeSites={
    321:V(-7.195,.137,-5.69),    447:V(-13.28,-.425,5.634),
   1580:V(-7.905,-1.485,-1.169),3711:V(11.539,.205,4.432),
   6560:V(5.811,-1.586,1.625),  7751:V(7.171,-.952,-4.748),
   7906:V(-11.604,-.63,7.227), 9016:V(-8.088,-1.951,6.391),
   9847:V(9.956,.15,1.876),   12287:V(3.618,-.664,7.045),
  15597:V(10.676,3.322,8.493),15861:V(-10.402,2.597,8.528),
  15940:V(10.085,-.034,9.074),16501:V(-2.629,.037,7.045),
  16817:V(-3.768,.059,7.515), 17836:V(13.009,.29,9.773),
  17987:V(-10.171,2.87,8.825),18356:V(2.015,-.014,6.874),
  19431:V(12.724,-.439,10.44)
};

// A weapon is split into several instanced meshes (materials, near and far).
// The i-th base, cradle and pair of barrels share one mount in both exports.
function instances(model,name) {
  const parts=[];
  for(const suffix of ['','__far']) {
    model.getObjectByName('defences_'+name+suffix)?.traverse(o=>{
      if(o.isInstancedMesh)parts.push(o);
    });
  }
  return parts;
}

function battery(model) {
  const bases=instances(model,'LargeCalibreTurret')[0];
  const bodies=instances(model,'HeavyCalibreTurret_Body');
  const barrels=instances(model,'HeavyCalibreTurret_Barrels');
  // Measured from the heavy turret subpart and its twin muzzle rings.
  const hinge=M().makeTranslation(0,-1.78309,2.47578);
  const reach=Math.min(...barrels.map(m=>m.geometry.boundingBox.min.z));
  const tip=side=>V(side*1.535,.002,reach);
  const guns=Array.from({length:bases.count},(_,i)=>{
    const base=M();
    bases.getMatrixAt(i,base);
    return {base,inverse:base.clone().invert(),body:M(),pair:M(),keys:[]};
  });
  const turn=M(),lift=M();
  function pose(gun,yaw,pitch) {
    gun.body.multiplyMatrices(gun.base,turn.makeRotationY(yaw));
    gun.pair.multiplyMatrices(gun.body,hinge).multiply(lift.makeRotationX(pitch));
  }
  function aim(index,t,target,side) {
    const gun=guns[index];
    const local=target.clone().sub(model.position).applyMatrix4(gun.inverse);
    const flat=Math.hypot(local.x,local.z);
    const end=tip(side);
    // Solve for the firing barrel, not the midpoint between the two bores.
    const yaw=Math.atan2(-local.x,-local.z)+Math.asin(end.x/flat);
    const pitch=Math.atan2(local.y+1.78309-end.y,Math.sqrt(flat*flat-end.x*end.x)+2.47578);
    if(pitch<.025 || pitch>1.38)return;
    // Keep clear of the centreline landing gear below the hull, and of
    // the opposing cradle just ahead of each aft flank gun.
    if(index<2 && target.x*gun.base.elements[12]<0)return;
    if((index===6 || index===7) && target.z<0 && pitch<.18)return;
    const prev=gun.keys.at(-1);
    if(prev && t>prev.t) {
      const diff=yaw-prev.yaw;
      const sweep=Math.hypot(Math.atan2(Math.sin(diff),Math.cos(diff)),pitch-prev.pitch);
      if(sweep>2.15*(t-prev.t))return;
    }
    gun.keys.push({t,yaw,pitch});
    pose(gun,yaw,pitch);
    return end.applyMatrix4(gun.pair).add(model.position);
  }
  function prepare() {
    for(const gun of guns) {
      const start=gun.keys[0] || {yaw:0,pitch:0};
      gun.keys.push({...start,t:22});
    }
  }
  function update(t) {
    guns.forEach((gun,index)=>{
      const keys=gun.keys;
      let k=0;
      while(k+1<keys.length && t>keys[k+1].t)k++;
      const a=keys[k], b=keys[k+1]||a;
      const f=a===b?0:clamp((t-a.t)/(b.t-a.t),0,1);
      const blend=b.t-a.t>.5?smoothstep(f,0,1):f;
      const delta=b.yaw-a.yaw;
      pose(gun,a.yaw+Math.atan2(Math.sin(delta),Math.cos(delta))*blend,lerp(a.pitch,b.pitch,blend));
      for(const part of bodies)part.setMatrixAt(index,gun.body);
      for(const part of barrels)part.setMatrixAt(index,gun.pair);
    });
    for(const part of bodies)part.instanceMatrix.needsUpdate=true;
    for(const part of barrels)part.instanceMatrix.needsUpdate=true;
  }
  function muzzle(index,side) {
    return tip(side).applyMatrix4(guns[index].pair).add(model.position);
  }
  return {aim,prepare,update,muzzle};
}

// The roof launcher has its own swivel and a tilting pair of three-tube pods.
// Read their bearing centres from the export and animate both levels together.
function missileBattery({model,fx,glow,world,local,routes,attitude,flare,fighter,hitTime,impact}) {
  const heads=instances(model,'MissileTurretBase1'), pods=instances(model,'MissileTurretBarrels');
  const head=M(),pod=M(),tilt=M();
  heads[0].getMatrixAt(0,head);
  pods[0].getMatrixAt(0,pod);
  const spindle=V().setFromMatrixPosition(head), pivot=V().setFromMatrixPosition(pod);
  const hinge=M().setPosition(pivot.clone().sub(spindle));
  const pose=(yaw,pitch)=>{
    head.makeRotationY(yaw).setPosition(spindle);
    pod.multiplyMatrices(head,hinge).multiply(tilt.makeRotationX(pitch));
  };
  const muzzle=port=>port.clone().applyMatrix4(pod).add(model.position);
  const parked={t:0,yaw:0,pitch:.12};
  const keys=[parked];
  // The rings are staggered down each face. Alternate left and right, emptying
  // the three rows over two passes. Only the last round in each burst connects.
  const ports=[[.904,.699],[1.279,.305],[1.435,-.221]];
  const shots=[3.56,4.22,4.87,10.18,10.89,11.59].map((t,i)=>{
    const id=i<3?0:1, hit=i%3===2;
    const point=id===0?V(3.808,-.79,5.683):V(-11.492,-.18,9.722);
    const route=hit ? u=>fighter(id,point,u) : routes[id];
    const side=i%2?1:-1, [x,y]=ports[Math.floor(i/2)];
    const port=V(side*x,y,-1.646);
    const flight=[1.08,.98,1.02,1.12,1.23,1.33][i];
    const end=route(t+flight);
    if(!hit)end.add(V(side*12,10,-side*7));
    const to=local(end,t).sub(pivot).sub(model.position);
    const yaw=Math.atan2(-to.x,-to.z);
    const pitch=clamp(Math.atan2(to.y,Math.hypot(to.x,to.z))+.37,.34,1.19);
    keys.push({t,yaw,pitch});
    pose(yaw,pitch);
    const from=world(muzzle(port),t);
    const launch=V(0,0,-1).transformDirection(pod).applyQuaternion(attitude(t));
    const bend=from.clone().addScaledVector(launch,from.distanceTo(end)*.49);
    const arc=new THREE.QuadraticBezierCurve3(from,bend,end);
    const exit=end.clone().sub(bend).multiplyScalar(2.6);
    if(hit)impact(id,t+flight,point,exit,'rocket');
    // Sample the same curve for a missile and its lingering exhaust, including
    // on a backwards seek. A miss continues along the last tangent.
    function path(age,out) {
      const f=age/flight;
      return f>1?out.copy(end).addScaledVector(exit,f-1):arc.getPoint(f*(.7+.3*f),out);
    }
    return {t,slot:i%3,life:flight+(hit?0:.38),muzzle:()=>muzzle(port),path,hit,route};
  });
  keys.push({...parked,t:16.8});

  // Three fixed racks between the bow cannons. Fire from the centre tube
  // of each 19-port face, straight down its exported bore. The first two
  // pass ahead of the crossing fighter. The last clips it before breakup.
  const bow=instances(model,'LargeMissileLauncher')[0], base=M();
  const salvos=[12.90,13.24,13.70];
  // First intersection of the final rocket with the interceptor hull.
  const strike=V(2.110,1.166,1.854);
  for(let i=0;i<bow.count;i++){
    bow.getMatrixAt(i,base);
    const t=salvos[i], hit=i===2, life=hit ? .94555 : 1.52;
    const port=V(-.00085,0,-2.396).applyMatrix4(base).add(model.position);
    const from=world(port,t);
    const axis=V(0,0,-1).transformDirection(base).applyQuaternion(attitude(t));
    const path=(age,out)=>out.copy(from).addScaledVector(axis,age*(80+55*age));
    if(hit)impact(2,t+life,strike,axis,'rocket');
    shots.push({t,slot:3+i,life,muzzle:()=>port,path,hit,route:u=>fighter(2,strike,u),bow:true});
  }

  // The rocket's nose is the origin, with local +Z running back to the motor.
  const shell=new THREE.CylinderGeometry(.19,.19,1.65,10).rotateX(Math.PI/2).translate(0,0,1.405);
  const nose=new THREE.ConeGeometry(.19,.58,10).rotateX(-Math.PI/2).translate(0,0,.29);
  const jet=new THREE.ConeGeometry(.245,1,10).rotateX(Math.PI/2).translate(0,0,.5);
  const forward=V(0,0,-1), dir=V(), temp=V();
  const jacket=new THREE.MeshStandardMaterial({color:0xe4dfcb,metalness:.47,roughness:.44});
  const tip=new THREE.MeshStandardMaterial({color:0x5e646b,metalness:.55,roughness:.5});
  const fleet=Array.from({length:3+bow.count},(_,i)=>{
    const fixed=i>=3;
    const slot=new THREE.Group(), rocket=new THREE.Group();
    rocket.name=fixed?'Bow missile':'Roof missile';
    slot.name=rocket.name+' and plume';
    if(fixed)rocket.scale.set(.55,.55,1);
    fx.add(slot);slot.add(rocket);
    const flame=new THREE.Mesh(jet,new THREE.MeshBasicMaterial({
      color:0xffd192,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false
    }));
    flame.position.z=2.23;
    rocket.add(new THREE.Mesh(shell,jacket),new THREE.Mesh(nose,tip),flame);
    const motor=glow(rocket,0xff9d37,12);motor.position.z=2.68;
    const hot=glow(rocket,0xfff5d7,5);hot.position.z=2.32;
    const exhaust=Array.from({length:fixed?10:18},()=>{
      const puff=glow(slot,0xd8d5cc,1);
      puff.material.blending=THREE.NormalBlending;
      puff.renderOrder=3;
      return puff;
    });
    const flash=glow(slot,0xffbd6c,1),core=glow(slot,0xfff6db,1),gas=glow(slot,0xb7ac9c,1);
    gas.material.blending=THREE.NormalBlending;
    return {slot,rocket,flame,motor,hot,exhaust,flash,core,gas};
  });
  return (t,active)=>{
    let i=0;
    while(i+2<keys.length && t>keys[i+1].t)i++;
    const a=keys[i], b=keys[i+1], k=smoothstep(t,a.t+.065,b.t);
    pose(lerp(a.yaw,b.yaw,k),lerp(a.pitch,b.pitch,k));
    for(const m of heads){m.setMatrixAt(0,head);m.instanceMatrix.needsUpdate=true;}
    for(const m of pods){m.setMatrixAt(0,pod);m.instanceMatrix.needsUpdate=true;}
    if(!active)return;
    for(const item of fleet)item.slot.visible=false;
    for(const [index,r] of shots.entries()) {
      const age=t-r.t, post=age-r.life;
      if(age<0 || post>=.54 || (r.bow && r.hit && t>=hitTime))continue;
      const item=fleet[r.slot];
      const {slot,rocket,flame,motor,hot,exhaust}=item;
      slot.visible=true;
      rocket.visible=post<0;
      const f=Math.min(age,r.life);
      r.path(f,rocket.position);
      dir.subVectors(r.path(f+.001,temp),rocket.position).normalize();
      rocket.quaternion.setFromUnitVectors(forward,dir);
      rocket.scale.z=Math.min(1,age/.055);
      const pulse=.91+.09*Math.sin(65*age), fade=r.hit?1:1-smoothstep(post,-.24,0);
      flame.scale.z=pulse*(3.2+3.5*smoothstep(age,0,.18));
      flame.material.opacity=motor.material.opacity=hot.material.opacity=fade*pulse;
      const contact=r.hit&&post>=0;
      flare(item,contact?r.route(t):world(r.muzzle(),t),dir,
        contact?post:age,contact ? 2.45 : r.bow ? .96 : 1.25);
      exhaust.forEach((puff,j)=>{
        const lag=.049+j*.028, prior=age-lag;
        puff.visible=prior>=0 && prior<r.life;
        if(!puff.visible)return;
        r.path(prior,puff.position);
        puff.position.y+=lag*Math.sin(prior*32+index);
        puff.scale.setScalar(6+lag*19);
        puff.material.opacity=.42*(1-lag/.54)**1.4*(r.hit?1:1-smoothstep(prior,r.life-.24,r.life));
      });
    }
  };
}

export function createGunnery({scene,model,hero,glow,beam,rand,helm,attitude,routes,hitTime,fighterPose}) {
  const mounts=battery(model), rounds=[];
  const world=(p,t)=>p.clone().applyQuaternion(attitude(t)).add(helm(t));
  const local=(p,t)=>p.clone().sub(helm(t)).applyQuaternion(attitude(t).invert());
  const fighter=(id,p,t)=>{
    const pose=fighterPose(id,t);
    return p.clone().applyQuaternion(pose.q).add(pose.p);
  };
  // Only incoming hits enter the fighter timeline. Store both vectors
  // in the local frame at contact, independent of camera or playback order.
  const impacts=[];
  function impact(id,time,point,travel,kind) {
    const inverse=fighterPose(id,time).q.clone().invert();
    const direction=travel.clone().normalize().applyQuaternion(inverse);
    impacts.push({id,time,point:point.clone(),direction,kind});
  }
  // One timeline for playback, pause and scrub. The muzzle moves with its
  // mount, but once a round leaves it the shell travels in a straight line.
  function shoot(t,a,b,flight,muzzle,contact=null,weight=1,rail=false) {
    const direction=b.clone().sub(a).normalize();
    const speed=a.distanceTo(b)/flight;
    const life=flight+(contact?0:Math.min(.42,125/speed));
    rounds.push({t,a,direction,speed,life,muzzle,contact,weight,rail});
  }

  // Fire by sector. The lower guns cover the diving pass, flank guns the
  // crossing passes, and the two deck batteries cover the arcs above.
  function salvo(pair,id,times) {
    for(const start of times)for(const [j,index] of pair.entries())for(const side of [-1,1]) {
      const t=start+.236*j+(side===1 ? .151 : 0);
      const flight=clamp(routes[id](t).distanceTo(helm(t))/475,.17,.77);
      if(id===2 && t+flight>=hitTime)continue;
      const hit=rand()<.095;
      const point=hit && (strikeSites[Math.round(t*1000)] || V(side*7,1.965,1.6));
      const target=hit ? fighter(id,point,t+flight) : routes[id](t+flight)
        .add(V(rand()-.5,rand()-.5,rand()-.5).normalize().multiplyScalar(6+rand()*10));
      const end=mounts.aim(index,t,local(target,t),side);
      if(!end)continue;
      const a=world(end,t);
      if(hit)impact(id,t+flight,point,target.clone().sub(a),'shell');
      shoot(t,a,target,flight,
        ()=>mounts.muzzle(index,side).applyQuaternion(hero.quaternion).add(hero.position),
        hit?u=>fighter(id,point,u):null);
    }
  }
  salvo([4,5],1,[.06,1.08,2.07]);
  salvo([4,5],0,[4.39,5.39,6.56,7.67,8.78]);
  salvo([4,5],1,[10.33,11.63,12.66,14.11,15.25,16.43,17.69,18.92]);
  salvo([8,9],0,[.54]);
  salvo([8,9],1,[1.58]);
  salvo([8,9],0,[3.56,5.93,7.19,8.22]);
  salvo([8,9],1,[15.94,17.15,18.42]);
  salvo([3,6],0,[.17,1.27,2.42,3.37]);
  salvo([3,6],2,[4.65,5.75,6.92,8.1,9.46,10.56,11.83,12.87]);
  salvo([3,6],1,[15.71,16.86,18.12,19.28]);
  salvo([0,1],2,[.79,2.31,3.87]);
  salvo([0,1],1,[6.4,7.6,8.59]);
  salvo([0,1],0,[10.81,11.94,13.19,14.65,15.86]);
  salvo([2,7],1,[8.46,9.58,10.74,11.9,13.14]);
  salvo([2,7],0,[15.21,16.35,17.6]);
  mounts.prepare();

  // At the final crossing the two centreline bow guns have a clean shot.
  // All fixed guns fire on their actual -Z axes, including the flanking rails.
  const terminal=[V(7.369,1.78,7.418),V(1.314,.421,7.5)];
  function broadside(name,tip,spacing,weight) {
    const part=instances(model,name)[0], base=M();
    for(let i=0;i<part.count;i++){
      part.getMatrixAt(i,base);
      const p=tip.clone().applyMatrix4(base).add(model.position);
      const t=hitTime-spacing-.068*Math.floor(i/2)-.026*(i%2);
      const a=world(p,t), dir=V(0,0,-1).transformDirection(base).applyQuaternion(attitude(t));
      // Fixed guns cannot aim off-axis. Only the two measured surface
      // intersections line up with the bores as the third craft crosses.
      const rail=name==='LargeRailgun', point=!rail && terminal[i];
      const target=point ? fighter(2,point,hitTime) : routes[2](hitTime);
      const b=a.clone().addScaledVector(dir,target.clone().sub(a).dot(dir));
      const hit=point && b.distanceTo(target)<.01;
      if(hit)impact(2,hitTime,point,dir,'shell');
      shoot(t,a,b,hitTime-t,()=>p.clone().applyQuaternion(hero.quaternion).add(hero.position),
        hit?()=>b:null,weight,rail);
    }
  }
  broadside('LargeBlockLargeCalibreGun',V(0,.01,-3.9),.28,1.18);
  broadside('LargeRailgun',V(0,0,-10),.19,1.58);

  // The interceptors have two nose cannons modelled at the wing roots.
  // Contact points on the exposed engine bells, armour and port mounts.
  for(const [start,id,impact] of fighterAttacks) {
    for(let j=0;j<5;j++) {
      const t=start+j*.112, side=j%2?1:-1;
      const muzzle=u=>fighter(id,V(3.3*side,-.46,-11),u);
      const a=muzzle(t);
      const flight=clamp(a.distanceTo(helm(t))/405,.175,.6);
      const hit=j===2;
      // Walk each burst past the same patch of hull so a close chase
      // sees shots leave both guns in the direction the fighter is facing.
      const target=impact.clone();
      if(!hit) {
        const spread=id===2 ? .5+.38*Math.sin(2*j) : rand();
        const range=a.distanceTo(world(impact,t+flight));
        // Offset the paired barrels in the fighter's frame, then reduce
        // dispersion on a close pass to avoid apparent sideways fire.
        const wing=V(3.3*side,0,0).applyQuaternion(fighterPose(id,t).q)
          .applyQuaternion(attitude(t+flight).invert());
        target.add(wing).addScaledVector(V(side*(5+2*spread), (j<2?-1:1)*(4+3*spread), 9*spread-4.5),
          Math.min(1,range/128));
      }
      shoot(t,a,world(target,t+flight),flight,muzzle,hit?u=>world(target,u):null,.76);
    }
  }

  // Both sides use the same short hot tracer, pale flash and cooling ejecta.
  // Reuse a fixed set of drawables even during the densest crossing.
  const fx=new THREE.Group();
  fx.name='Cannon volleys';
  scene.add(fx);
  const lamp=new THREE.PointLight(0xffbf79,0,24,2);
  // Hiding a light changes the shader on every lit material. Keep the
  // light in the scene at zero power when the volleys end or Systems opens.
  scene.add(lamp);
  const pool=Array.from({length:28},()=>{
    const slot=new THREE.Group();
    fx.add(slot);
    const shell=beam(slot,0xfff6da,.24), wake=beam(slot,0xffaa57,.145);
    const spark=glow(slot,0xffbf71,4.7), flash=glow(slot,0xffbc65,18);
    const core=glow(slot,0xfff6db,6);
    const gas=glow(slot,0xb7ac9c,12);
    gas.material.blending=THREE.NormalBlending;
    gas.renderOrder=4;
    return {slot,shell,wake,spark,flash,core,gas};
  });
  const chips=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1),
    new THREE.MeshBasicMaterial({toneMapped:false}),160);
  const debris=Array.from({length:14},()=>({
    v:V(rand()-.5,rand()-.5,rand()-.5).normalize().multiplyScalar(10+rand()*21),
    r:.055+.09*rand()
  }));
  const shard=new THREE.Object3D(), color=new THREE.Color(), axis=V(0,0,1);
  chips.frustumCulled=false;
  fx.add(chips);

  function light(p,power) {
    if(power>lamp.intensity) {
      lamp.position.copy(p);
      lamp.intensity=power;
    }
  }
  function flare(slot,p,d,age,size) {
    const flash=1-smoothstep(age,.012,.11);
    const haze=smoothstep(age,.015,.072)*(1-smoothstep(age,.085,.285));
    slot.core.visible=slot.flash.visible=flash>0;
    slot.gas.visible=haze>0;
    if(flash>0) {
      slot.flash.position.copy(p);
      slot.flash.material.opacity=flash*.87;
      slot.flash.scale.setScalar((18+age*60)*size);
      slot.core.position.copy(p).addScaledVector(d,.65*size);
      slot.core.scale.setScalar(6.4*size);
      slot.core.material.opacity=flash;
      light(slot.core.position,155*flash*size*size);
    }
    if(haze>0) {
      slot.gas.position.copy(p).addScaledVector(d,(.9+age*11)*size);
      slot.gas.scale.setScalar((5+age*39)*size);
      slot.gas.material.opacity=haze*.19;
    }
  }

  const missiles=missileBattery({model,fx,glow,world,local,routes,attitude,flare,fighter,hitTime,impact});
  function fire(t,combatActive=true) {
    mounts.update(t);
    fx.visible=combatActive && t>=0 && t<20.7;
    lamp.intensity=0;
    missiles(t,fx.visible);
    if(!fx.visible)return;
    chips.count=0;
    let n=0;
    for(const r of rounds) {
      const dt=t-r.t, post=dt-r.life;
      if(dt<0 || post>=(r.contact ? .36 : 0) || n>=pool.length)continue;
      const slot=pool[n++], {direction:d,weight:w}=r;
      slot.slot.visible=true;
      slot.spark.visible=post<0;
      if(post<0) {
        const distance=r.speed*dt;
        const head=r.a.clone().addScaledVector(d,distance);
        const back=head.clone().addScaledVector(d,-Math.min(distance,2.7*w));
        // The two faster rail slugs leave a longer incandescent streak.
        const tail=head.clone().addScaledVector(d,-Math.min(distance,r.rail ? 37 : 8.2*w));
        const fade=r.contact?1:1-smoothstep(post,-.12,0);
        slot.shell(back,head,fade);
        slot.wake(tail,back,fade*.73);
        slot.spark.position.copy(head);
        slot.spark.scale.setScalar(5.6*w);
        slot.spark.material.opacity=fade*.94;
        flare(slot,r.muzzle(t),d,r.rail ? dt*.64 : dt,w);
      } else {
        slot.shell(null,null,0);
        slot.wake(null,null,0);
        const p=r.contact(t);
        flare(slot,p,d,post,1.43*w);
        for(const {v,r:radiusScale} of debris) {
          if(chips.count>=chips.instanceMatrix.count)break;
          const s=radiusScale*(1-post/.36);
          shard.position.copy(p).addScaledVector(v,post).addScaledVector(d,-post*6);
          shard.quaternion.setFromUnitVectors(axis,v.clone().normalize());
          shard.scale.set(s,s,s*5.5);
          shard.updateMatrix();
          chips.setMatrixAt(chips.count,shard.matrix);
          chips.setColorAt(chips.count++,color.setRGB(1-post*2,.59-post*1.58,.19-post*.5));
        }
      }
    }
    for(;n<pool.length;n++)pool[n].slot.visible=false;
    chips.visible=chips.count>0;
    if(chips.visible) {
      chips.instanceMatrix.needsUpdate=true;
      chips.instanceColor.needsUpdate=true;
    }
  }
  fire.impacts=impacts.sort((a,b)=>a.time-b.time);
  return fire;
}

export { fighterAttacks };
