import * as THREE from 'three';
import { padLighting, daylightColour } from './landscape.js?v=293150bceada';
import { oreShader, oreTable, usePattern } from './ore.js?v=3115b9e054d9';
import { bore, createExcavation, rings, slices } from './excavate.js?v=8f8547e460b8';

// Reusable periodic fields. Red holds broad stone detail, green a finer
// grain, blue distance to fracture lines and alpha a per-cell variation.
function geology() {
  const n=512, px=new Uint8Array(n*n*4);
  let seed=12345;
  const random=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const lut=Float32Array.from({length:256*256},random);
  const sample=(x,y,m)=>lut[(x&m)+256*(y&m)];
  function noise(x,y,f) {
    x*=f;y*=f;
    const i=Math.floor(x),j=Math.floor(y),mask=f-1;
    const u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);
    return (sample(i,j,mask)*(1-a)+sample(i+1,j,mask)*a)*(1-b)
      +(sample(i,j+1,mask)*(1-a)+sample(i+1,j+1,mask)*a)*b;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n,p=(x+y*n)*4;
    const r=noise(u,v,16),s=noise(u,v,32),f=noise(u,v,64),g=noise(u,v,128);
    const a=u*16+.28*r+.1*f,b=v*16+.28*s+.12*g;
    let lo=10,hi=10,key=0;
    for(let i=Math.floor(a)-1;i<=Math.floor(a)+1;i++)for(let j=Math.floor(b)-1;j<=Math.floor(b)+1;j++){
      const rx=i+sample(i,j,15)-a,ry=j+sample(i+3,j+7,15)-b,d=rx*rx+ry*ry;
      if(d<lo){hi=lo;lo=d;key=sample(i+7,j,15)}
      else if(d<hi)hi=d;
    }
    px[p]=255*(.26*noise(u,v,4)+.22*noise(u,v,8)+.18*r+.14*s+.11*f+.09*g);
    px[p+1]=255*(.36*f+.26*g+.21*noise(u,v,256)+.17*random());
    px[p+2]=255*Math.min(1,(Math.sqrt(hi)-Math.sqrt(lo))*3);
    px[p+3]=key*255;
  }
  usePattern(px);
  const tex=new THREE.DataTexture(px,n,n);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.generateMipmaps=true;tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.needsUpdate=true;
  return tex;
}

