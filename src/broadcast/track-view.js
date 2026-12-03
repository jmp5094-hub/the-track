import * as THREE from 'three';
import { buildArena } from './arena';
import { loadRacehorse, makeRacehorseFactory,preloadRacehorse } from './racehorse';
import { dirtTexture, letterTexture, shadowTexture } from './textures';
import { shotAt,cameraBlend } from './playback.mjs';
import {raceTheme} from '../../functions/race-theme.mjs';
export const preloadTrackView=preloadRacehorse;

export async function createTrackView(container,{theme='classic',appearanceSeed}={}) {
  theme=raceTheme(theme);
  const asset = await loadRacehorse();
  const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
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
  let lastTime;
  const look=new THREE.Vector3(),target=new THREE.Vector3(),aim=new THREE.Vector3();
  // Compile the horse/gate materials behind the loading screen, not mid-dolly.
  try{await renderer.compileAsync(scene,camera);}catch(error){dispose();throw error;}
  function draw(frame) {
    if (container.dataset.contextLost) return false;
    const shot = shotAt(frame,camera.aspect,reduced.matches);
    target.set(...shot.from);aim.set(...shot.at);
    const amount=cameraBlend(frame,lastTime,reduced.matches);lastTime=frame.sceneTime;
    camera.position.lerp(target,amount);look.lerp(aim,amount);camera.lookAt(look);
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
    arena.pose({...frame,time:frame.sceneTime},true,reduced.matches);
    renderer.render(scene,camera);
  }
  function reduceQuality(){
    const ratio=Math.max(.75,renderer.getPixelRatio()-.25);
    if(ratio===renderer.getPixelRatio())return;
    renderer.setPixelRatio(ratio);container.dataset.renderScale=String(ratio);
  }
  function dispose() {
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
    });
    for (const resource of resources) resource.dispose();
    renderer.domElement.removeEventListener('webglcontextlost',lost);
    renderer.domElement.removeEventListener('webglcontextrestored',restored);
    renderer.dispose();
    renderer.domElement.remove();
  }
  return { draw,dispose,reduceQuality };
}
