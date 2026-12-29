import * as THREE from 'three';
// Original grid-scale yard lights. Bake each group once and instance it
// at the four corners. Local -Z is the optical axis, Y is up.
function yardKit(light){
  const steel=0x68737c,armour=0xb6b9b7,black=0x252e38,orange=0xe87526;
  let positions=[],colours=[],normals=[],indices=[];
  const cube=new THREE.BoxGeometry(),drum=new THREE.CylinderGeometry(1,1,1,light?8:12,1,false,Math.PI/8);
  function part(shape,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const g=shape.clone().scale(w,h,d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const tint=new THREE.Color(c),start=positions.length/3;
    positions.push(...g.attributes.position.array);normals.push(...g.attributes.normal.array);
    for(let j=0;j<g.attributes.position.count;j++)colours.push(tint.r,tint.g,tint.b);
    for(const k of g.index.array)indices.push(start+k);
    g.dispose();
  }
  const box=(...p)=>part(cube,...p),half=Math.PI/2;
  const disc=(c,x,y,z,r,d)=>part(drum,c,x,y,z,r,d,r,half);
  const metal=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.49});
  function batch(count){
    const g=new THREE.BufferGeometry();
    for(const [name,data] of [['position',positions],['normal',normals],['color',colours]])
      g.setAttribute(name,new THREE.Float32BufferAttribute(data,3));
    g.setIndex(indices);
    positions=[];normals=[];colours=[];indices=[];
    return new THREE.InstancedMesh(g,metal,count);
  }
  // Repeatable 2.5 m truss bays, corner stringers and a dark cable riser.
  box(steel,0,1.15,0,2.14,.2,2.14);
  box(black,0,0,0,.41,2.5,.41);
  for(const s of [-1,1]){
    for(const t of [-1,1])box(armour,s*.88,0,t*.88,.24,2.5,.24);
    box(steel,0,-.06,s*.88,.18,2.8,.14,0,0,s*.65);
    box(steel,s*.88,-.06,0,.14,2.8,.18,s*.65);
    if(!light)box(orange,0,.95,s*.98,1.6,.19,.09);
  }
  const frame=batch(28);
  // Fixed slewing ring, trunnion arms and sealed actuator caps.
  part(drum,black,0,-2.11,.87,1.12,.28,1.12);
  part(drum,orange,0,-1.93,.87,1.04,.1,1.04);
  box(steel,0,-1.8,.87,2.43,.19,1.18);
  for(const s of [-1,1]){
    box(armour,1.13*s,-.89,.435,.19,2.1,.59,-.451);
    part(drum,black,s*1.11,0,0,.383,.45,.383,0,0,half);
    part(drum,orange,s*1.34,0,0,.284,.08,.284,0,0,half);
    if(!light)part(drum,steel,s*1.39,0,0,.165,.07,.165,0,0,half);
  }
  const mounts=batch(4);
  disc(black,0,0,0,1.01,1.86);
  disc(armour,0,0,.06,1.045,1.21);
  disc(orange,0,0,-.62,1.066,.16);
  disc(steel,0,0,-.94,1.083,.28);
  disc(black,0,0,-1.097,.963,.086);
  disc(steel,0,0,.915,.78,.32);
  disc(black,0,0,1.08,.645,.046);
  for(const s of [-1,1]){
    box(steel,0,s*.967,.07,.89,.16,.98);
    box(orange,0,s*1.045,-.21,.71,.055,.31);
    if(!light)for(let j=0;j<5;j++){
      box(black,0,s*1.054,j*.11+.016,.66,.04,.05);
      box(steel,0,s*(.05+.106*j),1.121,1.08-j*.073,.042,.08);
    }
  }
  for(let i=0;i<(light?4:12);i++){
    const a=(i+.5)*Math.PI*2/(light?4:12),x=Math.cos(a),y=Math.sin(a);
    disc(i%3?armour:orange,.992*x,.992*y,-1.108,.048,.082);
  }
  const heads=batch(4);
  cube.dispose();drum.dispose();
  return {heads,mounts,frame};
}

