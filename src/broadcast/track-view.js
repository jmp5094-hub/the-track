import * as THREE from 'three';
import { buildArena } from './arena';
import { loadRacehorse, makeRacehorseFactory,preloadRacehorse } from './racehorse';
import { dirtTexture, letterTexture, shadowTexture } from './textures';
import { shotAt,cameraBlend,clamp,smooth } from './playback.mjs';
import {connectedFinishEnabled} from './connected-finish';
import {warmFinishLighting} from './finish-lighting';
import {raceTheme} from '../../functions/race-theme.mjs';
export const preloadTrackView=preloadRacehorse;

export async function createTrackView(container,{theme='classic',appearanceSeed,cinematicFinish=false,names,raceName,condition,runFor}={}) {
  theme=raceTheme(theme);
  if(theme==='3d'){const {createRace3D}=await import('./race-3d/view');return createRace3D(container,{appearanceSeed,names,raceName,condition,runFor});}
  const asset = await loadRacehorse();
  const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.65));
  container.dataset.renderScale=String(renderer.getPixelRatio());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45,2,.07,400);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const arena = buildArena(THREE, scene, {
    dirtCanvas:dirtTexture(), letterCanvas:letterTexture, shadowCanvas:shadowTexture(),
    horseRig:makeRacehorseFactory(THREE,asset,letterTexture,theme,appearanceSeed),theme,
  });
  const lost = event => { event.preventDefault(); container.dataset.contextLost = 'true'; };
  const restored = () => { delete container.dataset.contextLost; };
  renderer.domElement.addEventListener('webglcontextlost',lost);
  renderer.domElement.addEventListener('webglcontextrestored',restored);
  container.append(renderer.domElement);
  const resize = () => {
    const {width,height} = container.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    camera.aspect = width/height;
    renderer.setSize(Math.round(width),Math.round(height),false);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  let lastTime,lastFrame,finishAt,finishFrom,finishLook,finishFov,finishShaders,retained=false,released=false;
  const cinematic=cinematicFinish&&connectedFinishEnabled();
  const look=new THREE.Vector3(),target=new THREE.Vector3(),aim=new THREE.Vector3();
  // Compile the horse/gate materials behind the loading screen, not mid-dolly.
  try{
    await renderer.compileAsync(scene,camera);
    if(cinematic&&!reduced.matches){
      // Warming is optional: a GPU that rejects it still gets its normal race.
      try{finishShaders=await warmFinishLighting(renderer,scene,arena.horses[0].root);}catch{}
    }
  }catch(error){dispose();throw error;}
  function draw(frame) {
    if(retained||released)return false;
    if (container.dataset.contextLost) return false;
    const shot = shotAt(frame,camera.aspect,reduced.matches);
    target.set(...shot.from);aim.set(...shot.at);
    const amount=cameraBlend(frame,lastTime,reduced.matches);lastTime=frame.sceneTime;
    camera.position.lerp(target,amount);look.lerp(aim,amount);camera.lookAt(look);
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
    arena.pose({...frame,time:frame.sceneTime},true,reduced.matches);
    if(cinematic&&frame.done&&!reduced.matches){
      if(finishAt===undefined){finishAt=frame.sceneTime;finishFrom=camera.position.clone();finishLook=look.clone();finishFov=camera.fov;}
      const age=Math.max(0,frame.sceneTime-finishAt),zoom=smooth(clamp(age/2.2));
      const horse=arena.horses[frame.winner],direction=frame.directions?.[frame.winner]<0?-1:1;
      // Only the official winner takes this ceremonial run beyond the wire.
      const travel=2.4*smooth(clamp(age/3.4));
      horse.root.position.x+=direction*travel;
      horse.root.rotation.y=direction<0?Math.PI:0;
      horse.motion.position.y=0;horse.motion.rotation.z=0;
      horse.followRing.visible=false;
      horse.pin.material.opacity=1-zoom*.9;
      horse.rig.sample(frame.sceneTime,frame.progress[frame.winner]+travel/6,horse.jockey,true,{blend:smooth(clamp(age/.45))});
      horse.poseReins(smooth(clamp(age/.45)));
      const fit=Math.max(7.4,2.8/(Math.tan(Math.PI/10)*camera.aspect));
      const close=horse.root.position.clone().add(new THREE.Vector3(direction*.447,.224,direction*.894).multiplyScalar(fit));
      close.y+=1.1;
      camera.position.copy(finishFrom).lerp(close,zoom);
      look.copy(finishLook).lerp(horse.root.position.clone().add(new THREE.Vector3(0,1.1,0)),zoom);
      camera.fov=THREE.MathUtils.lerp(finishFov,36,zoom);camera.lookAt(look);camera.updateProjectionMatrix();
      lastFrame={...frame,ceremonyTravel:travel,ceremonyBlend:smooth(clamp(age/.45))};
    }else{finishAt=undefined;lastFrame=frame;for(const horse of arena.horses)horse.pin.material.opacity=1;}
    renderer.render(scene,camera);
  }
  function reduceQuality(){
    const ratio=Math.max(.75,renderer.getPixelRatio()-.25);
    if(ratio===renderer.getPixelRatio())return;
    renderer.setPixelRatio(ratio);container.dataset.renderScale=String(ratio);
  }
  function dispose() {if(!retained)release();}
  function release() {
    if(released)return;released=true;
    finishShaders?.dispose();
    observer.disconnect();
    const resources = new Set();
    for (const root of [scene,asset.model]) root.traverse(node => {
      if (node.geometry) resources.add(node.geometry);
      for (const material of [node.material].flat().filter(Boolean)) {
        resources.add(material);
        for (const entry of Object.values(material)) if (entry?.isTexture) resources.add(entry);
      }
      if (node.skeleton) resources.add(node.skeleton);
      if (node.isInstancedMesh) resources.add(node);
      if (node.isLight&&node.shadow) resources.add(node.shadow);
    });
    for (const resource of resources) resource.dispose();
    renderer.domElement.removeEventListener('webglcontextlost',lost);
    renderer.domElement.removeEventListener('webglcontextrestored',restored);
    renderer.dispose();
    renderer.domElement.remove();
  }
  function retainVictory(){
    if(!cinematic||reduced.matches||!lastFrame?.done||released||container.dataset.contextLost)return null;
    retained=true;observer.disconnect();
    renderer.domElement.removeEventListener('webglcontextlost',lost);
    renderer.domElement.removeEventListener('webglcontextrestored',restored);
    return {renderer,scene,camera,look:look.clone(),arena,asset,finishLighting:finishShaders?.lighting,frame:lastFrame,rect:renderer.domElement.getBoundingClientRect(),release};
  }
  return { draw,dispose,reduceQuality,retainVictory };
}
