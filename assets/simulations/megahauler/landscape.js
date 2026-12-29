// The two Earthlike scenes share generated alpine terrain, light and vegetation.
// Both scenes use the exported grid scale, with one scene unit per metre.
import * as THREE from 'three';
import skyImage from './clouds.js?v=ea0cbb144e7b';

const clamp = n=>Math.max(0,Math.min(1,n));
const smooth = n=>{ n=clamp(n); return n*n*(3-2*n); };
const mix = (a,b,t)=>a+(b-a)*t;
function stream(seed) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

const random=stream(95);
const samples=Float32Array.from({length:65536},()=>random());
function noise(x,z) {
  const u=Math.floor(x), v=Math.floor(z);
  const a=(u&255), b=(u+1&255), c=(v&255)*256,d=(v+1&255)*256;
  const s=smooth(x-u),t=smooth(z-v);
  return mix(mix(samples[a+c],samples[b+c],s),mix(samples[a+d],samples[b+d],s),t);
}
function range(x,z) {
  // Distort the drainage divides, then erode the finer ridges in the valleys.
  x+=.23*noise(x*2.3,z*2.3);
  z+=.23*noise(x*2.8,z*2.8);
  let a=.53,h=0,shelf=1;
  for(let i=0;i<6;i++) {
    const n=1-Math.abs(2*noise(x,z)-1);
    h+=a*n*n*shelf;
    shelf=.33+.67*n;
    a*=.55;
    const r=x;
    x=1.8*r+.93*z+44;
    z=1.8*z-.93*r-171;
  }
  return h;
}

function ground(x,z,miner) {
  const r=Math.sqrt(x*x+z*z);
  const rolls=noise(x/196+15.8,z/165+33.5);
  const detail=6*(noise(x/68,z/72)-.5)+3.8*(noise(x/27+31,z/28)-.5)+
    1.3*(noise(x/14+2,z/14)-.5);
  // Drowned side valleys cut back into the shore. Harder bands of rock
  // run out into the lake in small promontories and isolated stacks.
  let shore=0,headland=0;
  if(!miner) {
    shore=x+50+.19*z+38*Math.sin(z/47)+98*(noise(x/190,z/150+7)-.5);
    const coast=1-smooth((Math.abs(shore)-24)/105);
    if(coast>0){
      const bend=z+17*noise(x/63,z/45);
      const spur=noise(x/101+bend/182,bend/37-x/306);
      const ledge=noise(x/34+7,bend/19+x/50);
      const reef=.69*spur+.31*ledge;
      headland=coast*(smooth((reef-.49)/.30)*(5+8*ledge)-3.8*smooth((.43-reef)/.25));
      shore+=coast*(49*(spur-.5)+22*(ledge-.5)+11*(noise(x/18,z/12)-.5));
    }
  }
  // Keep the 25 m excavation rim level, then climb gradually into the forest.
  let near=miner ? mix(1.5+4*rolls,9+35*rolls,smooth((r-60)/320))+detail :
    Math.min(41,(smooth((shore+110)/220)*2-1)*(12+28*rolls)+detail+headland);
  if(!miner&&near>0&&near<26){
    // Low peat shelf first, then broken steps of rock instead of round domes.
    const cut=noise(x/21+40,z/17+12),low=near<9?9*(near/9)**(1.35+.9*cut):near;
    const step=3.2+2.4*noise(x/44+5,z/51),t=low/step,f=t-Math.floor(t);
    near=mix(low,step*(Math.floor(t)+smooth((f-.3)/.7)),.55*smooth((low-1.5)/3)*(1-smooth((near-17)/9)));
    near+=(2.1*(cut-.5)+.9*(noise(x/13,z/14+30)-.5))*smooth(near/3)*(1-smooth((near-17)/9));
    near=Math.max(near,.04);
  }
  if(r<=515)return miner ? near*smooth((r-36)/50) : near;
  // The lake follows a glacial valley. A single high divide borders its
  // west bank. The opposite shore steps back into lower, rounded hills.
  const az=miner?.56:-.6,inv=1/Math.sqrt(1+az*az);
  const u=(-x+az*z)*inv,v=(-az*x-z)*inv;
  const shelf=noise(x/790+19,z/663+56),fold=noise(x/417+8,z/442+9);
  const wooded=smooth((r-515)/982);
  let hills=wooded*(31+86*shelf+61*fold+21*rolls);
  if(!miner && near<16 && hills<83){
    // On the far bank small spurs meet the lake below the main ridge.
    const spur=noise(x/124+z/69,z/185+11);
    const bedrock=noise(x/53-z/87,z/48+.35*spur);
    const notch=noise(x/164+12,z/194);
    hills+=(1-smooth((near+8)/24))*smooth((r-515)/192)*(1-smooth((hills-43)/40))*
      (34*(notch-.51)+19*(spur-.47)+13*(bedrock-.48)+6*smooth((bedrock-.53)/.34));
  }
  const divide=1550+295*Math.sin(.00136*u+.5)+243*(shelf-.5);
  const flank=smooth((-v-118)/divide);
  const distance=Math.abs(v+divide);
  const summit=1/(1+((u-2370)/980)**2);
  const crest=(.5+.5*flank)*Math.exp(-distance/1650);
  const wall=(197+501*summit+106*noise(u/1450,7))*crest;
  const shoulder=smooth((v-170)/2140)*(146+126*shelf+225/(1+((u+1570)/1150)**2));
  const stone=range((u+.26*v)/686+36,v/1372+84);
  const slope=smooth((r-900)/1330);
  const massif=slope*(flank*wall+shoulder+smooth((r-1760)/1870)*(86+101*shelf));
  // Folds cut across the incline, opening out near the valley floor.
  const drain=noise(u/278+1.32*fold+v/2010,v/1670+14);
  // Branching gullies narrow upslope. A rock rib is left between each
  // pair of cuts, with the loose material spreading out below the mouth.
  const branch=noise(u/124+.47*fold+v/1740,v/711+8);
  const basin=Math.abs(drain-.48+.15*(branch-.5));
  const channel=1-smooth(basin/(.09+.116*(1-flank)));
  const tributary=1-smooth(Math.abs(branch-.54+.42*(drain-.46))/.14);
  const depth=Math.min(massif*.27,117)*(.55+.45*flank);
  const seam=noise(u/73+fold*1.06+v/472,v/602+9);
  const chute=1-smooth(Math.abs(seam-.46+.17*(branch-.5))/.22);
  // Break the upper wall into jointed ribs and benches. Keep the divides
  // continuous and leave the low passes clear.
  const joint=noise(u/204+v/914+.5*fold,v/823+67);
  const buttress=smooth((joint-.34)/.37)-.5;
  const ledge=smooth((massif+57*(fold-.5)-345)/54);
  const erosion=(stone-.38)*Math.min(146,massif*.27)
    +Math.min(131,massif*.26)*buttress+flank*(ledge-.5)*Math.min(massif*.16,73)
    +Math.min(52,massif*.107)*(.28-chute)*(.54+.46*flank)
    +depth*(.408-1.04*channel-.45*tributary*(1-channel));
  return near+(hills+massif+erosion)*(miner?.846:1);
}

// A small repeatable noise texture supplies detail from scree to cloud shadows.
function grain() {
  const n=256, data=new Uint8Array(n*n*4);
  const rand=stream(31),blades=stream(338);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const index=(j*n+i)*4;
    let amplitude=.45, value=0, cell=32, broad=0;
    for(let k=0;k<6;k++) {
      const x=i/cell,z=j/cell,m=n/cell;
      const a=x|0,b=(a+1)%m,c=z|0,d=(c+1)%m;
      const sample=(x,y)=>samples[((x+y*256)+k*9315)&65535];
      const v=mix(mix(sample(a,c),sample(b,c),smooth(x-a)),mix(sample(a,d),sample(b,d),smooth(x-a)),smooth(z-c));
      value+=v*amplitude;
      if(k===1)broad=value/.7155;
      cell*=.5;
      amplitude*=.59;
    }
    data[index]=clamp(value)*255;
    data[index+1]=broad*255;
    data[index+2]=rand()*255;
    // Alpha stores the short shadows on one side of individual grass tufts.
    data[index+3]=clamp(.45+.32*(broad-.5)+.38*(blades()-.5))*255;
  }
  const stamp=(x,y,shade)=>{
    const k=4*((x&255)+256*(y&255))+3;
    data[k]=Math.max(0,Math.min(255,data[k]+shade));
  };
  const seed=stream(164);
  for(let i=0;i<10900;i++){
    const x=seed()*n|0,y=seed()*n|0,k=seed()*87;
    stamp(x,y,k);
    stamp(x+1,y+1,-k*.78);
    stamp(x+1,y,-k*.35);
    if(seed()<.32) {stamp(x-1,y,k*.74);stamp(x,y+1,-k*.55);}
  }
  const tex=new THREE.DataTexture(data,n,n);
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.generateMipmaps=tex.needsUpdate=true;
  return tex;
}

// Dense samples by the ship and a progressively wider grid up to the horizon.
function relief(miner,sun) {
  const axis=[0];
  for(let i=1;i<=172;i++)axis.push(i*7+Math.pow(Math.max(i-82,0)/90,2.24)*2846);
  const xs=[...axis.slice(1).reverse().map(x=>-x),...axis];
  const zs=xs;
  const width=xs.length, h=zs.length;
  const pos=new Float32Array(width*h*3),indices=new Uint32Array((width-1)*(h-1)*6);
  let k=0, p=0;
  for(let j=0;j<h;j++)for(let i=0;i<width;i++){
    const x=xs[i], z=zs[j], a=j*width+i;
    pos[p++]=x; pos[p++]=ground(x,z,miner); pos[p++]=z;
    if(i && j) {
      indices[k++]=a-width-1; indices[k++]=a-1; indices[k++]=a-width;
      indices[k++]=a-1; indices[k++]=a; indices[k++]=a-width;
    }
  }
  const mesh=new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.BufferAttribute(pos,3));
  mesh.setIndex(new THREE.BufferAttribute(indices,1));
  mesh.computeVertexNormals();
  // Barycentric sample of the exact rendered triangles for trees and shadows.
  function cell(axis,v) {
    let i=0,j=axis.length-1;
    while(i+1<j) {
      const m=(i+j)>>1;
      if(v<axis[m])j=m;else i=m;
    }
    return i;
  }
  function sample(x,z) {
    const i=cell(xs,x),j=cell(zs,z),a=(j*width+i)*3;
    const u=clamp((x-xs[i])/(xs[i+1]-xs[i])),v=clamp((z-zs[j])/(zs[j+1]-zs[j]));
    const b=pos[a+4],c=pos[a+width*3+1];
    return u+v<=1 ? pos[a+1]*(1-u-v)+u*b+v*c :
      pos[a+3*width+4]*(u+v-1)+(1-v)*b+(1-u)*c;
  }
  // Horizon slopes for east and west. The moving sun clears peaks in
  // elevation order, without regenerating a map every frame.
  const light=new Float32Array(width*h*3);
  for(let i=0;i<width*h;i++) {
    const x=pos[3*i],y=pos[3*i+1],z=pos[3*i+2];
    let east=0,west=0;
    for(let d=33;d<3300;d*=1.84) {
      east=Math.max(east,(sample(x+d*sun.x,z+d*sun.z)-y)/d);
      west=Math.max(west,(sample(x-d*sun.x,z-d*sun.z)-y)/d);
    }
    light[3*i]=east;
    light[3*i+1]=west;
    // Signed shelter from local curvature. Wider samples read the drainage
    // valleys, close ones pick out smaller channels on the same slope.
    const span=Math.min(3,i%width,width-1-i%width,Math.floor(i/width),h-1-Math.floor(i/width));
    let relief=0;
    for(let k=1;k<=span;k+=2){
      const b=i*3,s=3*k,t=s*width;
      relief+=(y-pos[b+1+s])/(pos[b+s]-x)+(y-pos[b+1-s])/(x-pos[b-s])
        + (y-pos[b+1+t])/(pos[b+2+t]-z)+(y-pos[b+1-t])/(z-pos[b+2-t]);
    }
    light[3*i+2]=Math.max(-1,Math.min(1,relief*.42));
  }
  mesh.setAttribute('daylight',new THREE.BufferAttribute(light,3));
  return {mesh,sample};
}


