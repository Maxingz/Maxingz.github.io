export { fighterCamera } from './fighter-camera.js?v=612a549aafa0';
import { hullLight } from './hull-finish.js?v=606bf087429e';
import { createGunnery, fighterAttacks } from './gunnery.js?v=ff09b3d69bc4';
import { fighterDamage } from './fighter-damage.js?v=4b7790862e70';
import * as THREE from 'three';
import { createInterceptors } from './interceptor.js?v=f9f86f08950a';
import { createOrbit } from './space.js?v=e533e3d50013';

export const duration = 30;
export const chapters = [
  [0, 'First contact'], [5, 'Crossfire'], [10, 'Counterattack'],
  [17, 'Charge jump drive'], [22, 'In warp'], [27, 'Arrival']
];

const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const { sin, cos, PI } = Math, tau = PI*2;
const { smoothstep, clamp, lerp } = THREE.MathUtils;
const gate = (t,a,b,c,d) => smoothstep(t,a,b)*(1-smoothstep(t,c,d));
const additive = { transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, toneMapped:false };
function randomStream(seed) {
  return () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296;
}
function mesh(parent, geometry, material) {
  const m = new THREE.Mesh(geometry,material);
  parent.add(m);
  return m;
}
function group(parent) {
  const g = new THREE.Group();
  parent.add(g);
  return g;
}

// Keep the warp noise independent of the orbital backdrop.
function warpNoise() {
  const rand = randomStream(371);
  const data = new Uint8Array(256*256);
  for (let i=0; i<data.length; i++) data[i] = rand()*256;
  const noise = new THREE.DataTexture(data,256,256,THREE.RedFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = noise.minFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  return noise;
}

function effects() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'), fill=ctx.createRadialGradient(64,64,0,64,64,64);
  for (const [t,alpha] of [[0,1],[.085,.98],[.16,.64],[.3,.23],[.52,.075],[1,0]])
    fill.addColorStop(t,'rgba(255,255,255,'+alpha+')');
  ctx.fillStyle=fill;ctx.fillRect(0,0,128,128);
  const texture = new THREE.CanvasTexture(canvas);
  function glow(parent,color,size) {
    const node=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,color,...additive}));
    node.scale.setScalar(size);
    node.renderOrder=5;
    parent.add(node);
    return node;
  }
  const cylinder=new THREE.CylinderGeometry(1,1,1,6);
  const trail=new THREE.CylinderGeometry(1,1,1,8,1,true);
  const Y=V(0,1,0);
  function beam(parent,color,radius,wake=false) {
    const bar=mesh(parent,wake?trail:cylinder,new THREE.MeshBasicMaterial({color,...additive}));
    const d=V();
    return (from,to,alpha=1)=>{
      bar.visible=alpha>.001;
      if(!bar.visible) return;
      d.subVectors(to,from);
      bar.position.lerpVectors(from,to,.5);
      bar.scale.set(radius,d.length(),radius);
      bar.quaternion.setFromUnitVectors(Y,d.normalize());
      bar.material.opacity=alpha;
    };
  }
  return {glow,beam};
}

// The origin travels with the formation. A dated path keeps the camera, volleys,
// impacts and trails in sync even if the viewer jumps backwards.
function path(keys) {
  const curve = new THREE.CatmullRomCurve3(keys.map(([,x,y,z])=>V(x,y,z)),false,'catmullrom',.45);
  const last = keys.length-1;
  return t => {
    let k=0;
    while(k<last-1 && t>keys[k+1][0]) k++;
    const f=clamp((t-keys[k][0])/(keys[k+1][0]-keys[k][0]),0,1);
    return curve.getPoint((k+f)/last);
  };
}
const helm = path([
  [0,0,0,0],[3,5,-4,1],[5.6,-18,13,-2],[8,12,7,4],[10,18,-11,1],
  [12,-6,-4,2],[14.5,-8,7,0],[17,14,-1,-6],[19.5,2,1,-2],[21.75,0,0,0],[26,0,0,0]
]);
const tilt = path([
  [0,.05,-.015,-.1],[3,-.1,.12,-.23],[5.6,.16,.085,.36],[8,-.19,-.16,-.19],
  [10,.06,.18,-.33],[12,.11,.08,.21],[14.5,.018,-.065,.075],[17,-.14,-.09,-.29],[20,.028,.08,.05],[21.75,0,0,0],[26,0,0,0]
]);
function attitude(t) {
  const {x,y,z}=tilt(t);
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z,'YXZ'));
}
const routes = [
  path([[0,-121,36,226],[2.7,-64,35,72],[4.5,-62,42,-12],[6.2,-3,62,-69],[8,81,34,-90],
    [10,100,-15,-141],[12,27,-49,-175],[15,54,-121,-300],[20,500,-400,-470]]),
  path([[0,54,70,-410],[2.8,-120,45,-106],[4.3,-141,5,12],[6.7,-75,-35,71],[8.7,52,-41,45],
    [10.7,70,6,-61],[12.8,64,54,-130],[14.9,21,27,-172],[17,-122,50,-262],[20,-515,245,-382],[24,-1000,410,-500]]),
  path([[0,-265,-62,-320],[5,-160,-21,-193],[7.4,-81,15,-134],[9.8,-100,51,-116],
    [11,-46,27,-127],[12.6,-72,9,-163],[13.8,-32,2,-163],[14.8,4,10,-177],[17,116,25,-181]])
];
const hitTime=14.8;

