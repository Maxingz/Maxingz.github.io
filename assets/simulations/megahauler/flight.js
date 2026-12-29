import * as THREE from 'three';
import { fanAngle } from './running.js?v=2c053ff748bd';
import { createLandscape, outdoorFinish } from './landscape.js?v=293150bceada';

export const duration = 34;
export const chapters = [
  [0,'Forest approach'], [8,'Crossing the shoreline'],
  [14,'Lake skimming'], [21,'Climbing out'], [28,'Ridge turn']
];

const TAU = Math.PI*2;
const {sin,cos} = Math;
const {smoothstep} = THREE.MathUtils;
const up = new THREE.Vector3(0,1,0);

// Spin each of the ten exported propellers about its own local nozzle axis.
// Keep the loaded matrices so rewinding and single-frame seeks are exact.
// The four small thrusters that help the carrier climb, and how hard they work
export const lifts = [-7.5, 7.5].flatMap(x => [[x, -6.24, 0], [x, -6.24, 25]]);
export function climb(t) { const a=t*TAU/duration; return smoothstep(-31*(1-cos(a))*sin(a),1,37); }

function fans(model) {
  const blades = [];
  model.getObjectByName('thrusters_LargeFlatAtmosphericThrusterLarge_Propeller')?.traverse(mesh=>{
    if(!mesh.isInstancedMesh) return;
    const poses=Array.from({length:mesh.count},(_,i)=>{
      const m=new THREE.Matrix4();
      mesh.getMatrixAt(i,m);
      return m;
    });
    blades.push({mesh,poses});
  });
  const spin=new THREE.Matrix4(), result=new THREE.Matrix4();
  return phase=>{
    for (const {mesh,poses} of blades) {
      poses.forEach((base,i)=>{
        const sign=base.elements[12]>0?1:-1;
        spin.makeRotationZ(sign*(fanAngle(phase))+.37*i);
        mesh.setMatrixAt(i,result.multiplyMatrices(base,spin));
      });
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
}

function haloTexture() {
  const data=new Uint8Array(64*64*4);
  for(let j=0;j<64;j++) for(let i=0;i<64;i++) {
    const rr=((i-31.5)**2+(j-31.5)**2)/1024;
    const a=Math.max(0,Math.exp(-5.5*rr)-.004);
    data.set([255,255,255,Math.round(255*a)],(64*j+i)*4);
  }
  const map=new THREE.DataTexture(data,64,64);
  map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// A radial falloff and a series of dimmer shock cells inside each jet.
// Exhaust pressure changes over the bank and climb, independent of frame rate.
function propulsion(body) {
  const map=haloTexture(), phase={value:0}, burn={value:0};
  const jet = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
    uniforms:{phase,burn},
    vertexShader:[
      'uniform float phase; varying vec2 v; varying float edge;',
      'void main(){',
      ' v=uv; float d=v.y;',
      ' vec3 p=position;',
      ' p.xz*=1.+.045*sin(phase*71.+d*26.)+.09*sin(d*24.-.8);',
      ' vec4 eye=modelViewMatrix*vec4(p,1.);',
      ' edge=abs(dot(normalize(normalMatrix*normal),normalize(-eye.xyz)));',
      ' gl_Position=projectionMatrix*eye;',
      '}'
    ].join('\n'),
    fragmentShader:[
      'uniform float phase,burn; varying vec2 v; varying float edge;',
      'void main(){',
      ' float d=v.y;',
      ' float pulse=pow(.5+.5*sin(24.*d+1.2),3.);',
      ' float streak=.81+.19*cos(100.531*v.x+2.*sin(24.*d-11.*phase));',
      ' float heat=clamp(.88-1.16*d+.33*pulse,0.,1.);',
      ' vec3 color=mix(vec3(1.,.28,.055),vec3(1.,.96,.73),heat);',
      ' float a=(1.-smoothstep(.04,1.,d))*streak*(.58+.32*pulse)*(.26+.74*smoothstep(.01,.85,edge));',
      ' gl_FragColor=vec4(color,a*burn);',
      '}'
    ].join('\n')
  });
  jet.forceSinglePass=true;
  const cone=new THREE.CylinderGeometry(.08,1,1,28,24,true).translate(0,.5,0);
  const core=new THREE.CircleGeometry(1,32);
  const hot = new THREE.MeshBasicMaterial({color:0xfff6ba,transparent:true,toneMapped:false,side:THREE.DoubleSide});
  const jets=[],verniers=[];
  function plume(x,y,z,r,yaw,trim=false) {
    const nozzle = new THREE.Group();
    nozzle.position.set(x,y,z);
    nozzle.rotation.y=yaw;
    const heat=new THREE.Mesh(core,hot);
    heat.scale.setScalar(.88*r);
    const flare = new THREE.Sprite(new THREE.SpriteMaterial({
      map,color:0xff9e36,toneMapped:false,blending:THREE.AdditiveBlending,depthWrite:false
    }));
    flare.position.z=r*.4;
    flare.scale.setScalar(6*r);
    const flame=new THREE.Mesh(cone,jet);
    flame.rotation.x=Math.PI/2;
    flame.scale.set(r,1,r);
    nozzle.add(flare,flame,heat);
    body.add(nozzle);
    (trim?verniers:jets).push({nozzle,flame,flare,r});
  }
  // Dimensions are the outlet rims of the large and small industrial nozzles.
  for (const sign of [-1,1]) {
    plume(sign*7.5,0,38.75,2.74,0);
    plume(sign*10,5,33.74,.9,0);
    for (const z of [0,25]) plume(sign*7.5,-6.24,z,.8,0,true);
  }
  // Only the two aft and two centre pairs have downward-facing small nozzles.
  for (const {nozzle} of verniers) nozzle.rotation.x=Math.PI/2;
  return (a,climb,light)=>{
    hot.opacity=light;
    phase.value=a;
    const thrust=.65+.13*cos(2*a)+.22*climb;
    burn.value=(.78+.2*thrust)*light;
    jets.forEach(({flame,flare,r},i)=>{
      flame.scale.y=r*(4.9+4*thrust+.24*sin(97*a+i*2.3));
      flare.material.opacity=(.66+.16*thrust+.06*sin(79*a-i))*light;
    });
    for(const {nozzle,flame,flare,r} of verniers) {
      nozzle.visible=climb>.1;
      flame.scale.y=r*(2+4*climb);
      flare.material.opacity=.42*climb*light;
    }
  };
}

// Project the silhouette onto a grid sampled from the same terrain as the
// visible landscape. This keeps the shadow attached through the lake crossing.
function groundShadow(scene,heightAt,sun,light) {
  const nx=light?8:12,nz=light?24:35;
  const grid=new THREE.PlaneGeometry(1,1,nx,nz);
  const positions=grid.attributes.position;
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    uniforms:{strength:{value:.3}},
    vertexShader:'varying vec2 tc; void main(){tc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:[
      'varying vec2 tc;uniform float strength;',
      'void main(){',
      ' float z=tc.y;float x=abs(tc.x-.5);',
      ' float w=.255+.12*smoothstep(.3,.44,z)+.03*sin(4.*z);',
      ' float m=(1.-smoothstep(w-.13,w+.11,x))*smoothstep(.02,.12,z)*(1.-smoothstep(.86,1.,z));',
      ' gl_FragColor=vec4(.02,.07,.12,m*strength);',
      '}'
    ].join('\n')
  });
  material.forceSinglePass=true;
  const shade=new THREE.Mesh(grid,material);
  shade.frustumCulled=false;
  shade.renderOrder=1;
  scene.add(shade);
  const point=new THREE.Vector3(),along=new THREE.Vector3(),across=new THREE.Vector3(),axis=new THREE.Vector3();
  return ship=>{
    shade.visible=sun.y>.065;
    if(!shade.visible)return;
    // The hull is about 44 m wide and 22 m high. Spread the grid across the sun's direction, so a banked
    // ship that is edge-on to the sun still throws the shadow of its side and not a thin line.
    along.set(0,0,1).applyQuaternion(ship.quaternion);
    across.crossVectors(along,sun);
    if(across.lengthSq()<.0001)across.set(1,0,0).applyQuaternion(ship.quaternion);
    across.normalize();
    const wide=44*Math.abs(axis.set(1,0,0).applyQuaternion(ship.quaternion).dot(across))
      +22*Math.abs(axis.set(0,1,0).applyQuaternion(ship.quaternion).dot(across));
    for(let j=0;j<=nz;j++) for(let i=0;i<=nx;i++) {
      point.copy(ship.position).addScaledVector(across,(i/nx-.5)*wide).addScaledVector(along,(j/nz-.5)*154);
      let sx=point.x,sz=point.z,h=0;
      for(let pass=0;pass<3;pass++) {
        const dist=(point.y-h)/sun.y;
        sx=point.x-dist*sun.x;
        sz=point.z-dist*sun.z;
        h=Math.max(0,heightAt(sx,sz));
      }
      positions.setXYZ((nx+1)*j+i,sx,h+.32,sz);
    }
    positions.needsUpdate=true;
    material.uniforms.strength.value=(.38-.17*smoothstep(ship.position.y,34,94))*smoothstep(sun.y,.065,.22);
  };
}

