import * as THREE from 'three';
import {loadRacehorse,makeRacehorseFactory} from './racehorse';
import {letterTexture} from './textures';
import {createChristmasSnow} from './christmas';
import {createJockeyFactory} from './jockey';
import {createVictoryScenery} from './victory-scenery';
import {victoryPose,createVictoryClock,VICTORY_SECONDS} from './victory-plan.mjs';

function release(...roots){
  const resources=new Set();
  for(const root of roots)root?.traverse(node=>{
    if(node.geometry)resources.add(node.geometry);
    if(node.skeleton)resources.add(node.skeleton);
    if(node.isInstancedMesh)resources.add(node);
    for(const material of [node.material].flat().filter(Boolean)){
      resources.add(material);
      for(const value of Object.values(material))if(value?.isTexture)resources.add(value);
    }
  });
  for(const resource of resources)resource.dispose();
}

// The procession and idle portrait share one horse, camera and WebGL context.
// This scene never seeks or restarts race playback.
export async function createWinnerView(container,{winner,theme,signal,appearanceSeed,celebrate=false,onStart=()=>{},onSettled=()=>{}}){
  const asset=await loadRacehorse();
  if(signal.aborted){release(asset.model);return null;}
  const scene=new THREE.Scene();
  let renderer,observer,frame=0,disposed=false,started=false,settled=false,compiled=false,compiling=false,released=false,interrupted=false;
  const clock=createVictoryClock();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const releaseResources=()=>{if(released)return;released=true;release(scene,asset.model);renderer?.dispose();};
  const dispose=()=>{
    if(disposed)return;
    disposed=true;cancelAnimationFrame(frame);observer?.disconnect();
    document.removeEventListener('visibilitychange',resume);
    reduced.removeEventListener('change',resume);
    renderer?.domElement.removeEventListener('webglcontextlost',lost);
    renderer?.domElement.removeEventListener('webglcontextrestored',restored);
    signal.removeEventListener('abort',dispose);
    // Shader readiness checks still need their materials after leaving this view.
    // Remove the canvas now, then release GPU resources when compilation settles.
    if(!compiling)releaseResources();renderer?.domElement.remove();
    delete container.dataset.ready;
  };
  let draw=()=>{};
  function resume(){cancelAnimationFrame(frame);clock.pause();if(compiled&&!disposed&&!document.hidden&&!container.dataset.contextLost)draw();}
  function lost(event){event.preventDefault();cancelAnimationFrame(frame);clock.pause();interrupted=true;container.dataset.contextLost='true';delete container.dataset.ready;if(!settled){settled=true;onSettled();}}
  function restored(){delete container.dataset.contextLost;resume();}
  try{
    signal.addEventListener('abort',dispose,{once:true});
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
    const root=new THREE.Group();root.name='VictoryHorse';scene.add(root);
    const show=theme==='3d'?(await import('./race-3d/show-horse')).createShowHorse(asset,appearanceSeed,winner,root):null;
    if(signal.aborted){dispose();return null;}
    const horse=show?.horse||makeRacehorseFactory(THREE,asset,letterTexture,theme,appearanceSeed)(winner);root.add(horse.model);
    const rider=show?.rider||createJockeyFactory(THREE)(winner,root,horse);root.add(rider.jockey);horse.sample(0,0,rider.jockey,false);
    const bounds=new THREE.Box3().setFromObject(horse.model),center=bounds.getCenter(new THREE.Vector3());
    horse.model.position.set(-center.x,.15-bounds.min.y,-center.z);
    root.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}});
    const scenery=celebrate?createVictoryScenery(THREE,scene,theme):null;
    const podium=new THREE.Group();podium.name='WinnerPodium';scene.add(podium);
    const plinth=new THREE.Mesh(new THREE.CylinderGeometry(2.25,2.32,.15,80),new THREE.MeshStandardMaterial({color:'#233e30',roughness:.9}));
    plinth.position.y=.04;plinth.receiveShadow=true;podium.add(plinth);
    for(const radius of [2.17,2.27]){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,.018,8,96),new THREE.MeshStandardMaterial({color:'#dfbd7a',metalness:.55,roughness:.4}));
      ring.rotation.x=Math.PI/2;ring.position.y=.123;podium.add(ring);
    }
    const snowfall=theme==='christmas'?createChristmasSnow(THREE,scene,{minimum:-3.5,maximum:3.5,near:-3,far:1,height:4,count:55,size:.055}):null;
    if(snowfall){
      const snowEdge=new THREE.Mesh(new THREE.TorusGeometry(2.22,.045,8,96),new THREE.MeshStandardMaterial({color:'#e3ece5',roughness:1}));
      snowEdge.rotation.x=Math.PI/2;snowEdge.position.y=.16;podium.add(snowEdge);
    }
    const podiumMaterials=[];podium.traverse(node=>{if(node.material){node.material.transparent=true;podiumMaterials.push(node.material);}});
    const aim=new THREE.Vector3(0,1.13,0),direction=new THREE.Vector3(3,1.5,6).normalize();
    let last=0,distance=6.2;
    draw=()=>{
      if(disposed||document.hidden)return;
      const now=performance.now();
      const elapsed=clock.sample(now),time=celebrate&&!interrupted&&!settled?elapsed:VICTORY_SECONDS;
      if(reduced.matches||now-last>=1000/(time<VICTORY_SECONDS?60:30)){
        const pose=victoryPose(time,reduced.matches);
        root.position.set(pose.x,-.115*(1-pose.arrive),0);
        const phase=horse.sample(reduced.matches?0:elapsed*.72,pose.travel*4,rider.jockey,pose.gait>0,{blend:pose.gait,reduced:reduced.matches});
        const urge=Math.sin(phase*Math.PI*2)*.06*pose.gait;
        rider.torso.rotation.z=-urge-.09*pose.salute;
        for(const arm of rider.arms){arm.upper.rotation.z=arm.side===1?pose.salute*2.1:urge;arm.lower.rotation.z=arm.side===1?-pose.salute*.65:-urge;}
        rider.poseReins(pose.gait);
        scenery?.update(elapsed,pose.scenery,reduced.matches);
        podium.visible=pose.arrive>.001;
        for(const material of podiumMaterials){material.opacity=pose.arrive;material.depthWrite=pose.arrive>.98;}
        // A single slow follow settles onto the existing portrait composition.
        aim.x=pose.x;camera.position.copy(aim).addScaledVector(direction,distance+pose.scenery*.6);camera.lookAt(aim);
        key.position.x=pose.x+1;key.target.position.x=pose.x;
        snowfall?.update(elapsed,reduced.matches);
        try{renderer.render(scene,camera);}catch{interrupted=true;container.dataset.contextLost='true';delete container.dataset.ready;if(!settled){settled=true;onSettled();}return;}
        container.dataset.ready='true';container.dataset.phase=pose.settled?'circle':'victory-run';last=now;
        if(!started){started=true;if(celebrate&&!reduced.matches)onStart();}
        if(pose.settled&&!settled){settled=true;onSettled();}
      }
      if(!reduced.matches)frame=requestAnimationFrame(draw);
    };
    const resize=()=>{
      const {width,height}=container.getBoundingClientRect();
      if(width<1||height<1)return;
      camera.aspect=width/height;
      distance=Math.max(6.2,2.55/(Math.tan(THREE.MathUtils.degToRad(18))*camera.aspect));
      camera.updateProjectionMatrix();
      renderer.setSize(Math.round(width),Math.round(height),false);last=0;resume();
    };
    renderer.domElement.addEventListener('webglcontextlost',lost);
    renderer.domElement.addEventListener('webglcontextrestored',restored);
    container.append(renderer.domElement);
    document.addEventListener('visibilitychange',resume);reduced.addEventListener('change',resume);
    observer=new ResizeObserver(resize);observer.observe(container);resize();
    compiling=true;
    try{await renderer.compileAsync(scene,camera);}finally{compiling=false;if(disposed)releaseResources();}
    if(signal.aborted){dispose();return null;}
    compiled=true;resume();
    return {dispose};
  }catch(error){dispose();throw error;}
}