// One whole day in seconds. The four calm stretches (morning, midday,
// sunset and night) and the changes between them scale along with it.
export const dayLength=240;
// Turns elapsed seconds into a position on the sun's own 88-step circle.
// Each pair is the start and end of a calm stretch: 45 of 240 seconds each.
const calm=[[19,24],[35.5,40.5],[56,68],[93.5,98.5]];
export function dayClock(seconds){
  const day=seconds/dayLength,lap=Math.floor(day),part=(day-lap)*4,i=Math.min(3,Math.floor(part)),x=part-i;
  const [a,b]=calm[i],c=calm[(i+1)%4][0]+(i===3?88:0),pace=k=>(calm[k%4][1]-calm[k%4][0])/.75;
  if(x<.75)return 88*lap+a+(b-a)*x/.75;
  // Ease between two calm stretches without a jump in speed.
  const t=(x-.75)/.25,m=.25*pace(i),n=.25*pace(i+1);
  return 88*lap+b+m*t+(3*(c-b)-2*m-n)*t*t+(m+n-2*(c-b))*t*t*t;
}
export const daylightColour=/*glsl*/`
  uniform vec2 hours;
  vec3 daylightColour(vec3 rgb){
    float grey=dot(rgb,vec3(.23,.68,.09));
    rgb=mix(rgb,mix(rgb,vec3(grey),.22)*vec3(.83,.9,1.02),hours.x);
    return mix(rgb,mix(rgb,vec3(grey),.1)*vec3(1.08,.98,.86),hours.y);
  }
`;
const common=daylightColour+/*glsl*/`
  uniform vec3 eye;
  uniform vec3 sun;
  uniform vec3 lighting;
  uniform vec3 heading;
  // Ambient daylight, high sun, direct sunlight and morning/evening mix.
  uniform vec4 phaseLight;
  // Dawn and late afternoon share a sun height but have different light.
  vec3 sunTint() {
    vec3 beam=mix(vec3(1.,.63,.31),vec3(1.,.965,.874),phaseLight.y);
    return mix(mix(beam,vec3(1.08,.93,.78),hours.x),vec3(1.24,.86,.5),hours.y);
  }
  // Extra light from the glowing sky while the sun is low. None at midday or night.
  vec3 lowSky(){return 1.+hours.y*vec3(1.75,1.32,.55)+hours.x*vec3(.72,.66,.46);}
  uniform sampler2D detail;
  uniform float isMiner;
  uniform vec2 wind;
  // Project a broad, broken layer of cloud across the entire valley.
  // One filtered sample from the existing noise map per receiver.
  float skylight(vec3 p) {
    vec2 projected=p.xz-wind+sun.xz*(467.-p.y)/max(.29,sun.y);
    vec2 pattern=textureLod(detail,projected/2320.+vec2(.618,.273),0.).rg;
    float clear=smoothstep(.298,.655,.68*pattern.x+.32*pattern.y);
    return mix(1.,.54+.56*clear,phaseLight.z);
  }
  uniform bool simpleMist;
  // Sample the same valley air for water, trees and ground. Leave the
  // first stretch of the sightline clear so the subjects keep contrast.
  float mistDepth(vec3 p,float dist,float glare){
    float path=max(0.,dist-mix(105.,47.,isMiner));
    float height=max(0.,p.y-14.);
    float bank=.68;
    if(!simpleMist){
      vec2 q=(p.xz-wind*.066)/1260.;
      vec2 layer=textureLod(detail,q,1.1).gr;
      float density=smoothstep(.27,.76,layer.x*.65+layer.y*.35);
      bank=.34+.85*density;
      height=max(0.,p.y-38.*density);
    }
    float vapour=hours.x+.61*hours.y+.065*phaseLight.y;
    // Smooth height falloff keeps a veil in front of higher slopes.
    float low=1./(1.+height*.011);
    float blanket=min(path,800.)*low*bank*.00228*smoothstep(0.,320.,path);
    return .26*vapour*(blanket+path*.000364)*(1.+.44*glare);
  }
  // Colour of the air between the eye and a point, and how much of it there is.
  vec4 veil(vec3 p) {
    vec3 d=p-eye;
    float dist=length(d);
    float day=phaseLight.x;
    float cosine=max(dot(normalize(d),sun),0.);
    float glare=pow(cosine,8.);
    float valley=exp(-max(0.,p.y-16.)*.009);
    // A thin cool layer separates successive ridges without washing out
    // the near shoreline, the low mist stays down on the valley floor.
    float beyond=smoothstep(780.,3640.,dist);
    float mist=1.-exp(-mistDepth(p,dist,glare)-dist*(.00011+.00021*valley+.00008*beyond)*(1.+glare*.55));
    vec3 air=mix(vec3(.436,.59,.795),mix(vec3(1.,.604,.296),vec3(.73,.85,.99),phaseLight.y),glare);
    air+=vec3(.143,.123,.114)*valley+vec3(.16,.123,.066)*pow(cosine,94.);
    vec3 dusk=vec3(.063,.109,.205)+vec3(.063,.076,.11)*valley;
    air=mix(dusk,air,day);
    air=mix(air,mix(vec3(.076,.137,.228),vec3(.48,.64,.839),day),.35*beyond*(1.-glare));
    // Backlit moisture hangs close to the trees and warms toward the sun.
    float forward=cosine*cosine*cosine*cosine;
    float moisture=valley*phaseLight.z*(1.-exp(-dist*.0028));
    air=mix(air,vec3(.97,.826,.568),forward*moisture*.56);
    air=mix(air,mix(vec3(.52,.583,.653),vec3(.798,.813,.848),forward),hours.x);
    air=mix(air,mix(vec3(.785,.68,.593),vec3(1.18,.93,.673),forward),hours.y);
    mist+=moisture*(1.-mist)*(.012+.085*forward);
    return vec4(air,mist);
  }
  vec3 veiled(vec3 rgb,vec4 through) {
    float day=phaseLight.x;
    // Moonlight drains colour. Warm lamplight keeps its own.
    float dim=dot(rgb,vec3(.3,.5,.2)),lamp=smoothstep(.2,.42,rgb.r-rgb.b);
    rgb=mix(rgb,vec3(dim),.62*(1.-day)*(1.-lamp));
    rgb*=mix(vec3(.54,.72,1.02),vec3(1.),day);
    rgb*=1.12;rgb/=1.+max(vec3(0.),rgb-.62)*.6;
    return mix(daylightColour(rgb),through.rgb,through.a);
  }
  vec3 haze(vec3 rgb,vec3 p){return veiled(rgb,veil(p));}
`;
const positionVertex=/*glsl*/`
  #include <clipping_planes_pars_vertex>
  uniform vec4 phaseLight;
  uniform vec3 sun;
  attribute vec3 daylight;
  varying float light,relief;
  varying vec3 p;
  varying vec3 n;
  void main() {
    p=position;
    relief=daylight.z;
    float ridge=mix(daylight.y,daylight.x,phaseLight.w);
    light=smoothstep(-.127,.127,sun.y-ridge*(1.-.6*phaseLight.y))*phaseLight.z;
    n=normal;
    vec4 mvPosition=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <clipping_planes_vertex>
  }
`;
// The shadow receiver uses landscape coordinates for both the soil and
// the grass. Never brighten a shaded blade with unoccluded transmission.
export const padLighting=/*glsl*/`
  uniform float padPower;
  uniform vec3 beamAt[4],beamTo[4];
  // Four turning searchlights: a soft-edged cone each. The rig's body (a box) keeps the light off
  // whatever stands behind it, softly at the edges, where a beam only passes through a corner.
  vec3 beamLight(vec3 q){
    if(padPower<.001 || dot(q.xz,q.xz)>14400.)return vec3(0.);
    float sum=0.;
    for(int i=0;i<4;i++){
      vec3 v=q-beamAt[i];
      float d=length(v),c=dot(v,beamTo[i])/d;
      if(c<.92)continue;
      float s=smoothstep(.925,.992,c);
      s*=s*(1.-smoothstep(50.,130.,d))/(1.+d*d*.0004);
      vec3 inv=1./(v+vec3(.0001)),a=(vec3(-11.,.5,-9.)-beamAt[i])*inv,b=(vec3(8.5,41.,8.5)-beamAt[i])*inv;
      vec3 lo=min(a,b),hi=max(a,b);
      float inside=(min(min(hi.x,hi.y),min(hi.z,1.))-max(max(lo.x,lo.y),max(lo.z,0.)))*d;
      sum+=s*(1.-.88*smoothstep(0.,7.,inside));
    }
    return vec3(1.,.93,.82)*(padPower*sum*3.7/(1.+1.3*sum));
  }
  vec3 workLight(vec2 xz){
    vec2 v=xz-vec2(6.8,-10.5);
    float falloff=1.-smoothstep(0.,484.,dot(v,v));
    vec3 wash=vec3(.345,.194,.073)*falloff*falloff*(1.-phaseLight.x);
    if(padPower>.001 && dot(xz,xz)<1400.){
      vec2 toward=vec2(16.,30.)-abs(xz);
      float reach=dot(toward,normalize(vec2(16.,30.)));
      float side=dot(toward,normalize(vec2(-30.,16.)));
      float pool=1.-smoothstep(.06,1.,(reach-18.7)*(reach-18.7)/258.+side*side/138.);
      wash+=vec3(.46,.387,.294)*padPower*pool*(.6+.4*pool)*.3; // spill around the towers
    }
    return wash;
  }
`;
const groundShadows=/*glsl*/`
  #ifdef LIGHT_TERRAIN
    #define SHADOW_STEPS 9
    #define SHADOW_GROWTH 1.24
  #else
    #define SHADOW_STEPS 13
    #define SHADOW_GROWTH 1.13
  #endif
  uniform sampler2D shade,nearShade;
  vec2 treeField(vec2 uv){
    vec2 local=(uv-.5)*8.+.5;
    if(isMiner>.5 && max(abs(local.x-.5),abs(local.y-.5))<.495)
      return textureLod(nearShade,local,0.).rg;
    return texture2D(shade,uv).rg;
  }
  uniform sampler2D rigMask;
`+padLighting+`
  float rigLight(vec2 xz){
    float r=length(xz);
    if(isMiner<.5 || r>=96.)return 1.;
    vec2 uv=vec2(xz.x,-xz.y)/192.+.5;
    vec2 s=vec2(.003,0.);
    float block=texture2D(rigMask,uv).a+texture2D(rigMask,uv+s).a+texture2D(rigMask,uv+s.yx).a;
    return 1.-(.235-.03*hours.x)*block*phaseLight.z*(1.-smoothstep(64.,96.,r));
  }
  // Rise is the sun's height above the slope, per metre travelled across it.
  float treeLight(vec2 st,vec2 jitter,float contact,float rise){
    // Compare canopy height against the ray from the receiver to the sun.
    // The steps lie closer together than a crown is wide, so that one tree
    // casts one shape, joined to its trunk.
    vec2 delta=sun.xz/(3000.*max(.5,rise));
    float cover=0.,y=.5;
    for(int i=0;i<SHADOW_STEPS;i++){
      float h=treeField(st+delta*y+jitter*.0003).g*31.875;
      cover=max(cover,smoothstep(-.6,2.2+.34*y,h-y));
      if(cover>.985)break;
      y=y*SHADOW_GROWTH+.55;
    }
    return min(contact,1.-(.76-.08*hours.x)*cover);
  }
`;
const rockFragment=common+groundShadows+/*glsl*/`
  #include <clipping_planes_pars_fragment>
  varying float light,relief;
  varying vec3 p;
  varying vec3 n;
  // Project into each steep face as well as down onto the valley floor.
  vec3 stone(vec3 point,vec3 weight) {
    #ifdef LIGHT_TERRAIN
      // Smoothly flatten the side weights before skipping the two reads.
      float sides=1.-smoothstep(.81,.92,weight.y);
      weight.xz*=sides;
      weight.y=1.-weight.x-weight.z;
      vec3 down=texture2D(detail,point.xz).rgb;
      if(sides<=0.)return down;
    #endif
    return texture2D(detail,point.zy).rgb*weight.x+
           texture2D(detail,point.xz).rgb*weight.y+
           texture2D(detail,point.xy).rgb*weight.z;
  }
  void main() {
    #include <clipping_planes_fragment>
    if(isMiner>.5 && length(p.xz)<19.6) discard;
    if(isMiner<.5 && p.y<-.2) discard;
    vec3 weight=n*n;
    weight/=dot(weight,vec3(1.));
    #ifdef LIGHT_TERRAIN
    // The broad colour and moisture bands vary with height on cliffs.
    // Keep the finer fracture maps triplanar, where their relief is visible.
    vec2 slopeUV=p.xz+p.y*vec2(.33,-.45);
    vec3 b=texture2D(detail,slopeUV/524.).rgb;
    vec3 m=texture2D(detail,slopeUV/104.).rgb;
    #else
    vec3 b=stone(p/524.,weight);
    vec3 m=stone(p/104.,weight);
    #endif
    vec4 grain=texture2D(detail,(p.xz+p.y*vec2(.27,-.41))/63.);
    vec3 a=texture2D(detail,p.xz/19.).rgb;
    vec3 f=texture2D(detail,p.xz/5.).rgb;
    // Windblown grass, exposed scree and broken strata at different scales.
    float fleck=.34*a.r+.23*f.r+.43*f.b;
    float tufts=(a.g-.5)*.65+(f.g-.5)*.39+(a.b-.5)*.44;
    // Distinct patches of grass, dry soil and granite interrupt large slopes.
    float tuft=(grain.a-.44)*1.19+.42*(grain.b-.5)+.28*(a.b-.5);
    float moisture=.43*b.r+.28*m.g+.17*grain.r+.12*a.g+.071*tuft;
    float dry=smoothstep(.364,.694,moisture+.09*(1.-n.y)+.11*relief);
    float soil=smoothstep(.548,.718,grain.g+.17*(a.r-.5)+tuft*.22);
    vec3 meadow=mix(vec3(.15,.207,.085),vec3(.44,.395,.205),dry);
    meadow=mix(meadow,vec3(.495,.384,.247)*(.68+.58*a.g),soil*.39);
    meadow+=vec3(.146,.135,.092)*(m.r-.5)+vec3(.204,.192,.113)*(fleck-.5);
    meadow*=1.+.32*tufts+.432*tuft;
    // Break up the soft meadow bands with overlapping patches at pasture
    // and tussock scales. Keep the last octave filtered as the ground recedes.
    vec2 sward=mat2(.804,.594,-.594,.804)*p.xz+vec2(6.,-9.)*m.g;
    vec4 clump=texture2D(detail,sward/147.,-.38);
    vec4 blade=texture2D(detail,(sward+grain.rg*1.7)/35.,-.42);
    float hummock=.43*(clump.g-.5)+.32*(grain.r-.5)+.25*(blade.g-.5);
    // Thread greener swales between the sun-dried hummocks.
    float swale=1.-smoothstep(.028,.156,abs(clump.g+.18*(grain.g-.5)+.11*(blade.r-.5)-.47));
    meadow=mix(meadow,vec3(.12,.187,.072)*(.61+.88*blade.g),swale*(.48-.28*dry));
    float matting=smoothstep(.014,.112,hummock+.11*(clump.b-.5));
    meadow=mix(meadow,vec3(.152,.2,.092)*(.64+.74*blade.r),matting*.47);
    meadow*=1.+.44*(clump.a-.45)+.31*(blade.a-.45)+.21*(clump.b-.5)+.3*(blade.r-.5);
    float h=p.y+41.*(m.g-.5)+18.*(a.g-.5);
    float scree=smoothstep(76.,236.,h);
    vec3 scrub=mix(vec3(.12,.162,.098),vec3(.35,.335,.2),m.g);
    meadow=mix(meadow,scrub,scree*.95);
    vec3 strata=p+vec3(13.,31.,17.)*(b.g-.5)+vec3(14.,6.,11.)*(m.g-.5);
    strata.y+=.13*p.x+.09*p.z;
    vec3 chips=stone(strata*vec3(.006,.009,.006),weight);
    vec3 ridges=stone(strata*vec3(.018,.026,.018),weight);
    vec3 N=normalize(n+vec3(chips.r+a.g-1.,0.,chips.g+ridges.r-1.)*(.127+.1*scree)+vec3(blade.g-clump.g,0.,blade.r-clump.r)*.21*(1.-scree));
    float farRock=scree*smoothstep(820.,2330.,distance(p,eye));
    N=normalize(mix(N,normalize(n),.71*farRock));
    float slope=(1.-N.y)+.13*(a.r-.5)+.14*(m.r-.5);
    float cracks=smoothstep(.015,.15,abs(chips.r+ridges.r*.27-.68));
    vec3 cliffs=mix(vec3(.265,.262,.264),vec3(.46,.437,.402),b.g*.65+m.g*.35);
    float strataLight=.86+.12*cracks+.2*(ridges.g-.5);
    cliffs*=strataLight*(.5+.34*fleck+.26*chips.r+.14*tuft);
    cliffs+=vec3(.09,.085,.08)*(ridges.g-chips.g);
    cliffs=mix(cliffs,vec3(.366,.345,.332)*(.68+.62*b.r),.61*farRock);
    // Coherent cliff faces and paler talus, shaded by the terrain normal.
    float bare=smoothstep(.043,.196,1.-n.y+.051*(chips.g-.5));
    float rock=smoothstep(.072,.284,slope+.13*scree+.056*tuft);
    rock=max(rock,bare*scree);
    cliffs*=mix(vec3(1.12,1.07,1.03),vec3(.82,.852,.91),bare);
    // A band of woodland carries through into the distant foothills.
    float timber=smoothstep(850.,1320.,length(p.xz))*(1.-smoothstep(205.,330.,h));
    float copse=smoothstep(.27,.43,.59*b.g+.27*m.g+.14*grain.g);
    // Beyond the modelled trees the same forest carries on as dark crowns
    // with lit tops, instead of a smooth green hillside.
    float crowns=smoothstep(.3,.68,texture2D(detail,p.xz/43.).b*.55+a.r*.45);
    meadow=mix(meadow,mix(vec3(.05,.074,.05),vec3(.165,.205,.108),crowns),timber*copse*.94);
    vec3 base=mix(meadow,cliffs,max(rock,smoothstep(212.,320.,h)));
    // Exposed buttresses shed snow into gullies. Long runs of snow
    // interrupted by folded rock strata keep distant slopes legible.
    // Below the first scree none of the rock strata show, so their maps are not read.
    vec3 flute=scree>0.?stone(strata*vec3(.009,.0028,.009),weight):vec3(.5);
    float ledge=flute.g+.57*(ridges.g-.5)+.38*(chips.r-.5);
    float gully=smoothstep(.29,.63,ledge);
    float fracture=abs(flute.r+.31*(chips.r-.5)-.495);
    base*=1.+scree*(.14*bare-.31*(1.-smoothstep(.002,.072,fracture))+.135*(flute.g-.5));
    float snowLine=h+125.*(b.g-.51)+172.*(ledge-.5)-max(.0,slope-.04)*484.-relief*82.;
    float snow=smoothstep(513.,594.,snowLine)*(1.-smoothstep(.39,.84,slope-.15*gully));
    base*=1.+scree*(.26*(gully-.5)+.14*(chips.g-.54));
    // Narrow snow fingers linger in sheltered couloirs below the snowline.
    float chute=(1.-smoothstep(.009,.09,fracture))*smoothstep(325.,534.,h);
    snow=max(snow,chute*(1.-smoothstep(.25,.6,slope))*.86);
    base*=1.-.25*scree*(1.-gully)*smoothstep(.04,.43,slope);
    base=mix(base,vec3(.854,.914,.99)+.153*(ridges.r-.45),snow);
    if(isMiner<.5) {
      float beach=1.-smoothstep(.46,4.8,p.y+3.1*(a.g-.46)+5.9*(m.g-.5));
      float shelf=smoothstep(.032,.17,1.-n.y+.08*(m.g-.5)+.042*(a.r-.5));
      float seam=abs(chips.r+.23*ridges.g-.61);
      cliffs*=.87+.26*smoothstep(.012,.08,seam)+.47*(a.g-.5)+.18*(grain.b-.5);
      vec3 sand=vec3(.4,.365,.29)*(.65+.63*fleck+.53*tuft);
      sand=mix(sand,vec3(.3,.285,.25)*(.52+.91*fleck+.21*tuft),smoothstep(.44,.62,grain.g));
      base=mix(base,mix(sand,cliffs,shelf),max(beach,shelf*(1.-smoothstep(3.,13.,p.y))));
      base*=.52+.48*smoothstep(.0,1.65,p.y+1.02*(f.g-.5)+.85*(a.r-.5));
      // Undercut peat, wet stones and moss, wider in some coves than others.
      float rise=p.y+2.4*(a.g-.5)+3.4*(m.g-.5)+1.3*(f.g-.5);
      float bank=1.-smoothstep(1.3,4.2,rise);
      vec3 peat=mix(vec3(.047,.042,.031),vec3(.132,.117,.086),fleck+.5*(f.g-.5));
      peat=mix(peat,vec3(.225,.22,.205)*(.45+.9*f.b),smoothstep(.55,.68,.6*f.g+.4*a.r));
      peat=mix(peat,vec3(.062,.088,.041),smoothstep(.5,.66,a.r)*smoothstep(.5,1.6,p.y));
      float heath=(1.-smoothstep(17.,34.,p.y))*smoothstep(-620.,-480.,-length(p.xz));
      vec3 scrub=mix(vec3(.098,.112,.05),vec3(.2,.17,.094),smoothstep(.36,.66,.6*a.g+.4*f.g))*(.6+.8*tuft);
      base=mix(base,scrub,.78*heath*smoothstep(.3,.56,.5*a.g+.3*f.b+.2*m.g));
      base*=1.-.24*heath;
      base=mix(base,peat,.93*bank);
    }
    // Propagate canopy contact shadows along the current sun azimuth.
    vec2 st=p.xz/3000.+.5;
    float contact=.38+.62*treeField(st).r;
    float castShade=contact;
    base=mix(base,vec3(.194,.219,.117)*(.75+.53*a.g+.31*tuft),(1.-contact)*.57);
    if(p.y<216.)castShade=treeLight(st,vec2(m.r,grain.g)-.5,contact,dot(n,sun)/max(.3,n.y));
    float cloudLight=skylight(p);
    float soilPatch=smoothstep(.43,.73,.44*grain.g+.36*m.g+.2*a.r);
    base=mix(base,vec3(.365,.282,.176)*(.66+.63*fleck+.25*tuft),
      soilPatch*.59*(1.-scree)*smoothstep(3.,7.,p.y+isMiner*8.));
    // Low meadow groundcover clusters in damp hollows between tree stands.
    float heath=smoothstep(.45,.62,.53*m.r+.24*grain.g+.23*a.g);
    float damp=heath*(1.-scree)*(1.-smoothstep(35.,121.,p.y));
    base=mix(base,vec3(.15,.215,.085)*(.61+.58*tuft+.63*grain.r),.54*damp);
    base*=1.+.21*(grain.r-.5)+.19*(m.g-.5);
    // Coarse scree and sun-dried grass along the cleared mine pad.
    if(isMiner>.5) {
      float verge=1.-smoothstep(25.,28.+17.*grain.g,length(p.xz)+9.*(m.r-.48));
      base=mix(base,vec3(.278,.32,.151)*(.65+.7*fleck+.35*tufts+.75*tuft),verge);
      castShade=mix(castShade,1.,verge);
    }
    float lit=max(dot(sun,N),0.)*light*castShade*cloudLight;
    if(isMiner>.5)lit=mix(lit,.111*phaseLight.z,1.-smoothstep(25.,34.,length(p.xz)));
    vec3 ambient=vec3(.54,.6,.66)*(.5+.5*castShade)*mix(lowSky(),vec3(1.),.7*scree);
    ambient*=mix(1.,.71+.35*N.y,scree);
    vec3 direct=sunTint()*min(2.15,mix(4.2,2.5,phaseLight.y)*lit);
    direct+=vec3(.86,1.,1.24)*max(0.,-dot(N,sun))*(1.-phaseLight.x)*castShade;
    ambient*=mix(1.,.777+.19*N.y,snow);
    float fold=clamp(relief,-.66,.66)*(.21+.22*scree)*(1.-.63*snow);
    // Sharp bedding planes cut across the longer flutes. Fog separates
    // high pale exposures from the warmer, grass-covered foothills.
    vec3 beds=scree>0.?stone(strata*vec3(.0019,.012,.0019)+.026*chips,weight):vec3(.5);
    float fault= 1.-smoothstep(.008,.073,abs(beds.r+.19*(ridges.g-.5)-.492));
    base*=1.-.223*fault*scree*bare*(1.-snow);
    float runoff=abs(flute.g+.24*(ridges.r-.51)-.49);
    float face=dot(normalize(n),normalize(vec3(.71,.3,-.51)));
    float chuteShade=smoothstep(.025,.19,abs(flute.g+.16*(b.g-.5)-.47));
    base*=1.+scree*(.29*face+.08*(chuteShade-.64))*(1.-snow);
    float talus=smoothstep(.46,.69,.45*b.g+.55*m.g+.08*(chips.g-.5)-.19*relief);
    base=mix(base,vec3(.43,.405,.365)*(.62+.42*grain.r+.27*fleck),
       talus*scree*(1.-bare)*(1.-snow)*.42);
    base*=1.-.174*scree*(1.-snow)*(1.-smoothstep(.0,.061,runoff));
    // Rough dielectric highlights, with a wider response on dry scree.
    vec3 V=normalize(eye-p),H=normalize(V+sun);
    float nh=max(0.,dot(N,H)),nv=max(.04,dot(N,V));
    float rough=mix(.94,.63,rock)*(.94+.11*chips.g);
    float aa=rough*rough*rough*rough;
    float den=nh*nh*(aa-1.)+1.;
    float fres=.042+.958*pow(1.-clamp(dot(V,H),0.,1.),5.);
    float vis=mix(nv,1.,rough*.5)*mix(lit,1.,rough*.5);
    float shine=aa*fres*lit/max(.024,4.*den*den*vis);
    vec3 land=(base*(ambient+direct)+sunTint()*shine)*(1.+fold);
    land*=.87+.13*castShade;
    if(isMiner>.5){
      // The mine pad blends into a pair of worn wheel tracks.
      float path=.29*p.x+8.*sin(p.x*.047)-4.*sin(p.x*.091);
      float pathDist=abs(p.z-path+.56*(grain.r-.5)+.29*(a.g-.5));
      float approach=smoothstep(12.,32.,p.x)*(1.-smoothstep(96.,188.,p.x));
      float rut=1.-smoothstep(.33,1.06,abs(pathDist-1.22)+.26*(f.g-.5));
      float shoulder=1.-smoothstep(1.72,3.4,pathDist+.8*(clump.r-.52));
      float gravel=(.74+.42*fleck+.37*tuft+.31*(grain.g-.5));
      float scuff=1.-smoothstep(17.,31.,length(p.xz)+10.*(m.g-.5)+5.*(grain.r-.5));
      vec3 earth=mix(vec3(.257,.192,.129),vec3(.49,.385,.266),.27+.35*grain.g+.31*rut);
      vec3 track=earth*gravel*(ambient+direct);
      track+=sunTint()*phaseLight.z*rut*.123*pow(max(.0,dot(N,H)),12.);
      land=mix(land,track,max(scuff,approach*shoulder*(.46+.48*rut)));
    }
    if(isMiner<.5 && p.x>140. && p.x<455.){
      float lane=12.+.33*(p.x-320.)+6.*sin((p.x-320.)*.109);
      float width=abs(p.z-lane+.32*(a.r-.5)+.24*(f.g-.5));
      float path=(1.-smoothstep(1.1,2.35,width)) * smoothstep(147.,197.,p.x)*(1.-smoothstep(393.,449.,p.x));
      vec3 soil=vec3(.31,.233,.142)*(.61+.68*fleck+.32*grain.r)*(ambient+direct);
      land=mix(land,soil,path*smoothstep(2.,7.,p.y));
    }
    // Wet mineral soil, tire impressions and small gravel on both trails.
    if(distance(p,eye)<141.){
      float lane=isMiner>.5?.29*p.x+8.*sin(p.x*.047)-4.*sin(p.x*.091):12.+.33*(p.x-320.)+6.*sin((p.x-320.)*.109);
      vec4 grit=texture2D(detail,p.xz*1.37);
      vec4 soilFine=texture2D(detail,p.xz*.283);
      float bank=abs(p.z-lane+.51*(a.r-.5)+.19*(soilFine.g-.5));
      float tracks=1.-smoothstep(.14,.55,abs(bank-.88)+.22*(grit.r-.5));
      float section=isMiner>.5?smoothstep(24.,38.,p.x)*(1.-smoothstep(128.,184.,p.x)):smoothstep(152.,196.,p.x)*(1.-smoothstep(388.,446.,p.x));
      float verge=1.-smoothstep(.99,2.66,bank+.65*(f.g-.5));
      float wet=smoothstep(.31,.64,.46*soilFine.g+.35*grain.g+.19*grit.r+.23*tracks);
      float spread=1.-smoothstep(35.,137.,distance(p,eye));
      float detailAO=.64+.38*grit.g+.44*(grit.r-.5)+.34*(soilFine.g-.5)+.42*(grit.b-.5);
      vec3 dirt=mix(vec3(.29,.223,.138),vec3(.163,.131,.087),wet)*detailAO;
      vec3 bump=normalize(normalize(n)+vec3(grit.r-.5,.0,soilFine.g-.5)*.34);
      float glimmer=pow(max(.0,dot(bump,H)),22.)*.75+.17*pow(1.-nv,3.);
      vec3 gleam=vec3(.94,.84,.59)*glimmer*wet*phaseLight.z*(.17+.83*castShade);
      // Retain short shadows and gravel at grazing angles.
      float nearMask=1.-smoothstep(7.,28.,distance(eye,p));
      bool fine=nearMask>0.||verge*section>0.;
      vec4 coarse=fine?texture2D(detail,p.xz*.058,-1.4):vec4(.5);
      vec4 sand=fine?texture2D(detail,p.xz*.19,-1.65):vec4(.5);
      float grains=clamp(.94+.67*(sand.a-.47)+.68*(coarse.a-.47)+.51*(coarse.b-.5),.36,1.57);
      land*=mix(1.,detailAO,spread*.58)*mix(1.,grains,nearMask*.74);
      gleam*=mix(1.,grains*grains,nearMask);
      dirt*=mix(1.,grains,nearMask);
      float rough=fine?texture2D(detail,p.xz*.087,-.9).r:.5;
      float rim=tracks*smoothstep(.26,.69,rough);
      dirt*=.62+.64*rough+.38*(grain.r-.5);
      gleam*=.26+1.91*rim;
      // Break the wheel ruts into damp stone, exposed silt and a grassy crown.
      if(isMiner>.5 && section*verge>.001 && p.x<112. && distance(eye,p)<66.){
        float close=(1.-smoothstep(34.,66.,distance(eye,p)))*(1.-smoothstep(86.,112.,p.x));
        float middle=1.-smoothstep(.17,.73,bank+.4*(soilFine.g-.5));
        vec3 moss=vec3(.176,.235,.072)*(.48+.69*rough+.32*grit.g)*grains;
        float puddle=tracks*smoothstep(.46,.68,soilFine.g*.54+.46*coarse.g+.15*(grit.r-.5));
        vec3 sky=mix(vec3(.64,.72,.83),vec3(1.,.84,.56),hours.y);
        gleam=mix(gleam,sky*(.11+.44*pow(1.-nv,3.))*(.17+.83*castShade)*phaseLight.z,close*puddle);
        #ifndef LIGHT_TERRAIN
          float gravel=.64*soilFine.g+.36*grit.g+.11*(sand.r-.5);
          float stone=nearMask*smoothstep(.56,.665,gravel)*(1.-.87*puddle);
          dirt*=1.-.45*close*smoothstep(.43,.56,gravel);
          dirt=mix(dirt,vec3(.33,.315,.29)*(.43+1.12*coarse.g)*grains,stone*close);
        #endif
        dirt=mix(dirt,moss,middle*close);
        gleam*=1.-close*middle;
      }
      land=mix(land,dirt*(ambient+direct)+gleam,verge*section*spread*.88);
    }
    land*=rigLight(p.xz);
    vec3 result=haze(land,p);
    if(isMiner>.5)result+=workLight(p.xz)*(.68+.74*fleck)+mix(base,vec3(dot(base,vec3(.4))),.45)*beamLight(p)*(.62+.6*fleck);
    gl_FragColor=vec4(result,1.);
  }
`;