function engines(hero,glow) {
  const drive={value:0},burn={value:0},clock={value:0};
  function plume(core){
    return new THREE.ShaderMaterial({...additive,
      uniforms:{core:{value:core},drive,burn,clock},
      vertexShader:`varying float axial,facing;
        void main(){
          vec4 v=modelViewMatrix*vec4(position,1.);
          facing=abs(dot(normalize(normalMatrix*normal),normalize(v.xyz)));
          axial=position.z;
          gl_Position=projectionMatrix*v;
        }`,
      fragmentShader:`uniform float core,drive,burn,clock;
        varying float axial,facing;
        void main(){
          float t=clamp(axial,0.,1.);
          float cell=pow(.5+.5*cos(26.*t+.45*sin(clock*3.)),3.);
          float flow=(1.-smoothstep(.0,.97,t))*(.42+.37*cell+.21*exp(-t*9.));
          float edge=smoothstep(.0,.78,facing);
          vec3 tint=mix(vec3(1.,.48,.14),vec3(.35,.68,1.),drive);
          tint=mix(tint,vec3(.97,.98,1.),core*.68+.27*exp(-t*7.));
          gl_FragColor=vec4(tint,burn*flow*(.1+.9*edge)*(.43+.23*core));
        }`
    });
  }
  const warm=plume(0),innerGlow=plume(1);
  const hot=new THREE.MeshBasicMaterial({color:0xfefbf1,...additive});
  const flameGeo=new THREE.CylinderGeometry(.06,2.75,1,18,1,true);
  flameGeo.translate(0,.5,0);flameGeo.rotateX(PI/2);
  const vent=new THREE.CircleGeometry(2.55,22);
  const jets=[];
  // The six aft industrial bells end five metres past their block origins.
  for(const sign of [-1,1]){
    for(const [x,y,z] of [[20,25,43.75],[12.5,17.5,48.75],[12.5,25,48.75]]) {
      const jet=group(hero);
      jet.position.set(sign*x,y-23,z);
      mesh(jet,vent,hot);
      const gas=mesh(jet,flameGeo,warm);
      const inner=mesh(jet,flameGeo,innerGlow);
      const halo=glow(jet,0xff9a38,25);
      halo.position.z=.5;
      jets.push({gas,inner,halo});
    }
  }
  return (t,charge,power)=>{
    clock.value=t;drive.value=charge;burn.value=power;
    hot.opacity=(.50+charge*.27)*power;
    jets.forEach(({gas,inner,halo},i)=>{
      const length=10+3*sin(5*t)+1.8*sin(t*31+i*3)+charge*31;
      gas.scale.set(1,1,length);
      inner.scale.set(.57,.57,length*.67);
      halo.material.color.setRGB(1.-.71*charge,.42+.22*charge,.13+.87*charge);
      halo.material.opacity=.72*power;
      halo.scale.setScalar(16+length*.52);
    });
  };
}

