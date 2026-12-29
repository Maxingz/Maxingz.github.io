import * as THREE from 'three';

const V = (...a) => new THREE.Vector3(...a);
const { smoothstep } = THREE.MathUtils;

// One row per original block or attached assembly. Each fighter still
// draws its five GLB materials, even after all the blocks separate.
function surface(craft, count) {
  const data = new Float32Array(16*count);
  const table = new THREE.DataTexture(data,4,count,THREE.RGBAFormat,THREE.FloatType);
  const frame = craft.children[0];
  frame.traverse(o => {
    if (!o.isMesh) return;
    const source = o.material, m = o.material = source.clone();
    const key = source.customProgramCacheKey();
    m.customProgramCacheKey = () => 'broken-hull:'+key;
    m.blockTable = table; // included in the player's texture disposal pass
    m.onBeforeCompile = shader => {
      source.onBeforeCompile(shader);
      shader.uniforms.blockTable = { value:table };
      shader.vertexShader = `
        uniform highp sampler2D blockTable;
        attribute vec4 _block;
        varying vec3 hullPoint;
        varying float blast;
        flat varying vec4 strike;
        flat varying vec3 damage;
        vec3 spinPart(vec4 q, vec3 p) {
          return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);
        }
      ` + shader.vertexShader
        .replace('#include <beginnormal_vertex>',`
          #include <beginnormal_vertex>
          int row = int(_block.x);
          vec4 spin = texelFetch(blockTable,ivec2(0,row),0);
          vec4 shift = texelFetch(blockTable,ivec2(1,row),0);
          objectNormal = spinPart(spin, objectNormal);
          #ifdef USE_TANGENT
            objectTangent = spinPart(spin, objectTangent);
          #endif
          strike = texelFetch(blockTable,ivec2(2,row),0);
          damage = texelFetch(blockTable,ivec2(3,row),0).xyz;
        `)
        .replace('#include <begin_vertex>',`
          #include <begin_vertex>
          hullPoint = transformed*16.;
          // The flash lights the inner faces of the wreck, with the
          // underside of the plating remaining in shadow as it tumbles.
          vec3 toCore = vec3(1.,0.,2.)-hullPoint;
          float faceLight = max(dot(normal,toCore)*inversesqrt(.01+dot(toCore,toCore)),0.);
          blast = damage.y*(.025+faceLight)/(1.+.016*dot(toCore,toCore));
          transformed = spinPart(spin,transformed)*shift.w + shift.xyz;
        `);
      // Evaluate burn patterns in the original hull frame. They follow the
      // struck plate through a bank, or as the loose plate tumbles away.
      shader.fragmentShader = `
        varying vec3 hullPoint;
        varying float blast;
        flat varying vec4 strike;
        flat varying vec3 damage;
      ` + shader.fragmentShader.replace('#include <opaque_fragment>',`
        if (strike.w > 0.) {
          vec3 s = hullPoint-strike.xyz;
          vec3 waves = sin(7.3*s.yzx + sin(s*18.4)) + .52*sin(23.*s.zxy);
          float d = length(s)/strike.w + .063*dot(waves,vec3(.65,.72,.83));
          float ash = (1.-smoothstep(.37,1.13,d))*damage.z;
          float scar = 1.-smoothstep(.08,.39,d);
          outgoingLight *= mix(vec3(1.),vec3(.095,.071,.061),ash);
          outgoingLight *= 1.-.71*scar;
          float edge = 1.-smoothstep(.016,.125,abs(d-.31));
          float fracture = smoothstep(.73,1.55,waves.x+.66*waves.y);
          float heat = (edge*(.2+fracture)+scar*.55+ash*fracture*.35)*damage.x;
          outgoingLight += vec3(2.8,.39,.036)*heat + vec3(.74,.53,.21)*max(heat-1.,0.);
        }
        outgoingLight += vec3(1.,.32,.084)*blast*(.13+diffuseColor.rgb*1.9);
        #include <opaque_fragment>
      `);
    };
  });
  return { data, table, frame };
}

function velocity(pose,i,t) {
  return pose(i,t+.015).p.sub(pose(i,t-.015).p).multiplyScalar(1/.03);
}

