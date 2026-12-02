import {dirtTexture,snowTrackTexture,letterTexture} from './textures';

// One small procession set, faded behind the same horse as the podium appears.
export function createVictoryScenery(T,scene,theme){
  const root=new T.Group();root.name='VictoryRail';scene.add(root);
  const materials=[],box=new T.BoxGeometry(1,1,1),sphere=new T.SphereGeometry(1,10,7),dummy=new T.Object3D();
  const mat=(color,rest={})=>{const m=new T.MeshStandardMaterial({color,roughness:.9,transparent:true,...rest});materials.push(m);return m;};
  const add=(g,m,x,y,z,sx,sy,sz)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);root.add(o);return o;};
  const dirt=new T.CanvasTexture(theme==='christmas'?snowTrackTexture(dirtTexture()):dirtTexture());dirt.colorSpace=T.SRGBColorSpace;dirt.wrapS=dirt.wrapT=T.RepeatWrapping;dirt.repeat.set(8,2);
  const ground=add(box,mat(theme==='christmas'?'#d5dedf':'#d1a283',{map:dirt}),-4,-.07,0,30,.12,7);ground.receiveShadow=true;
  const rail=mat('#dccdab'),wood=mat('#493d31'),seat=mat('#4d5548');
  for(const y of [.55,.95])add(box,rail,-4,y,-2.6,30,.06,.07);
  for(let x=-18;x<=10;x+=2.5)add(box,rail,x,.55,-2.6,.075,1.1,.075);
  for(let row=0;row<3;row++){add(box,wood,-4,.2+row*.48,-3.6-row*.65,30,.25,.6);add(box,seat,-4,.45+row*.48,-3.6-row*.65,30,.08,.36);}
  const count=54,clothes=mat('#ffffff'),skin=mat('#ffffff'),fans=new T.InstancedMesh(sphere,clothes,count*3),heads=new T.InstancedMesh(sphere,skin,count);
  fans.instanceMatrix.setUsage(T.DynamicDrawUsage);heads.instanceMatrix.setUsage(T.DynamicDrawUsage);fans.frustumCulled=heads.frustumCulled=false;root.add(fans,heads);
  const colors=['#334d45','#9b714d','#b49c70','#7a5347','#53575d'];
  for(let i=0;i<count;i++){for(let limb=0;limb<3;limb++)fans.setColorAt(i*3+limb,new T.Color(colors[i%colors.length]));heads.setColorAt(i,new T.Color(['#bd9473','#805e48','#a8795a'][i%3]));}
  const sign=new T.CanvasTexture(letterTexture('THE TRACK','#1a3026','#dfc48e',512,128,'#9d8150'));sign.colorSpace=T.SRGBColorSpace;
  add(box,mat('#ffffff',{map:sign}),-3,1.05,-3.1,2.7,.68,.035);
  let last=-1;
  function update(time,opacity,reduced){
    root.visible=opacity>.001;if(!root.visible)return;
    for(const material of materials){material.opacity=opacity;material.depthWrite=opacity>.98;}
    const tick=Math.floor(time*24);if(tick===last)return;last=tick;
    for(let i=0;i<count;i++){
      const row=Math.floor(i/18),x=-16+(i%18)*1.4,y=.86+row*.48,z=-3.5-row*.65,wave=reduced?0:Math.sin(time*3.2+i*1.7);
      dummy.rotation.set(0,0,0);dummy.position.set(x,y,z);dummy.scale.set(.14,.28,.12);dummy.updateMatrix();fans.setMatrixAt(i*3,dummy.matrix);
      dummy.position.y+=.36;dummy.scale.set(.105,.12,.1);dummy.updateMatrix();heads.setMatrixAt(i,dummy.matrix);
      for(let side=-1;side<=1;side+=2){const a=side*(1.9+wave*.22);dummy.rotation.z=a;dummy.position.set(x+side*.16+Math.sin(a)*.14,y+.1-Math.cos(a)*.14,z);dummy.scale.set(.043,.18,.045);dummy.updateMatrix();fans.setMatrixAt(i*3+(side===-1?1:2),dummy.matrix);}
    }
    fans.instanceMatrix.needsUpdate=true;heads.instanceMatrix.needsUpdate=true;
  }
  return {root,update};
}