function rocks(scene,rand,map,sun) {
  const geo=new THREE.DodecahedronGeometry(1,1);
  const a=geo.attributes.position,v=V();
  for(let i=0;i<a.count;i++) {
    v.fromBufferAttribute(a,i);
    v.multiplyScalar(1+.127*sin(v.x*9+v.z*6)*cos(v.y*11)+.089*sin(3*v.x-3.82*v.y+1.83*v.z));
    a.setXYZ(i,v.x,v.y,v.z);
  }
  geo.computeVertexNormals();
  // Reuse the basalt region of the moon map for the moving belt. A second
  // local projection breaks up facets without adding geometry or draws.
  const belt=new THREE.InstancedMesh(geo,new THREE.ShaderMaterial({
    uniforms:{map:{value:map},sun:{value:sun}},
    vertexShader:`
      uniform vec3 sun;
      varying vec3 p;
      varying float key;
      void main(){
        mat3 basis=mat3(instanceMatrix);
        vec3 n=normalize(mix(normal,normalize(position),.52));
        n/=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
        key=dot(normalize(basis*n),sun);
        p=position;
        float taper=1.-smoothstep(992.,1200.,abs(instanceMatrix[3].z));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position*taper,1.);
      }`,
    fragmentShader:`
      uniform sampler2D map;
      varying vec3 p;
      varying float key;
      void main(){
        vec2 tc=vec2(.75,.25);
        vec3 basalt=texture2D(map,tc+.174*p.xy).rgb;
        vec3 chips=texture2D(map,tc+.15*p.zy).rgb;
        vec3 rock=mix(basalt,chips,.22+.53*p.x*p.x);
        rock*=vec3(.112,.146,.23)+vec3(1.1,.994,.86)*max(key,.0);
        gl_FragColor=vec4(rock+.015,1.);
      }`
  }),210);
  belt.frustumCulled=false;
  const items=[];
  for(let i=0;i<belt.count;i++){
    const x=(rand()<.5?1:-1)*(237+rand()*940);
    const y=x*.12-128+(rand()-.5)*220;
    const o=new THREE.Object3D();
    o.position.set(x,y,0);
    o.rotation.set(rand()*tau,rand()*tau,rand()*tau);
    const r=1.8+rand()**4*29;
    o.scale.set(r,r*(.4+rand()*.6),r*(.6+rand()*.5));
    items.push({o,start:rand()*2400-1200,spin:rand()*.14});
  }
  scene.add(belt);
  return t=>{
    items.forEach(({o,start,spin},i)=>{
      o.position.z=THREE.MathUtils.euclideanModulo(start+1200+t*57,2400)-1200;
      o.rotation.z=spin*t;
      o.updateMatrix();
      belt.setMatrixAt(i,o.matrix);
    });
    belt.instanceMatrix.needsUpdate=true;
  };
}

function breakup(scene,glow,fighters,impacts,pose) {
  const damage=fighterDamage({fighters,impacts,pose,hitTime,rand:randomStream(3452)});
  const burst=group(scene), rand=randomStream(207);
  const ball=glow(burst,0xffc36e,64), flare=glow(burst,0xff8340,1);
  const positions=[], colours=[];
  for(let i=0;i<44;i++) {
    const d=V(rand()-.5,rand()-.5,rand()-.5).normalize().multiplyScalar(21+rand()*50);
    positions.push(...d.toArray(),...d.multiplyScalar(.82+rand()*.14).toArray());
    colours.push(1,.39+rand()*.36,.13,.06,.009,0);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  const sparks=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({vertexColors:true,...additive}));
  burst.add(sparks);
  return (t,away)=>{
    damage(t,away);
    const age=t-hitTime;
    burst.visible=away===0 && age>=0 && age<.93;
    if(!burst.visible)return;
    burst.position.copy(fighters[2].position);
    ball.scale.setScalar(46+72*smoothstep(age,0,.47));
    ball.material.opacity=1-smoothstep(age,.04,.47);
    flare.scale.set(245,8,1);
    flare.material.opacity=1-smoothstep(age,0,.31);
    sparks.scale.setScalar(age+.04);
    sparks.material.opacity=1-smoothstep(age,.26,.93);
  };
}

