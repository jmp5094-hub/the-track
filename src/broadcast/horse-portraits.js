import * as THREE from 'three';
import {loadRacehorse,makeRacehorseFactory} from './racehorse';
import {letterTexture} from './textures';

const cache=new Map();let queue=Promise.resolve();
function release(roots){
  const resources=new Set();
  for(const root of roots)root.traverse(node=>{
    if(node.geometry)resources.add(node.geometry);if(node.skeleton)resources.add(node.skeleton);
    for(const material of [node.material].flat().filter(Boolean)){resources.add(material);for(const value of Object.values(material))if(value?.isTexture)resources.add(value);}
  });
  resources.forEach(resource=>resource.dispose());
}
async function renderPortraits(appearanceSeed,theme){
  const asset=await loadRacehorse(),roots=[asset.model];let renderer;
  try{
    // One temporary context renders all six static images, then releases the GPU.
    renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
    renderer.setSize(144,144,false);renderer.setPixelRatio(1);
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
    const crop=theme==='christmas'?.56:.5;
    const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-crop,crop,crop,-crop,.01,20);
    scene.add(new THREE.HemisphereLight('#fff0d4','#405647',2));
    const light=new THREE.DirectionalLight('#ffe2ac',3);light.position.set(3,5,5);scene.add(light);
    const rim=new THREE.DirectionalLight('#d7eddf',1.6);rim.position.set(-3,3,-3);scene.add(rim);
    const factory=makeRacehorseFactory(THREE,asset,letterTexture,theme,appearanceSeed),images=[];
    for(let id=0;id<6;id++){
      const horse=factory(id);roots.push(horse.model);scene.add(horse.model);horse.sample(0,0,new THREE.Group(),false);
      const aim=new THREE.Vector3();horse.model.getObjectByName('Head').getWorldPosition(aim);aim.x+=.10;aim.y-=theme==='christmas'?.02:.12;
      camera.position.copy(aim).add(new THREE.Vector3(1.2,.12,3));camera.lookAt(aim);camera.updateProjectionMatrix();
      renderer.render(scene,camera);images.push(renderer.domElement.toDataURL('image/png'));scene.remove(horse.model);
      // Give the betting controls a turn between portraits on slower phones.
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    return images;
  }finally{release(roots);renderer?.dispose();renderer?.forceContextLoss();}
}
export function horsePortraits(key,theme='classic'){
  const id=JSON.stringify([key,theme]);
  if(cache.has(id)){const value=cache.get(id);cache.delete(id);cache.set(id,value);return value;}
  const job=queue.then(()=>renderPortraits(key,theme));queue=job.catch(()=>{});
  const result=job.catch(error=>{cache.delete(id);throw error;});cache.set(id,result);
  if(cache.size>12)cache.delete(cache.keys().next().value);
  return result;
}