// The airframe's local forward is -Z. Turn, climb and roll all follow the
// tangent of the circuit. Phase zero and one complete revolution coincide.
function position(out,a) {
  const valley=.5-.5*cos(a);
  return out.set(350*cos(a),95-62*valley*valley,-270*sin(a));
}

function attitude(rotation,a,dy) {
  const dx=-350*sin(a),dz=-270*cos(a);
  const yaw=Math.atan2(-dx,-dz);
  const pitch=Math.atan2(dy,Math.hypot(dx,dz));
  const turn=.235+.12*cos(2*a)-.145*cos(a+.55);
  rotation.set(pitch,yaw,turn,'YXZ');
  return yaw;
}

// Ten 3.23 m fans, in blueprint metres. Reconstruct the previous 2.375 s of
// downwash analytically, so seeking, replay and low frame rates agree.
// One small texture stores pressure, disturbed water and the horizontal flow.
function lakeWash(scene,light) {
  const fans=[];
  for(const side of [-1,1])for(const z of [-80,-70,-60,7.5,17.5])
    fans.push(new THREE.Vector3((z<0?10:12.5)*side,0,z+23.1));
  const grid=light?96:144,cell=312/grid;
  const data=new Uint8Array(grid*grid*4),sums=new Float32Array(data.length);
  const field=new THREE.DataTexture(data,grid,grid);
  field.magFilter=field.minFilter=THREE.LinearFilter;
  const area=new THREE.Vector4();
  const n=light?200:400,xyz=new Float32Array(3*n),fade=new Float32Array(n);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(xyz,3));
  geo.setAttribute('alpha',new THREE.BufferAttribute(fade,1));
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:[
      'attribute float alpha; varying float strength;',
      'void main(){',
      ' strength=alpha;',
      ' vec4 p=modelViewMatrix*vec4(position,1.);',
      ' gl_Position=projectionMatrix*p;',
      ' gl_PointSize=clamp(2670./max(1.,-p.z),1.,32.);',
      '}'
    ].join('\n'),
    fragmentShader:[
      'varying float strength;',
      'void main(){',
      ' float r=length((gl_PointCoord-.5)*vec2(1.,1.9));',
      ' gl_FragColor=vec4(.85,.927,.961,strength*exp(-16.*r*r));',
      '}'
    ].join('\n')
  });
  const spray = new THREE.Points(geo,material);
  spray.frustumCulled=false;
  scene.add(spray);
  const origin=new THREE.Vector3(),axis=new THREE.Vector3(),p=new THREE.Vector3();
  const rot=new THREE.Euler(),q=new THREE.Quaternion();
  function step(a,ship,day,heightAt) {
    area.z=0;
    spray.visible=false;
    if(ship.position.y>84)return;
    // Snap texels to the lake, so fine surface detail does not swim with the hull.
    const yaw=ship.rotation.y;
    area.set(Math.round((ship.position.x+44*sin(yaw))/cell)*cell,
             Math.round((ship.position.z+44*cos(yaw))/cell)*cell,0,a);
    sums.fill(0);
    let active=false;
    for(let j=0;j<19;j++) {
      const age=j*.125, phase=a-age*TAU/duration;
      position(origin,phase);
      attitude(rot,phase,-31*(1-cos(phase))*sin(phase));
      const aftX=sin(rot.y),aftZ=cos(rot.y);
      axis.set(0,-1,0).applyQuaternion(q.setFromEuler(rot));
      for(let f=0;f<fans.length;f++) {
        p.copy(fans[f]).applyQuaternion(q).add(origin);
        const drop=-p.y/axis.y;
        p.addScaledVector(axis,drop);
        const power=1-smoothstep(drop,22,65);
        const radius=3.23+.17*drop+age*(2.12+1.34*age);
        if(!j) {
          // The carrier outruns each short burst of low spray.
          for(let k=f;k<n;k+=fans.length){
            const life=(a*43/TAU+k*.61803399)%1;
            const across=radius*sin(k*2.39996)*(.52+.78*life);
            const aft=life*(31+9*cos(k*4.7));
            const x=p.x+aft*aftX+across*aftZ,z=p.z+aft*aftZ-across*aftX;
            xyz[3*k]=x;xyz[3*k+1]=.18+sin(life*Math.PI)*(1.25+.86*cos(k));xyz[3*k+2]=z;
            fade[k]=power>0&&heightAt(x,z)<0?.294*(.28+.72*day)*power*sin(life*Math.PI):0;
          }
        }
        if(power<.002)continue;
        active=true;
        // A gust follows the time it struck the lake. Older streaks drift
        // apart as neighbouring fans shed eddies at different phases.
        const gust=sin(phase*51+f*2.4)+.55*sin(phase*89-f*1.7);
        const drift=age*(3.65*Math.sign(fans[f].x)+(2.9+age*1.35)*gust);
        const cx=(p.x+drift*aftZ-area.x)/cell+(grid-1)*.5;
        const cz=(p.z-drift*aftX-area.y)/cell+(grid-1)*.5;
        const r=1.65*radius/cell,inv=1/r;
        const impulse=power*Math.exp(-age*6.9),trail=power*(1-age/2.375)**1.38*(.96+.4*gust);
        const endX=Math.min(grid,cx+r),endZ=Math.min(grid,cz+r);
        for(let z=Math.max(0,Math.ceil(cz-r));z<endZ;z++) {
          const v=(z-cz)*inv;
          for(let x=Math.max(0,Math.ceil(cx-r));x<endX;x++){
            const u=(x-cx)*inv,across=(u*aftZ-v*aftX)*(1.84-.49*Math.min(1,age));
            const aft=u*aftX+v*aftZ,fall=1-across*across-aft*aft;
            if(fall<=0)continue;
            const i=(z*grid+x)*4;
            const weight=fall*fall,flux=weight*impulse;
            sums[i]+=flux*fall;
            sums[i+1]+=weight*trail;
            const shear=flux*across+weight*trail*.14*gust;
            sums[i+2]+=shear*aftZ+flux*.34*aftX;
            sums[i+3]-=shear*aftX-flux*.34*aftZ;
          }
        }
      }
    }
    if(!active)return;
    for(let i=0;i<data.length;i+=4){
      data[i]=Math.min(255,93*sums[i]);
      data[i+1]=Math.min(255,53*sums[i+1]);
      data[i+2]=Math.max(0,Math.min(255,128+127*sums[i+2]));
      data[i+3]=Math.max(0,Math.min(255,128+127*sums[i+3]));
    }
    area.z=1/(grid*cell);
    field.needsUpdate=true;
    spray.visible=true;
    geo.attributes.position.needsUpdate=geo.attributes.alpha.needsUpdate=true;
  }
  return {field,area,step};
}