const skyVertex=/*glsl*/`
  varying vec3 ray;
  void main() {
    ray=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    gl_Position.z=gl_Position.w;
  }
`;
const skyFragment=common+/*glsl*/`
  varying vec3 ray;
  uniform sampler2D atmosphere;
  void main(){
    vec3 d=normalize(ray);
    float longitude=atan(dot(d.xz,vec2(heading.z,-heading.x)),dot(d.xz,heading.xz));
    float y=max(d.y,0.);
    vec2 tc=vec2(.5+longitude*.15915494,asin(min(y,1.))*.63661977);
    // High cirrus travels more slowly than the broken lower deck.
    vec2 upper=tc+vec2(.00097*wind.x*.15915,0.);
    vec3 field=texture2D(atmosphere,upper).rgb;
    float day=phaseLight.x, highSun=phaseLight.y;
    float k=max(0.,dot(d,sun));
    float glow=pow(k,6.),halo=pow(k,48.);
    float dusk=1.-highSun;
    float rise=1.-exp(-5.35*y);
    vec3 horizon=mix(vec3(.724,.835,.957),mix(vec3(.927,.733,.648),vec3(1.,.666,.238),glow),dusk);
    vec3 zenith=mix(vec3(.276,.597,.878),vec3(.026,.176,.424),smoothstep(.05,1.,y));
    vec3 sky=mix(horizon,zenith,rise);
    // Optical path through an exponential layer. The phase function
    // concentrates aerosol scatter around the moving sun.
    float mass=1./max(.07,y+.075);
    float mie=.081/pow(max(.064,1.64-1.6*k),1.5);
    vec3 airScatter=1.-exp(-mass*vec3(.023,.041,.078));
    sky+=.088*airScatter*(1.+k*k)+sunTint()*(1.-exp(-mass*.038))*mie*.32;
    sky+=mix(vec3(.226,.204,.165),vec3(.352,.133,.014),dusk)*glow+vec3(.265,.138,.034)*halo;
    // The upper sky cools first while the last sunlight lingers at the pass.
    float twilight=smoothstep(-.238,.126,sun.y);
    vec3 night=mix(vec3(.15,.236,.365),vec3(.016,.036,.092),1.-exp(-4.8*y));
    float moonDist=length(d+sun);
    night+=vec3(.137,.212,.326)*exp(-moonDist*5.);
    if(day<1.){
      // Jitter within angular cells so pinpoints keep their size during an orbit.
      vec2 cell=tc*vec2(512.,128.);
      vec3 seed=textureLod(detail,(floor(cell)+.5)/256.,0.).rgb;
      vec2 delta=fract(cell)-.16-.68*fract(seed.rg*36.);
      float sparkle=(1.-smoothstep(.017,.116,length(delta)))*smoothstep(.71,.99,seed.b);
      night+=vec3(.696,.82,1.)*sparkle*smoothstep(.078,.296,y);
      vec3 axis=normalize(cross(heading,sun+vec3(0.,.07,0.)));
      vec2 disk=vec2(dot(d,axis),dot(d,cross(axis,sun)));
      float maria=texture2D(detail,disk*20.).r;
      night=mix(night,vec3(.784,.843,.962)*(.76+.49*maria),1.-smoothstep(.014,.016,moonDist));
    }
    sky=mix(night,sky,mix(day,twilight,glow*(1.-rise*.63)));
    float belt=(1.-smoothstep(.032,.211,abs(sun.y)))*(1.-glow);
    sky+=vec3(.22,.051,.037)*belt*(1.-smoothstep(.03,.42,y));
    // RGB holds morning scatter, opacity and evening scatter.
    float cover=field.g;
    #ifndef LIGHT_SKY
      // Short integration through a shallow cloud layer. Offset the
      // samples toward the sun to model shadowing through varying depths.
      vec2 along=vec2(dot(sun.xz,vec2(heading.z,-heading.x)),sun.y-y*k);
      float tau=0.;
      for(int i=1;i<=4;i++){
        vec2 uv=upper+along*(.0037*float(i));
        tau+=max(0.,texture2D(atmosphere,uv).g-.13);
      }
      float lightThrough=exp(-tau*.62);
      sky+=sunTint()*glow*.072*lightThrough*twilight*(1.-cover);
      field.rb*=.88+.36*lightThrough;
    #endif
    float scatter=min(cover,mix(field.b,field.r,phaseLight.w));
    scatter=mix(scatter,min(cover,.5*scatter+.42*cover),highSun);
    vec3 shade=mix(vec3(.348,.462,.615),vec3(.288,.331,.462),dusk);
    shade=mix(shade,vec3(.666,.402,.355),glow*dusk*.62);
    shade+=vec3(.114,.008,.028)*belt;
    vec3 edge=mix(vec3(.71,.685,.628),vec3(1.,.783,.574),dusk);
    edge+=vec3(.423,.264,.124)*glow+vec3(.62,.48,.29)*halo;
    vec3 cloud=mix(vec3(.055,.091,.161)*cover+vec3(.161,.205,.29)*scatter,
                   shade*cover+edge*scatter,mix(day,twilight,glow));
    sky=mix(sky,sky*(1.-cover)+cloud,smoothstep(.04,.22,y)*.38+.62);
    // Integrate a low bank of cumulus front to back. The same wind and
    // broad density texture project the cloud shadows onto the valley.
    if(y>.034){
      #ifdef LIGHT_SKY
        const int slices=4;
      #else
        const int slices=7;
      #endif
      vec2 drift=(eye.xz-wind)/2320.+vec2(.618,.273);
      vec2 slope=d.xz*inversesqrt(.084+.916*y*y);
      vec2 towardSun=sun.xz*.032;
      float jitter=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)
      #ifdef LIGHT_SKY
        *.1;
      #else
        *.29;
      #endif
      float trans=1.;
      vec3 bank=vec3(0.);
      for(int i=0;i<slices;i++){
        // Dither sampling depth to soften the steps between cloud layers.
        float h=(float(i)+.5+jitter)/float(slices);
        vec2 q=drift+slope*((404.+h*126.-min(eye.y,280.))/2320.);
        vec2 field0=textureLod(detail,q,.5).rg;
        float humidity=.68*field0.x+.32*field0.y;
        float eddy=textureLod(detail,q*3.83+wind*.00016+vec2(.12,-.08)*h,1.).r;
        float billow=(eddy-.48)*smoothstep(.03,.37,y);
        #ifndef LIGHT_SKY
          vec2 curl=textureLod(detail,q*11.1+vec2(.24,.15)*h-wind*.00025,.4).rg-.5;
          billow+=(.49*curl.x+.2*curl.y)*smoothstep(.12,.46,y);
        #endif
        float body=.435-humidity+.43*billow-.174*pow(abs(2.*h-1.),2.);
        float density=smoothstep(-.058,.123,body);
        float depth=1.-exp(-density*4.2/float(slices));
        vec2 front=textureLod(detail,q+towardSun,1.3).rg;
        float lightPath=smoothstep(.24,.62,.68*front.x+.32*front.y+.24*h-.21*density+.27*billow);
        float silver=(1.-density)*glow;
        vec3 grey=mix(vec3(.334,.389,.473),vec3(.47,.557,.663),highSun);
        vec3 white=mix(vec3(1.08,.684,.398),vec3(1.08,1.06,1.02),highSun);
        vec3 radiance=mix(grey,white,.105+.74*lightPath+.24*h)+sunTint()*(.45*silver+.23*halo);
        radiance=mix(vec3(.074,.11,.179)*(.71+.59*lightPath),radiance,mix(day,twilight,glow));
        bank+=radiance*trans*depth;
        trans*=1.-depth;
      }
      float clearAir=smoothstep(.052,.258,y);
      sky=mix(sky,sky*trans+bank,clearAir);
      cover=1.-(1.-cover)*mix(1.,trans,clearAir);
    }
    float angle=length(d-sun);
    sky+=vec3(1.,.784,.426)*(.093*pow(k,134.)+.214*pow(k,874.)+.24*exp(-angle*46.))*(1.-.78*cover)*twilight;
    float value=dot(sky,vec3(.23,.68,.09));
    vec3 cool=mix(vec3(.583,.641,.719),vec3(.851,.862,.902),glow*.58+.25*(1.-y));
    sky=mix(sky,cool*(.55+.47*min(value,1.18)),.5*hours.x);
    vec3 honey=mix(vec3(.987,.844,.738),vec3(1.22,1.045,.816),.73*glow+.27*(1.-y));
    sky=mix(sky,honey*(.61+.70*value),hours.y*(.55+.33*glow));
    vec3 hot=max(sky-.758,vec3(0.));
    sky-=hot-hot/(1.+3.68*hot);
    sky+=vec3(.111,.059,.014)*dusk*twilight*(.33*glow+.67*halo)*(1.-.49*cover);
    sky=mix(sky,vec3(1.,1.,.968),(1.-smoothstep(.0115,.013+.015*hours.x,angle))*(1.-smoothstep(.27,.96,cover))*(1.-.74*hours.x));
    gl_FragColor=vec4(sky,1.);
  }
`;

