import * as THREE from 'three';

export function createFinishLights(scene){
  const lights=new THREE.Group();scene.add(lights);
  lights.add(new THREE.HemisphereLight('#fff0d4','#405647',2));
  const key=new THREE.SpotLight('#ffe2ac',85,30,Math.PI/5,.7,1.2);
  key.position.set(1,7,3);key.target.position.set(0,.7,0);
  key.castShadow=true;key.shadow.mapSize.set(512,512);key.shadow.bias=-.001;
  lights.add(key,key.target);
  const rim=new THREE.DirectionalLight('#d7eddf',2.3);rim.position.set(-3,3,-3);lights.add(rim);
  return {lights,key};
}

export function cloneFinishMaterial(material){
  const copy=material.clone();
  copy.onBeforeCompile=material.onBeforeCompile;copy.customProgramCacheKey=material.customProgramCacheKey;
  return copy;
}

// Compile and draw the finish shader variants while the initial loading cover
// is up. Keep their materials alive so Three retains the GPU programs. No race
// pose, camera, result or source material is changed by this separate scene.
export async function warmFinishLighting(renderer,source,horse){
  const scene=source.clone(true),materials=new Set(),instances=[];
  const copyMaterials=(root,transparent)=>{const copiesBySource=new Map();root.traverse(node=>{
    if(node.isInstancedMesh)instances.push(node);
    if(!node.material)return;
    const copies=[node.material].flat().map(original=>{
      if(copiesBySource.has(original))return copiesBySource.get(original);
      const copy=cloneFinishMaterial(original);if(transparent)copy.transparent=true;
      materials.add(copy);copiesBySource.set(original,copy);return copy;
    });
    node.material=Array.isArray(node.material)?copies:copies[0];
    node.frustumCulled=false;
  });};
  copyMaterials(scene,true);
  const runner=horse.clone(true);copyMaterials(runner,false);
  runner.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}});scene.add(runner);
  const lighting=createFinishLights(scene),{key}=lighting;
  const podiumMaterial=new THREE.MeshStandardMaterial({color:'#233e30',transparent:true,roughness:.9});materials.add(podiumMaterial);
  const geometry=new THREE.CylinderGeometry(2.25,2.32,.15,8),podium=new THREE.Mesh(geometry,podiumMaterial);podium.receiveShadow=true;scene.add(podium);
  const camera=new THREE.PerspectiveCamera(36,1,.1,400);camera.position.set(8,5,12);camera.lookAt(0,1,0);
  scene.background=null;
  const viewport=renderer.getViewport(new THREE.Vector4()),scissor=renderer.getScissor(new THREE.Vector4()),scissorTest=renderer.getScissorTest();
  const enabled=renderer.shadowMap.enabled,type=renderer.shadowMap.type,canvas=renderer.domElement,visibility=canvas.style.visibility;
  let disposed=false;
  const dispose=()=>{if(disposed)return;disposed=true;for(const material of materials)material.dispose();for(const instance of instances)instance.dispose();geometry.dispose();if(lighting.lights.parent===scene)key.shadow.dispose();};
  try{
    canvas.style.visibility='hidden';renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    await renderer.compileAsync(scene,camera);
    // Default framebuffer preserves the screen's color-space shader variant.
    // One pixel also initializes the depth/shadow programs compileAsync omits.
    renderer.setViewport(0,0,1,1);renderer.setScissor(0,0,1,1);renderer.setScissorTest(true);
    renderer.render(scene,camera);
    return {dispose,lighting};
  }catch(error){dispose();throw error;}
  finally{
    renderer.shadowMap.enabled=enabled;renderer.shadowMap.type=type;
    renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);renderer.clear();canvas.style.visibility=visibility;
  }
}
