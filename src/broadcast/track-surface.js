import {createHoofLedger,MAX_HOOF_MARKS,MAX_HOOF_BURSTS} from './hoof-ledger.mjs';

function fadeInstances(material){
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float instanceOpacity; varying float shadowAlpha;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshadowAlpha=instanceOpacity;');
    shader.fragmentShader='varying float shadowAlpha;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a *= shadowAlpha;');
  };
  material.customProgramCacheKey=()=> 'track-contact-shadows-v1';
}
function hoofTexture(T){
  const canvas=document.createElement('canvas');canvas.width=48;canvas.height=64;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(24,28,17,23,0,0,Math.PI*2);ctx.fill();
  ctx.globalCompositeOperation='destination-out';ctx.beginPath();ctx.ellipse(24,34,10,18,0,0,Math.PI*2);ctx.fill();ctx.fillRect(17,43,14,21);
  return new T.CanvasTexture(canvas);
}
function powderTexture(T){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=32;const ctx=canvas.getContext('2d'),fade=ctx.createRadialGradient(16,16,0,16,16,16);
  fade.addColorStop(0,'#ffffffff');fade.addColorStop(.35,'#ffffffcc');fade.addColorStop(1,'#ffffff00');ctx.fillStyle=fade;ctx.fillRect(0,0,32,32);return new T.CanvasTexture(canvas);
}
export function createTrackSurface(T,scene,shadowTexture,theme){
  const root=new T.Group();root.name='TrackSurface';scene.add(root);
  const ledger=createHoofLedger(),dummy=new T.Object3D();
  const markMaterial=new T.MeshBasicMaterial({map:hoofTexture(T),color:'#4f3326',transparent:true,opacity:.27,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const prints=new T.InstancedMesh(new T.PlaneGeometry(1,1),markMaterial,MAX_HOOF_MARKS);prints.name='Hoofprints';prints.count=0;prints.frustumCulled=false;prints.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(prints);
  const scuffMaterial=new T.MeshBasicMaterial({map:powderTexture(T),color:'#967047',transparent:true,opacity:.13,depthWrite:false});
  const scuffs=new T.InstancedMesh(new T.PlaneGeometry(1,1),scuffMaterial,MAX_HOOF_MARKS);scuffs.name='DisturbedTrack';scuffs.count=0;scuffs.frustumCulled=false;scuffs.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(scuffs);
  const shadowGeometry=new T.PlaneGeometry(1,1),alphas=new Float32Array(30);shadowGeometry.setAttribute('instanceOpacity',new T.InstancedBufferAttribute(alphas,1).setUsage(T.DynamicDrawUsage));
  const shadowMaterial=new T.MeshBasicMaterial({map:shadowTexture,color:'#241e19',transparent:true,depthWrite:false});fadeInstances(shadowMaterial);
  const shadows=new T.InstancedMesh(shadowGeometry,shadowMaterial,30);shadows.name='HorseContactShadows';shadows.frustumCulled=false;shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(shadows);
  const capacity=MAX_HOOF_BURSTS*5,positions=new Float32Array(capacity*3),opacity=new Float32Array(capacity);
  const sprayGeometry=new T.BufferGeometry();sprayGeometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));sprayGeometry.setAttribute('contactAlpha',new T.BufferAttribute(opacity,1).setUsage(T.DynamicDrawUsage));
  const sprayMaterial=new T.PointsMaterial({map:powderTexture(T),color:'#be986d',size:.13,transparent:true,opacity:.65,depthWrite:false,alphaTest:.025});
  sprayMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float contactAlpha; varying float burstAlpha;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nburstAlpha=contactAlpha;');
    shader.fragmentShader='varying float burstAlpha;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a *= burstAlpha;');
  };
  sprayMaterial.customProgramCacheKey=()=> 'track-hoof-spray-v1';
  const spray=new T.Points(sprayGeometry,sprayMaterial);spray.name='HoofContactSpray';spray.frustumCulled=false;root.add(spray);
  let weather;
  function stamp(hit){
    dummy.position.set(hit.x,.011,hit.z);dummy.rotation.set(-Math.PI/2,0,hit.direction<0?Math.PI:0);dummy.scale.set(.17,.24,1);dummy.updateMatrix();prints.setMatrixAt(hit.serial%MAX_HOOF_MARKS,dummy.matrix);
    dummy.position.set(hit.x-hit.direction*.08,.009,hit.z);dummy.scale.set(.38,.25,1);dummy.updateMatrix();scuffs.setMatrixAt(hit.serial%MAX_HOOF_MARKS,dummy.matrix);
  }
  function update(frame,horses,feet,reduced){
    if(weather!==frame.condition){
      weather=frame.condition;const snow=theme==='christmas'&&weather!=='rain';
      markMaterial.color.set(snow?'#697a7e':weather==='rain'?'#3e2d24':'#593c2b');markMaterial.opacity=snow?.32:weather==='rain'?.38:.27;
      scuffMaterial.color.set(snow?'#8c9d9b':weather==='rain'?'#49382c':'#967047');scuffMaterial.opacity=snow?.12:weather==='rain'?.18:.13;
      sprayMaterial.color.set(snow?'#e7eff0':weather==='rain'?'#604b3b':'#be986d');sprayMaterial.size=snow?.12:weather==='rain'?.095:.14;
    }
    const changes=ledger.update(frame,feet,reduced);prints.count=scuffs.count=changes.count;
    if(changes.added.length){changes.added.forEach(stamp);prints.instanceMatrix.needsUpdate=true;scuffs.instanceMatrix.needsUpdate=true;}
    const softness=weather==='fog'?.65:weather==='rain'?.75:1;
    horses.forEach((horse,id)=>{
      const active=frame.active.includes(id),lift=frame.jumps?.[id]||0;
      dummy.rotation.set(-Math.PI/2,0,0);dummy.position.set(frame.world[id]-.34,.014,(id-2.5)*1.56-.27);dummy.scale.set(3.45+lift*.2,1.18+lift*.16,1);dummy.updateMatrix();shadows.setMatrixAt(id*5,dummy.matrix);alphas[id*5]=active?.30*softness/(1+lift):0;
      feet[id].forEach((p,foot)=>{
        const height=Math.max(0,p.y),scale=.19+height*.16;
        dummy.position.set(p.x-height*.28,.015,p.z-height*.22);dummy.scale.set(scale*1.3,scale,1);dummy.updateMatrix();shadows.setMatrixAt(id*5+foot+1,dummy.matrix);alphas[id*5+foot+1]=active?.40*softness*Math.exp(-height*3):0;
      });
    });
    shadows.instanceMatrix.needsUpdate=true;shadowGeometry.attributes.instanceOpacity.needsUpdate=true;
    let count=0;
    if(!reduced)for(const hit of ledger.bursts){
      const age=frame.time-hit.time,snow=theme==='christmas'&&weather!=='rain',life=snow?.8:weather==='rain'?.4:.65;
      if(age<0||age>life)continue;
      for(let i=0;i<5;i++){
        const seed=hit.serial*13+i*17,spread=Math.sin(seed*2.71),speed=.75+(seed%7)*.11;
        positions[count*3]=hit.x-hit.direction*age*speed;
        positions[count*3+1]=.04+Math.max(0,(snow?.9:1.3)*age-2.3*age*age)+(snow?age*.12:0);
        positions[count*3+2]=hit.z+spread*age*.55;
        opacity[count]=(1-age/life)*(weather==='rain'?.9:.65);count++;
      }
    }
    spray.visible=count>0;sprayGeometry.setDrawRange(0,count);if(count){sprayGeometry.attributes.position.needsUpdate=true;sprayGeometry.attributes.contactAlpha.needsUpdate=true;}
  }
  return {update,root,ledger};
}