const waterFragment=common+/*glsl*/`
  varying vec3 p;
  varying vec4 clip;
  varying float deep;
  uniform mat4 projectionMatrix;
  uniform vec3 swell;
  uniform vec2 wave;
  uniform vec4 wash;
  uniform sampler2D impulses;
  uniform sampler2D reflection;
  // Slope of one long, low wave. Its crest wanders with the noise, so no
  // two stay parallel. Fade it before it falls below two pixels.
  vec2 roll(vec2 at,vec2 k,float phase,float lean,float pixel){
    float size=length(k);
    return k/size*lean*cos(dot(at,k)+phase)*(1.-smoothstep(.7,2.2,pixel*size));
  }
  void main(){
    vec3 toward=p-eye;
    float dist=length(toward);
    vec3 dir=toward/dist;
    vec3 b=texture2D(detail,p.xz*.0031+wave*.2).rgb;
    vec3 a=texture2D(detail,p.xz*.017+wave).rgb;
    vec3 c=texture2D(detail,mat2(.84,-.543,.543,.84)*p.xz*vec2(.052,.09)-wave.yx*1.55).rgb;
    float pixel=length(fwidth(p.xz));
    // Gusts wander over the lake: ruffled lanes between smoother water.
    float breeze=smoothstep(.34,.66,b.g+.3*(a.g-.5));
    float shelter=smoothstep(.1,5.,deep);
    vec2 at=p.xz+vec2(b.r-.5,b.g-.5)*22.+vec2(a.r-.5,a.g-.5)*5.;
    vec2 chop=roll(at,vec2(.108,.166),swell.x,.026,pixel)
      +roll(at,vec2(-.09,.262),swell.y,.022,pixel)
      +roll(at,vec2(.31,.37),-swell.y+2.,.017,pixel)
      +roll(at,vec2(-.44,.68),swell.z,.013,pixel)
      +roll(at,vec2(.93,1.06),-swell.z,.012*breeze,pixel);
    chop*=(.5+.75*breeze)*(.3+.7*shelter);
    chop+=(.25+breeze)*vec2(c.r-.5,c.g-.5)*.05*(1.-smoothstep(.4,3.,pixel));
    // Shear from the fans pulls broken streaks of froth along the lake.
    float washFoam=0.,aeration=0.,pressure=0.;
    vec2 st=(p.xz-wash.xy)*wash.z+.5;
    if(wash.z>0. && max(abs(st.x-.5),abs(st.y-.5))<.499){
      // Project the fan trail onto the current tangent. Break and diffuse
      // older strands with larger eddies while preserving fresh jets.
      vec2 tangent=normalize(vec2(350.*sin(wash.w),270.*cos(wash.w)));
      vec2 across=vec2(tangent.y,-tangent.x);
      float aged=smoothstep(-23.,98.,dot(p.xz-wash.xy,tangent));
      vec2 wind=vec2(a.g-.5,c.g-.5)*.017;
      vec2 eddy=texture2D(detail,p.xz*.0063+wave*.31).rg-.5;
      wind+=across*(.018+.092*aged)*eddy.x;
      vec4 field=texture2D(impulses,st+wind);
      float wet=smoothstep(.1,2.5,deep)*(1.-smoothstep(.462,.499,max(abs(st.x-.5),abs(st.y-.5))));
      pressure=field.r*wet;
      float wake=field.g*wet;
      vec2 flow=(field.ba-vec2(128./255.))*2.*wet;
      if(wake+pressure>.008){
        // Distance across the elliptical flight path bends the long strands
        // around the turn without rotating the pattern with the carrier.
        vec2 advect=p.xz-flow*2.9;
        vec2 lane=vec2(length(advect*vec2(1.,350./270.)),advect.y);
        lane.x+=3.9*(a.g-.5)+8.*(b.g-.5)+aged*13.*eddy.x;
        vec3 scud=texture2D(detail,lane*vec2(.064,.015)+wave.yx*2.9).rgb;
        vec3 fine=texture2D(detail,advect*.164-wave*6.7).rgb;
        vec2 gust=vec2(scud.g-.5,fine.r-.5);
        float chopEnergy=min(1.,1.25*wake+.78*pressure);
        chop=chop*(1.-.4*pressure)+flow*.105+
          (.32*gust+.21*vec2(c.r-.5,a.g-.5))*chopEnergy;
        vec4 spray=texture2D(detail,lane*vec2(.163,.041)-wave*4.5);
        float bubbles=.45*scud.g+.23*fine.r+.12*fine.g+.08*c.g+.12*spray.g;
        bubbles+=(spray.a-.45)*.31+(spray.b-.5)*.18;
        bubbles+=.22*eddy.y+.16*aged*eddy.x;
        aeration=chopEnergy*smoothstep(.22,.69,bubbles);
        float torn=smoothstep(.498,.683,bubbles);
        float streak=1.-smoothstep(.017,.089,abs(scud.g+.26*(spray.g-.5)-.54));
        washFoam=min(1.,torn+.24*streak)*smoothstep(.024,.47,wake)*(.92-.36*aged)*smoothstep(-.31,.08,eddy.y+.21*scud.g);
      }
    }
    vec3 N=normalize(vec3(chop.x,1.,chop.y));
    float day=phaseLight.x;
    vec3 tint=mix(vec3(.19,.36,.54),vec3(1.),day);
    float opening=skylight(p);
    vec3 sunlit=(vec3(.55,.62,.7)+sunTint()*phaseLight.z*opening*max(.25,sun.y))*.8;
    // Look through the surface: stones and silt in the shallows, then the
    // light is lost, red first, into dark blue green water.
    float path=max(0.,deep)/max(.34,-dir.y);
    vec3 stones=texture2D(detail,p.xz*.21+chop*.6).rgb;
    vec3 bed=mix(vec3(.155,.15,.115),vec3(.36,.335,.265),smoothstep(.25,.75,.5*stones.r+.5*a.g))*(.62+.7*stones.b);
    vec3 through=exp(-path*vec3(.42,.2,.19));
    vec3 below=mix(mix(vec3(.05,.092,.105),vec3(.075,.12,.12),b.g),bed,through)*sunlit*mix(vec3(1.),lowSky(),vec3(.45,.35,.6));
    // The mirror holds the shore and sky from below. Each slope shifts it
    // mostly up and down the picture, which draws reflections into strips.
    float facing=max(.02,dot(-dir,N));
    float fresnel=.1+.9*pow(1.-facing,2.9);
    vec2 plain=.5+vec2(-.5,.5)*clip.xy/clip.w;
    vec3 bounce=reflect(dir,N),lens=mat3(viewMatrix)*(bounce*vec3(1.,-1.,1.));
    vec2 rippled=.5+vec2(-projectionMatrix[0][0],projectionMatrix[1][1])*.5*lens.xy/max(.1,-lens.z);
    rippled+=.5*vec2(projectionMatrix[2].x,-projectionMatrix[2].y);
    vec2 edge=smoothstep(vec2(0.),vec2(.07),min(plain,1.-plain));
    vec2 mirrorUV=clamp(plain+(rippled-plain)*edge*vec2(.3,.62),.002,.998);
    #ifdef LIGHT_WATER
      vec3 reflected=textureLod(reflection,mirrorUV,1.+1.2*breeze).rgb;
    #else
      vec3 reflected=texture2D(reflection,mirrorUV).rgb;
      // Rougher water smears the reflection further along the view.
      float blur=(.004+.016*breeze)*(.35+.65*smoothstep(40.,400.,dist))*edge.y;
      reflected=reflected*.4+.3*texture2D(reflection,mirrorUV+vec2(0.,blur)).rgb+.3*texture2D(reflection,mirrorUV-vec2(0.,blur)).rgb;
    #endif
    reflected=mix(reflected,vec3(dot(reflected,vec3(.25,.62,.13))),.24)*vec3(.9,.95,.98);
    vec3 rgb=mix(below*tint,reflected,fresnel);
    // Sparks where a wave face tips the sun toward the eye.
    vec3 tipped=normalize(vec3(chop.x*1.6+(c.r-.5)*.09,1.,chop.y*1.6+(c.b-.5)*.09));
    float spark=pow(max(dot(reflect(dir,tipped),lighting),0.),260.)*(phaseLight.z+smoothstep(.023,.21,-sun.y));
    vec3 glint=mix(vec3(.229,.332,.502),sunTint()*1.25,day);
    // Break the sun's path into small glitter and keep it below plain white.
    vec3 facet=texture2D(detail,mat2(.77,.64,-.64,.77)*p.xz*.17+(a.rg+b.rg)*1.7-wave*2.3).rgb;
    float glitter=smoothstep(.5,.72,.55*facet.g+.45*c.b)*(1.-.7*smoothstep(.3,2.2,pixel));
    spark*=.1+.9*glitter;
    rgb+=glint*opening*.8*spark/(1.+.55*spark);
    rgb*=1.-.38*pressure;
    rgb=mix(rgb,vec3(.466,.68,.71)*tint,.415*aeration);
    vec3 water=haze(rgb/tint,p);
    // Away from the sun the evening lake keeps the blue of the sky overhead.
    float sunward=pow(max(0.,dot(normalize(dir.xz),normalize(sun.xz))),5.);
    float lum=dot(water,vec3(.25,.62,.13));
    water=mix(water,vec3(.86,1.,1.13)*lum,.74*hours.y*(1.-.75*sunward));
    water=mix(water,vec3(.66,.98,1.42)*dot(water,vec3(.25,.62,.13)),.85*(1.-day));
    vec3 white=mix(vec3(.357,.52,.713),vec3(.898,.955,.97),day);
    gl_FragColor=vec4(mix(water,white,washFoam),1.);
  }
`;

// Side and crown projections of the same branching skeleton.
// The atlas stores painted needle/leaf clusters with premultiplied coverage.
function pineAtlas(light) {
  // Each species is grown once in space, then drawn from the side and from
  // above. Conifers taper to a single leader, boughs hang and carry twigs.
  const image=document.createElement('canvas'),k=light?1:2;
  image.width=1024*k; image.height=512*k;
  const c=image.getContext('2d');
  c.scale(k,k);
  c.lineCap='round';
  const greens=[
    ['#0e1a14','#17291d','#243a28','#344c32','#48603e','#62774b'],
    ['#0d1916','#152820','#21392d','#304b3a','#435f49','#5a7556'],
    ['#121b12','#1f2c1a','#313f24','#46532f','#5e693c','#7b824c'],
    ['#0d1815','#15261f','#20362b','#2d4837','#3f5b45','#557052'],
    ['#11190f','#1c2a19','#2b3d24','#3d5130','#53663d','#6e7c4b'],
    ['#2b1c10','#4a2f16','#6d451d','#8f5f28','#ab7a36','#c39a51'],
    ['#2b2412','#4a3b18','#6d5722','#8c722c','#a88c3c','#c2a95b'],
    ['#171e10','#243018','#354421','#4a592c','#626d39','#80854a']
  ];
  for(let species=0;species<8;species++) {
    const broad=species>=6, ratio=broad?.76:.45,palette=greens[species];
    const base=[.09,.2,.34,.07,.15,.17][species];
    const taper=[.86,.92,.66,1.02,.8,.95][species];
    const tiers=[25,21,15,30,22,20][species];
    const droop=[1.15,.75,.2,1.,.55,.8][species];
    for(let view=0;view<2;view++){
      const rand=stream(16009+species*905);
      const a=view*Math.PI/2,cs=Math.cos(a),sn=Math.sin(a);
      const proj=(x,y,z)=>[119*x,-240*((y-.5)*cs-z*ratio*sn)/(cs+ratio*sn)];
      const line=(a,b,w,color)=>{
        c.beginPath();c.moveTo(...a);c.lineTo(...b);
        c.lineWidth=w;c.strokeStyle=color;c.stroke();
      };
      const tone=n=>palette[Math.max(0,Math.min(5,Math.floor(n)))];
      c.save();
      c.translate(species*128+64,128+(1-view)*256);
      c.beginPath(); c.rect(-63,-127,126,254); c.clip();
      const bark=broad?'#6f675c':'#3a2e25';
      const bend=(rand()-.5)*(broad?.15:species===2?.13:.045);
      line(proj(0,0,0),proj(bend*.6,.56,0),broad?3:2.5,bark);
      line(proj(bend*.6,.56,0),proj(bend,broad?.9:.985,0),broad?1.3:1,bark);
      if(broad){
        // Uneven domes of leaves on forked stems, darker underneath.
        const tufts=[];
        for(let i=0;i<30;i++){
          const f=(i+.5)/30,angle=i*2.4+.8*rand();
          const radius=(.2+.17*rand())*Math.sqrt(1-f**2.2)*(species===6?.8:1);
          const x=bend*f+Math.cos(angle)*radius,z=Math.sin(angle)*radius;
          const y=(species===6?.36+f*.53:.27+f*.61)+.08*(rand()-.5);
          line(proj(.34*bend,y*.6,0),proj(x*.8,y-.03,z*.8),1.2,bark);
          tufts.push({x,y,z,size:.7+.6*rand(),depth:y*sn+z*cs});
        }
        for(const {x,y,z,size} of tufts.sort((a,b)=>a.depth-b.depth)){
          for(let j=0;j<120;j++){
            const theta=rand()*6.2832,t=2*rand()-1,q=Math.sqrt(1-t*t);
            const r=size*(.45+.55*Math.cbrt(rand())),dy=.066*r*t;
            const p=proj(x+.115*r*q*Math.cos(theta),y+dy,z+.115*r*q*Math.sin(theta));
            const n=1.05+t*1.35+(y-.5)*1.7+rand()*1.5-.5;
            const w=1.1+1.5*rand();
            line(p,[p[0]+rand()*2-1,p[1]-w*.5],w,tone(n));
          }
        }
      } else {
        // A shaded, broken core stops daylight showing through the stem.
        for(let i=0;i<150;i++){
          const f=rand(),r=.32*(1-f)**taper*(rand()-.5),y=base+.02+(.93-base)*f;
          line(proj(bend*y+r,y,r),proj(bend*y+r*1.3,y-.03,r),2.4*(1-f)+.7,palette[0]);
        }
        for(let i=0;i<tiers;i++){
          const f=(i+.7*rand())/tiers,h=base+(.975-base)*f;
          const span=.455*Math.pow(1-f,taper)+.012;
          const phase=rand()*6.28,arms=[],count=f>.8?6:9;
          for(let j=0;j<count;j++){
            const theta=phase+6.283*j/count+.4*rand();
            // Exposed pines have a shorter windward side and missing limbs.
            const reach=species===2||species===4?.8+.2*Math.cos(theta+.64):1;
            const r=span*(rand()<.13?.45:.7+.36*rand())*reach;
            arms.push({dx:Math.cos(theta)*r,dz:Math.sin(theta)*r,r,drop:r*(.13+.2*rand())*droop});
          }
          for(const {dx,dz,r,drop} of arms.sort((a,b)=>a.dz-b.dz)){
            const branch=t=>h-drop*(1.7*t-.62*t*t);
            const at=t=>[bend*h+t*dx,branch(t),t*dz];
            line(proj(...at(0)),proj(...at(.9)),.5+3*r,palette[1]);
            const face=dz/(r+.01),n=Math.max(4,Math.round(5+30*r));
            for(let j=0;j<n;j++){
              const t=(j+.7*rand())/n,[x,y,z]=at(.12+.88*t);
              const len=(.022+.26*r)*(1.05-.62*t);
              for(const side of [-1,1]){
                const w=side*(.35+.55*rand())*len;
                const u=x+dx/r*len*.45-dz/r*w,v=z+dz/r*len*.45+dx/r*w;
                const hang=len*(.1+.2*rand())*(droop+.25);
                const shade=.75+1.15*t+.75*face*cs+.6*f+1.25*rand()-(view?0:.1);
                line(proj(x,y,z),proj(u,y-hang,v),1.05+2.4*r,tone(shade));
                line(proj((x+u)/2,y-hang*.4,(z+v)/2),proj(u+dx/r*len*.2,y-hang*.72,v+dz/r*len*.2),.6+1.1*r,tone(shade+1.2));
              }
            }
          }
        }
        line(proj(bend*.95,.95,0),proj(bend,.996,0),.9,palette[2]);
      }
      c.restore();
    }
  }
  const tex=new THREE.CanvasTexture(image);
  tex.premultiplyAlpha=true;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.anisotropy=light?1:4;
  return tex;
}


// The survey cut advances through all vegetation and rocks by their roots.
// Keep the shader for the flight independent of the cut.
const cutCoverage=/*glsl*/`
  uniform vec4 edgeCut;
  float inside(vec3 root){return edgeCut.z-dot(root.xz,edgeCut.xy);}
  float rootCoverage(vec3 root){return smoothstep(0.,1.5,inside(root));}
`;
const forestVertex=common+cutCoverage+/*glsl*/`
  #include <clipping_planes_pars_vertex>
  attribute vec3 root;
  attribute vec4 form;
  varying vec2 atlas;
  varying vec3 pos;
  varying vec4 tint;
  varying vec2 local;
  varying float cover;
  varying vec4 through;
  void main() {
    // Every branch stays in world coordinates. Two upright projections
    // intersect a sloped crown, including in the lake's mirrored view.
    float a=fract(.3183*root.x+.1237*root.z)*3.141593;
    mat2 turn=mat2(cos(a),sin(a),-sin(a),cos(a));
    bool leaves=uv.y>=6.,branch=uv.y>=4. && !leaves,trunk=uv.y<0.,cap=uv.y>1. && uv.y<4.;
    vec2 radial=turn*position.xz*(cap?(form.z>=6.?.7:.9):1.);
    float skirt=form.z==2. ? .38 : form.z==1. ? .25 : .135;
    float height=cap?mix(form.z>=6.?.625:skirt,form.z>=6.?.874:.514,position.y):position.y;
    if(leaves && form.z==6.)radial*=.77;
    if(branch||trunk) {
      float skirtHeight=form.z==2.?.26:form.z==1.?.14:form.z==3.?-.04:.035;
      if(branch)height+=skirtHeight*(1.-height);
      radial*=.93+.19*sin(a*32.+height*22.);
    }
    radial+=vec2(sin(a*3.1),cos(a*2.7))*(height*height*.067);
    float side=form.y<0.?1.-uv.x:uv.x;
    atlas=vec2((form.z+side)/8.,(uv.y-(leaves?6.:branch?4.:cap?1.:0.))*.5);
    if(branch)atlas=vec2(1.+uv.x,uv.y-4.);
    if(leaves)atlas=vec2((form.z==6.?3.:2.)+uv.x,uv.y-6.);
    pos=root+vec3(radial.x*abs(form.y),height*form.x,radial.y*abs(form.y));
    cover=1.;
    if(isMiner>.5) {
      // Fade the nearest crowns out of the sightline on a low orbit.
      // The terrain and distant tree line stay in their original positions.
      float along=dot(root.xz,edgeCut.xy);
      float sideDist=abs(dot(root.xz,vec2(-edgeCut.y,edgeCut.x)));
      float fraction=clamp(along/edgeCut.w,0.,1.);
      float sight=mix(-3.,eye.y,fraction);
      float extent=mix(21.,5.,fraction)+.47*form.x;
      float across=1.-smoothstep(extent,extent+15.,sideDist);
      float obstruct=smoothstep(-9.,1.,root.y+form.x-sight)*across*
        smoothstep(6.,24.,along)*(1.-smoothstep(edgeCut.w,edgeCut.w+15.,along));
      cover=smoothstep(0.,form.x+3.,inside(root))*(1.-obstruct);
    }
    through=veil(pos);
    local=vec2(cap?length(position.xz):uv.x-.5,height);
    tint=vec4(dot(radial,sun.xz),sun.y,dot(normalize(eye-root),sun),form.w*((.47+.58*skylight(root))*(form.z<5.?.79:1.)));
    vec4 mvPosition=modelViewMatrix*vec4(pos,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <clipping_planes_vertex>
  }
`;
const forestFragment=common+groundShadows+/*glsl*/`
  #include <clipping_planes_pars_fragment>
  varying vec2 atlas;
  varying vec3 pos;
  varying vec4 tint;
  varying vec2 local;
  uniform sampler2D pine;
  #ifdef SPRUCE
    uniform sampler2D sprayMap;
  #endif
  uniform bool multisampled;
  uniform bool reflectionPass;
  varying float cover;
  varying vec4 through;
  void main(){
    vec4 diffuseColor=vec4(1.);
    #include <clipping_planes_fragment>
    vec4 c=texture2D(pine,atlas);
    if(atlas.y<0.){
      vec2 uv=vec2(pos.x+.71*pos.z,pos.y*.137);
      vec2 bark=texture2D(detail,uv*1.14).rg;
      float groove=smoothstep(.02,.19,abs(bark.r-.52));
      c=vec4(mix(vec3(.13,.079,.035),vec3(.46,.356,.199),bark.g)*(.59+.6*groove),1.);
    }
    #ifdef SPRUCE
      else if(atlas.x>1.) {
        c=texture2D(sprayMap,vec2((atlas.x-1.)/3.,atlas.y),-.65);
        c*=min(1.23,1./max(.001,c.a));
      }
    #endif
    // A narrow branch-level reveal keeps the crown from disappearing in
    // a single step even on displays without multisample antialiasing.
    float visibility=smoothstep(.0,.42,cover*1.56-.88*local.y-.26*abs(local.x));
    float coverage=smoothstep(.058,.604,c.a)*visibility*diffuseColor.a;
    if(coverage<.012) discard;
    if(!multisampled || reflectionPass){
      if(coverage<.28) discard;
      coverage=1.;
    }
    vec3 leaf=c.rgb/max(c.a,.055);
    float light=clamp(.29+tint.x*1.43+tint.y*(local.y-.39)+.28*tint.z,0.,1.);
    float top=smoothstep(.08,.82,local.y);
    float rim=smoothstep(.15,.48,abs(local.x))+.32*(1.-c.a)+.345*top;
    float transmission=pow(max(0.,-tint.z),2.)*rim*(atlas.y<0.?0.:1.);
    float openness=.24+.76*top;
    if(atlas.y<0.)openness=.57+.35*top;
    // Sunward branch tips catch light over a cool, shaded crown interior.
    float tip=smoothstep(.28,.85,c.g/max(.07,c.a)+.18*top);
    light*=.71+.44*tip+.23*top;
    light*=openness;
    // Project each branch along the sunlight onto the rig mask at ground level.
    float direct=1.;
    if(isMiner>.5){
      vec2 shadowUV=pos.xz/3000.+.5+sun.xz*.0023;
      direct*=.37+.63*mix(treeField(shadowUV).r,1.,top);
    }
    if(isMiner>.5 && dot(pos.xz,pos.xz)<10000. && pos.y<50.){
      vec2 projected=pos.xz-sun.xz*max(0.,pos.y)/max(.147,sun.y);
      direct*=clamp(2.*rigLight(projected)-1.,0.,1.);
    }
    vec3 tone=vec3(.66,.72,.74)*(.4*vec3(1.)+.6*lowSky()+.35*hours.x)+(2.7*light*light+.35*light+vec3(.75,.76,.4)*transmission)*sunTint()*phaseLight.z*direct;
    tone+=(1.-phaseLight.x)*vec3(.68,.76,.98)*(1.-light);
    vec3 canopy=leaf*tone*tint.w*(.48+.76*top)*vec3(1.12,1.,.77);
    if(atlas.x>2.)canopy*=vec3(.52,.62,.66);
        float nearWood=1.-smoothstep(74.,660.,distance(pos,eye));
    canopy*=1.-.1*nearWood*phaseLight.x;
    canopy/=1.+max(vec3(0.),canopy-.68)*.74;
    vec3 seen=veiled(canopy,through);
    if(isMiner>.5)seen+=leaf*beamLight(pos)*(.5+.9*tip*top);
    gl_FragColor=vec4(seen,coverage);
  }
`;