// Native grid coordinates have the drill pointing down the negative Z axis.
import { createStone } from './stone.js?v=9dfdfb380708';
import { ORES, oreAt } from './ore.js?v=3115b9e054d9';
import { tip, cutter, bore } from './excavate.js?v=8f8547e460b8';
import { state } from './timeline.js?v=9438df831cab';
import { createLandscape, outdoorFinish } from './landscape.js?v=293150bceada';
// The diagonal from the rig to a corner of the 8.1 km valley is 5.73 km.
export const horizon = 6000;
const surface = -6.25;
export const startingDepth = surface - tip;
const tau = Math.PI*2;
function randomStream(seed) {
  return () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296;
}

function debris(scene) {
  const rand=randomStream(59), fragments=[];
  const gravel = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({roughness:1,flatShading:true}),112);
  gravel.frustumCulled=false;
  const m=new THREE.Object3D();
  const stone=[0xb27542,0xa88668,0x655650,0xf1a436].map(c=>new THREE.Color(c)), chip=ORES.map(o=>new THREE.Color(o.chip));
  for (let i=0;i<gravel.count;i++) {
    fragments.push([rand(),rand(),rand(),rand()]);
    gravel.setColorAt(i,stone[i%4]);
  }
  scene.add(gravel);
  return (t,s)=>{
    const working = s.phase==='feed' || s.phase==='hold';
    gravel.visible = working;
    if (!working) return;
    const heads=Array.from({length:6},(_,i)=>cutter(t,i));
    // Most chips from a bit that is inside a pocket are that ore
    const cutting=heads.map(([x,y,z])=>oreAt(x,y,z-s.depth));
    fragments.forEach(([life,offset,dir,size],i)=>{
      const pop = (life+t*(1.1+size*.67))%1;
      const [x,y,z]=heads[i%6];
      const a=dir*tau, force=.4+pop*(.7+offset*1.75);
      m.position.set(12.5+x+force*Math.cos(a),12.5+y+force*Math.sin(a),
        z-s.depth+(.87+1.7*offset)*4*pop*(1-pop));
      m.scale.setScalar((1-pop*.68)*(.046+size*.18));
      m.rotation.set(a,pop*9,life+pop*7);
      m.updateMatrix();
      gravel.setMatrixAt(i,m.matrix);
      const ore=cutting[i%6];
      gravel.setColorAt(i,ore && i%5 ? chip[ore.kind] : stone[i%4]);
    });
    gravel.instanceColor.needsUpdate=true;
    gravel.instanceMatrix.needsUpdate=true;
  };
}

function transport(scene) {
  // Amber markers are a schematic overlay inside the conveyor, emerging
  // through the stationary connector only after its lock command.
  const material = new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false,depthTest:false,depthWrite:false,
    transparent:true,opacity:.94});
  const packets = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),material,120);
  packets.renderOrder=8;
  packets.frustumCulled=false;
  scene.add(packets);
  const outline = new THREE.InstancedMesh(packets.geometry,new THREE.MeshBasicMaterial({
    color:0x773800,toneMapped:false,depthTest:false,depthWrite:false,transparent:true,opacity:.82
  }),120);
  outline.renderOrder=7;
  outline.frustumCulled=false;
  scene.add(outline);
  const marker=new THREE.Object3D(), amber=new THREE.Color(0xffb733), flow=ORES.map(o=>new THREE.Color(o.flow)), tint=new THREE.Color();
  const belowGround=[new THREE.Plane(new THREE.Vector3(0,0,-1),surface)];
  return (t,s,view,overhead,inspection,visibleDepth)=>{
    // Keep the schematic overlay out of the intact building.
    packets.visible=outline.visible=!inspection && (view!=='rig'||!overhead);
    if (!packets.visible) return;
    packets.material.clippingPlanes=outline.material.clippingPlanes=view==='rig'?belowGround:null;
    const source=-20.16-s.depth;
    const socket=-2.46;
    const outlet=s.locked ? socket : socket - (s.depth%7.5);
    const up=outlet-source;
    const total=up+(s.locked?20:0);
    const spacing=Math.max(3.6,total/119);
    // The markers carry the colour of whatever was at the bits when they set off
    const loads=new Map();
    const load=age=>{
      const when=Math.max(0,Math.floor((t-age)/2)*2);
      if(!loads.has(when)){
        const then=state(when);
        let kind=-1;
        if(then.phase==='feed'||then.phase==='hold')for(let i=0;i<6;i++){
          const [x,y,z]=cutter(when,i),ore=oreAt(x,y,z-then.depth);
          if(ore&&ore.kind>kind)kind=ore.kind;
        }
        loads.set(when,kind);
      }
      return loads.get(when);
    };
    packets.count=0;
    for(let d=(t*3.2)%spacing;d<total;d+=spacing) {
      // The opaque ground masks the schematic ore path in the exterior shot.
      if (overhead && source+d<surface-visibleDepth) continue;
      const bend=Math.max(0,d-up);
      const east=Math.max(0,bend-7.5);
      
      marker.position.set(12.5+east,12.5-Math.min(7.5,bend),Math.min(outlet,source+d));
      const size=view==='rig'?.52:.27;
      marker.scale.set(size,size,size);
      if(east>0)marker.scale.x*=2;
      else if(bend>0)marker.scale.y*=2;
      else marker.scale.z*=2.25;
      marker.updateMatrix();
      packets.setMatrixAt(packets.count,marker.matrix);
      const kind=load(d/3.2);
      packets.setColorAt(packets.count,kind<0?amber:tint.copy(flow[kind]));
      marker.scale.multiplyScalar(1.33);
      marker.updateMatrix();
      outline.setMatrixAt(packets.count++,marker.matrix);
    }
    outline.count=packets.count;
    outline.instanceMatrix.needsUpdate=true;
    packets.instanceMatrix.needsUpdate=true;
    if(packets.instanceColor)packets.instanceColor.needsUpdate=true;
  };
}

