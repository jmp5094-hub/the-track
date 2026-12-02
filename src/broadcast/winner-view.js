import * as THREE from 'three';
import {loadRacehorse,makeRacehorseFactory} from './racehorse';
import {letterTexture} from './textures';
import {createChristmasSnow} from './christmas';

function release(...roots){
  const resources=new Set();
  for(const root of roots)root?.traverse(node=>{
    if(node.geometry)resources.add(node.geometry);
    if(node.skeleton)resources.add(node.skeleton);
    for(const material of [node.material].flat().filter(Boolean)){
      resources.add(material);
      for(const value of Object.values(material))if(value?.isTexture)resources.add(value);
    }
  });
  for(const resource of resources)resource.dispose();
}

// A separate idle portrait: it never seeks or restarts the race playback.
export async function createWinnerView(container,{winner,theme,signal,appearanceSeed}){
  const asset=await loadRacehorse();
  if(signal.aborted){release(asset.model);return null;}
  const scene=new THREE.Scene();
  let renderer,observer,frame=0,disposed=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const dispose=()=>{
    if(disposed)return;
    disposed=true;cancelAnimationFrame(frame);observer?.disconnect();
    document.removeEventListener('visibilitychange',resume);
    reduced.removeEventListener('change',resume);
    renderer?.domElement.removeEventListener('webglcontextlost',lost);
    renderer?.domElement.removeEventListener('webglcontextrestored',restored);
    release(scene,asset.model);renderer?.dispose();renderer?.domElement.remove();
    delete container.dataset.ready;
  };
  let draw=()=>{};
  function resume(){cancelAnimationFrame(frame);if(!disposed&&!document.hidden&&!container.dataset.contextLost)draw();}
  function lost(event){event.preventDefault();cancelAnimationFrame(frame);container.dataset.contextLost='true';delete container.dataset.ready;}
  function restored(){delete container.dataset.contextLost;resume();}
  try{
    renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.1;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    const camera=new THREE.PerspectiveCamera(36,1,.1,60);
    scene.add(new THREE.HemisphereLight('#fff0d4','#405647',2));
    const key=new THREE.SpotLight('#ffe2ac',85,30,Math.PI/5,.7,1.2);
    key.position.set(1,7,3);key.target.position.set(0,.7,0);key.castShadow=true;key.shadow.mapSize.set(512,512);key.shadow.bias=-.001;
    scene.add(key,key.target);
    const rim=new THREE.DirectionalLight('#d7eddf',2.3);rim.position.set(-3,3,-3);scene.add(rim);
    const horse=makeRacehorseFactory(THREE,asset,letterTexture,theme,appearanceSeed)(winner),rider=new THREE.Group();
    scene.add(horse.model);horse.sample(0,0,rider,false);
    const bounds=new THREE.Box3().setFromObject(horse.model),center=bounds.getCenter(new THREE.Vector3());
    horse.model.position.set(-center.x,.15-bounds.min.y,-center.z);
    horse.model.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}});
    const plinth=new THREE.Mesh(new THREE.CylinderGeometry(2.25,2.32,.15,80),new THREE.MeshStandardMaterial({color:'#233e30',roughness:.9}));
    plinth.position.y=.04;plinth.receiveShadow=true;scene.add(plinth);
    for(const radius of [2.17,2.27]){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,.018,8,96),new THREE.MeshStandardMaterial({color:'#dfbd7a',metalness:.55,roughness:.4}));
      ring.rotation.x=Math.PI/2;ring.position.y=.123;scene.add(ring);
    }
    const snowfall=theme==='christmas'?createChristmasSnow(THREE,scene,{minimum:-3.5,maximum:3.5,near:-3,far:1,height:4,count:55,size:.055}):null;
    if(snowfall){
      const snowEdge=new THREE.Mesh(new THREE.TorusGeometry(2.22,.045,8,96),new THREE.MeshStandardMaterial({color:'#e3ece5',roughness:1}));
      snowEdge.rotation.x=Math.PI/2;snowEdge.position.y=.16;scene.add(snowEdge);
    }
    const aim=new THREE.Vector3(0,1.05,0),direction=new THREE.Vector3(3,1.5,6).normalize();
    const started=performance.now();let last=0;
    draw=()=>{
      if(disposed||document.hidden)return;
      const now=performance.now();
      if(reduced.matches||now-last>=1000/30){
        horse.sample(reduced.matches?0:(now-started)/1000,0,rider,false);
        snowfall?.update((now-started)/1000,reduced.matches);
        renderer.render(scene,camera);container.dataset.ready='true';last=now;
      }
      if(!reduced.matches)frame=requestAnimationFrame(draw);
    };
    const resize=()=>{
      const {width,height}=container.getBoundingClientRect();
      if(width<1||height<1)return;
      camera.aspect=width/height;
      const distance=Math.max(5.7,2.55/(Math.tan(THREE.MathUtils.degToRad(18))*camera.aspect));
      camera.position.copy(aim).addScaledVector(direction,distance);camera.lookAt(aim);camera.updateProjectionMatrix();
      renderer.setSize(Math.round(width),Math.round(height),false);last=0;resume();
    };
    renderer.domElement.addEventListener('webglcontextlost',lost);
    renderer.domElement.addEventListener('webglcontextrestored',restored);
    container.append(renderer.domElement);
    document.addEventListener('visibilitychange',resume);reduced.addEventListener('change',resume);
    observer=new ResizeObserver(resize);observer.observe(container);resize();
    return {dispose};
  }catch(error){dispose();throw error;}
}