// Four points on each upright. Round the cap over their intersection.
// The distant stands omit the crown where it would be less than a pixel.
function treeShape(crown) {
  const xyz=[-.5,0,0,.5,0,0,.5,1,0,-.5,1,0, 0,0,-.5,0,0,.5,0,1,.5,0,1,-.5];
  const uv=[0,0,1,0,1,1,0,1, 1,0,0,0,0,1,1,1];
  const index=[0,1,2,0,2,3,4,5,6,4,6,7];
  if(crown){
    // Join the outer eight points of a 3 x 3 grid and a single shared tip.
    xyz.push(0,1,0);
    uv.push(.5,2.5);
    const rim=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];
    rim.forEach(([x,z],i)=>{
      xyz.push(x*.5,i%2?.448:0,z*.5);
      uv.push(.5+x*.5,2.5-z*.5);
      index.push(8,9+i,9+(i+1)%8);
    });
  }
  // Subpixel strokes disappear from the canopy atlas mip levels. Keep
  // crossed tapered stems physically planted, including across the lake.
  for(let i=0;i<2;i++){
    const x=i?.039:0,z=i?0:.039,k=xyz.length/3;
    xyz.push(-x,0,-z,x,0,z,x*.41,.59,z*.41,-x*.41,.59,-z*.41);
    uv.push(0,-1,1,-1,1,-1,0,-1);
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return g;
}

// Three tiles for the trees nearest the ships: a flat conifer bough seen from
// above, a clump of green leaves and a clump of autumn leaves.
function needles(light){
  const k=light?1:2,canvas=document.createElement('canvas');
  canvas.width=768*k;canvas.height=256*k;
  const c=canvas.getContext('2d'),rand=stream(395);
  c.scale(k,k);c.lineCap='round';
  const line=(x,y,u,v,w,color)=>{
    c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  };
  const greens=['#101c15','#1a2c1f','#28402b','#385035','#4d6541','#687c4d'];
  const tone=n=>greens[Math.max(0,Math.min(5,Math.floor(n)))];
  // The side shoots leave the stem in pairs and carry their own needles.
  const needle=(x,y,u,v,size,level)=>{
    const d=Math.hypot(u-x,v-y),a=Math.atan2(v-y,u-x),n=Math.max(4,d/2.1);
    line(x,y,u,v,2.2,greens[0]);
    for(let i=0;i<n;i++){
      const t=i/n,px=x+(u-x)*t,py=y+(v-y)*t,l=size*(1-.45*t)*(.7+.5*rand());
      for(const s of [-1,1]){
        const b=a+s*(.7+.3*rand());
        line(px,py,px+l*Math.cos(b),py+l*Math.sin(b),1.7,tone(level+1.3*t+1.4*rand()));
      }
    }
  };
  for(let i=0;i<34;i++){
    const f=i/34,side=i%2?1:-1,y=4+226*f;
    const l=112*(f<.28?.6+1.4*f:Math.pow((1-f)/.72,.75))*(.72+.32*rand());
    const a=1.571-side*(.86+.24*rand());
    needle(128,y,128+l*Math.cos(a),y+l*Math.sin(a),11,.4+1.1*f);
  }
  needle(128,0,128,246,10,1.4);
  const crowns=[['#131a0d','#1e2914','#2e3b1d','#3f4d27','#525e32','#6c7440'],['#2b2210','#4b3a17','#705820','#92752c','#ac8f40','#c5ab60']];
  crowns.forEach((palette,tile)=>{
    c.save();c.translate(256*(tile+1),0);
    for(let i=0;i<9;i++)line(128,236,40+176*rand(),50+120*rand(),1.6,'#3a3024');
    for(let i=0;i<620;i++){
      const f=i/620,a=rand()*6.283,r=Math.sqrt(rand())*(.62+.38*Math.sin(3*a+tile)**2);
      const x=128+112*r*Math.cos(a),y=126+106*r*Math.sin(a);
      const level=.4+2.9*(1-y/250)+1.5*f+1.2*rand();
      c.fillStyle=palette[Math.max(0,Math.min(5,Math.floor(level)))];
      c.beginPath();c.ellipse(x,y,3.4+3.6*rand(),2+2*rand(),rand()*3.14,0,6.283);c.fill();
    }
    c.restore();
  });
  const map=new THREE.CanvasTexture(canvas);
  map.premultiplyAlpha=true;
  map.anisotropy=light?1:4;
  return map;
}

function treeBuilder(){
  const xyz=[],uv=[],index=[];
  const v=(x,y,z,u,t)=>{xyz.push(x,y,z);uv.push(u,t);return xyz.length/3-1};
  return {xyz,uv,index,v,done(){
    const g=new THREE.BufferGeometry();
    g.setIndex(index);
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    return g;
  }};
}