// All dates, rotations and initial velocities come from the salvo schedule.
// Never integrate frame deltas, so seeking restores the same pieces exactly.
function plan(craft,id,impacts,pose,hitTime,rand) {
  const blocks=craft.children[0].userData.sections.map(([type,x,y,z,X,Y,Z],index)=>{
    const box=new THREE.Box3(V(x,y,z),V(X,Y,Z));
    const size=box.getSize(V());
    return { type, index, box, centre:box.getCenter(V()), size:size.length(), marks:[] };
  });
  const contacts=impacts.filter(e=>e.id===id);
  const randomAxis=()=>V(rand()-.5,rand()-.5,rand()-.5).normalize();
  function release(block,e,terminal) {
    const {p,q}=pose(id,e.time);
    const start=block.centre.clone().applyQuaternion(q).add(p);
    const outward=block.centre.clone().sub(terminal?V(1,0,2):e.point);
    if (!terminal) outward.addScaledVector(e.direction,-1.7);
    if (terminal) outward.y*=2.8;
    const axis=randomAxis(), size=block.size;
    const speed=(terminal?12:8)+(terminal?24:16)*rand();
    const impulse=outward.normalize().addScaledVector(randomAxis(),terminal ? .54 : .72)
      .normalize().multiplyScalar(speed/(.85+size*.064)).applyQuaternion(q);
    const drift=velocity(pose,id,e.time).add(impulse);
    const spin=(1.4+rand()*4.8)/(1+size*.21);
    block.flight={at:e.time,start,q,axis,spin,drift,terminal};
  }
  for (const e of contacts) {
    const rocket=e.kind==='rocket', r=rocket?4.8:2.85;
    const candidates=[];
    for (const b of blocks) {
      if (b.flight) continue;
      const d=b.box.distanceToPoint(e.point);
      if (d>r*1.28) continue;
      b.marks.push({at:e.time,point:e.point,r,d});
      if (e.time>=hitTime && id===2) continue;
      // Do not remove a surface that a later hit relies on. Keep the working
      // engines, gun mounts and structural spars attached until destruction.
      if (['armour','slope','cockpit','gun','engine','wing','launcher'].includes(b.type)) continue;
      if (contacts.some(later=>later.time>e.time && b.box.distanceToPoint(later.point)<.08)) continue;
      if (d<(rocket?3.1:1.55)) candidates.push({b,score:d+.13*b.centre.distanceTo(e.point)});
    }
    candidates.sort((a,b)=>a.score-b.score);
    for(const {b} of candidates.slice(0,rocket?3:1)) release(b,e,false);
  }
  if (id===2) for(const b of blocks) {
    if(!b.flight) release(b,{time:hitTime},true);
  }
  return blocks;
}

function rig(craft,id,impacts,pose,hitTime,rand) {
  const blocks=plan(craft,id,impacts,pose,hitTime,rand);
  const {data,table,frame}=surface(craft,blocks.length);
  const lost=craft.userData.lost=new Uint8Array(blocks.length);
  const inverse=new THREE.Quaternion(),q=new THREE.Quaternion(),rotation=new THREE.Quaternion();
  const offset=V(),pivot=V();
  const end=pose(id,hitTime),drift=velocity(pose,id,hitTime);
  const components=craft.children.slice(1);
  let scattered=false;
  return (time,away)=>{
    const wreck=id===2 && time>=hitTime && time<20.7;
    craft.userData.wreckAge=wreck?time-hitTime:-1;
    if(wreck) {
      craft.visible=away===0;
      craft.position.copy(end.p).addScaledVector(drift,time-hitTime);
      craft.quaternion.copy(end.q);
      craft.scale.setScalar(1);
    }
    for(const component of components)component.visible=!wreck;
    if(!craft.visible)return;
    inverse.copy(craft.quaternion).invert();
    let flying=false;
    data.fill(0);
    for (const b of blocks) {
      const n=b.index*16, f=b.flight;
      data[n+3]=data[n+7]=1;
      lost[b.index]=0;
      if(f && time>=f.at){
        lost[b.index]=1;
        const age=time-f.at;
        const scale=f.terminal?1-smoothstep(age,4.45,5.85):1-smoothstep(age,2.1,3.5);
        data[n+7]=scale;
        if(scale<=0)continue;
        flying=true;
        // Apply inertia and spin in space, then undo the moving parent's pose.
        rotation.setFromAxisAngle(f.axis,age*f.spin);
        q.copy(inverse).multiply(f.q).multiply(rotation);
        offset.copy(f.start).addScaledVector(f.drift,age).sub(craft.position).applyQuaternion(inverse);
        pivot.copy(b.centre).applyQuaternion(q).multiplyScalar(scale);
        offset.sub(pivot).multiplyScalar(1/16);
        q.toArray(data,n);
        offset.toArray(data,n+4);
        data[n+13]=(f.terminal ? 3.4 : .42)*Math.exp(-age*5.6);
      }
      let best=0;
      for(const mark of b.marks) {
        if(time<mark.at)break;
        const age=time-mark.at;
        const score=1.4-mark.d/mark.r+Math.exp(-age*2);
        if(score<=best)continue;
        best=score;
        mark.point.toArray(data,n+8);
        data[n+11]=mark.r;
        data[n+12]=1.65*Math.exp(-age*1.45)+.19*Math.exp(-age*.16);
        data[n+14]=1;
      }
    }
    if(scattered!==flying) {
      scattered=flying;
      frame.traverse(o=>{if(o.isMesh)o.frustumCulled=!flying;});
    }
    table.needsUpdate=true;
  };
}

export function fighterDamage({fighters,impacts,pose,hitTime,rand}) {
  const update=fighters.map((craft,i)=>rig(craft,i,impacts,pose,hitTime,rand));
  return (time,away)=>{
    for(const frame of update)frame(time>25?0:time,away);
  };
}
