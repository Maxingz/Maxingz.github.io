// Infinite orbital scenery. Only the four space models load these maps.
import * as THREE from 'three';
import chart from './star-chart.js?v=b45e22249d58';
import atlas, { weather, globes } from './worlds.js?v=1900a30d6da8';

const V=(...xyz)=>new THREE.Vector3(...xyz);
const up=V(0,1,0);
const orbits={
  // Body offsets are tangents from the opening sightline. The whole sky is
  // fixed in world directions, even as the camera and model turn separately.
  mega:{view:[-1,-.55,-1.3],roll:.44,latitude:.075,longitude:.35,
    bodies:[[0,.296,-.433,.388,.19],[3,-.302,.164,.014,-.12]]},
  msb:{view:[-1,-.55,-1.3],roll:-.53,latitude:-.045,longitude:2.07,
    bodies:[[1,-.249,.177,.068,.31],[3,.265,.17,.010,-.37]]},
  minax:{view:[-.9,-.34,-.62],roll:.52,latitude:.129,longitude:-1.28,
    bodies:[[2,-.503,-.287,.302,-.53],[3,-.193,.157,.015,1.24]]},
  major:{view:[-.654,-.371,.659],roll:-.39,latitude:.104,longitude:-.26,
    bodies:[[0,-.515,-.391,.364,-.47]]}
};

function texture(source,light,sky) {
  let image=source;
  if(light) {
    image=document.createElement('canvas');
    image.width=source.width/2;
    image.height=source.height/2;
    image.getContext('2d').drawImage(source,0,0,image.width,image.height);
  }
  const t=new THREE.Texture(image);
  if(source===weather)t.wrapS=THREE.RepeatWrapping;
  if(sky) {
    t.wrapS=THREE.RepeatWrapping;
    t.generateMipmaps=false;
    t.minFilter=THREE.LinearFilter;
  }
  t.needsUpdate=true;
  return t;
}