// The frame of reference travels with the hull. A deep field sits between
// the planets and the ship. The nearer streams have genuine parallax.
function warpFX(hero,sky,rand) {
  const speed={value:0},phase={value:0},pulse={value:0};
  const shell=mesh(sky,new THREE.SphereGeometry(1950,48,32),new THREE.ShaderMaterial({
    side:THREE.BackSide,transparent:true,depthWrite:false,
    uniforms:{field:{value:warpNoise()},speed,phase,pulse},
    vertexShader:`varying vec3 dir;
      void main() {
        dir=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 dir;
      uniform sampler2D field;
      uniform float phase,speed,pulse;
      float n(vec2 uv){return texture2D(field,uv/256.).r;}
      float band(float a,float span,float x,float y){
        float k=smoothstep(.30,.5,a);
        return mix(n(vec2(a*span+x,y)),n(vec2((a-1.)*span+x,y)),k);
      }
      void main(){
        vec3 d=normalize(dir);
        // Layer wave fronts and striated clouds along the flight axis.
        float r=max(.0005,length(d.xy));
        float a=atan(d.y,d.x)/6.2831853;
        float z=d.z/(r+.094);
        float u=z*.93-phase;
        float eddy=band(a,32.,0.,u*1.2)-.5;
        float strata=band(a,64.,eddy*2.,u*1.9);
        float wisps=n(vec2(a*256.+eddy*6.,u*2.2));
        float fog=band(a,16.,strata*.55,z*3.-phase*.66+strata*.55);
        float w=.26*wisps+.34*strata+.40*fog;
        float ribbons=pow(max(0.,w),4.)*(.43+.57*r);
        float wave=pow(.5+.5*cos(u*5.+eddy*2.),12.);
        vec3 cool=mix(vec3(.105,.10,.46),vec3(.056,.54,.86),.5+.5*sin(12.56637*a+z*.65+fog*2.));
        vec3 ink=vec3(.002,.005,.021)+cool*(.035+ribbons*1.45+wave*.085*w);
        ink+=vec3(.20,.63,1.)*pow(wisps,16.)*.22;
        ink+=vec3(.32,.68,1.)*(.004+.016*pulse)/(.009+r*r);
        ink+=pulse*(.018+wave*.12)*vec3(.44,.72,1.);
        gl_FragColor=vec4(ink,speed);
        #include <colorspace_fragment>
      }`
  }));
  shell.renderOrder=-4;
  const path=[],flow=[],ink=[];
  for(let i=0;i<1050;i++){
    const a=rand()*tau,r=85+rand()**1.7*550;
    const x=cos(a)*r,y=sin(a)*r;
    const p=rand(), v=.39+rand()*.48, len=rand()**2*157+16;
    const c=new THREE.Color([0x7dbeff,0xc3eaff,0xe9f6ff,0x8c91fe][i%4]);
    const strength=.22+.78*rand();
    for(const k of [0,1]){
      path.push(x,y,k*len);
      flow.push(p,v,k);
      ink.push(c.r*strength,c.g*strength,c.b*strength);
    }
  }
  const tracks=new THREE.BufferGeometry();
  for(const [name,data] of [['position',path],['flow',flow],['ink',ink]])
    tracks.setAttribute(name,new THREE.Float32BufferAttribute(data,3));
  const streams=new THREE.LineSegments(tracks,new THREE.ShaderMaterial({
    ...additive,uniforms:{speed,phase,pulse},
    vertexShader:`attribute vec3 flow,ink; varying vec4 light;
      uniform float phase,speed,pulse;
      void main(){
        vec3 p=position;
        float f=fract(flow.x+phase*flow.y);
        p.z=p.z*speed+(f-.5)*2450.;
        vec4 v=modelViewMatrix*vec4(p,1.);
        float rear=smoothstep(-50.,65.,modelViewMatrix[3].z-v.z);
        float fade=smoothstep(.0,.14,min(f,1.-f));
        light=vec4(ink,speed*fade*(.10+rear*.86)*(.75+pulse*.25)*(1.-flow.z*.98));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`varying vec4 light;
      void main(){gl_FragColor=light;
        #include <colorspace_fragment>
      }`
  }));
  streams.frustumCulled=false;
  hero.add(streams);
  const rings=Array.from({length:3},()=>mesh(hero,
    new THREE.TorusGeometry(1,.004,5,128),
    new THREE.MeshBasicMaterial({color:0x92cfff,...additive})));
  return (t,charge)=>{
    speed.value=gate(t,21.62,22.94,26.6,28.38);
    pulse.value=gate(t,21.64,22.32,22.42,23.19)+gate(t,26.21,26.96,27.05,27.97);
    phase.value=(t-21.5)*1.34;
    shell.quaternion.copy(hero.quaternion);
    shell.visible=streams.visible=speed.value>0;
    rings.forEach((ring,i)=>{
      const f=((t-17)*.46+i/3)%1;
      ring.visible=charge>0;
      ring.position.z=67-f*140;
      ring.scale.setScalar(73-f*27);
      ring.material.opacity=.45*charge*(1-speed.value)*sin(PI*f)**2;
    });
  };
}


export function create({scene,camera,model,orbit,light=false,chase}) {
  const rand=randomStream(49261);
  const {glow,beam}=effects();
  scene.environmentIntensity=.34;
  const direction=V(.45,.82,.39);
  const sky=createOrbit('major',direction.clone().normalize(),light,11000);
  scene.add(sky);
  const field=group(scene), belt=rocks(field,rand,sky.userData.surface,direction.clone().normalize());
  const hero=group(scene);
  model.position.y-=23;
  hero.add(model);
  const jets=engines(hero,glow);
  const key=new THREE.DirectionalLight(0xffedcf,4.1);
  key.position.copy(direction);
  const rim=new THREE.DirectionalLight(0x6aa9ff,1.38);
  rim.position.set(-.55,.25,-.83);
  const jumpLight=new THREE.PointLight(0x56c4ff,0,175,2);
  jumpLight.position.set(5,39,39);
  scene.add(key,key.target,rim);
  const shine=hullLight(model,hero,key,{light});
  hero.add(jumpLight);
  const fighters=createInterceptors(scene,glow);
  // Twin exhaust streams trace the last half-second of every turn.
  const wakes=routes.map(()=>[-1,1].map(()=>Array.from({length:6},(_,j)=>beam(scene,0xff743e,.52-j*.064,true))));
  // Lead the target through a strafing pass. The same aim points drive
  // the muzzle flashes and impacts, even when the camera is on the wing.
  const passes=routes.map((_,i)=>fighterAttacks.filter(([,id])=>id===i));
  const toNose=V(0,0,-1);
  function fighterPose(i,t) {
    // The first path ends just before warp. Keep its last heading as
    // it clears the field instead of snapping to a zero-length tangent.
    const at=clamp(t,.025,i===0?19.975:24);
    const p=routes[i](t), tangent=routes[i](at+.025).sub(routes[i](at-.025));
    tangent.z-=2.85;
    const q=new THREE.Quaternion().setFromUnitVectors(toNose,tangent.normalize());
    const run=passes[i], first=run[0][0], last=run.at(-1)[0];
    const aim=gate(t,first-1.15,first,last+.45,last+1.77);
    if(aim>0){
      let k=0;
      while(k+1<run.length && t>=run[k+1][0])k++;
      const [start,,point]=run[k], next=run[k+1];
      const lead=t+clamp(p.distanceTo(helm(t))/405,.175,.6);
      const target=point.clone();
      if(next)target.lerp(next[2],smoothstep(t,start+.45,next[0]));
      target.applyQuaternion(attitude(lead)).add(helm(lead)).sub(p).normalize();
      const turn=new THREE.Quaternion().setFromUnitVectors(toNose.clone().applyQuaternion(q),target);
      q.premultiply(new THREE.Quaternion().slerp(turn,aim));
    }
    q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0,0,1),.42*sin(1.3*t+i*2)+.24*cos(.87*t)));
    return {p,q};
  }
  chase?.bind(hero,model,fighters,fighterPose);
  const fire=createGunnery({scene,model,hero,glow,beam,rand,helm,attitude,routes,hitTime,fighterPose});
  const explode=breakup(scene,glow,fighters,fire.impacts,fighterPose);
  const warp=warpFX(hero,sky,rand);
  // Azimuth, elevation and camera standoff in metres.
  const viewPath=path([[0,2.36,.38,133],[3.7,2.01,.21,177],[6.5,1.49,.28,185],
    [9.25,1.09,.37,184],[12,1.69,.31,216],[14.9,1.98,.18,247],[17.4,.86,.33,211],
    [20.8,-.64,.32,162],[22,-.55,.27,159],[23.8,.46,.30,154],
    [25.8,1.32,.22,148],[27.6,1.99,.30,145],[30,2.36,.38,133]]);
  let lastAway=0;
  return (time,away=0,shown,solarTime=time)=>{
    sky.userData.weatherTime.value=solarTime;
    const t=time;
    const charge=gate(t,17.15,22,26.6,28.7);
    const returning=t>25, arrival=smoothstep(t,26.65,duration);
    const centre=helm(t);
    hero.position.copy(centre);
    hero.quaternion.copy(attitude(t)).slerp(attitude(0),arrival);
    jets(t*tau*5/30,charge,(1-away)**2);
    const transit=gate(t,21.62,22.94,26.6,28.38);
    key.color.setRGB(1.-.71*transit,.916-.32*transit,.81+.19*transit);
    rim.intensity=.62+3.07*transit;
    key.intensity=4.1-1.98*transit;
    shine();
    scene.environmentIntensity=.15-.02*transit;
    jumpLight.intensity=charge*(3600+1800*cos(4*t)**2);
    // Move the asteroid belt out of range, then approach the encounter
    // again from the far side. The ship never leaves the camera frame.
    field.position.z=returning ? -5500*(1-smoothstep(t,26.15,28.97)) : 5500*smoothstep(t,21.86,23.6);
    field.visible=t<23.6||t>26.15;
    if(field.visible)belt(returning?t-duration:t);
    const breaking=smoothstep(away,0,.28);
    const distant=1-smoothstep(away,.65,1);
    fighters.forEach((craft,i)=>{
      craft.visible=away<1 && ((t<20.7 && (i!==2||t<hitTime)) || t>27);
      if(!craft.visible) {
        for(const pair of wakes[i])for(const draw of pair)draw(null,null,0);
        return;
      }
      const {p,q}=fighterPose(i,returning?0:t);
      if(returning)p.multiplyScalar(1+22*(1-arrival)**3);
      const routeCentre=p.clone();
      // Bank across the original route, then accelerate radially away.
      // On re-entry the same arc meets the current position on the route.
      if(away>0) {
        const out=p.clone().sub(centre).normalize();
        const wing=V(-out.z,0,out.x).normalize().multiplyScalar(i===1?-1:1);
        wing.y=i===1?-.55:.55;
        p.addScaledVector(out,1450*away**2).addScaledVector(wing,190*away*(2-away));
        const heading=out.multiplyScalar(2900*away).addScaledVector(wing,380*(1-away)).normalize();
        if(away<lastAway)heading.negate();
        const bank=new THREE.Quaternion().setFromUnitVectors(toNose,heading);
        bank.multiply(new THREE.Quaternion().setFromAxisAngle(toNose,sin(PI*away)*wing.y*2));
        if(lastAway>0 && lastAway<1)
          bank.copy(craft.quaternion.clone().rotateTowards(bank,Math.abs(away-lastAway)*12));
        q.slerp(bank,breaking);
      }
      craft.scale.setScalar(distant);
      craft.position.copy(p);
      craft.quaternion.copy(q);
      // The distant wakes are screen-size cues. Up close the fighter's
      // own exhaust cones and glowing nozzles carry the effect.
      const wake=chase?.index===i ? smoothstep(chase.distance,85,160) : 1;
      for(const side of [0,1]) {
        if(!wake){for(const draw of wakes[i][side])draw(null,null,0);continue;}
        const x=side===0?-7:7;
        const nozzle=V(x,0,14).multiplyScalar(distant).applyQuaternion(q).add(p);
        const exhaust=V(0,0,1).applyQuaternion(q);
        let last=nozzle;
        wakes[i][side].forEach((draw,j)=>{
          // Local jet trails follow the banking nozzles. Never join a
          // retreating fighter to a stale point on its combat path.
          const age=.088*(j+1);
          const next=nozzle.clone().addScaledVector(exhaust,age*92*distant);
          if(breaking<1) {
            const past=fighterPose(i,(returning?0:t)-age);
            if(returning)past.p.multiplyScalar(1+22*(1-arrival)**3);
            const trail=V(x,0,14).applyQuaternion(past.q).add(past.p);
            trail.z+=57*age;
            trail.add(p).sub(routeCentre);
            next.lerp(trail,1-breaking);
          }
          draw(last,next,wake*.5*(1-j/6)*(returning?arrival:1)*distant);
          last=next;
        });
      }
    });
    lastAway=away;
    fire(returning?0:t,away===0);explode(t,away);warp(t,charge);
    const {x:az,y:el,z:radius}=viewPath(t);
    const follow=gate(t,7.5,12,15.8,19.8);
    const fit=Math.max(1,lerp(1.23,1.85,follow)/camera.aspect);
    const target=centre.clone().multiplyScalar(.69);
    // A three-quarter bow angle keeps both rails, the rocket salvo and
    // the crossing fighter visible together during the counterattack.
    target.z-=follow*65;
    target.y+=follow*8;
    camera.position.set(sin(az)*cos(el),sin(el),cos(az)*cos(el))
      .multiplyScalar(radius*fit).addScaledVector(centre,.87);
    camera.up.set(0,1,0);
    camera.lookAt(target);
    camera.rotateZ(.032*sin(.84*t)*(1-arrival)+.026*sin(1.8*t)*follow);
    if(chase)chase.update(t,away,()=>orbit(hero));
    else orbit(hero);
    sky.position.copy(camera.position);
  };
}
