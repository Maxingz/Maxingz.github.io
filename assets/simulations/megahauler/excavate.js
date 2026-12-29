import { period, pitch, state } from './timeline.js?v=9438df831cab';

// Polar cells stay fixed to the saved grid. Only the viewing cut rotates.
export const tip = -31.34, bore = 14.35, rings = 56, slices = 192;
const tau = 2*Math.PI, step = tau/slices, dr = bore/rings;
const origin = Math.atan2(1.14195,4.86784);
export const rotorAngle = t => -Math.PI*t/112.7;

// Distances measured from the rotor axis. The side bits open the shoulder
// above the four forward cutters. The swept clearing radius is illustrative.
export const tools = [
  [0,tip,2.87], [-5,tip,3.08], [-10,tip,3.17], [5,tip,3.08],
  [-13.68,-24.64,2.76], [8.68,-24.64,2.76]
];
export function cutter(t,index) {
  const [r,z] = tools[index], a=origin+rotorAngle(t);
  return [r*Math.cos(a),r*Math.sin(a),z];
}

// For each bit, only visit rings intersecting its clearance envelope.
const footprints = tools.map(([r,z,width])=>{
  const rows=[];
  for(let i=0;i<=rings;i++){
    const d=i*dr, x=2*Math.abs(r)*d;
    if(Math.abs(d-Math.abs(r))>=width)continue;
    const half=x ? Math.acos(Math.max(-1,(d*d+r*r-width*width)/x)) : Math.PI;
    rows.push({offset:i*slices, span:half/step, q:(d*d+r*r)/(width*width), k:x/(width*width)});
  }
  return {offset:r<0 ? slices/2 : 0, z, rows};
});

// How deep the rock is dug at a point measured from the middle of the shaft, as last drawn
let dug;
export function dugTo(x,y) {
  if(!dug)return 0;
  const ring=Math.min(rings,Math.round(Math.hypot(x,y)/dr)), cell=(Math.round(Math.atan2(y,x)/step)+slices)%slices;
  return dug[ring*slices+cell];
}

const ticks=4; // max 10 cm between sweep samples, independent of display FPS
export function createExcavation(){
  const bed=dug=new Float32Array((rings+1)*slices);
  const cos=new Float64Array(slices);
  let last;
  function stamp(t){
    const lap=Math.floor(t/period), local=t-lap*period;
    const depth=lap*pitch+state(local).depth;
    const bearing=(origin+rotorAngle(t))/step;
    const pivot=Math.floor(bearing), fraction=bearing-pivot;
    for(let i=0;i<slices;i++)cos[i]=Math.cos((i-fraction)*step);
    for(const tool of footprints){
      const center=(pivot+tool.offset)%slices+2*slices;
      const low=tool.z-depth-.18;
      for(const {offset,span,q,k} of tool.rows){
        const end=Math.floor(fraction+span);
        for(let j=Math.ceil(fraction-span);j<=end;j++){
          const u=q-k*cos[(j+slices)%slices];
          const h=low+1.9*(1-Math.sqrt(Math.max(0,1-u)));
          const index=offset+(center+j)%slices;
          if(h<bed[index])bed[index]=h;
        }
      }
    }
  }
  return {
    bed,
    update(t){
      const now=Math.floor(t*ticks);
      if(now===last)return false;
      // Two preceding sweeps cover every ring, even at the edge of the
      // outer cutter. Rebuild on seek without storing a growing frame log.
      if(last===undefined || now<last || now-last>period*ticks*2){
        bed.fill(-6.25);
        last=now-period*ticks*2;
      }
      for(let i=last+1;i<=now;i++)stamp(i/ticks);
      last=now;
      return true;
    }
  };
}