// Project the visible hemisphere aligned with the local tangent plane. The
// baked maps contain only albedo. The current sun drives phase and airglow.
function planet(map,kind,direction,radius,tilt,sun,far,light,weatherTime) {
  const ring=kind===1, span=ring?2.42:1.23;
  const air=[V(.148,.56,1.),V(.96,.698,.395),V(1.,.47,.215),V(.23,.255,.29),V(.3,.27,.23),V(1.,.79,.46),V(.99,.725,.48),V(.38,.92,1.),V(.21,.53,1.),V(.85,.275,.95)][kind];
  const index=kind-4;
  const patch=kind===0?[.375,.625,.374]:index>=0?
    (index<3?[.875,.875-.25*index,.124]:[.125+(index-3)*.25,.125,.124]):
    [.25+.5*(kind%2),kind<2?.75:.25,.249];
  const geo=new THREE.PlaneGeometry(2*span,2*(ring?1.26:span));
  const body=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    defines:ring?{RINGS:1}:kind===0?{OCEAN:1}:{},
    uniforms:{
      ...(kind===0?{clouds:{value:texture(weather,light,false)},weatherTime}:{}),
      surface:{value:map},sun:{value:sun},air:{value:air},
      patchUV:{value:V(...patch)},kind:{value:kind},
      gas:{value:[1,.45,.49,.027,0,.75,.33,.48,.55,.88][kind]}
    },
    vertexShader:`
      varying vec2 coord;
      varying vec3 light;
      uniform vec3 sun;
      void main(){
        coord=position.xy;
        light=normalize(sun*mat3(modelMatrix));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D surface;
      uniform vec3 air;
      uniform vec3 patchUV;
      uniform float kind;
      uniform float gas;
      #ifdef OCEAN
      uniform sampler2D clouds;
      uniform float weatherTime;
      // Cloud cover is a separate geographic layer. Let the longitudes
      // wrap continuously, with bounded shear to keep fronts coherent.
      vec2 cloudUV(vec3 p) {
        float lat=asin(clamp(p.y,-1.,1.));
        float lon=atan(p.x,max(p.z,.0001));
        float flow=.00069*weatherTime+.005*sin(6.*lat+.086*weatherTime);
        return vec2(.35+.159154943*lon-flow,.5+.318309886*lat+.0016*sin(5.*lon+.12*weatherTime));
      }
      #endif
      varying vec2 coord;
      varying vec3 light;
      void main(){
        float r=length(coord);
        float edge=max(fwidth(r),.0006);
        float mask=1.-smoothstep(1.-edge,1.+edge,r);
        vec3 n=vec3(coord,sqrt(max(0.,1.-r*r)));
        float day=smoothstep(-.15,.58,dot(normalize(n),light));
        float incidence=max(0.,dot(n,light));
        float limb=pow(1.-n.z,3.);
        vec3 base=texture2D(surface,patchUV.xy+patchUV.z*clamp(coord,-1.,1.)).rgb;
        #ifdef OCEAN
        vec2 uv=cloudUV(n);
        float cloud=texture2D(clouds,uv,-.45).r;
        float shadow=texture2D(clouds,uv+light.xy*vec2(.00094,.00186)).r;
        float ocean=smoothstep(.05,.123,base.b-base.r);
        float glint=pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),36.);
        base+=ocean*glint*vec3(.36,.38,.39);
        base*=1.-.48*shadow;
        vec3 white=vec3(.945,.973,1.)*(.92+.18*cloud+.26*(cloud-shadow));
        base=mix(base,white,smoothstep(.015,1.,pow(cloud,.86)));
        #endif
        #ifdef RINGS
        // Use the ring plane as the equator. Broad ochre belts fade into polar haze.
        vec3 axis=normalize(vec3(0.,1.,.311));
        float latitude=dot(axis,n);
        float lat=latitude+.007*(base.g-.52);
        float belts=.039*sin(lat*18.)+.018*sin(lat*45.)+.011*sin(lat*79.);
        float fine=1.-smoothstep(.006,.026,fwidth(lat));
        belts+=fine*(.009*sin(148.*lat)+.006*sin(265.*lat));
        base=mix(vec3(.982,.892,.689),vec3(.685,.538,.373),smoothstep(.08,.74,abs(lat)));
        base=mix(base,vec3(.412,.49,.482),smoothstep(.72,1.,abs(lat))*.76);
        base+=belts+vec3(.063,.082,.088)*(base.g-.54);
        #endif
        if(kind==2.) {
          // Dark volcanic highlands and a pale, dusty basin floor.
          base=mix(base,base.bgr*vec3(.82,.73,.58),.26);
          base*=.8+.23*smoothstep(.19,.59,base.g);
        }
        if(kind==3.){
          // Raking light catches the crater rims without brightening night.
          float relief=dot(vec2(dFdx(base.r),dFdy(base.r)),light.xy);
          base*=clamp(1.+relief*2.3,.64,1.32);
        }
        float d=max(0.,r-1.);
        float halo=gas*(.14*exp(-d*29.)+.83*exp(-d*182.))*(.08+.92*day);
        vec3 surfaceLight=base*(.036+day*(.32+.57*sqrt(incidence)))+vec3(.008,.012,.024);
        #ifdef OCEAN
        float sunlit=smoothstep(-.12,.47,dot(n,light));
        float optical=pow(1.-n.z,1.65);
        halo=(.14*exp(-d*34.)+.93*exp(-d*193.))*(.032+.968*sunlit);
        surfaceLight=base*(.015+sunlit*(.37+.63*sqrt(incidence)));
        surfaceLight=mix(surfaceLight,vec3(.17,.395,.695)*sunlit,.54*optical);
        surfaceLight+=vec3(.047,.13,.237)*(.08+.92*sunlit)*(.33+optical);
        surfaceLight+=vec3(.52,.82,1.)*(.025+sunlit)*pow(1.-n.z,7.)*.73;
        #else
        surfaceLight+=air*gas*(.067+.89*day)*(limb+.062);
        surfaceLight+=vec3(.74,.916,1.)*gas*day*pow(1.-n.z,14.)*.49;
        #endif
        // Faint reflected light keeps the backlit outer planets legible.
        if(kind>=4.) {
          float fill=(1.-day)*(.16+.12*max(0.,dot(n,vec3(-.64,.42,.63))));
          surfaceLight+=base*fill+air*gas*fill*(.06+.37*limb);
        }
        float opacity=mask+(1.-mask)*halo;
        vec3 col=surfaceLight*mask+air*(1.-mask)*halo;
        #ifdef RINGS
        // Tilted ice bands with a narrow division, the night-side shadow of
        // the giant, and the rings' own shadow across its cloud layer.
        float elevation=dot(light,axis);
        float path=-dot(n,axis)*sign(elevation)/max(.0001,abs(elevation));
        float intercept=length(n+light*path);
        float shade=smoothstep(1.26,1.33,intercept)*(1.-smoothstep(2.04,2.24,intercept))*step(0.,path);
        col*=1.-.56*shade*smoothstep(.0,.029,abs(elevation));
        vec3 disk=vec3(coord,-coord.y/.311);
        float k=length(disk),width=max(.001,fwidth(k));
        float band=(.22*smoothstep(1.16,1.25,k)+.78*smoothstep(1.49,1.55,k))*(1.-smoothstep(2.23,2.26+width,k));
        band*=1.-.29*smoothstep(1.92,1.99,k);
        band*=.12+.88*smoothstep(.014,.019+width,abs(k-1.928));
        band*=.91+.06*sin(35.*k)+(.05*sin(121.*k)+.051*sin(311.*k))/(1.+width*89.);
        band*=1.-mask*step(disk.z,0.);
        float u=max(0.,-dot(disk,light));
        float beam=length(disk+light*u);
        float penumbra=.024+.065*u+width;
        float lit=smoothstep(1.-penumbra,1.+penumbra,beam);
        // Forward scattering decreases on the far half of the ring.
        lit*=.76+.24*smoothstep(-.86,.36,dot(normalize(disk),light));
        vec3 ice=mix(vec3(.585,.429,.325),vec3(.95,.88,.735),smoothstep(1.33,1.85,k));
        ice*=.104+lit*(.535+.25*abs(dot(axis,light)));
        band=clamp(band,0.,1.);
        col=mix(col,ice,band);
        opacity=mix(opacity,1.,band);
        #endif
        gl_FragColor=vec4(col/max(opacity,.001),min(1.,opacity));
      }`
  }));
  body.position.copy(direction).multiplyScalar(far);
  body.lookAt(0,0,0);
  body.rotateZ(tilt);
  body.scale.setScalar(far*radius);
  body.renderOrder=-23;
  return body;
}