// Boughs in uneven whorls. Each is a ridge with two hanging sides, long at
// the skirt and short at the leader, so the outline tapers like a real fir.
function spruce(light,seed) {
  const rand=stream(seed),{v,index,done}=treeBuilder();
  const sides=light?4:6;
  for(let i=0;i<sides;i++){
    const a=i*6.283/sides,b=(i+1)*6.283/sides,p=(a,r,y,u)=>v(r*Math.cos(a),y,r*Math.sin(a),u,-1);
    const k=p(a,.02,0,0);
    p(b,.02,0,1);p(b,.003,.97,1);p(a,.003,.97,0);
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  // The painted tree on crossed cards fills the inside of the crown.
  for(let j=0;j<2;j++){
    const c=.36*Math.cos(j*1.571+.4),s=.36*Math.sin(j*1.571+.4);
    const k=v(-c,0,-s,.14,0);
    v(c,0,s,.86,0);v(c,.97,s,.86,1);v(-c,.97,-s,.14,1);
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  const count=light?30:62;
  for(let i=0;i<count;i++){
    const f=(i+.6*rand())/count,a=i*2.39996+rand()*.5;
    const y=.1+.875*f**.93,r=(.47*(1-f)**.84+.018)*(rand()<.12?.6:.8+.3*rand());
    const drop=r*(.1+.17*rand())*(1-.4*f),w=r*(light?.37:.31)*(1+.3*rand())+.006,sag=w*.24;
    const c=Math.cos(a),s=Math.sin(a);
    const at=(t,side,down,u)=>v(c*r*t-s*side,y-drop*(1.6*t-.6*t*t)-down,s*r*t+c*side,u,5-t);
    const k=at(.02,0,0,.5);
    at(.5,-w,sag,0);at(.5,0,0,.5);at(.5,w,sag,1);
    at(1,-w*.75,sag*.9,.12);at(1,0,.1*sag,.5);at(1,w*.75,sag*.9,.88);
    index.push(k,k+1,k+2,k,k+2,k+3,k+1,k+4,k+2,k+4,k+5,k+2,k+2,k+5,k+3,k+5,k+6,k+3);
  }
  return done();
}

// Broadleaf crowns and thickets: leaf clumps facing outward over a lumpy dome.
function aspen(light,seed,brush=false){
  const rand=stream(seed),{v,index,done}=treeBuilder();
  const limb=(a,b,w)=>{
    for(let i=0;i<2;i++){
      const x=i?w:0,z=i?0:w,k=v(a[0]-x,a[1],a[2]-z,0,-1);
      v(a[0]+x,a[1],a[2]+z,1,-1);
      v(b[0]+x*.4,b[1],b[2]+z*.4,1,-1);
      v(b[0]-x*.4,b[1],b[2]-z*.4,0,-1);
      index.push(k,k+1,k+2,k,k+2,k+3);
    }
  };
  if(!brush)limb([0,0,0],[0,.66,0],.024);
  const count=brush?(light?7:12):light?20:46,middle=brush?.3:.6,tall=brush?.42:.36;
  for(let i=0;i<count;i++){
    const f=(i+.5)/count,up=brush?1-1.05*f:1-1.72*f,q=Math.sqrt(Math.max(0,1-up*up));
    const a=i*2.39996+rand()*.6,c=Math.cos(a),s=Math.sin(a),lump=.62+.5*rand();
    const core=i%5===2?.45:1,x=c*q*.36*lump*core,z=s*q*.36*lump*core,y=middle+up*tall*lump;
    if(!brush&&i%4===0)limb([0,y*.66,0],[x*.8,y-.04,z*.8],.008);
    // Tilt every clump halfway between upright and the surface of the crown.
    const size=(brush?.27:light?.215:.145)*(.8+.45*rand());
    const spin=a+1.571+(rand()-.5),rx=Math.cos(spin),rz=Math.sin(spin),lean=.75*up;
    const ux=-c*lean,uy=Math.sqrt(Math.max(.25,1-lean*lean)),uz=-s*lean;
    const corner=(m,n)=>v(x+size*(rx*m+ux*n),y+size*.95*uy*n,z+size*(rz*m+uz*n),.5+.49*m,6.5+.49*n);
    const k=corner(-1,-1);
    corner(1,-1);corner(1,1);corner(-1,1);
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  return done();
}


// Alpha controls sample coverage only. Keep the opaque canvas alpha
// intact when the browser composites antialiased needles and grass.
const leafBlend={blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.ZeroFactor,
  blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor};

// Cutout clusters share one small atlas, with colour and opacity generated
// together so the mip levels retain fine blades against dark soil.
function groundCoverMap(light){
  const n=light?128:256, canvas=document.createElement('canvas');
  canvas.width=n*4;canvas.height=n;
  const c=canvas.getContext('2d'),rnd=stream(837);
  c.scale(n/256,n/256);
  for(let tile=0;tile<4;tile++){
    c.save();c.translate(256*tile,0);
    const stroke=(x,y,u,v,w,color)=>{
      c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    };
    for(let i=0;i<(tile===1?63:235);i++){
      const x=45+166*rnd(),y=253-27*rnd(),h=(38+134*rnd())*(1-.45*Math.abs(x-128)/100);
      const bend=(x-128)*.31+48*rnd()-24,w=1+3*rnd();
      const shade=c.createLinearGradient(x,y,x+bend,y-h);
      shade.addColorStop(0,'#141d0c');shade.addColorStop(.43,'#41531e');
      shade.addColorStop(1,['#8f8f4c','#6f7a35','#5f7336','#b39c63'][i%4]);
      c.fillStyle=shade;c.beginPath();c.moveTo(x-w,y);c.quadraticCurveTo(x+bend*.22,y-h*.8,x+bend,y-h);
      c.quadraticCurveTo(x+bend*.3,y-h*.7,x+w,y);c.fill();
    }
    if(tile===1)for(let k=0;k<11;k++){
      const a=(k-5)*.226,dx=111*Math.sin(a),dy=56+120*Math.cos(a),x=123+rnd()*11;
      for(let j=0;j<24;j++){
        const t=j/24,u=x+dx*t,v=249-dy*t-42*Math.sin(3*t);
        stroke(u,v,u+dx/24,v-(dy+126*Math.cos(3*t))/24,2,'#63752f');
        for(const side of [-1,1]){
          const len=(4+19*Math.sin(3.1*t))*(1.14-.58*t);
          stroke(u,v,u+side*len*Math.cos(a)+6*Math.sin(a),v+side*len*Math.sin(a)-8,4.1-j*.1,j%3?'#729539':'#496a21');
        }
      }
    }
    if(tile>=2)for(let j=0;j<11;j++){
      const x=32+190*rnd(),y=28+105*rnd(),size=4+5*rnd();
      stroke(128+(x-128)*.66,250,x,y,1.7,'#6a8239');
      for(let k=0;k<8;k++){
        const a=k*.7854;
        stroke(x,y,x+size*Math.sin(a),y+size*.65*Math.cos(a),size*.49,tile===2?'#f9eacd':'#ca6abd');
      }
      c.fillStyle='#e8a421';c.beginPath();c.arc(x,y,size*.37,0,6.283);c.fill();
    }
    c.restore();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.premultiplyAlpha=true;
  return texture;
}

// A world-locked grid recycles only strips outside the fade distance.
// Each root samples the same triangle as the terrain underneath it.
function groundCover(sample,miner,uniforms,light){
  // The drive camera looks over the eye-level grid. Keep a sparse,
  // stationary verge along the pad in the same plant batch.
  const rim=miner?(light?1220:4800):0,seed=stream(45719);
  const roots=new THREE.InstancedBufferAttribute(new Float32Array(4*rim),4);
  for(let i=0;i<rim;i++){
    const a=seed()*6.283,r=21+seed()**1.32*13;
    const x=i%3?r*Math.cos(a):24+seed()*38;
    const z=i%3?r*Math.sin(a):trail(x)+(seed()-.5)*12;
    const gap=x>17?Math.abs(z-trail(x)):9;
    const patch=noise(x*.21+61,z*.19),shade=noise(x*.37,z*.38+23);
    const strip=gap<1.57?.55*(1-smooth(gap/.68)):1;
    const h=Math.min(.94,(.27+.59*seed())*(.41+patch)*smooth((patch-.14)/.38))*strip;
    const tile=gap>1.57&&patch>.48&&shade>.49&&seed()<.49?(shade>.64?3:2):seed()<.12?1:0;
    roots.setXYZW(i,x,sample(x,z)-.048,z,4+tile+h);
  }
  const geo=new THREE.InstancedBufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0,0,0,-1,0,0,1,0,1,-1,0,1,1],3));
  geo.setIndex([0,1,2,1,3,2,4,5,6,5,7,6]);
  geo.setAttribute('plant',roots);geo.instanceCount=rim;
  const mesh=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{...uniforms,herbs:{value:groundCoverMap(light)}},
    side:THREE.DoubleSide,...leafBlend,alphaToCoverage:uniforms.multisampled.value,
    vertexShader:common+cutCoverage+groundShadows+/*glsl*/`
      #include <clipping_planes_pars_vertex>
      attribute vec4 plant;
      varying vec2 tc;
      varying vec3 tint;
      void main(){
        vec3 root=plant.xyz;
        float range=length(eye-root);
        float size=fract(plant.w)*(1.-smoothstep(70.,110.,range));
        if(isMiner>.5)size*=rootCoverage(root);
        if(size<.01){gl_Position=vec4(2.,2.,2.,1.);return;}
        float a=plant.w*189.7;
        vec2 side=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xz;
        vec3 p=root+vec3(side.x*1.13,position.y,side.y*1.13)*size;
        p.xz+=vec2(.11,-.045)*position.y*size;
        tc=vec2((mod(floor(plant.w),4.)+.5+.475*(position.x+position.z))*.25,position.y);
        vec2 st=root.xz/3000.+.5;
        float occlusion=.38+.62*treeField(st).r;
        float sunbeam=treeLight(st,vec2(0.),occlusion,sun.y)*skylight(root)*phaseLight.z;
        float back=pow(max(0.,dot(normalize(root-eye),sun)),5.);
        tint=(vec3(.32,.43,.43)*occlusion+sunTint()*sunbeam*(1.+.3*back))*(.49+.61*position.y);
        tint*=mix(vec3(.17,.26,.39),vec3(1.),phaseLight.x)*rigLight(root.xz);
        tint=daylightColour(tint);
        if(isMiner>.5)tint+=beamLight(root)*(.2+.3*position.y);
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:/*glsl*/`
      #include <clipping_planes_pars_fragment>
      varying vec2 tc;
      varying vec3 tint;
      uniform sampler2D herbs;
      void main(){
        #include <clipping_planes_fragment>
        vec4 c=texture2D(herbs,tc,-.42);
        if(c.a<.25)discard;
        gl_FragColor=vec4(c.rgb/max(.26,c.a)*tint,smoothstep(.22,.63,c.a));
      }`
  }));
  mesh.frustumCulled=false;
  return {mesh,update(eye){mesh.visible=rim>0&&Math.abs(eye.y)<60&&Math.hypot(eye.x,eye.z)<150;}};
}


const bankTrail=x=>12+.33*(x-320)+6*Math.sin((x-320)*.109);
const trail=x=>.29*x+8*Math.sin(x*.047)-4*Math.sin(x*.091);
function woodland(sample,miner,uniforms,light) {
  const rand=stream(6881),stands=new Map();
  const size=light?1024:2048,shadows=new Uint8Array(2*size*size);
  for(let i=0;i<shadows.length;i+=2)shadows[i]=255;
  // Record only the editable centre of the shadow field. A camera orbit
  // updates this small crop when a foreground tree actually changes opacity.
  const span=light?256:512,near=span*8/3000,casters=[];
  function castShade(x,z,h,rootY) {
    const local=miner && Math.max(Math.abs(x),Math.abs(z))<210;
    const caster=local?{x,z,h,rootY,alpha:1,marks:[]}:null;
    if(local)casters.push(caster);
    const unit=size/3000,tx=x*unit+size/2,tz=z*unit+size/2;
    const r=.27*h*unit+.7;
    if(tx<=r||tx>=size-r||tz<=r||tz>=size-r)return;
    for(let j=Math.ceil(tz-r);j<tz+r;j++)for(let i=Math.ceil(tx-r);i<tx+r;i++){
      const q=((j-tz)**2+(i-tx)**2)/(r*r);
      if(q>=1)continue;
      const k=2*(j*size+i);
      shadows[k]=Math.min(shadows[k],Math.round(115*q+140));
      // Taper from trunk to canopy edge. Green stores height in eighths of a metre.
      const crown=1-q**.85;
      shadows[k+1]=Math.max(shadows[k+1],Math.round(8*h*crown));
    }
    if(!local)return;
    // The editable centre has its own finer grid, so crowns cast shapes.
    const nx=x*near+span/2,nz=z*near+span/2,nr=.27*h*near+.5;
    for(let j=Math.max(0,Math.ceil(nz-nr));j<Math.min(span,nz+nr);j++)for(let i=Math.max(0,Math.ceil(nx-nr));i<Math.min(span,nx+nr);i++){
      const q=((j-nz)**2+(i-nx)**2)/(nr*nr);
      if(q<1)caster.marks.push(2*(j*span+i),115*(1-q),8*h*(1-q**.85));
    }
  }
  // Denser stands on shallow slopes, with clearings, shoreline birches
  // and pockets of golden larch. Keep the service area around the rig clear.
  const step=miner?7.3:6.1;
  const understory=stream(8498);
  let far=0;
  const widths=[.40,.43,.54,.34,.49,.41,.65,.81];
  for(let cx=-1360;cx<1360;cx+=step)for(let cz=-1360;cz<1360;cz+=step) {
    const x=cx+step*rand(),z=cz+step*rand();
    const r=Math.hypot(x,z);
    if((miner && r<40)||r>1360+120*rand())continue;
    const y=sample(x,z);
    const ceiling=109+122*noise(x/337+35,z/305+23);
    if(y<(miner?.25:2.6) || y>ceiling)continue;
    const groveEdge=noise(x/295+11,z/344+61);
    // Small irregular groups interrupt the edges of the longer wooded ridges.
    const copse=noise(x/32+z/91+13,z/26-x/84+32);
    const wood=noise(x/149+52.2,z/142+6.44)*.52+noise(x/54+23,z/48)*.23+groveEdge*.09+copse*.16;
    const density=(.02+.96*smooth((wood-.4)/.13))*(.34+.66*smooth((groveEdge-.2)/.29));
    const high=smooth((y-ceiling+67)/67);
    if(rand()>density*(1-.72*smooth((r-790)/585))*(1-high)) continue;
    if(Math.abs(sample(x+6,z)-y)+Math.abs(sample(x,z+6)-y)>4.7)continue;
    // Cohorts of similar age follow patches of moisture and elevation.
    const grove=noise(x/64+27.8,z/73+.63)*.72+noise(x/31+29,z/32+8)*.28;
    const age=smooth((noise(x/81+37,z/102+27)*.71+copse*.29-.09)/.82);
    const deciduous=y<78 && grove>.8+.13*rand()-(y<12?.041:0);
    // Let one species dominate each patch, with individual trees mixed in.
    const patchType=noise(x/53+86,z/46+18);
    const conifer=patchType<.31?2:patchType<.45?1:patchType<.6?0:patchType<.73?3:4;
    const species=deciduous?(grove>.832?6:7):grove<.273 && rand()<.17?5:
      rand()<.68?conifer:Math.floor(5*rand());
    const h=(3.4+14*age+15*rand()**1.7)*(deciduous?.67:1)*(1-.48*high)*(.68+.32*smooth(density*1.8));
    const crown=h*widths[species]*(.79+.42*rand());
    if((miner && x>0 && x<210 && Math.abs(z-trail(x))<4)||(!miner&&x>145&&x<450&&Math.abs(z-bankTrail(x))<3.4))continue;
    const tile=Math.floor(x/350)+8*Math.floor(z/350);
    if(!stands.has(tile)) stands.set(tile,{roots:[],forms:[]});
    const stand=stands.get(tile);
    const patch=.69+.46*noise(x/123+64,z/161+53);
    const side=noise(x*1.46,z*1.21)<.5?-1:1;
    stand.roots.push(x,y-.046*h,z);
    stand.forms.push(h,crown*side,species,(.73+.367*rand())*patch);
    // Light leaves out one in three of the farthest trees. The hillside there is already drawn wooded.
    if(light&&!miner&&r>900&&far++%3===0){stand.roots.length-=3;stand.forms.length-=4;continue;}
    castShade(x,z,h,y-.046*h);
    // Small bushes and saplings soften the forest edge. Reuse the existing
    // instance batch and keep the slower tier clear of distant undergrowth.
    if(r<570 && understory()<.51+.33*(1-density)) {
      const shrub=understory()<.3?7:species;
      const count=1+Math.floor(understory()*4);
      for(let j=0;j<count;j++){
        const u=x+(understory()-.5)*11,v=z+(understory()-.5)*11;
        const g=sample(u,v),t=.93+understory()*2.6;
        if(g<(miner?.2:.85)||miner&&u*u+v*v<31*31||light&&r>340)continue;
        const tint=.55+.37*understory();
        if(miner&&u>0&&u<200&&Math.abs(v-trail(u))<2.1+.42*t)continue;
        stand.roots.push(u,g-t*.17,v);
        stand.forms.push(t,t*(shrub>=6?1.33:.7),shrub,tint);
      }
    }
  }
  // A mixed woodland fringe flanks the service path, leaving the pad open.
  if(miner){
    const edge=stream(213);
    for(let j=0;j<76;j++){
      const x=47+edge()*121,z=trail(x)+(j%2?1:-1)*(4.1+edge()**1.45*16),g=sample(x,z);
      const stand=stands.get(Math.floor(x/350)+8*Math.floor(z/350));
      const h=6+edge()*13;
      if(!stand||g<.4)continue;
      stand.roots.push(x,g-.04*h,z);
      stand.forms.push(h,(j%2?-1:1)*(.38+.18*edge())*h,[2,4,0,1,7,3,4,1,6,0,3][j%11],.61+edge()*.26);
      castShade(x,z,h,g-.04*h);
    }
  }
  // Small uneven belts of broadleaf trees, saplings and ground cover.
  // Keep the access trail clear. Use the same fixed stands and shadow map.
  const margin=stream(45993);
  for(let i=0;i<(miner?47:178);i++){
    const angle=margin()*6.283,range=miner?54+margin()*122:275+margin()*198;
    const x=Math.cos(angle)*range,z=Math.sin(angle)*range*(miner?1:.78);
    const type=margin()<.12?6:7,leafy=margin()<.4;
    for(let j=0;j<14;j++){
      const u=x+(margin()-.5)*36,v=z+(margin()-.5)*28,g=sample(u,v);
      const t=(j<4?6+margin()*10:1+margin()*3.1),width=t*(.74+.51*margin()),tone=.58+.31*margin();
      if((!miner&&u>145&&u<450&&Math.abs(v-bankTrail(u))<3.4)||(light&&j>6)||g<(miner?-.3:1.7)||g>56||miner&&(u*u+v*v<43*43||u>0&&Math.abs(v-trail(u))<5))continue;
      const stand=stands.get(Math.floor(u/350)+8*Math.floor(v/350));
      if(!stand)continue;
      stand.roots.push(u,g-.064*t,v);
      stand.forms.push(t,(j%2?width:-width)*(j<3?.5:1),j<3?j+1:j===3?(leafy?type:3):j%3===0?7:j%5,tone);
      castShade(u,v,t,g-.064*t);
    }
  }
  // Succession around the clearings: tall trees in the centre, tangled
  // low foliage and coppice at the edge. All use the existing tile batches.
  const wild=stream(542107);
  for(let i=0;i<(miner?190:560);i++){
    const az=wild()*6.283, radius=miner?32+wild()**1.6*298:184+wild()*706;
    const cx=radius*Math.cos(az),cz=radius*Math.sin(az)*(miner?1:.81);
    const width=8+wild()*24,dir=wild()*6.283;
    const deciduous=wild()<.13;
    for(let j=0;j<20;j++){
      const scale=Math.sqrt((j+.1)/20),a=j*2.4+wild()*.71;
      const dx=scale*width*Math.cos(a),dz=scale*width*.58*Math.sin(a);
      const x=cx+dx*Math.cos(dir)-dz*Math.sin(dir),z=cz+dz*Math.cos(dir)+dx*Math.sin(dir);
      const y=sample(x,z),tall=j<4,randH=wild(),colour=wild(),rank=wild();
      if(light&&j%2===1||y<(miner?-.1:.62)||y>99)continue;
      if(miner?(x*x+z*z<(tall?47*47:29*29)||x>0&&x<202&&Math.abs(z-trail(x))<(tall?6:3)):
        (x>145&&x<450&&Math.abs(z-bankTrail(x))<(tall?6:3)))continue;
      const stand=stands.get(Math.floor(x/350)+8*Math.floor(z/350));
      if(!stand)continue;
      const h=tall?7+randH*14:.61+randH**1.35*3.32;
      const species=tall?(deciduous?rank<.19?6:7:rank<.5?2:4):rank<.34?1:rank<.62?3:rank<.65?6:7;
      const w=h*(tall?(deciduous?.85:.44):species===7?1.08+.92*colour:.84);
      const base=y-(tall?.06:species===7?.21+.14*rank:.12)*h;
      stand.roots.push(x,base,z);
      stand.forms.push(h,j%2?w:-w,species,(tall?.59:.49)+colour*.36);
      if(tall||h>2.2)castShade(x,z,h,base);
    }
  }
  // Riparian scrub grows in patches just above the wet sand. These share
  // the neighbouring tree tile, the foliage atlas and its shadow mask.
  if(!miner) {
    const bank=stream(8042);
    for(let i=0;i<15500;i++) {
      const x=bank()*1580-1260,z=(bank()-.5)*2180,y=sample(x,z);
      if(y<.42 || y>4.5 || noise(x/36+47,z/41)<.4)continue;
      const tile=Math.floor(x/350)+8*Math.floor(z/350);
      const stand=stands.get(tile);
      if(!stand)continue;
      for(let j=0;j<7;j++) {
        const u=x+(bank()-.5)*13,v=z+(bank()-.5)*14,h=sample(u,v),t=.67+bank()**2*2.62;
        const spread=1.25+.68*bank(),tint=.58+.24*bank();
        if(h<=.2*t || h>5.6 || (light && j>2)) continue;
        stand.roots.push(u,h-.14*t,v);
        stand.forms.push(t,(j%2?1:-1)*t*spread,7,tint);
        castShade(u,v,t);
      }
    }
  }
  if(!miner)for(const [x,z,wild] of shoreline(sample,light?900:1300,9107)){
    if(noise(x/47+9,z/39+3)<.4)continue;
    const stand=stands.get(Math.floor(x/350)+8*Math.floor(z/350)),y=sample(x,z);
    if(!stand||y<.25)continue;
    const h=5+wild()**1.5*15;
    stand.roots.push(x,y-.04*h,z);
    stand.forms.push(h,(wild()<.5?-1:1)*h*(.34+.16*wild()),[0,2,3,4,1][Math.floor(wild()*5)],.62+.3*wild());
    castShade(x,z,h,y);
  }
  if(!miner)for(const [x,z,wild] of shoreline(sample,light?700:1050,7331,2.5,24)){
    if(noise(x/38+21,z/33+6)<.42||x>40)continue;
    const stand=stands.get(Math.floor(x/350)+8*Math.floor(z/350)),y=sample(x,z);
    if(!stand)continue;
    const h=4+wild()**1.4*13;
    stand.roots.push(x,y-.05*h,z);
    stand.forms.push(h,(wild()<.5?-1:1)*h*(.34+.16*wild()),[0,2,3,4,1][Math.floor(wild()*5)],.6+.3*wild());
    castShade(x,z,h,y);
  }
  const rocks=boulders(sample,miner,uniforms,light,castShade);
  const shadow=new THREE.DataTexture(shadows,size,size,THREE.RGFormat);
  shadow.magFilter=THREE.LinearFilter;
  shadow.minFilter=THREE.LinearMipmapLinearFilter;
  shadow.generateMipmaps=shadow.needsUpdate=true;
  uniforms.shade={value:shadow};
  const crop=miner?new THREE.DataTexture(new Uint8Array(span*span*2),span,span,THREE.RGFormat):null;
  uniforms.nearShade={value:crop};
  if(crop)crop.magFilter=crop.minFilter=THREE.LinearFilter;
  const crowned=treeShape(true),crossed=treeShape(false);
  const material=new THREE.ShaderMaterial({
    uniforms:{...uniforms,pine:{value:pineAtlas(light)}},
    ...leafBlend,alphaToCoverage:uniforms.multisampled.value,
    vertexShader:forestVertex,fragmentShader:forestFragment,side:THREE.DoubleSide
  });
  const trees=new THREE.Group();
  const branchMat=new THREE.ShaderMaterial({
    defines:{SPRUCE:1},uniforms:{...uniforms,pine:material.uniforms.pine,sprayMap:{value:needles(light)}},
    ...leafBlend,alphaToCoverage:uniforms.multisampled.value,
    vertexShader:forestVertex,fragmentShader:forestFragment,side:THREE.DoubleSide
  });
  const spruces=[spruce(light,874),spruce(light,416),aspen(light,581),aspen(light,725),aspen(light,113,true)];
  // From about 70 m past the flight path a bough covers a few pixels.
  if(!light)spruces.push(spruce(true,874),spruce(true,416));
  for(const stand of stands.values()) {
    // Select geometry once using distance to the whole flight corridor.
    // Nothing changes tier while the camera orbits or the ship flies.
    const groups=[0,1,2,3,4,5,6,7].map(()=>({roots:[],forms:[]}));
    for(let i=0,j=0;i<stand.roots.length;i+=3,j+=4) {
      const x=stand.roots[i],z=stand.roots[i+2];
      const range=miner?Math.hypot(x,z):Math.abs(Math.hypot(x,z*350/270)-350);
      const close=range<(miner?(light?108:192):(light?64:147));
      // Fold near thickets into seven branching leaf clusters. Keep them fixed
      // across the whole route, without camera-driven changes in silhouette.
      const brush=!light&&range<(miner?122:63)&&stand.forms[j]<=4&&stand.forms[j+2]>=6;
      const fir=stand.forms[j+2]<6,plain=!light&&fir&&range>(miner?95:62);
      const g=groups[brush?5:close&&stand.forms[j]>4?(i%2)+(plain?6:fir?1:3):0];
      g.roots.push(x,stand.roots[i+1],z);
      g.forms.push(stand.forms[j],stand.forms[j+1],stand.forms[j+2],stand.forms[j+3]);
    }
    for(const [kind,{roots,forms}] of groups.entries()) {
      if(!roots.length)continue;
      // Fixed per stand, never switched in response to camera movement.
      const reach=miner?310:(light?430:604);
      const card=kind?spruces[kind-1]:roots.some((x,i)=>i%3===0 && x*x+roots[i+2]**2<reach*reach)?crowned:crossed;
      const geo=new THREE.InstancedBufferGeometry();
      geo.setIndex(card.index);
      geo.setAttribute('uv',card.attributes.uv);
      geo.setAttribute('position',card.attributes.position);
      geo.setAttribute('root',new THREE.InstancedBufferAttribute(new Float32Array(roots),3));
      geo.setAttribute('form',new THREE.InstancedBufferAttribute(new Float32Array(forms),4));
      geo.instanceCount=roots.length/3;
      // The shader grows static crowns from the roots, up to 30 m tall.
      geo.boundingBox=new THREE.Box3().setFromBufferAttribute(geo.attributes.root).expandByScalar(36);
      geo.boundingSphere=geo.boundingBox.getBoundingSphere(new THREE.Sphere());
      trees.add(new THREE.Mesh(geo,kind?branchMat:material));
    }
  }
  trees.add(rocks);
  const verge=vergeGrass(sample,uniforms,light,miner);
  verge.userData.low=rocks.userData.low=true;
  trees.add(verge);
  if(miner){
    const stems=casters.filter(c=>c.rootY!==undefined);
    let first=true;
    trees.updateShade=(eye,cut)=>{
      const g=rocks.geometry;
      const near=eye.x>4&&eye.x<127&&Math.abs(eye.z-trail(eye.x))<56&&Math.abs(eye.y)<46;
      g.instanceCount=near?g.attributes.root.count:g.userData.largeCount;
      let dirty=first;
      for(const c of stems){
        // Same sightline and section as forestVertex.
        const d=c.x*cut.x+c.z*cut.y,b=Math.abs(c.z*cut.x-c.x*cut.y);
        const t=clamp(d/cut.w),sight=mix(-3,eye.y,t),extent=mix(21,5,t)+.47*c.h;
        const obstruction=smooth((c.rootY+c.h-sight+9)/10)*(1-smooth((b-extent)/15))*
          smooth((d-6)/18)*(1-smooth((d-cut.w)/15));
        const visible=smooth((cut.z-d)/(c.h+3))*(1-obstruction);
        const alpha=Math.round(smooth((visible-.09)/.64)*64)/64;
        if(c.alpha!==alpha){dirty=true;c.alpha=alpha}
      }
      if(!dirty)return;
      first=false;
      const data=crop.image.data;
      for(let k=0;k<data.length;k+=2){data[k]=255;data[k+1]=0}
      for(const {marks,alpha} of casters)for(let j=0;j<marks.length;j+=3){
        const k=marks[j];
        data[k]=Math.min(data[k],Math.round(255-marks[j+1]*alpha));
        data[k+1]=Math.max(data[k+1],Math.round(marks[j+2]*alpha));
      }
      crop.needsUpdate=true;
    };
  }
  return trees;
}


// Distant tufts share a mipmapped cutout. One quad per clump keeps
// flower heads legible even when individual blades are smaller than a pixel.
function meadowMap(){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d'),rnd=stream(639);
  canvas.width=512;canvas.height=128;
  for(let k=0;k<4;k++){
    c.save();c.translate(k*128,0);
    const stalks=[];
    for(let i=0;i<118;i++){
      const u=rnd()-.5,x=64+u*76,y=112-20*rnd();
      const top=25+43*rnd()+60*u*u,tip=x+u*31+19*(rnd()-.5);
      const g=c.createLinearGradient(x,y,tip,top);
      g.addColorStop(0,'#172810');g.addColorStop(.53,'#415d23');
      g.addColorStop(1,['#7d8142','#5b6f38','#a0965a','#6c7a3f'][i%4]);
      c.fillStyle=g;c.beginPath();c.moveTo(x-3,y);c.quadraticCurveTo(x-2,top+11,tip,top);
      c.quadraticCurveTo(x+3,top+13,x+3,y);c.fill();
      if(k&&i%11===0)stalks.push([tip,top]);
    }
    for(const [x,y] of stalks){
      c.fillStyle=['','#e9e2d3','#b9789f','#d9a94a'][k];
      c.beginPath();c.ellipse(x,y,5+5*rnd(),4+4*rnd(),rnd()-.5,0,6.284);c.fill();
      c.fillStyle='#ed9c26';c.fillRect(x-2,y-2,4,4);
    }
    c.restore();
  }
  const map=new THREE.CanvasTexture(canvas);
  map.premultiplyAlpha=true;
  return map;
}
function vergeGrass(sample,uniforms,light,miner) {
  const rand=stream(5912),roots=[],shape=[];
  if(!miner)for(const [x,z,wild] of shoreline(sample,light?2600:6500,3307)){
    const patch=noise(x/17+3,z/15+8)*.7+noise(x/6,z/6)*.3;
    if(patch<.4+.2*wild())continue;
    for(let j=0;j<(light?2:3);j++){
      const u=x+(wild()-.5)*5,v=z+(wild()-.5)*5,y=sample(u,v);
      if(y<-.45||y>1.8)continue;
      roots.push(u,Math.max(y,-.12),v);
      shape.push((1.35+1.5*wild())*(.6+patch)*(light?1.2:1),wild(),0);
    }
  }
  if(miner)for(let i=0;i<(light?5600:13000);i++){
    const a=rand()*Math.PI*2,r=20+rand()**1.42*113;
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    const density=.64*noise(x*.15,z*.15)+.36*noise(x*.46,z*.46);
    if(density<.248+.31*rand())continue;
    const flowers=noise(x*.098+31,z*.098+18)*.69+density*.31;
    const colour=noise(x*.077,z*.079+72);
    const tile=colour<.486?2:colour<.676?1:3;
    for(let j=0;j<3;j++){
      const u=x+(rand()-.5)*3.4,v=z+(rand()-.5)*3.4;
      if(u*u+v*v<20*20 || (u>0 && Math.abs(v-trail(u))<1.9))continue;
      roots.push(u,sample(u,v),v);
      const bloom=flowers>.6+.16*rand();
      shape.push((.3+.46*rand())*(.6+density)*(light?1.15:1),rand(),bloom?tile:0);
    }
  }
  const g=new THREE.InstancedBufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,-.5,1,0,.5,1,0],3));
  g.setIndex([0,1,2,1,3,2]);
  g.setAttribute('root',new THREE.InstancedBufferAttribute(new Float32Array(roots),3));
  g.setAttribute('shape',new THREE.InstancedBufferAttribute(new Float32Array(shape),3));
  g.instanceCount=roots.length/3;
  g.boundingBox=new THREE.Box3().setFromBufferAttribute(g.attributes.root).expandByScalar(3);
  g.boundingSphere=g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return new THREE.Mesh(g,new THREE.ShaderMaterial({
    uniforms:{...uniforms,meadow:{value:meadowMap()}},...leafBlend,
    alphaToCoverage:uniforms.multisampled.value,
    vertexShader:common+cutCoverage+groundShadows+/*glsl*/`
      #include <clipping_planes_pars_vertex>
      attribute vec3 root,shape;
      varying vec3 tint;
      varying vec2 uvPatch;
      void main(){
        float range=distance(eye,root);
        float scale=shape.x*rootCoverage(root)*smoothstep(14.,34.,range)*(1.-(isMiner>.5?smoothstep(220.,355.,range):smoothstep(480.,760.,range)));
        if(scale<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec2 st=root.xz/3000.+.5;
        float shade=treeLight(st,vec2(0.),.38+.62*treeField(st).r,sun.y)*skylight(root);
        vec3 lit=vec3(.36,.4,.4)*lowSky()+sunTint()*shade*phaseLight.z*mix(.72,1.15,phaseLight.y);
        tint=daylightColour(lit*rigLight(root.xz)*mix(vec3(.34,.5,.68),vec3(1.),phaseLight.x))*(.62+.24*shape.y);
        if(isMiner<.5)tint*=vec3(.62,.68,.6);
        if(isMiner>.5)tint+=(workLight(root.xz)+beamLight(root)*.1)*.68;
        float overhead=clamp((eye.y-root.y)/range,0.,1.);
        vec4 mvPosition=modelViewMatrix*vec4(root,1.);
        float lean=(shape.y-.5)*(.35+overhead*2.4);
        float cs=cos(lean),sn=sin(lean);
        vec2 span=vec2(position.x*(1.23+.3*shape.y),(position.y-.21-.29*overhead)*(.92+.61*overhead));
        mvPosition.xy+=scale*mat2(cs,sn,-sn,cs)*span;
        uvPatch=vec2((shape.z+.5+position.x*(shape.y>.5?.96:-.96))*.25,position.y);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:/*glsl*/`
      #include <clipping_planes_pars_fragment>
      uniform sampler2D meadow;
      uniform bool multisampled;
      varying vec2 uvPatch;
      varying vec3 tint;
      void main(){
        vec4 diffuseColor=vec4(1.);
        #include <clipping_planes_fragment>
        vec4 c=texture2D(meadow,uvPatch,-.6);
        if(c.a<.21)discard;
        vec3 leaf=c.rgb/max(.32,c.a);
        float petal=smoothstep(.03,.23,leaf.r-leaf.g+.18*leaf.b);
        vec2 centre=vec2(fract(4.*uvPatch.x),uvPatch.y)-.5;
        float edge=1.-smoothstep(.19,.49,length(centre));
        float coverage=diffuseColor.a*smoothstep(.17,.65,c.a)*edge;
        if(coverage<.02||(!multisampled&&coverage<.38))discard;
        gl_FragColor=vec4(min(leaf*tint*(.82+.41*uvPatch.y+.19*petal),vec3(.875,.835,.82)),coverage);
      }`
  }));
}
// Random points along the water's edge, inside the part of the lake the
// flight passes. Each comes with the stream that placed it.
function* shoreline(sample,count,seed,low=-.3,high=.95){
  const wild=stream(seed);
  for(let i=0,tries=0;i<count&&tries<count*60;tries++){
    const x=wild()*1250-900,z=wild()*1700-850,y=sample(x,z);
    if(y<low||y>high)continue;
    i++;
    yield [x,z,wild];
  }
}
// One weathered block: a sphere cut by planes, with slightly rounded edges.
function rockShape(detail){
  const g=new THREE.IcosahedronGeometry(1,detail),p=g.attributes.position;
  const rand=stream(771),v=new THREE.Vector3(),planes=[];
  for(let i=0;i<11;i++)planes.push([new THREE.Vector3().setFromSphericalCoords(1,Math.acos(1-2*(i+.5)/11),i*2.4+rand()),.66+.22*rand()]);
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    for(const [axis,d] of planes){const over=v.dot(axis)-d;if(over>0)v.addScaledVector(axis,-over*.93)}
    p.setXYZ(i,v.x,v.y,v.z);
  }
  g.computeVertexNormals();
  return g;
}
function boulders(sample,miner,uniforms,light,castShade) {
  const random=stream(5092),points=[],sizes=[];
  const extent=miner?186:1110;
  for(let i=0;i<(miner?230:3300);i++){
    const x=miner?extent*(2*random()-1):random()*1580-1260,z=extent*(2*random()-1),y=sample(x,z);
    if(miner ? x*x+z*z<1000 : y<-.8 || (y>6.8 && random()>.014))continue;
    const crag=!miner && noise(x/91+16,z/51)>.54;
    const size=(miner?1.42:crag?4.1:1.28)*(.43+random()**2*1.74);
    for(let j=0;j<6;j++){
      const u=x+(random()-.5)*size*4,v=z+(random()-.5)*size*4;
      const level=sample(u,v),r=size*(1-.137*j)*(.77+.42*random());
      const h=r*(.48+.48*random()),aspect=.54+.6*random(),turn=6.28*random();
      if((!miner && level<(crag?-.47*h:-.14)) || light && j>2 || miner && (u*u+v*v<28*28 || u>0 && Math.abs(v-trail(u))<4))continue;
      points.push(u,level-.17*h,v);
      sizes.push(r,h,r*aspect,turn);
      castShade(u,v,.59*h);
    }
  }
  // Small angular debris at the edge of the cleared mining pad.
  if(miner)for(let i=0;i<(light?63:128);i++){
    const a=random()*6.283,d=29+random()**1.45*68;
    const x=d*Math.cos(a),z=d*Math.sin(a),scale=.19+random()**2*.83;
    for(let j=0;j<7;j++){
      const u=x+(random()-.5)*5,v=z+(random()-.5)*5;
      const r=scale*(1-j*.128),h=r*(.36+.53*random());
      points.push(u,sample(u,v)-.12*h,v);
      sizes.push(r,h,r*(.54+.52*random()),random()*6.283);
      if(j<2)castShade(u,v,.67*h);
    }
  }
  // Group granite erratics and gravel in the existing rock batch.
  const scatter=stream(482);
  // Outcrops around the inside bends of the service tracks.
  for(const [x,offset,r] of (miner?[[71,-4.8,1.78],[76,5.6,2.2],[94,-5,1.8]]:[[307,5,2.1],[311,-4.6,1.8],[330,4,1.3]])){
    const z=(miner?trail(x):bankTrail(x))+offset;
    for(let i=0;i<5;i++){
      const u=x+Math.cos(i*2.4)*i*.55,v=z+Math.sin(i*2.4)*i*.48,s=r*(1-i*.19);
      points.push(u,sample(u,v)-.14*s,v);sizes.push(s*1.22,s*.92,s,i*2.12);
      castShade(u,v,.78*s);
    }
  }
  for(let i=0;i<(miner?103:207);i++){
    const x=(miner?40:170)+scatter()*(miner?128:261),side=i%2?1:-1;
    const lane=miner?trail(x):bankTrail(x);
    const z=lane+side*(3.48+scatter()**1.4*10);
    const size=.24+scatter()**2*2.42;
    for(let j=0;j<(light?2:5);j++){
      const u=x+(scatter()-.5)*3,v=z+(scatter()-.5)*2.7;
      const y=sample(u,v),r=size*(1-.19*j),h=r*(.63+.56*scatter());
      if(y<.13)continue;
      points.push(u,y-.19*h,v);sizes.push(r,h,r*.78,6.28*scatter());
      castShade(u,v,.82*h);
    }
  }
  if(!miner)for(const [x,z,wild] of shoreline(sample,light?1500:3000,5521)){
    if(noise(x/23+4,z/19)<.5)continue;
    const size=.8+wild()**2.4*4.6;
    for(let j=0;j<(light?2:4);j++){
      const u=x+(wild()-.5)*size*3.2,v=z+(wild()-.5)*size*3.2,y=sample(u,v),r=size*(1-.2*j)*(.75+.5*wild());
      const h=r*(.5+.4*wild());
      if(y<-.5*h||y>1.9)continue;
      points.push(u,y-.12*h,v);
      sizes.push(r,h,r*(.6+.6*wild()),wild()*6.283);
    }
  }
  const largeCount=points.length/3;
  if(!light)for(let i=0;i<1280;i++){
    const x=(miner?32:209)+scatter()*(miner?67:167);
    const z=(miner?trail(x):bankTrail(x))+(miner?(i%2?-1:1)*(.53+scatter()*.96):(scatter()-.5)*4.7);
    const y=sample(x,z),s=miner?.047+scatter()**2*.126:.022+scatter()**3*.128;
    if(!miner&&y<.5)continue;
    points.push(x,y-.064*s,z);sizes.push(s,.55*s,.76*s,scatter()*6.283);
  }
  const stone=rockShape(miner?(light?1:2):0),geo=new THREE.InstancedBufferGeometry();
  geo.setAttribute('position',stone.attributes.position);
  geo.setAttribute('normal',stone.attributes.normal);
  geo.setAttribute('root',new THREE.InstancedBufferAttribute(new Float32Array(points),3));
  geo.setAttribute('form',new THREE.InstancedBufferAttribute(new Float32Array(sizes),4));
  geo.instanceCount=points.length/3;
  geo.userData.largeCount=largeCount;
  geo.boundingBox=new THREE.Box3().setFromBufferAttribute(geo.attributes.root).expandByScalar(12);
  geo.boundingSphere=geo.boundingBox.getBoundingSphere(new THREE.Sphere());
  return new THREE.Mesh(geo,new THREE.ShaderMaterial({uniforms,
    vertexShader:cutCoverage+/*glsl*/`
      #include <clipping_planes_pars_vertex>
      attribute vec3 root;
      attribute vec4 form;
      uniform vec3 eye;
      uniform float isMiner;
      varying vec3 p,n;
      void main(){
        float c=cos(form.w),s=sin(form.w);
        mat2 turn=mat2(c,-s,s,c);
        n=normalize(mix(normal,position,.2)/form.xyz);
        n.xz=turn*n.xz;
        // Sheared and chipped blocks instead of scaled regular polyhedra.
        vec3 block=position;
        block*=1.08+.13*sin(3.1*block.zxy+form.w*vec3(3.,7.,4.));
        block.x+=.236*block.y;
        block.y+=.16*block.z-.095*abs(block.x);
        block.y=min(block.y,.63+.16*s);
        p=block*form.xyz*rootCoverage(root);
        if(isMiner>.5 && form.x<.18)p*=1.-smoothstep(13.,27.,distance(eye,root));
        p.xz=turn*p.xz;
        p+=root;
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }
    `,
    fragmentShader:common+groundShadows+/*glsl*/`
      #include <clipping_planes_pars_fragment>
      varying vec3 p,n;
      void main(){
        #include <clipping_planes_fragment>
        if(isMiner<.5 && p.y<-.2)discard;
        vec3 grain=texture2D(detail,(p.xz+p.y*vec2(.56,-.7))*.13).rgb;
        vec3 albedo=mix(vec3(.155,.16,.175),vec3(.502,.477,.416),grain.r);
        vec2 fleck=texture2D(detail,(p.xz+p.y*vec2(.82,.54))*.78).rg;
        albedo*=.53+.74*fleck.x+.34*(fleck.y-.42);
        float moss=smoothstep(.54,.79,grain.g+.23*max(0.,n.y)+.32*(fleck.g-.5));
        albedo=mix(albedo,vec3(.192,.236,.091)*(.63+.71*grain.b),moss*.74);
        // Wet up to an uneven line above the lake.
        if(isMiner<.5)albedo*=mix(.42,1.,smoothstep(.15,.95,p.y+.6*(fleck.x-.5)));
        float warm=max(0.,dot(normalize(n),sun));
        vec3 tint=vec3(.47,.547,.676)*lowSky()*(.73+.27*n.y)+1.7*sunTint()*warm*phaseLight.z*skylight(p);
        vec2 st=p.xz/3000.+.5;
        float shadow=rigLight(p.xz)*mix(1.,treeField(st).r,.48*phaseLight.x);
        vec3 seen=haze(albedo*tint*(.67+.58*grain.g+.17*grain.b)*shadow,p);
        if(isMiner>.5)seen+=albedo*beamLight(p)*.8;
        gl_FragColor=vec4(seen,1.);
      }
    `
  }));
}