const stoneVertex = /* glsl */'varying vec3 p; varying vec3 n; varying float topsoil,sectionY; void main(){sectionY=position.y; topsoil=max(position.z+6.25,0.); p=mat3(modelMatrix)*position; n=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const stoneFragment = /* glsl */[
 'varying vec3 p; varying vec3 n; varying float topsoil,sectionY;',
 'uniform float reach;',
 'uniform sampler2D field,rigMask;',
 'uniform float kind; uniform vec3 lamp;',
 'uniform vec4 phaseLight;',
 daylightColour, padLighting, oreShader,
 'void main(){',
 ' if(kind>.5 && sectionY < -reach)discard;',
 ' vec3 N=normalize(n);',
 ' if(kind>1.5 && N.z<0.)N=-N;',
 ' vec3 w=pow(abs(N),vec3(4.));w/=max(.001,w.x+w.y+w.z);',
 ' vec2 q=vec2(p.x+.67*p.y,p.z+.04*p.x);',
 ' vec4 a=texture2D(field, q*.014);',
 ' float z=-p.z-6.25, warped=z+3.3*(a.r-.5)+sin(q.x*.085+z*.067)*1.26;',
 ' vec3 v=p+vec3(a.g*.34, a.r*.54,warped-z);',
 ' vec4 rough=texture2D(field,v.xz*.053)*w.y+texture2D(field,v.yz*.053)*w.x+texture2D(field,v.xy*.053)*w.z;',
 ' vec4 detail=texture2D(field,(v.xz+v.y*vec2(.8,.47))*.24);',
 ' float speckle=texture2D(field,(p.xz+p.y*vec2(.81,.62))*1.047).g;',
 // Fold tilted beds and offset them across the large fracture cells.
 // Use map coordinates so the section, cylinder and floor expose the same rock.
 ' vec2 strike=vec2(p.x-.56*p.y,p.y+.53*p.x);',
 ' float bend=11.*(a.r-.5)+1.7*(a.a-.5);',
 ' float bed=z+dot(strike,vec2(.26,-.145))+bend;',
 ' vec4 layers=texture2D(field,vec2(dot(strike,vec2(.005,.003)),bed*.021));',
 ' float band=layers.r+.086*(layers.a-.5)+.13*(rough.r-.5);',
 ' float faults=(1.-smoothstep(.015,.16,rough.b))*(.14+.65*detail.r);',
 ' float grain=(rough.r-.5)*.61+(detail.g-.5)*.59+(speckle-.5)*.53+(rough.a-.5)*.17;',
 ' vec3 basalt=mix(vec3(.18,.205,.235),vec3(.34,.326,.309),smoothstep(.34,.49,band));',
 ' vec3 rock=mix(basalt,vec3(.49,.423,.35),smoothstep(.51,.63,band));',
 ' rock=mix(vec3(.385,.262,.155),rock,smoothstep(2.,11.,warped+2.*rough.r+.34*bend));',
 // An oblique mineral zone cuts across the bedding. Fractured, brighter
 // grains collect inside a darker oxidized halo at each rich pocket.
 ' float dip=z+dot(strike,vec2(-.33,.49))+.45*bend;',
 ' vec4 pocket=texture2D(field,vec2(strike.x*.011,dip*.016)+.48);',
 ' float grade=.73*pocket.r+.10*pocket.a+.17*layers.r;',
 ' float ore=smoothstep(.534,.631,grade)*smoothstep(6.,12.,z);',
 ' float fleck=smoothstep(.439,.643,.54*rough.g+.29*detail.r+.17*speckle);',
 ' vec3 metal=mix(vec3(.61,.293,.108),vec3(.95,.744,.419),detail.a);',
 ' rock=mix(rock,mix(vec3(.406,.218,.127),metal,fleck),ore*.22);',
 // Named ore pockets, shared with the chips and the labels
 ' vec3 pocketOre=kind<2.5 && z>9.?oreField(p,a.r,rough,detail):vec3(0.);',
 ' float oreAmount=min(1.,pocketOre.x+.85*pocketOre.y);',
 ' vec3 oreTint=oreColour(pocketOre.z,rock,rough,detail,speckle);',
 ' rock=mix(rock,oreTint,oreAmount);',
 ' rock*=1.+grain+(layers.g-.5)*.23-faults-.17*(1.-smoothstep(.01,.12,detail.b));',
 ' float lit=1.;',
 ' if(kind<.5){',
 '   float shade=1.-.3*exp(-max(0.,length(p.xy)-14.35)*.52);',
 '   lit=shade*(.91+.14*a.r);',
 '   rock=mix(rock,vec3(.20,.145,.087)*(.73+detail.r),1.-smoothstep(.7,2.,z+topsoil+rough.g));',
 '   if(z+topsoil<.22+.17*rough.g)rock=mix(rock,vec3(.29,.35,.17),.75);',
 ' }else if(kind<2.5){',
 // Local light in the same world coordinates as the moving work lamp.
 '   vec3 ray=lamp-p;',
 '   float d2=dot(ray,ray);',
 '   float incidence=abs(dot(N,normalize(ray)));',
 '   float pool=(1.-smoothstep(210.,576.,d2))*85./(68.+d2);',
 '   float skylight=phaseLight.x*(1.-smoothstep(0.,29.,z));',
 '   lit=.34+.36*skylight;',
 '   rock*=vec3(.74,.85,1.)+vec3(1.,.83,.57)*pool*(1.08+2.51*incidence);',
 '   if(kind>1.5)rock*=.65+.35*smoothstep(-.6,.7,N.z);',
 ' }else{',
 '   float t=texture2D(field,p.xy*.037).r;',
 '   vec3 grass=mix(vec3(.206,.285,.117),vec3(.54,.502,.252),smoothstep(.32,.7,t));',
 '   float border=length(p.xy)+5.*(a.r-.5)+3.*(detail.r-.5);',
 '   if(length(p.xy)>clamp(22.4+9.*(t-.5)+4.*(rough.r-.5)+1.5*(detail.r-.5),20.,24.9))discard;',
 '   float edge=smoothstep(15.,22.,border);',
 '   float verge=smoothstep(20.,25.,length(p.xy)+rough.g);',
 '   vec3 dirt=mix(vec3(.312,.252,.19),vec3(.434,.367,.231),rough.r);',
 '   grass=mix(grass,vec3(.37,.33,.227),verge);',
 '   rock=mix(dirt,grass,edge)*(1.+grain*1.35+(detail.a-.5)*.212);',
 '   rock*=.68+.32*smoothstep(14.35,19.,border+3.*(rough.r-.5));',
 '   rock=mix(rock,mix(vec3(.19,.238,.109),vec3(.31,.286,.157),t)*(.62+.59*speckle+.79*grain),verge);',
 ' }',
 ' if(kind>2.5){',
 '   vec2 uv=p.xy/192.+.5;',
 '   vec2 s=vec2(.003,0.);',
 '   float block=texture2D(rigMask,uv).a+texture2D(rigMask,uv+s).a+texture2D(rigMask,uv+s.yx).a;',
 '   rock*=1.-(.144-.05*hours.x)*block*phaseLight.z;',
 ' }',
 ' float surfaceLight=kind>2.5?1.:.57*(1.-smoothstep(.0,24.,z));',
 ' vec3 plain=rock;',
 ' rock*=mix(vec3(1.),vec3(.16,.265,.428),surfaceLight*(1.-phaseLight.x));',
 ' if(kind>2.5){',
 '   rock=daylightColour(rock)+workLight(vec2(p.x,-p.y))*(.74+.57*speckle)+mix(plain,vec3(dot(plain,vec3(.36))),.5)*.62*beamLight(vec3(p.x,.1,-p.y));',
 ' }',
 ' if(oreAmount>.01){',
 // Broken metal faces catch the work lamp
 '   vec3 V=normalize(cameraPosition-vec3(12.5,12.5,0.)-p),L=lamp-p;',
 '   vec3 F=normalize((dot(N,V)<0.?-N:N)+(vec3(detail.r,rough.g,speckle)-.5)*2.6);',
 '   float glint=pow(max(0.,dot(normalize(V+normalize(L)),F)),22.);',
 '   float near=(1.-smoothstep(210.,576.,dot(L,L)))*85./(68.+dot(L,L));',
 '   rock+=oreAmount*glint*(.1+near)*(pocketOre.z<.5?.35:pocketOre.z<1.5?.7:1.25)*mix(oreTint,vec3(1.,.95,.86),.3);',
 ' }',
 ' gl_FragColor=vec4(max(vec3(.028),rock*lit),1.);',
 '}'
].join('\n');