export function create({scene,camera,model,renderer,orbit,frameCamera,light=false}) {
  const downwash=lakeWash(scene,light);
  const {heightAt,sun,setTime,update,lighting}=createLandscape(scene,{renderer,light,downwash});
  const key=new THREE.DirectionalLight(0xffd6a4,5.1);
  // Keep a compact sun shadow map around the moving carrier. Mountains and
  // trees have their own baked shading and never enter the ship's depth pass.
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  key.castShadow=true;
  const shadowSize=light?768:1024;
  key.shadow.mapSize.set(shadowSize,shadowSize);
  Object.assign(key.shadow.camera,{near:2,far:380,left:-87,right:87,top:87,bottom:-87});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias=.078;
  key.shadow.bias=-.00025;
  model.traverse(o=>{ if(o.isMesh && !o.material.transparent)o.castShadow=o.receiveShadow=true; });
  const bounce=new THREE.HemisphereLight(light ? 0xd8ebff : 0xbedbff,light ? 0x9d9183 : 0x968374,light ? 3.28 : .89);
  scene.environmentIntensity=.28;
  const ship=new THREE.Group();
  // Place effects in the same native coordinates as the blueprint meshes.
  const body=new THREE.Group();
  body.position.z=23.1;
  body.add(model);
  ship.add(body);
  key.target=ship;
  scene.add(ship,key,bounce);
  const rotors=fans(model);
  const plumes=new THREE.Group();
  body.add(plumes);
  const exhaust=propulsion(plumes);
  const finish=outdoorFinish(model,false,key);
  const shadow=groundShadow(scene,heightAt,sun,light);
  const aim=new THREE.Vector3(),offset=new THREE.Vector3(),right=new THREE.Vector3(),vertical=new THREE.Vector3();
  const corner=new THREE.Vector3(), heading=new THREE.Quaternion();
  const bounds=[];
  for (const [z,width,lower,upper] of [[-62,14,-3,2],[-50,15,-7,3],[-30,15,-8,3],[-20,14,-9,13],[15,14,-12,13],[25,18,-10,13],[45,18,-9,11],[59,15,-9,12],[62,11,-4,4],[79,8,-1,1]]) {
    for(const x of [-width,width])for(const y of [lower,upper])bounds.push(new THREE.Vector3(x,y,z));
  }

  const projected=bounds.map(()=>new THREE.Vector3());
  // While the sun moves by less than a degree, keep the Light shadow in
  // hull coordinates. Reproject it to the current pose, even through a bank.
  const baked=new THREE.Matrix4(), inverse=new THREE.Matrix4(), facing=new THREE.Quaternion();
  const previousLight=new THREE.Vector3();
  let selection, refresh=false;
  function trackShade(shown) {
    ship.updateMatrix();
    const map=key.shadow;
    map.autoUpdate=false;
    if (!map.map || shown!==selection || facing.angleTo(ship.quaternion)>.017 || previousLight.dot(lighting)<.99986) {
      previousLight.copy(lighting);
      facing.copy(ship.quaternion);
      selection=shown;
      baked.copy(ship.matrix);
      map.needsUpdate=refresh=true;
    } else {
      if (refresh) baked.premultiply(map.matrix);
      refresh=false;
      map.matrix.multiplyMatrices(baked,inverse.copy(ship.matrix).invert());
    }
  }
  return (t,away=0,shown,solarTime=0)=>{
    plumes.visible=away<1;
    const a=t*TAU/duration;
    const dy=-31*(1-cos(a))*sin(a);
    const yaw=attitude(ship.rotation,a,dy);
    position(ship.position,a);
    // Sample beneath the hull and both ends. The long carrier crosses
    // the shoreline gradually, even where the lake has narrow coves.
    let lake=0;
    for(const length of [-44,-22,0,22,44])
    lake+=.2*(1-smoothstep(heightAt(ship.position.x+length*sin(yaw),ship.position.z+length*cos(yaw)),-3,5));
    const day=setTime(solarTime,key,scene,bounce,lake);
    key.position.copy(ship.position).addScaledVector(lighting,190);
    finish(day,1-away);
    if(light)trackShade(shown);
    rotors(a);
    exhaust(a,smoothstep(dy,1,37),(1-away)**2);
    shadow(ship);
    downwash.step(a,ship,day,heightAt);

    // Orbit against the turn to hold the skyline stable. Leave the deck
    // in view during the approach and descend beside it over the water.
    const bearing=yaw+.76-a+.4*sin(a)-.1*sin(2*a);
    const elevation=.211+.05*(1-smoothstep(camera.aspect,.42,.7))+.211*cos(a-1.74)+.04*sin(2*a)-.092*Math.pow(.5+.5*cos(a+.12),6);
    offset.set(sin(bearing)*cos(elevation),sin(elevation),cos(bearing)*cos(elevation));
    right.crossVectors(up,offset).normalize();
    vertical.crossVectors(offset,right);
    const slope=Math.tan(THREE.MathUtils.degToRad(.5*camera.fov));
    // Fit the asymmetric hull in projection, including the bright part of
    // the two rear plumes. Re-centre the composition during the fly-around.
    bounds.forEach((local,i)=>{
      corner.copy(local).applyQuaternion(ship.quaternion);
      projected[i].set(corner.dot(right),corner.dot(vertical),corner.dot(offset));
    });
    let near=98,far=Math.max(220,265/camera.aspect),xmin,xmax,ymin,ymax;
    for(let pass=0;pass<18;pass++) {
      const d=(near+far)*.5;
      xmin=ymin=Infinity;
      xmax=ymax=-Infinity;
      for(const p of projected) {
        const k=1/(d-p.z);
        xmin=Math.min(xmin,p.x*k); xmax=Math.max(xmax,p.x*k);
        ymin=Math.min(ymin,p.y*k); ymax=Math.max(ymax,p.y*k);
      }
      if (xmax-xmin>1.56*slope*camera.aspect || ymax-ymin>1.29*slope) near=d;
      else far=d;
    }
    const distance=far;
    aim.copy(ship.position)
      .addScaledVector(right,(xmin+xmax)*.47*distance)
      .addScaledVector(vertical,(ymin+ymax)*.47*distance);
    camera.position.copy(ship.position).addScaledVector(offset,distance);
    const land=Math.max(0,heightAt(camera.position.x,camera.position.z));
    camera.position.y=Math.max(camera.position.y,land+33);
    camera.up.copy(up);
    camera.lookAt(aim);
    // Follow the nose around the valley but keep the local horizon level
    // while the deck banks. Resolve the tightest fit for the chosen angle.
    const reference=orbit(ship,heading.setFromAxisAngle(up,yaw));
    if(reference) {
      // The line of sight must clear the shoreline as well as the water.
      // Limit elevation in the terrain, preserving the selected distance.
      const p=ship.position;
      offset.subVectors(camera.position,p);
      const zoom=offset.length()/reference;
      offset.normalize();
      const yaw=Math.atan2(offset.x,offset.z);
      let el=Math.asin(THREE.MathUtils.clamp(offset.y,-1,1));
      for(let pass=0;pass<4;pass++) {
        right.set(cos(yaw),0,-sin(yaw));
        vertical.crossVectors(offset,right);
        let fit=reference;
        for(const b of bounds) {
          corner.copy(b).applyQuaternion(ship.quaternion);
          const span=Math.max(Math.abs(corner.dot(right))/camera.aspect,Math.abs(corner.dot(vertical)));
          fit=Math.max(fit,corner.dot(offset)+span/(.89*slope));
        }
        const radius=fit*zoom;
        camera.position.copy(p).addScaledVector(offset,radius);
        let floor=el;
        for(let d=8;d<radius+8;d+=8){
          const r=Math.min(d,radius), k=r*cos(el);
          const land=Math.max(0,heightAt(p.x+k*sin(yaw),p.z+k*cos(yaw)));
          const clearance=5+24*smoothstep(land,.1,2.6);
          floor=Math.max(floor,Math.asin(THREE.MathUtils.clamp((land+clearance-p.y)/r,-1,1)));
        }
        if(floor<=el+.0001)break;
        el=floor;
        offset.set(sin(yaw)*cos(el),sin(el),cos(yaw)*cos(el));
        camera.position.copy(p).addScaledVector(offset,radius);
      }
      camera.lookAt(p);
    }
    frameCamera?.(camera,heightAt);
    update(camera,t);
  };
}