// A terrain tile owns only indices. Its vertices, normals and illumination
// stay identical across boundaries and between the land and lake passes.
function surface(mesh,material,water=false,miner=false) {
  const bed=mesh.attributes.position,indices=mesh.index.array;
  const width=Math.sqrt(bed.count),tiles=new Map();
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const y0=bed.getY(a),y1=bed.getY(b),y2=bed.getY(c);
    if(water?Math.min(y0,y1,y2)>=0:!miner && Math.max(y0,y1,y2)<0)continue;
    const tile=Math.floor(a%width/44)+8*Math.floor(a/width/44);
    if(!tiles.has(tile))tiles.set(tile,[]);
    tiles.get(tile).push(a,b,c);
  }
  const group=new THREE.Group(),point=new THREE.Vector3();
  for(const faces of tiles.values()) {
    const geo=new THREE.BufferGeometry();
    geo.setIndex(faces);
    geo.setAttribute('position',bed);
    if(!water) {
      geo.setAttribute('normal',mesh.attributes.normal);
      geo.setAttribute('daylight',mesh.attributes.daylight);
    }
    // A shared position buffer spans the entire valley. Bound just this
    // tile, using the projected surface height for the water shader.
    const box=geo.boundingBox=new THREE.Box3();
    for(const k of faces)box.expandByPoint(point.fromBufferAttribute(bed,k));
    if(water)box.min.y=box.max.y=0;
    geo.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
    group.add(new THREE.Mesh(geo,material));
  }
  return group;
}

