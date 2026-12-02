import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkin } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp, mix, smooth, GO, SILKS } from './playback.mjs';
import {christmasHat} from './christmas';
import {horseAppearances,coatMark} from './horse-appearance.mjs';
import {createSecondaryMotion} from './horse-motion.mjs';
const MODEL_SCALE = .895;

function gaitTime(time, id, progress, duration) {
  return (time * (.79 + id * .014) + progress * .033 + id * duration * .21) % duration;
}

let horseBytes;
export function preloadRacehorse(){
  horseBytes??=fetch(import.meta.env.BASE_URL+'broadcast/racehorse.glb').then(response=>{if(!response.ok)throw Error('Horse model unavailable');return response.arrayBuffer();}).catch(error=>{horseBytes=null;throw error;});
  return horseBytes;
}
export async function loadRacehorse() {
  // Cache bytes, not disposable scene resources. Every view owns its own model.
  const bytes=await preloadRacehorse();
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.slice(0),import.meta.env.BASE_URL+'broadcast/');
  const gallop = THREE.AnimationClip.findByName(gltf.animations, 'Gallop');
  const idle = THREE.AnimationClip.findByName(gltf.animations, 'Idle');
  if (!gallop || !idle) throw new Error('The racehorse is missing an animation.');
  return { model: gltf.scene, gallop, idle };
}

export function makeRacehorseFactory(T, asset, letterCanvas,theme='classic',appearanceSeed='the-track') {
  const appearances=horseAppearances(appearanceSeed);
  function recolor(geometry, profile, hair=false) {
    const source = geometry.getAttribute('color');
    if (!source) return geometry;
    const result = new T.BufferGeometry();
    result.setIndex(geometry.index);
    Object.entries(geometry.attributes).forEach(([name, value]) => result.setAttribute(name, value));
    result.groups = geometry.groups.map(group => ({ ...group }));
    result.boundingBox = geometry.boundingBox;
    result.boundingSphere = geometry.boundingSphere;
    const target = new T.Color(hair?profile.mane:profile.body),ivory=new T.Color('#eee6d5'),spot=new T.Color('#3b3029');
    const positions=geometry.getAttribute('position');
    const rgb = new Float32Array(source.count * 3);
    for (let i = 0; i < source.count; i++) {
      const r = source.getX(i), g = source.getY(i), b = source.getZ(i);
      const luma = .2126 * r + .7152 * g + .0722 * b;
      const shade = clamp(.62 + luma * .8,.62,1.12);
      const {white,dark}=hair?{white:0,dark:0}:coatMark(profile,positions.getX(i),positions.getY(i),positions.getZ(i));
      rgb[i * 3] = mix(mix(target.r,ivory.r,white),spot.r,dark)*shade;
      rgb[i * 3 + 1] = mix(mix(target.g,ivory.g,white),spot.g,dark)*shade;
      rgb[i * 3 + 2] = mix(mix(target.b,ivory.b,white),spot.b,dark)*shade;
    }
    result.setAttribute('color', new T.BufferAttribute(rgb, 3));
    return result;
  }

  return id => {
    const model = cloneSkin(asset.model);
    model.userData.appearance=appearances[id];
    model.rotation.y = Math.PI / 2;
    model.scale.setScalar(MODEL_SCALE);
    const number = new T.CanvasTexture(letterCanvas(String(id + 1), SILKS[id], id === 1 || id === 2 ? '#211b17' : '#fff0d6', 128, 128, SILKS[id]));
    number.colorSpace = T.SRGBColorSpace;
    number.flipY = false;
    const hairTime={value:0},hairEnergy={value:0};
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (mesh.isSkinnedMesh) mesh.frustumCulled = false;
      const material = mesh.material;
      if (material.name === 'Coat'||material.name==='Hair') {
        mesh.geometry = recolor(mesh.geometry,appearances[id],material.name==='Hair');
        mesh.material=material.clone();mesh.material.roughness=material.name==='Hair'?.87:.72;
        if(material.name==='Hair'){
          // Tiny mane flutter in the vertex shader; no per-frame mesh rebuild.
          mesh.material.onBeforeCompile=shader=>{
            shader.uniforms.hairTime=hairTime;shader.uniforms.hairEnergy=hairEnergy;
            shader.vertexShader='uniform float hairTime; uniform float hairEnergy;\n'+shader.vertexShader;
            shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat maneMask = smoothstep(0.1, 0.6, position.z) * smoothstep(1.35, 1.7, position.y);\ntransformed.x += sin(hairTime * 11.0 + position.z * 12.0 + position.y * 5.0) * maneMask * hairEnergy * 0.018;');
          };
          mesh.material.customProgramCacheKey=()=> 'track-mane-v1';
        }
      } else if (material.name === 'Cloth_Blue') {
        mesh.material = material.clone();
        mesh.material.color.set(SILKS[id]);
      } else if (material.name === 'Number') {
        mesh.material = material.clone();
        mesh.material.map = number;
        mesh.material.color.set('#ffffff');
      }
    });
    if(theme==='christmas')model.getObjectByName('Head')?.add(christmasHat(T,id%2===1));
    const spine = model.getObjectByName('Spine');
    const head=model.getObjectByName('Head');
    const tails=['Tail1','Tail2','Tail3','Tail4'].map(name=>model.getObjectByName(name));
    const ears=['Ear_L','Ear_R'].map(name=>model.getObjectByName(name));
    const secondary=createSecondaryMotion(tails,ears,id);
    const hoofBones=['Front_Hoof_L','Front_Hoof_R','Hind_Hoof_L','Hind_Hoof_R'].map(name=>model.getObjectByName(name));
    const hoofPoints=hoofBones.map(()=>new T.Vector3());
    const mixer = new T.AnimationMixer(model);
    const gallop = mixer.clipAction(asset.gallop).play();
    const idle = mixer.clipAction(asset.idle).play();
    const seat = new T.Vector3();
    function sample(time, progress, rider, launched,detail={}) {
      const blend = detail.blend??(launched?1:0),reduced=Boolean(detail.reduced);
      idle.setEffectiveWeight(1-blend);
      gallop.setEffectiveWeight(blend);
      const moment=gaitTime(time,id,progress,asset.gallop.duration);
      secondary.reset();
      idle.time=(time*.85+id*.19)%asset.idle.duration;gallop.time=moment;mixer.update(0);
      secondary.apply(time,blend,reduced);
      hairTime.value=time+id*.7;hairEnergy.value=reduced?0:.12+blend*.88;
      model.updateWorldMatrix(true, true);
      if(spine){
        spine.getWorldPosition(seat);
        model.parent.worldToLocal(seat);
        rider.position.set(seat.x + .033, seat.y + .276, seat.z);
      }
      return moment/asset.gallop.duration;
    }
    function feet(){
      hoofBones.forEach((bone,i)=>{if(bone)hoofPoints[i].set(0,-.14,.04).applyMatrix4(bone.matrixWorld);});
      return hoofPoints;
    }
    function bitPoint(side,target){return head?target.set(-side*.075,-.19,.16).applyMatrix4(head.matrixWorld):target.set(1.2,1.6,side*.12);}
    return { model, sample,feet,bitPoint };
  };
}