// Merged rectangular runs of the 385 fixed armour cubes in rig0. Project
// the six extreme corners of each box into a local ground mask. This keeps
// the tower openings and the gap below the deck without a second GLB draw.
function rigShade(light) {
  const bounds=[[0,0,-2,8,0,9],[9,0,-2,11,0,5],[1,1,-1,1,1,-1],[1,1,8,1,1,8],[8,1,9,8,1,9],[1,2,-2,4,2,9],[5,2,-2,8,2,-2],[5,2,0,8,2,9],[1,3,-1,1,4,-1],[1,3,8,1,4,8],[2,3,-2,2,4,7],[5,3,8,7,4,8],[7,3,-2,7,7,-2],[7,3,0,7,4,0],[8,3,9,8,3,9],[8,4,9,9,4,9],[1,5,-2,2,5,17],[3,5,8,6,5,10],[3,5,17,6,5,17],[7,5,0,10,5,0],[7,5,8,7,5,17],[8,5,8,10,5,9],[11,5,0,12,5,9],[2,6,-2,2,7,-2],[2,6,0,2,7,0],[2,6,8,2,7,8],[7,6,0,7,7,0],[7,6,8,7,7,8],[3,8,-2,6,8,-2],[3,8,0,6,8,0],[3,8,8,6,8,8]];
  const map=document.createElement('canvas');
  const size=map.width=map.height=light?256:512;
  const ctx=map.getContext('2d');
  ctx.setTransform(size/192,0,0,size/192,size/2,size/2);
  const texture=new THREE.CanvasTexture(map);
  texture.flipY=false;
  texture.generateMipmaps=false;
  texture.minFilter=THREE.LinearFilter;
  const previous=new THREE.Vector3(0,-2,0);
  function draw(sun) {
    if(sun.y<=0 || previous.distanceToSquared(sun)<.000001)return;
    previous.copy(sun);
    ctx.clearRect(-96,-96,192,192);
    const dx=-sun.x/Math.max(.147,sun.y),dy=sun.z/Math.max(.147,sun.y);
    const sx=Math.sign(dx)||1, sy=Math.sign(dy)||1;
    ctx.beginPath();
    for(const b of bounds){
      const x=(b[sx>0?0:3]-5-.5*sx)*2.5,y=(b[sy>0?1:4]-5-.5*sy)*2.5;
      const w=(b[3]-b[0]+1)*2.5*sx,h=(b[4]-b[1]+1)*2.5*sy;
      const z=(b[2]-.5)*2.5-surface,top=(b[5]+.5)*2.5-surface;
      const l=x+dx*z,r=x+dx*top,t=y+dy*z,d=y+dy*top;
      ctx.moveTo(l,t);ctx.lineTo(l+w,t);ctx.lineTo(r+w,d);
      ctx.lineTo(r+w,d+h);ctx.lineTo(r,d+h);ctx.lineTo(l,t+h);ctx.closePath();
    }
    ctx.fill();
    texture.needsUpdate=true;
  }
  return {draw,texture};
}

