import * as THREE from 'three';
import {clamp,smooth} from './playback.mjs';
import {victoryPose,createVictoryClock,VICTORY_SECONDS} from './victory-plan.mjs';
import {createChristmasSnow} from './christmas';
import {createFinishLights,cloneFinishMaterial} from './finish-lighting';

// The winning horse, rig, stride and renderer survive the React route handoff.
// Rebase the entire race around that horse, preserving the exact first image.
export async function createConnectedWinnerView(container,{bridge,theme,signal,onStart,onSettled}){
  const {scene,renderer,camera,arena,frame:raceFrame,rect,release}=bridge;
  const animal=arena.horses[raceFrame.winner],root=animal.root,canvas=renderer.domElement;
  const decor=new THREE.Group();decor.name='FinishArena';
  const inverse=new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rebase=new THREE.Matrix4().makeTranslation(-8,0,0).multiply(inverse);
  const initialFrom=camera.position.clone().applyMatrix4(rebase),initialAim=bridge.look.clone().applyMatrix4(rebase);
  const initialFov=camera.fov,initialFog=scene.fog?.density||0;
  // Directional lights use separate target objects, which must move with the set.
  for(const child of [...scene.children])if(child.isLight&&child.target&&!child.target.parent)scene.add(child.target);
  for(const child of [...scene.children])decor.add(child);
  decor.applyMatrix4(rebase);scene.add(decor);scene.updateMatrixWorld(true);scene.attach(root);
  root.name='ContinuousVictoryHorse';animal.followRing.visible=false;
  root.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const initialPin=animal.pin.material.opacity;
  const fadeMaterials=new Map(),originalMaterials=new Set(),copiesBySource=new Map();
  decor.traverse(node=>{
    if(!node.material)return;
    node.material=[node.material].flat().map(material=>{
      originalMaterials.add(material);
      if(copiesBySource.has(material))return copiesBySource.get(material);
      const copy=cloneFinishMaterial(material);copy.transparent=true;fadeMaterials.set(copy,material.opacity);copiesBySource.set(material,copy);return copy;
    });
    if(node.material.length===1)node.material=node.material[0];
  });
  const podium=new THREE.Group();podium.name='WinnerPodium';scene.add(podium);
  const materials=[];
  const material=(color,rest={})=>{const m=new THREE.MeshStandardMaterial({color,transparent:true,opacity:0,...rest});materials.push(m);return m;};
  const plinth=new THREE.Mesh(new THREE.CylinderGeometry(2.25,2.32,.15,80),material('#233e30',{roughness:.9}));plinth.position.y=.04;plinth.receiveShadow=true;podium.add(plinth);
  for(const radius of [2.17,2.27]){
    const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,.018,8,96),material('#dfbd7a',{metalness:.55,roughness:.4}));ring.rotation.x=Math.PI/2;ring.position.y=.123;podium.add(ring);
  }
  const snowfall=theme==='christmas'?createChristmasSnow(THREE,scene,{minimum:-3.5,maximum:3.5,near:-3,far:1,height:4,count:55,size:.055}):null;
  if(snowfall){const edge=new THREE.Mesh(new THREE.TorusGeometry(2.22,.045,8,96),material('#e3ece5',{roughness:1}));edge.rotation.x=Math.PI/2;edge.position.y=.16;podium.add(edge);}
  const {lights,key}=bridge.finishLighting||createFinishLights(scene);scene.add(lights);
  const lightLevels=new Map();lights.traverse(node=>{if(node.isLight){lightLevels.set(node,node.intensity);node.intensity=0;}});
  const oldLights=new Map();decor.traverse(node=>{if(node.isLight)oldLights.set(node,node.intensity);});
  // Keep zero-intensity lights outside the fading set. Hiding lights changes
  // shader counts and otherwise triggers another compilation during the lap.
  for(const light of oldLights.keys()){scene.attach(light);if(light.target)scene.attach(light.target);}
  const initialBackground=scene.background.clone(),background=new THREE.Color('#1a3026');
  scene.background=null;renderer.setClearColor(initialBackground,1);
  const initialTorso=animal.torso.rotation.z,initialArms=animal.arms.map(arm=>[arm.upper.rotation.z,arm.lower.rotation.z]);
  const clock=createVictoryClock(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const targetDirection=new THREE.Vector3(3,1.5,6).normalize();
  let request=0,observer,disposed=false,settled=false,started=false,compiling=true,embedded=false,last=0;
  const cleanupResources=()=>{for(const mat of originalMaterials)mat.dispose();release();};
  const dispose=()=>{
    if(disposed)return;disposed=true;cancelAnimationFrame(request);observer?.disconnect();
    document.removeEventListener('visibilitychange',resume);reduced.removeEventListener('change',resume);
    canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restored);
    signal.removeEventListener('abort',dispose);canvas.remove();delete container.dataset.ready;container.closest('.winner-circle')?.classList.remove('is-connecting');
    if(!compiling)cleanupResources();
  };
  const finish=()=>{if(!settled){settled=true;onSettled();}};
  function lost(event){event.preventDefault();cancelAnimationFrame(request);clock.pause();container.dataset.contextLost='true';delete container.dataset.ready;canvas.style.visibility='hidden';container.closest('.winner-circle')?.classList.remove('is-connecting');finish();}
  function restored(){delete container.dataset.contextLost;canvas.style.visibility='';embed();resume();}
  function embed(){
    if(embedded)return;embedded=true;canvas.removeAttribute('style');container.append(canvas);container.closest('.winner-circle')?.classList.remove('is-connecting');resize();
  }
  function resize(){
    if(!embedded)return;
    const box=container.getBoundingClientRect();if(!box.width||!box.height)return;
    renderer.setSize(Math.round(box.width),Math.round(box.height),false);camera.aspect=box.width/box.height;camera.updateProjectionMatrix();
  }
  function resume(){cancelAnimationFrame(request);clock.pause();if(!compiling&&!disposed&&!document.hidden&&!container.dataset.contextLost)draw();}
  function draw(){
    if(disposed||document.hidden||container.dataset.contextLost)return;
    const now=performance.now(),elapsed=clock.sample(now),time=settled||reduced.matches?VICTORY_SECONDS:elapsed;
    if(time<VICTORY_SECONDS||now-last>=1000/30||!started){
      const pose=victoryPose(time,reduced.matches),join=smooth(clamp(time/1.4));
      if(pose.scenery>.001)arena.animateScenery({...raceFrame,time:raceFrame.sceneTime+elapsed},reduced.matches);
      if(!embedded){
        const box=container.getBoundingClientRect();
        const lerp=(a,b)=>THREE.MathUtils.lerp(a,b,join);
        const width=lerp(rect.width,box.width),height=lerp(rect.height,box.height);
        Object.assign(canvas.style,{left:lerp(rect.left,box.left)+'px',top:lerp(rect.top,box.top)+'px',width:width+'px',height:height+'px'});
        camera.aspect=width/Math.max(1,height);
        if(join>=1)embed();
      }
      root.position.set(pose.x,.135*pose.arrive,0);root.rotation.set(0,0,0);
      animal.motion.position.y=0;animal.motion.rotation.z=0;
      const gait=THREE.MathUtils.lerp(raceFrame.ceremonyBlend??1,1,smooth(clamp(time/.45)))*(1-smooth(clamp((time-3.6)/1.8)));
      const phase=animal.rig.sample(raceFrame.sceneTime+elapsed*.72,raceFrame.progress[raceFrame.winner]+(raceFrame.ceremonyTravel||0)/6+pose.travel*4,animal.jockey,gait>0,{blend:gait,reduced:reduced.matches});
      const urge=Math.sin(phase*Math.PI*2)*.06*gait,ease=smooth(clamp(time/.5));
      animal.torso.rotation.z=THREE.MathUtils.lerp(initialTorso,-urge-.09*pose.salute,ease);
      animal.arms.forEach((arm,i)=>{arm.upper.rotation.z=THREE.MathUtils.lerp(initialArms[i][0],arm.side===1?pose.salute*2.1:urge,ease);arm.lower.rotation.z=THREE.MathUtils.lerp(initialArms[i][1],arm.side===1?-pose.salute*.65:-urge,ease);});
      animal.poseReins(gait);animal.pin.material.opacity=initialPin*(1-smooth(clamp(time/1.2)));
      decor.visible=pose.scenery>.001;
      for(const [mat,opacity]of fadeMaterials){mat.opacity=opacity*pose.scenery;mat.depthWrite=pose.scenery>.98;}
      for(const mat of materials){mat.opacity=pose.arrive;mat.depthWrite=pose.arrive>.98;}
      if(snowfall){snowfall.update(elapsed,reduced.matches);snowfall.points.material.opacity=.8*pose.arrive;}
      const lightBlend=smooth(clamp(time/2.5));
      for(const [light,level]of oldLights)light.intensity=level*(1-lightBlend);
      for(const [light,level]of lightLevels)light.intensity=level*lightBlend;
      key.position.set(pose.x+1,7,3);key.target.position.set(pose.x,.7,0);
      renderer.toneMappingExposure=THREE.MathUtils.lerp(1.03,1.1,lightBlend);
      renderer.setClearColor(initialBackground.clone().lerp(background,pose.arrive),pose.scenery);if(scene.fog)scene.fog.density=initialFog*pose.scenery;
      const aim=new THREE.Vector3(pose.x,1.13,0),distance=Math.max(6.2,2.55/(Math.tan(Math.PI/10)*camera.aspect));
      const from=aim.clone().addScaledVector(targetDirection,distance+pose.scenery*.6);
      camera.position.copy(initialFrom).lerp(from,join);camera.lookAt(initialAim.clone().lerp(aim,join));camera.fov=THREE.MathUtils.lerp(initialFov,36,join);camera.updateProjectionMatrix();
      try{renderer.render(scene,camera);}catch{lost({preventDefault(){}});return;}
      container.dataset.ready='true';container.dataset.connectedFinish='true';container.dataset.phase=pose.settled?'circle':'victory-run';last=now;
      if(!started){started=true;onStart();}
      if(pose.settled)finish();
    }
    request=requestAnimationFrame(draw);
  }
  try{
    signal.addEventListener('abort',dispose,{once:true});
    canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restored);
    document.addEventListener('visibilitychange',resume);reduced.addEventListener('change',resume);
    observer=new ResizeObserver(resize);observer.observe(container);
    canvas.dataset.connectedVictory='true';canvas.setAttribute('aria-hidden','true');
    container.closest('.winner-circle')?.classList.add('is-connecting');
    Object.assign(canvas.style,{position:'fixed',zIndex:'10001',pointerEvents:'none',margin:'0',borderRadius:'10px',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
    document.body.append(canvas);
    try{await renderer.compileAsync(scene,camera);}finally{compiling=false;if(disposed)cleanupResources();}
    if(signal.aborted){dispose();return null;}
    resume();return {dispose};
  }catch(error){dispose();throw error;}
}