function stars(distance,light,orientation,quiet){
  const xyz=[],colors=[],sizes=[];
  let seed=741;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const count=light?14500:26800;
  for(let i=0;i<count;i++){
    const y=(random()*2-1)*(random()<.39?.036+.19*random():1);
    const a=2*Math.PI*random(),r=Math.sqrt(1-y*y);
    xyz.push(r*Math.sin(a),y,r*Math.cos(a));
    const spectrum=random(),brightness=random()**8;
    const color=spectrum<.22?[1,.805,.604]:spectrum<.61?[.679,.828,1]:[.928,.954,1];
    colors.push(...color.map(n=>n*(.26+.71*brightness)));
    sizes.push((.92+1.3*random()+1.98*brightness)*(random()<.009?2.62:1));
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('diameter',new THREE.Float32BufferAttribute(sizes,1));
  const points=new THREE.Points(geometry,new THREE.ShaderMaterial({
    transparent:true,vertexColors:true,blending:THREE.AdditiveBlending,depthWrite:false,
    uniforms:{quiet},
    vertexShader:`attribute float diameter; varying vec3 tint; varying float size;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        size=diameter;
        gl_PointSize=max(2.35,diameter);
        tint=color*min(1.,diameter*diameter/5.52);
      }`,
    fragmentShader:`varying vec3 tint; varying float size; uniform float quiet;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float r=dot(p,p);
        float energy=exp(-r*26.)+.1*exp(-r*10.);
        if(size>5.)energy+=.27*exp(-75.*min(abs(p.x),abs(p.y))-r*13.);
        gl_FragColor=vec4(tint,energy*(1.-.71*quiet));
      }`
  }));
  points.quaternion.copy(orientation);
  points.scale.setScalar(distance);
  points.renderOrder=-28;
  return points;
}

export function createOrbit(id,sun,light,far) {
  const config=orbits[id],sky=new THREE.Group(),quiet={value:0};
  const center=V(...config.view).normalize();
  const right=V().crossVectors(center,up).normalize();
  const vertical=V().crossVectors(right,center);
  const orientation=new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(right,vertical,center.clone().negate()));
  const pose=new THREE.Euler(config.latitude,config.longitude+Math.PI,config.roll,'ZXY');
  orientation.multiply(new THREE.Quaternion().setFromEuler(pose));
  const dome=new THREE.Mesh(new THREE.SphereGeometry(far,40,28),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{map:{value:texture(chart,light,true)},quiet,solarScale:{value:1},sun:{value:sun}},
    vertexShader:`varying vec3 ray,world;
      void main(){
        ray=position;
        world=mat3(modelMatrix)*position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`uniform sampler2D map;uniform float quiet;uniform float solarScale;uniform vec3 sun;
      varying vec3 ray,world;
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=vec2(.5+.159154943*atan(d.x,d.z),.5+.318309886*asin(clamp(d.y,-1.,1.)));
        if(quiet>.999){gl_FragColor=vec4(.011,.017,.033,1.);return;}
        // Leave most of the sky near black. Keep faint colour only in
        // the brighter dust lanes. Stars, sunlight and planets draw separately.
        vec3 dust=texture2D(map,uv).rgb*vec3(1.,.96,.72);
        float luma=dot(dust,vec3(.26,.65,.09));
        float lane=smoothstep(.052,.265,luma);
        vec3 c=vec3(.003,.004,.007)+mix(vec3(luma),dust,.12+.26*lane)*(.15+.61*lane);
        float r=length(normalize(world)-sun)/solarScale;
        vec3 glare=vec3(1.,.8,.573)*(.24*exp(-r*9.)+.56*exp(-r*47.));
        glare+=vec3(1.,.978,.9)*(1.-smoothstep(.009,.0115,r));
        gl_FragColor=vec4(mix(c+glare,vec3(.011,.017,.033),quiet),1.);
      }`
  }));
  dome.quaternion.copy(orientation);
  dome.frustumCulled=false;
  dome.renderOrder=-30;
  const weatherTime=sky.userData.weatherTime={value:0};
  const bodies=new THREE.Group(),map=texture(atlas,light,false);
  const planets=texture(globes,light,false);
  const labels=['Earth','Saturn','Mars','Moon','Mercury','Venus','Jupiter','Uranus','Neptune','Alien'];
  function add(kind,dir,r,tilt) {
    const disk=planet(kind===0||kind>=4?planets:map,kind,dir,r,tilt,sun,.625*far,light,weatherTime);
    disk.name=labels[kind];
    bodies.add(disk);
    return disk;
  }
  for(const [kind,x,y,r,tilt,back] of config.bodies) {
    const dir=center.clone().multiplyScalar(back?-1:1).addScaledVector(right,x).addScaledVector(vertical,y).normalize();
    add(kind,dir,r,tilt);
  }
  // Circular illustration in AU, with illustrative phases (not a dated sky).
  // Columns: texture, semimajor axis, longitude, radius in Earths, axial tilt.
  const elements=[
    [4,.3871,80,.383,-.2],[5,.7233,-62,.95,.09],[0,1,0,1,.19],
    [2,1.5237,-39,.532,-.53],[6,5.2029,-31,11.21,.086],
    [1,9.5367,21,9.45,.37],[7,19.189,-103,4.01,1.39],[8,30.07,67,3.88,-.28]
  ];
  const [home,distance,phase]=elements.find(row=>row[0]===config.bodies[0][0]);
  dome.material.uniforms.solarScale.value=distance**-.55;
  const companions=[];
  for(const [kind,au,longitude,size,tilt] of elements){
    if(kind===home)continue;
    const angle=(longitude-phase)*Math.PI/180;
    const along=distance-au*Math.cos(angle),side=au*Math.sin(angle);
    const range=Math.hypot(along,side);
    // Compress angular sizes for readability while preserving their ranking.
    const disk=add(kind,center,.026*(size/range)**.57,tilt);
    disk.material.uniforms.sun.value=V();
    disk.userData.orbit={au,range};
    companions.push({disk,along,side,tilt});
  }
  // Keep the fictional planet outside the Solar System's orbital plane.
  add(9,right.clone().negate().addScaledVector(vertical,-.42).normalize(),.041,.43);
  const last=V(),axis=V(),across=V(),origin=V();
  // Transport the orbital plane through zenith without spinning it around up.
  const transport=new THREE.Quaternion();
  function align(){
    if(last.equals(sun))return;
    last.copy(sun);
    axis.copy(sun).normalize();
    if(id==='msb'){
      across.set(-1,0,0).applyQuaternion(transport.setFromUnitVectors(up,axis)).applyAxisAngle(axis,.13);
    }else across.crossVectors(axis,up).normalize().applyAxisAngle(axis,-.38);
    for(const {disk,along,side,tilt} of companions){
      const offset=disk.position.copy(axis).multiplyScalar(along).addScaledVector(across,side);
      disk.material.uniforms.sun.value.copy(axis).multiplyScalar(distance).sub(offset).normalize();
      offset.setLength(.625*far);
      disk.lookAt(origin);
      disk.rotateZ(tilt);
    }
  }
  align();
  sky.userData.surface=map;
  sky.add(dome,stars(.84*far,light,orientation,quiet),bodies);
  sky.userData.inside=on=>{quiet.value=on?1:0;bodies.visible=!on;if(!on)align();};
  return sky;
}

export function createSpace(id,sun,light){
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,.1,200);
  scene.background=new THREE.Color(0x04060c);
  let sky=createOrbit(id,sun,light,100);
  scene.add(sky);
  const bodyDir=sky.children[2].children[0].position.clone().normalize();
  const tint=({mega:0x72beff,msb:0xffcf8b,minax:0xff995e})[id];
  const facing=new THREE.Color(tint),ambient=new THREE.Color(0x96b0dc),white=new THREE.Color(0xfffcf7);
  return {
    lightHull(scene,key,fill,amount){
      // The phase seen from the ship changes as the station tracks its sun.
      const phase=.5-.5*sun.dot(bodyDir);
      const gain=id==='msb'?.53+.54*phase:1;
      fill.visible=true;
      fill.position.copy(up).lerp(bodyDir,amount).normalize();
      fill.color.setHex(0xd4e6ff).lerp(facing,amount);
      fill.groundColor.setHex(0xa6a3a5).lerp(ambient,amount);
      fill.intensity=THREE.MathUtils.lerp(light?1.46:0,(light?1.42:.79)*gain,amount);
      if(!light)scene.environmentIntensity=.3-.165*amount;
      key.color.setHex(0xfff4e7).lerp(white,amount);
      key.intensity=THREE.MathUtils.lerp(light?2.35:1.9,id==='msb'?2.23:2.95,amount);
    },
    detail(low){
      if(low===light)return;
      scene.remove(sky);
      const textures=new Set();
      sky.traverse(o=>{
        if(!o.material)return;
        for(const u of Object.values(o.material.uniforms))if(u.value?.isTexture)textures.add(u.value);
        o.material.dispose();o.geometry.dispose();
      });
      textures.forEach(t=>t.dispose());
      light=low;
      sky=createOrbit(id,sun,light,100);
      scene.add(sky);
    },
    render(renderer,main,quiet,seconds=0){
      sky.userData.weatherTime.value=seconds;
      sky.userData.inside(quiet);
      camera.fov=main.fov;
      camera.aspect=main.aspect;
      camera.updateProjectionMatrix();
      // Carry the rail offset and zoom without inheriting the ship depth range.
      for(const k of [0,5,8,9])camera.projectionMatrix.elements[k]=main.projectionMatrix.elements[k];
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.quaternion.copy(main.quaternion);
      renderer.render(scene,camera);
    }
  };
}