// Where a searchlight looks, in seconds of the day and night clock. Each head goes from one spot to the next,
// rests there for a moment and moves on. Lengths and starts differ, so the four never move in step.
function chance(i,k){const v=Math.sin(i*127.1+k*311.7)*43758.5453;return v-Math.floor(v);}
function look(i,k,out){
  // Mostly the ground and trees around the rig, now and then the rig itself
  if(chance(i,k+.5)<.2)return out.set((chance(i,k)-.5)*.36,.02+.16*chance(i+4,k));
  return out.set((chance(i,k)-.5)*2.3,-.2-.42*chance(i+4,k));
}
const from=new THREE.Vector2(),to=new THREE.Vector2();
function patrol(i,time,out){
  const u=time/[8.6,10.1,9.3,11.2][i]+[.15,.62,.38,.81][i],k=Math.floor(u);
  const go=.72+.14*chance(i+8,k),e=THREE.MathUtils.smootherstep(u-k,0,go);
  look(i,k,from);look(i,k+1,to);
  out.lerpVectors(from,to,e);
  out.x+=.012*Math.sin(time*.83+i*2.1);
  out.y+=.008*Math.sin(time*.61+i*1.3);
  return out;
}

// Searchlight towers on the four corners of the pad. The heads rest by day and turn at night.
function searchlights(parent,landscape,cutPlane,light){
  // Seven recessed optics with a slight prismatic rim behind a guard.
  const power={value:0};
  const lamps=new THREE.ShaderMaterial({
    uniforms:{power},side:THREE.DoubleSide,
    vertexShader:`varying vec2 face;
      void main(){
        face=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 face;
      uniform float power;
      void main(){
        float r=length(face);
        if(r>1.)discard;
        float angle=floor(atan(face.y,face.x)*.95493+.5)*1.047198;
        vec2 cell=face-.634*vec2(cos(angle),sin(angle))*step(.317,r);
        float d=length(cell);
        float bowl=1.-smoothstep(.264,.296,d);
        float led=1.-smoothstep(.08,.126,d);
        float rings=.48+.12*sin(98.*d)+.82*cell.y+.47*led;
        vec3 glass=vec3(.089,.127,.175)+vec3(.35,.4,.41)*bowl*rings;
        vec3 beam=vec3(1.,.897,.681)*(.14+.87*bowl+.18*rings+1.2*led);
        vec3 colour=mix(glass,beam,power);
        float guard=1.-smoothstep(.011,.025,abs(abs(face.y)-.31));
        gl_FragColor=vec4(mix(colour,vec3(.075,.082,.093),guard*(1.-.39*power)),1.);
      }`
  });
  const LENGTH=34,tilt=new THREE.Quaternion(),side=new THREE.Vector3(1,0,0),spare=new THREE.Vector3();
  const lens=new THREE.InstancedMesh(new THREE.PlaneGeometry(1.8,1.8),lamps,4);
  const {heads,mounts,frame}=yardKit(light);
  const dust=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{power},
    vertexShader:`varying vec3 point,n;
      varying float along;
      void main(){
        along=uv.y;
        vec4 v=modelViewMatrix*instanceMatrix*vec4(position,1.);
        point=v.xyz;n=normalMatrix*mat3(instanceMatrix)*normal;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`varying vec3 point,n;
      varying float along;
      uniform float power;
      void main(){
        float edge=max(0.,dot(normalize(n),-normalize(point)));
        float fade=(1.-along)*(1.-along);
        gl_FragColor=vec4(1.,.89,.72,power*.23*edge*edge*fade);
      }`
  });
  const haze=new THREE.InstancedMesh(new THREE.CylinderGeometry(6.4,.83,LENGTH,light?14:28,1,true),dust,4);
  parent.add(frame,mounts,heads,lens,haze);
  const poles=[],lights=[],turrets=[],aim=new THREE.Vector2(),up=new THREE.Vector3(0,1,0),orient=new THREE.Quaternion();
  const scale=new THREE.Vector3(1,1,1),matrix=new THREE.Matrix4();
  let k=0;
  for(const x of [-16,16])for(const z of [-30,30]){
    const foot=landscape.heightAt(x,z);
    // A cantilever clears the lens as it pitches toward the pad.
    const head=new THREE.Vector3(x,foot+17.25,z);
    head.addScaledVector(new THREE.Vector3(x,0,z).normalize(),-.87);
    const axis=new THREE.Vector3(x*.45,0,z*.45).sub(head).normalize();
    const i=lights.length,spot=new THREE.SpotLight(0xffefd5,0,95,.38,.85,2);
    spot.position.copy(head);
    spot.target.position.copy(head).addScaledVector(axis,21);
    parent.add(spot,spot.target);
    // The turntable's axis is .87 m behind the head
    turrets.push({pivot:new THREE.Vector3(x,foot+17.25,z),yaw:Math.atan2(-axis.x,-axis.z),pitch:Math.asin(axis.y),head,axis});
    lights.push(spot);poles.push(new THREE.Vector3(x,-z,foot));
    // Stack full 2.5 m blocks with one footing embedded below grade.
    orient.setFromAxisAngle(up,Math.atan2(-axis.x,-axis.z));
    for(let j=0;j<7;j++){
      const centre=new THREE.Vector3(x,foot-1.25+j*2.5,z);
      frame.setMatrixAt(k++,matrix.compose(centre,orient,scale));
    }
    mounts.setMatrixAt(i,matrix.compose(head,orient,scale));
    orient.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.asin(axis.y)));
    heads.setMatrixAt(i,matrix.compose(head,orient,scale));
    lens.setMatrixAt(i,matrix.compose(head.clone().addScaledVector(axis,1.15),orient,scale));
    orient.setFromUnitVectors(up,axis);
    haze.setMatrixAt(i,matrix.compose(head.clone().addScaledVector(axis,13.65),orient,scale));
  }
  function turn(i,yaw,pitch){
    const {pivot,head,axis}=turrets[i],spot=lights[i],cos=Math.cos(pitch);
    head.set(pivot.x-.87*Math.sin(yaw),pivot.y,pivot.z-.87*Math.cos(yaw));
    axis.set(-Math.sin(yaw)*cos,Math.sin(pitch),-Math.cos(yaw)*cos);
    spot.position.copy(head);
    spot.target.position.copy(head).addScaledVector(axis,21);
    orient.setFromAxisAngle(up,yaw);
    mounts.setMatrixAt(i,matrix.compose(head,orient,scale));
    orient.multiply(tilt.setFromAxisAngle(side,pitch));
    heads.setMatrixAt(i,matrix.compose(head,orient,scale));
    lens.setMatrixAt(i,matrix.compose(spare.copy(head).addScaledVector(axis,1.15),orient,scale));
    orient.setFromUnitVectors(up,axis);
    haze.setMatrixAt(i,matrix.compose(spare.copy(head).addScaledVector(axis,LENGTH/2+1.15),orient,scale));
    landscape.beamAt.value[i].copy(head);
    landscape.beamTo.value[i].copy(axis);
  }
  for(const o of [mounts,heads,lens,haze])o.frustumCulled=false;
  let seen=-1;
  return (day,offset,time)=>{
    const strength=1-THREE.MathUtils.smoothstep(day,.14,.87);
    const visible=poles.every(p=>cutPlane.normal.dot(p)+offset>=1);
    frame.visible=mounts.visible=heads.visible=visible;
    lens.visible=visible;
    haze.visible=visible&&strength>.001;
    power.value=strength;
    // Leave the resting pose once the lamps are lit, and return to it before they go out
    const awake=visible?THREE.MathUtils.smoothstep(strength,.35,.95):0,now=awake?time+awake:0;
    if(now!==seen){
      seen=now;
      turrets.forEach(({yaw,pitch},i)=>{
        patrol(i,time,aim);
        turn(i,yaw+aim.x*awake,THREE.MathUtils.lerp(pitch,aim.y,awake));
      });
      for(const o of [mounts,heads,lens,haze])o.instanceMatrix.needsUpdate=true;
    }
    for(const spot of lights)spot.intensity=visible?strength*3400:0;
    landscape.padPower.value=visible?strength:0;
  };
}

export function createEarth(scene, light = false, renderer, key, rig) {
  const finish=outdoorFinish(rig,true,key,surface);
  const world=new THREE.Group();
  world.position.set(12.5,12.5,0);
  const surfaceWorld=new THREE.Group();
  surfaceWorld.rotation.x=Math.PI/2;
  surfaceWorld.position.z=surface;
  world.add(surfaceWorld);
  scene.add(world);
  const cutPlane=new THREE.Plane();
  const shade=rigShade(light);
  const landscape=createLandscape(surfaceWorld,{miner:true,cutPlane,light,renderer,rigMask:shade.texture});
  const flood=searchlights(surfaceWorld,landscape,cutPlane,light);
  const section=new THREE.Group();
  world.add(section);
  const work=new THREE.PointLight(0xffdb9f,128,24,2);
  const stone=createStone(section,surface,landscape,work.position);
  const cuttings=debris(scene), ore=transport(scene);
  // Two reinforced footings bridge the open cut below the platform.
  const pad=new THREE.MeshStandardMaterial({color:0x69767c,roughness:.92,transparent:true});
  const beams=[];
  for (const y of [-9,9]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(36,2,1.1),pad);
    beam.position.set(0,y,surface-.6);
    beams.push(beam);
    world.add(beam);
  }
  // One light travels with the cutting assembly, the other washes the
  // connector and underside of the platform as daylight fades.
  const dock=new THREE.PointLight(0xffc37f,0,22,2);
  dock.position.set(6.8,10.5,2.4);
  // Place sky fill in world space. The rig group is offset from the origin.
  world.add(work,dock);
  let fill;
  if(!light){
    fill=new THREE.HemisphereLight();
    fill.position.set(0,0,1);
    scene.add(fill);
  }
  const update=(camera,view,t,s,inspection=null,solarTime=0,focusZ,shots,away=0)=>{
    if(light && !fill)fill=scene.children.find(o=>o.isHemisphereLight);
    const day=landscape.setTime(solarTime,key,scene,fill);
    shade.draw(landscape.sun);
    dock.intensity=95*(1-day);
    work.position.set(3.6,4.7,tip+8.65-s.depth);
    // The sky and direct sun lose influence on the way down the shaft.
    // Fade at a constant world depth, including manual orbits and inspection.
    if(key) {
      const below=THREE.MathUtils.smoothstep(surface-focusZ,1,22);
      key.intensity*=1-.915*below;
      scene.environmentIntensity*=1-.83*below;
      if(fill)fill.intensity*=1-.855*below;
    }
    finish(day,(1-away)*(1-THREE.MathUtils.smoothstep(surface-focusZ,1,22)));
    // The survey cut follows the eye. Footings, landscape and sky keep
    // the rig's fixed heading and the bed samples stay in map coordinates.
    const azimuth=Math.atan2(camera.position.y-world.position.y,camera.position.x-world.position.x);
    section.rotation.z=azimuth+Math.PI/2;
    cutPlane.normal.set(-Math.cos(azimuth),-Math.sin(azimuth),0);
    // Exterior shots keep the ground intact right down to a low orbit.
    // Open the near bank only as the eye drops to grade or follows the
    // drill underground. Use the same edge for the turf, rock and forest.
    const radius=Math.hypot(camera.position.x-world.position.x,camera.position.y-world.position.y);
    const height=camera.position.z-surface;
    const sweep=THREE.MathUtils.smoothstep(height/Math.max(6.52,radius),.735,1.62);
    const survey=Math.min(horizon,sweep*(.52*radius+27)/Math.max(.001,1-sweep));
    const facing=THREE.MathUtils.smoothstep(focusZ-surface,-2,2);
    const exterior=THREE.MathUtils.smoothstep(height,0,Math.min(42,6+radius*.14))*(radius+26);
    // Crossing the rim with the orbit controls should open the near
    // wall progressively instead of dropping half the shaft at once.
    const rim=bore*(1-THREE.MathUtils.smoothstep(radius,bore-.15,bore+9));
    const overheadPath=radius<bore-.15 || (!inspection && shots.passage && height>0);
    const offset=overheadPath ? radius+26 : Math.max(rim,survey,exterior*facing);
    const overhead=offset>=radius+26;
    cutPlane.constant=offset-cutPlane.normal.dot(world.position);
    pad.opacity=inspection ? 0 : 1-shots.reveal;
    for (const beam of beams) beam.visible = pad.opacity>.001;
    flood(day,offset,solarTime);
    landscape.update(camera,t,offset);
    stone(t,s,view,camera,overhead,offset);
    cuttings(t,s);
    const visibleDepth=radius<bore ? Infinity : Math.max(0,height)*(bore-.6)/(radius-bore+.6);
    ore(t,s,view,offset>=bore,inspection,visibleDepth);
  };
  return update;
}