function lake(mesh,uniforms,renderer,world,light,cull,forest) {
  const mirror=new THREE.PerspectiveCamera();
  const target=light?new THREE.WebGLRenderTarget(400,232,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter}):new THREE.WebGLRenderTarget(896,512);
  uniforms.reflection={value:target.texture};
  const water=surface(mesh,new THREE.ShaderMaterial({
    uniforms,defines:light?{LIGHT_WATER:1}:{},fragmentShader:waterFragment,
    vertexShader:/*glsl*/`
      varying vec3 p;
      varying vec4 clip;
      varying float deep;
      void main() {
        p=vec3(position.x,0.,position.z);
        deep=-position.y;
        clip=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_Position=clip;
      }
    `
  }),true);
  for(const tile of water.children)tile.renderOrder=195;
  world.add(water);
  const forward=new THREE.Vector3(),up=new THREE.Vector3();
  // A reflection only shows what stands beyond the nearest water in view.
  // Leave out the woods between the camera and the lake.
  const bed=mesh.attributes.position,shallow=[],view=new THREE.Matrix4(),far=new THREE.Vector2();
  for(let i=0;i<bed.count;i+=2)if(bed.getY(i)<4)shallow.push(bed.getX(i),bed.getZ(i));
  function reach(camera,eye){
    let near=Infinity;
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(world.matrixWorld);
    const e=view.elements;
    for(let i=0;i<shallow.length;i+=2){
      const x=shallow[i],z=shallow[i+1],d=(x-eye.x)**2+(z-eye.z)**2;
      if(d>=near)continue;
      const w=e[3]*x+e[11]*z+e[15];
      if(w>0&&Math.abs(e[0]*x+e[8]*z+e[12])<1.1*w+20&&Math.abs(e[1]*x+e[9]*z+e[13])<1.1*w+20)near=d;
    }
    return Math.max(0,Math.sqrt(near)-24);
  }
  return (camera,sky,eye)=>{
    if(!cull(camera,water))return;
    // Render just the valley from the mirrored eye. The lake samples this
    // small buffer with wind-driven normals. No second draw of the ship.
    mirror.copy(camera,false);
    // Reflection reverses camera right. Reverse the controls' horizontal
    // lens shift as well so that the lake covers the whole screen.
    mirror.projectionMatrix.elements[8]*=-1;
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    camera.getWorldDirection(forward);
    up.set(0,1,0).applyQuaternion(camera.quaternion);
    mirror.position.y*=-1;
    forward.y*=-1;
    up.y*=-1;
    mirror.up.copy(up);
    mirror.lookAt(forward.add(mirror.position));
    eye.y*=-1;
    sky.position.copy(eye);
    water.visible=false;
    cull(mirror);
    const limit=reach(camera,eye);
    for(const tile of forest.children){
      if(!tile.visible)continue;
      const {min,max}=tile.geometry.boundingBox;
      far.set(Math.max(Math.abs(min.x-eye.x),Math.abs(max.x-eye.x)),Math.max(Math.abs(min.z-eye.z),Math.abs(max.z-eye.z)));
      if(far.length()<limit||tile.userData.low)tile.visible=false;
    }
    const previous=renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    uniforms.reflectionPass.value=true;
    renderer.render(world,mirror);
    uniforms.reflectionPass.value=false;
    renderer.setRenderTarget(previous);
    water.visible=true;
    eye.y*=-1;
  };
}

// A small flock orbiting the valley in world space. Flight and wingbeats
// share the daylight clock and freeze with the viewer's Movement setting.
function flock(world,miner,phaseLight){
  const geo=new THREE.BufferGeometry(),v=[];
  const tri=(a,b,c)=>v.push(...a,...b,...c);
  for(const sign of [-1,1]){
    const nose=[0,.03,.48],tail=[0,0,-.39],shoulder=[sign*.12,0,0];
    const elbow=[sign*.68,.19,.12],wrist=[sign*.57,.16,-.21],tip=[sign*1.28,.08,-.19];
    tri(nose,shoulder,tail);tri(shoulder,elbow,wrist);tri(shoulder,wrist,tail);tri(elbow,tip,wrist);
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  const time={value:0};
  const material=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{time},
    vertexShader:`uniform float time;
      void main(){
        float i=float(gl_InstanceID),k=time*2.7+i*1.74;
        vec3 p=position;
        float beat=sin(time*15.+i*1.47)*smoothstep(-.4,.74,sin(k*.37));
        p.y+=beat*.44*abs(p.x)+.12*p.x*sin(k*.18);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:'void main(){gl_FragColor=vec4(.152,.173,.19,1.);}'});
  const birds=new THREE.InstancedMesh(geo,material,6);
  birds.frustumCulled=false;
  const pose=new THREE.Object3D();
  world.add(birds);
  return seconds=>{
    birds.visible=phaseLight.x>.045;
    if(!birds.visible || seconds===time.value && birds.userData.ready)return;
    birds.userData.ready=true;
    time.value=seconds;
    const scale=THREE.MathUtils.smoothstep(phaseLight.x,.045,.61);
    const a=seconds*(miner?.069:.049)+(miner?2.47:2.82);
    for(let i=0;i<birds.count;i++){
      const r=(miner?132:241)+Math.sin(i*2.35)*12;
      const angle=a-i*.043;
      pose.position.set(r*Math.cos(angle)-(miner?0:122),(miner?59:137)+3*Math.sin(seconds*.32+i*1.6),r*Math.sin(angle));
      pose.rotation.set(0,-angle,.18*Math.sin(i+seconds*.42),'YXZ');
      pose.scale.setScalar(scale*(.99+.142*Math.cos(i)));
      pose.updateMatrix();
      birds.setMatrixAt(i,pose.matrix);
    }
    birds.instanceMatrix.needsUpdate=true;
  };
}

// Weathering for the AutoMiner's fixed armour, in its place on the ground:
// uneven panels, rain streaks below the seams, chipped edges and mud.
const armour=/*glsl*/`
  float grit(vec2 p){
    vec2 i=floor(p),f=p-i;
    f*=f*(3.-2.*f);
    vec4 h=fract(sin(vec4(0.,1.,57.,58.)+dot(i,vec2(1.,57.)))*43758.5453);
    return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
  }
  vec3 weathered(vec3 paint,vec3 at,vec3 face){
    vec3 a=abs(face);
    vec2 wall=a.z>.7?at.xy:vec2(a.x>a.y?at.y:at.x,at.z);
    vec2 cell=(wall-1.25)/2.5,panel=floor(cell),inner=(cell-panel)*2.5;
    float upright=1.-smoothstep(.4,.8,a.z),height=at.z-ground;
    float shade=grit(panel*7.3+3.),broad=grit(wall*.19+9.);
    float grey=dot(paint,vec3(.24,.67,.09));
    paint=mix(paint,vec3(grey)*vec3(1.02,1.,.96),.42)*(.7+.13*shade+.17*broad);
    // Water carries dust down from every seam and collects in the corners.
    float run=grit(vec2(wall.x*4.1,wall.y*.21))*.65+grit(vec2(wall.x*11.,wall.y*.5))*.35;
    float streak=smoothstep(.45,.8,run)*(.35+.65*smoothstep(0.,2.5,inner.y))*upright;
    paint=mix(paint,vec3(.105,.092,.074),.44*streak);
    vec2 rim=min(inner,2.5-inner);
    float edge=min(rim.x,rim.y),chip=grit(wall*3.7)*.6+grit(wall*9.1)*.4;
    paint*=1.-.42*(1.-smoothstep(.015,.075,edge));
    float worn=(1.-smoothstep(.05,.3,edge))*smoothstep(.6,.72,chip);
    paint=mix(paint,vec3(.2,.195,.19),.75*worn);
    float rust=worn*smoothstep(.7,.8,grit(wall*5.3+31.));
    paint=mix(paint,vec3(.21,.088,.036),.7*rust);
    float splash=1.-smoothstep(.4,6.5,height+4.5*(run-.5)+1.5*(chip-.5));
    paint=mix(paint,vec3(.13,.102,.068),.62*splash);
    // Pale dust settles on the ledges.
    return mix(paint,vec3(.24,.215,.175),.4*smoothstep(.75,.95,face.z)*(.4+.6*broad));
  }
`;

// Apply the local sky reflection to painted action meshes only. Work in
// view space before tone mapping, retaining the authored paint and decals.
export function outdoorFinish(model,miner,key,ground=0){
  const seen=new Set(),dir={value:new THREE.Vector3()},tint={value:new THREE.Color()},sky={value:new THREE.Color()};
  const up={value:new THREE.Vector3(0,miner?0:1,miner?1:0)};
  model.traverse(o=>{
    const m=o.material;
    if(!o.isMesh||!m||m.transparent||seen.has(m)||!(m.isMeshStandardMaterial||m.isMeshPhongMaterial))return;
    seen.add(m);
    const previous=m.onBeforeCompile,cache=m.customProgramCacheKey();
    const worn=miner&&/Hull/.test(m.name);
    m.customProgramCacheKey=()=>cache+'-outside3'+worn;
    m.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      Object.assign(shader.uniforms,{localSun:dir,localTint:tint,localSky:sky,localUp:up});
      if(worn){
        shader.uniforms.ground={value:ground};
        shader.fragmentShader='uniform float ground;\n'+armour+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
          vec3 stand=(inverse(viewMatrix)*vec4(-vViewPosition,1.)).xyz;
          vec3 face=normalize(vNormal*mat3(viewMatrix));
          diffuseColor.rgb=weathered(diffuseColor.rgb,stand,face);
        `);
      }
      shader.fragmentShader='uniform vec3 localSun,localTint,localSky,localUp;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 toEye=normalize(vViewPosition);
        vec3 reflectedRay=reflect(-toEye,normal);
        float edge=1.-clamp(dot(normal,toEye),0.,1.);
        float zenith=dot(reflectedRay,mat3(viewMatrix)*localUp);
        vec3 ray=mat3(viewMatrix)*localSun;
        float rim=pow(max(0.,dot(ray,reflectedRay)),12.);
        float skyward=smoothstep(-.34,.48,zenith);
        vec3 skyReflection=localSky*(.09+.91*skyward);
        outgoingLight+=skyReflection*(.18+.82*edge*edge)+localTint*(.02+.98*edge)*rim;
        #include <opaque_fragment>
      `);
    };
  });
  return (day,weight=1)=>{
    // The miner receives a unit direction before its shadow camera is
    // positioned. The carrier light already tracks its world-space target.
    dir.value.copy(key.position);
    if(!miner)dir.value.sub(key.target.position);
    dir.value.normalize();
    tint.value.copy(key.color).multiplyScalar(weight*key.intensity*.17);
    sky.value.setRGB(.44,.62,.88).multiplyScalar(weight*(.028+.091*day));
  };
}

export function createLandscape(parent,{miner=false,cutPlane,renderer,light=false,downwash,rigMask=null}={}) {
  const world=new THREE.Group();
  parent.add(world);
  const heading=new THREE.Vector3(-1,0,miner?.56:-.6).normalize();
  const sun=new THREE.Vector3(),lighting=new THREE.Vector3(),phaseLight=new THREE.Vector4();
  const wind=new THREE.Vector2(),hours=new THREE.Vector2();
  const fly=flock(world,miner,phaseLight);
  const cold=new THREE.Color(0xffe6cc),gold=new THREE.Color(0xffdb9d);
  const amber=new THREE.Color(0xffb869), noon=new THREE.Color(0xfff8ed), moon=new THREE.Color(0x90bdff);
  const blue=new THREE.Color(0xb9d3ee),dawn=new THREE.Color(0x8ebaf2),nightSky=new THREE.Color(0x9ecbff);
  const soil=new THREE.Color(0x67694f),grass=new THREE.Color(0x91936b),water=new THREE.Color(0x539fb1),dark=new THREE.Color(0x496596);
  function setTime(seconds,key,scene,fill,lake=0) {
    // Slow the arc near the horizon, keeping the two golden hours in view.
    const t=dayClock(seconds)*Math.PI*2/88, a=t-.236*Math.sin(2*t);
    const along=Math.cos(a), across=(miner?-.6:.6)*Math.sin(a);
    const altitude=.17+.37*Math.sin(a);
    sun.set(heading.x*along+heading.z*across,altitude*(1-.31*smooth(altitude/.28)),heading.z*along-heading.x*across).normalize();
    const day=smooth((sun.y+.219)/.37), high=smooth((sun.y-.12)/.38);
    const direct=smooth((sun.y+.018)/.17), night=smooth((-sun.y-.023)/.24);
    phaseLight.set(day,high,direct,.5+.5*along);
    hours.set(day*smooth((along-.09)/.75),day*smooth((-along-.04)/.79));
    wind.set(10.6*seconds,3.7*seconds);
    fly(seconds);
    lighting.copy(sun);
    if(sun.y<-.022)lighting.negate();
    if(!key)return day;
    if(miner)key.position.set(lighting.x,-lighting.z,lighting.y);
    key.color.copy(amber).lerp(noon,high).lerp(cold,hours.x).lerp(gold,hours.y).lerp(moon,night);
    key.intensity=direct*(miner?3.7:4.75)*(1.-.14*high-.1*hours.x)+night*(miner?1.15:1.6);
    // Keep the studio map as a weak specular source. Most reflected
    // light now comes from the same sky and ground as the scenery.
    scene.environmentIntensity=.041+day*(miner?.027:.046);
    if(fill){
      fill.color.copy(dawn).lerp(blue,high).lerp(cold,.47*hours.x).lerp(amber,(miner?.19:.5)*hours.y).lerp(nightSky,1.-day);
      if(!miner)fill.color.multiplyScalar(1.+.62*night);
      fill.groundColor.copy(miner?soil:grass).lerp(water,lake).lerp(dark,1.-day);
      fill.intensity=(light?.76:.72)+day*(light?(miner?.82:1.16):.81)+high*.24;
    }
    return day;
  }
  setTime(0);
  // Lower texture memory on Light without a second download.
  let map=skyImage;
  if(light) {
    map=document.createElement('canvas');
    map.width=2048; map.height=512;
    map.getContext('2d').drawImage(skyImage,0,0,map.width,map.height);
  }
  const atmosphere=new THREE.Texture(map);
  // Avoid a longitude seam from UV derivatives at the wrap boundary.
  atmosphere.wrapS=THREE.RepeatWrapping;
  atmosphere.minFilter=THREE.LinearFilter;
  atmosphere.generateMipmaps=false;
  atmosphere.needsUpdate=true;
  const eye=new THREE.Vector3();
  const swell=new THREE.Vector3(),wave=new THREE.Vector2(),wash=downwash?.area??new THREE.Vector4();
  const uniforms={wash:{value:wash},impulses:{value:downwash?.field??null},wave:{value:wave},swell:{value:swell},sun:{value:sun},eye:{value:eye},isMiner:{value:miner?1:0},detail:{value:grain()}};
  uniforms.hours={value:hours};
  uniforms.wind={value:wind};
  uniforms.simpleMist={value:light};
  uniforms.phaseLight={value:phaseLight};
  uniforms.heading={value:heading};
  uniforms.rigMask={value:rigMask};
  uniforms.padPower={value:0};
  uniforms.beamAt={value:Array.from({length:4},()=>new THREE.Vector3())};
  uniforms.beamTo={value:Array.from({length:4},()=>new THREE.Vector3(0,-1,0))};
  uniforms.lighting={value:lighting};
  const edgeCut=new THREE.Vector4(0,0,2,0);
  uniforms.edgeCut={value:edgeCut};
  uniforms.multisampled={value:!!renderer?.getContext().getContextAttributes()?.antialias};
  uniforms.reflectionPass={value:false};
  const {mesh,sample}=relief(miner,heading);
  const forest=woodland(sample,miner,uniforms,light);
  const herbs=groundCover(sample,miner,uniforms,light);
  world.add(herbs.mesh);
  const groundMesh=surface(mesh,new THREE.ShaderMaterial({
    uniforms,defines:light?{LIGHT_TERRAIN:1}:{},vertexShader:positionVertex,fragmentShader:rockFragment,side:THREE.DoubleSide
  }),false,miner);
  if(cutPlane)for(const layer of [groundMesh,forest])layer.traverse(o=>{
    if(o.material) {
      o.material.clipping=true;
      o.material.clippingPlanes=[cutPlane];
    }
  });
  const sky=new THREE.Mesh(new THREE.SphereGeometry(40,24,14),new THREE.ShaderMaterial({
    defines:light?{LIGHT_SKY:1}:{},uniforms:{...uniforms,atmosphere:{value:atmosphere}},vertexShader:skyVertex,fragmentShader:skyFragment,
    depthWrite:false,side:THREE.BackSide
  }));
  sky.frustumCulled=false;
  // Shade the clouds only where opaque terrain and hull leave sky visible.
  sky.renderOrder=200;
  world.add(sky,groundMesh,forest);
  // Thin terrain tiles are much tighter in boxes than in Three's default
  // bounding spheres. Check the mirror and main eye independently.
  const frustum=new THREE.Frustum(),clip=new THREE.Matrix4(),near=new THREE.Vector3();
  function cull(camera,water) {
    camera.updateMatrixWorld();
    world.worldToLocal(near.setFromMatrixPosition(camera.matrixWorld));
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(world.matrixWorld);
    frustum.setFromProjectionMatrix(clip);
    let seen=false;
    for(const layer of water?[water]:[groundMesh,forest])for(const tile of layer.children) {
      tile.visible=frustum.intersectsBox(tile.geometry.boundingBox);
      if(!tile.visible)continue;
      seen=true;
      // Nearest first, so hidden trees and slopes are never coloured in. Same picture.
      if(!water)tile.renderOrder=(layer===forest?2:110)+Math.min(1,tile.geometry.boundingBox.distanceToPoint(near)/4000)*80;
    }
    return seen;
  }
  // Land and lake keep their order: trees, land, lake, sky.
  const reflect=miner ? null : lake(mesh,uniforms,renderer,world,light,cull,forest);
  function update(camera,t=0,offset=0) {
    // A closed drift keeps the lake continuous across the 34-second orbit.
    const phase=t*2*Math.PI/34;
    wave.set(.106*Math.sin(phase),.085*Math.cos(phase));
    // Whole turns per lap, about seven to four seconds a wave.
    swell.set(5*phase,6*phase,9*phase);
    camera.getWorldPosition(eye);
    world.worldToLocal(eye);
    if(miner) {
      const r=Math.max(.001,Math.hypot(eye.x,eye.z));
      edgeCut.set(eye.x/r,eye.z/r,offset,r);
      forest.updateShade(eye,edgeCut);
    }
    herbs.mesh.visible=false;
    if(reflect)reflect(camera,sky,eye);
    herbs.update(eye);
    cull(camera);
    sky.position.copy(eye);
  }
  return {update,forest,setTime,sun,lighting,phaseLight,heightAt:sample,hours,padPower:uniforms.padPower,beamAt:uniforms.beamAt,beamTo:uniforms.beamTo,rigMask};
}

