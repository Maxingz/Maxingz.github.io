import * as THREE from 'three';

// Sunlight, a shadow of its own and a worn painted surface for a ship in space.
// Only light and colour: the meshes stay as they are.
export function hullLight(model,hero,key,{light=false}={}) {
  const box=new THREE.Box3().setFromObject(model),reach=box.getSize(new THREE.Vector3()).length()/2+6;
  const middle=box.getCenter(new THREE.Vector3()).sub(hero.position),sun=key.position.clone().normalize(),at=new THREE.Vector3();
  key.castShadow=true;
  key.shadow.mapSize.setScalar(light?1024:2048);
  Object.assign(key.shadow.camera,{near:2,far:reach*2+20,left:-reach,right:reach,top:reach,bottom:-reach});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias=light?.14:.08;
  key.shadow.bias=-.0003;
  const frame={value:new THREE.Matrix4()},glint={value:new THREE.Color()},ray={value:sun},seen=new Set();
  model.traverse(o=>{
    const m=o.material;
    if(!o.isMesh||!m||m.transparent)return;
    o.castShadow=o.receiveShadow=true;
    if(seen.has(m)||!(m.isMeshStandardMaterial||m.isMeshPhongMaterial||m.isMeshLambertMaterial))return;
    seen.add(m);
    const painted=/Hull/.test(m.name),previous=m.onBeforeCompile,cache=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>cache+'-space1'+painted;
    m.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      Object.assign(shader.uniforms,{hullFrame:frame,sunGlint:glint,sunRay:ray});
      shader.fragmentShader=`uniform mat4 hullFrame;uniform vec3 sunGlint,sunRay;
        float grit(vec3 p){vec3 i=floor(p),f=p-i;f*=f*(3.-2.*f);
          #define H(o) fract(sin(dot(i+o,vec3(12.99,78.23,37.72)))*43758.5)
          return mix(mix(mix(H(vec3(0.)),H(vec3(1.,0.,0.)),f.x),mix(H(vec3(0.,1.,0.)),H(vec3(1.,1.,0.)),f.x),f.y),
            mix(mix(H(vec3(0.,0.,1.)),H(vec3(1.,0.,1.)),f.x),mix(H(vec3(0.,1.,1.)),H(vec3(1.)),f.x),f.y),f.z);}
        `+shader.fragmentShader;
      if(painted)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        vec3 spot=(hullFrame*inverse(viewMatrix)*vec4(-vViewPosition,1.)).xyz;
        // Broad fading, streaks that run aft, and a slight tone change from plate to plate
        float fade=grit(spot*.085),streak=grit(spot*vec3(1.3,1.1,.11)+7.);
        vec3 plate=floor(spot/vec3(5.,5.,7.5)+.01);
        float tone=fract(sin(dot(plate,vec3(27.17,61.7,11.3)))*4375.85);
        float wear=.42+.3*fade+.08*(tone-.5)-.2*smoothstep(.5,.85,streak)*(.4+.6*fade);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.5,.2))),.55)*wear*vec3(.965,.99,1.03);
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*(1.12-.34*fade),.28,1.);`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 look=normalize(vViewPosition);
        float edge=1.-clamp(dot(normal,look),0.,1.);
        float side=max(0.,dot(normal,mat3(viewMatrix)*sunRay));
        outgoingLight+=sunGlint*edge*edge*edge*side;
        #include <opaque_fragment>`);
    };
  });
  return ()=>{
    hero.updateMatrixWorld();
    frame.value.copy(hero.matrixWorld).invert();
    at.copy(middle).applyMatrix4(hero.matrixWorld);
    key.target.position.copy(at);
    key.position.copy(at).addScaledVector(sun,reach+8);
    key.target.updateMatrixWorld();
    glint.value.copy(key.color).multiplyScalar(key.intensity*.09);
  };
}