function grid(parent, material, nx, ny) {
  const geometry=new THREE.BufferGeometry(), indices=[];
  const attr=new THREE.BufferAttribute(new Float32Array((nx+1)*(ny+1)*3),3);
  geometry.setAttribute('position',attr);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const k=j*(nx+1)+i;
    indices.push(k,k+1,k+nx+1,k+1,k+nx+2,k+nx+1);
  }
  geometry.setIndex(indices);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;
  parent.add(mesh);
  return function write(f){
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)f(attr,i,j,j*(nx+1)+i);
    attr.needsUpdate=true;
    geometry.computeVertexNormals();
  };
}

export function createStone(world,surface,landscape,workPosition) {
  const field={value:geology()}, lamp={value:workPosition}, reach={value:0}, soilReach={value:0};
  const [face,wall,rock,soil]=[0,1,2,3].map(value=>new THREE.ShaderMaterial({
    uniforms:{field,ores:{value:oreTable},hours:{value:landscape.hours},padPower:landscape.padPower,beamAt:landscape.beamAt,beamTo:landscape.beamTo,rigMask:{value:landscape.rigMask},kind:{value},lamp,reach:value===3?soilReach:reach,phaseLight:{value:landscape.phaseLight}},vertexShader:stoneVertex,fragmentShader:stoneFragment,
    side:THREE.DoubleSide,toneMapped:false
  }));
  const tau=Math.PI*2, half=slices/2, base=-1600;
  const excavation=createExcavation();
  // Intersect the same terrain triangles used by the woodland with the
  // vertical excavation plane. A level edge would leave sky under hills.
  const walls=new THREE.Group();
  world.add(walls);
  const samples=512;
  const banks=[-1,1].map(sign=>{
    const write=grid(walls,face,samples,1);
    const {heightAt}=landscape;
    return (angle,offset,width)=>{
      const x=Math.cos(angle),z=-Math.sin(angle);
      write((p,i,j,k)=>{
        const u=sign>0?i:samples-i;
        const r=sign*(width+.25*u+.0022*u*u+5100*(u/samples)**4);
        const h=j && Math.hypot(r,offset)>25.1?heightAt(x*r-z*offset,z*r+x*offset):0;
        p.setXYZ(k,r,-offset,j?surface+h+Math.min(h*.04,.09):base);
      });
    };
  });
  // Smooth rim and uneven verge merging into the distant hillside.
  const verge=new THREE.Group();
  world.add(verge);
  const upland=grid(verge,soil,slices,24);
  upland((p,i,j,k)=>{
    const a=i*Math.PI/half,x=Math.cos(a),y=Math.sin(a);
    const r=bore+(25.18-bore)*(j/24)**1.7;
    p.setXYZ(k,x*r,y*r,surface+.026*Math.sin(Math.PI*j/24));
  });
  const disk=grid(world,rock,slices,rings), cylinder=grid(world,wall,half,1);
  // A chord crosses each radial line once and each ring at most twice.
  // Each crossed quad adds at most one more point on its diagonal.
  const limit=2*(half+2*rings+2);
  const section=grid(walls,face,limit,1), lip=grid(world,wall,half,1);
  const cuts=Array.from({length:limit+1},()=>({x:0,z:0})), line=[];
  const rr=Float32Array.from({length:rings+1},(_,i)=>i*bore/rings);
  const sx=Float32Array.from({length:slices+1},(_,i)=>Math.cos(i*tau/slices));
  const sy=Float32Array.from({length:slices+1},(_,i)=>Math.sin(i*tau/slices));
  const heights=new Float32Array((rings+1)*(slices+1));
  let oldAngle,oldFull,oldOffset;
  return (t,s,view,camera,overhead,offset=0)=>{
    // Move the cut face with the grass and forest. Intersect the bore at
    // the same depth so that closing the rim never exposes the sky below.
    walls.visible=!overhead;
    const inside=view==='head' && Math.hypot(camera.position.x-12.5,camera.position.y-12.5)<bore-.1;
    const changed=excavation.update(t),full=inside||offset>=bore;
    // Reach a little past the cut face, or hairline gaps let the sky through
    reach.value=inside?bore+1:offset+.03;
    soilReach.value=offset+.03;
    const angle=world.rotation.z;
    if(!changed && angle===oldAngle && full===oldFull && offset===oldOffset)return;
    const moveBanks=!overhead && (angle!==oldAngle||offset!==oldOffset);
    oldAngle=angle;oldFull=full;oldOffset=offset;
    // Sample the world-space sweep at this azimuth. The cutaway rotates,
    // never the excavated cells. The close camera keeps the full crater.
    const u=(angle/tau+2)*slices, index=Math.floor(u), frac=u-index;
    for(let j=0;j<=rings;j++)for(let i=0;i<=slices;i++){
      const a=j*slices, q=(i+index)%slices;
      const h=excavation.bed[a+q]*(1-frac)+excavation.bed[a+(q+1)%slices]*frac;
      heights[j*(slices+1)+i]=h+.085*Math.sin(j*1.72)*Math.sin((i+u)*tau/slices*13);
    }
    const height=(i,j)=>heights[j*(slices+1)+i];
    disk((p,i,j,k)=>p.setXYZ(k,rr[j]*sx[i],rr[j]*sy[i],height(i,j)));
    cylinder((p,i,j,k)=>p.setXYZ(k,bore*sx[i],bore*sy[i],j?surface:height(i,rings)));
    if (!overhead) {
      line.length=0;
      // Intersect the actual disk triangles, including their diagonals.
      // Rounding to the nearest depth cell left daylight between faces.
      function edge(i,j,u,v) {
        const a=rr[j]*sy[i], b=rr[v]*sy[u];
        if ((a < -offset)===(b < -offset)) return;
        const k=(-offset-a)/(b-a), pt=cuts[line.length];
        pt.x=(1-k)*rr[j]*sx[i]+k*rr[v]*sx[u];
        pt.z=(1-k)*height(i,j)+k*height(u,v);
        line.push(pt);
      }
      if (!full && offset<.0001) {
        for(let i=-rings;i<=rings;i++) {
          const pt=cuts[line.length];
          pt.x=i*bore/rings;
          pt.z=height(i<0?half:0,Math.abs(i));
          line.push(pt);
        }
      } else if (!full) {
        for(let i=half;i<slices;i++) {
          if (rr[rings]*Math.min(sy[i],sy[i+1])>=-offset) continue;
          for(let j=Math.max(0,Math.floor(offset*rings/bore)-1);j<rings;j++) {
            edge(i,j,i,j+1);
            edge(i+1,j,i,j+1);
            edge(i,j+1,i+1,j+1);
          }
        }
        line.sort((a,b)=>a.x-b.x);
      }
      const width=line.length ? line[line.length-1].x : 0;
      if (moveBanks) for (const bank of banks) bank(angle,offset,Math.max(0,width-.005));
      section((p,i,j,k)=>{
        const pt=line[Math.min(i,line.length-1)];
        p.setXYZ(k,pt?.x??0,-offset,j&&pt?pt.z:base);
      });
    }
    lip((p,i,j,k)=>p.setXYZ(k,bore*sx[i+half],bore*sy[i+half],j?surface:height(i+half,rings)));
  };
}
