import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {SILKS} from '../playback.mjs';
import {horseAppearances,coatMark} from '../horse-appearance.mjs';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,v)=>{const x=clamp((v-a)/(b-a));return x*x*(3-2*x)};
/* Colours and markings come from the site's stable (horse-appearance.mjs). This adds
   what a racing coat needs on top: darker points on the legs and muzzle, and a sheen. */
const POINTS={Bay:'#1b1412','Bay pinto':'#231815','Seal brown':'#15100e',Buckskin:'#211b17',Black:'#141314','Silver grey':'#4a4e52','Steel grey':'#2b2f33','Blue roan':'#24292d'};
const SHEEN={Black:'#b9c4e0','Seal brown':'#e0a57c','Silver grey':'#e8f0ff','Steel grey':'#cfdcf0','Blue roan':'#cddaf0',Cremello:'#fff0d2',Palomino:'#ffe3a8'};
export function racingCoat(profile){
  const body=new T.Color(profile.body),points=POINTS[profile.name];
  return {...profile,points:points||'#'+body.clone().multiplyScalar(.62).getHexString(),dark:Boolean(points),sheen:SHEEN[profile.name]||'#'+body.clone().lerp(new T.Color('#ffd0a0'),.55).getHexString()};
}
const hash=(x,y,z)=>{const s=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return s-Math.floor(s)};
const noise=(x,y,z)=>{const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),f=x-i,g=y-j,h=z-k,s=t=>t*t*(3-2*t),u=s(f),v=s(g),w=s(h),l=(a,b,c)=>hash(i+a,j+b,k+c);return mix(mix(mix(l(0,0,0),l(1,0,0),u),mix(l(0,1,0),l(1,1,0),u),v),mix(mix(l(0,0,1),l(1,0,1),u),mix(l(0,1,1),l(1,1,1),u),v),w)};
/* how far each point sits in a hollow between muscles, measured on the model itself */
function hollows(g,rounds){const P=g.attributes.position,N=g.attributes.normal,I=g.index.array,n=P.count,id=new Int32Array(n),key=new Map();let m=0;const p=[];
  for(let i=0;i<n;i++){const k=P.getX(i).toFixed(4)+P.getY(i).toFixed(4)+P.getZ(i).toFixed(4);let q=key.get(k);if(q===undefined){q=m++;key.set(k,q);p.push(P.getX(i),P.getY(i),P.getZ(i))}id[i]=q}
  let a=Float32Array.from(p);const o=a.slice(),cnt=new Float32Array(m);const edges=new Int32Array(I.length*2);let e=0;for(let i=0;i<I.length;i+=3)for(let j=0;j<3;j++){edges[e++]=id[I[i+j]];edges[e++]=id[I[i+(j+1)%3]]}
  for(let r=0;r<rounds;r++){const b=new Float32Array(m*3);cnt.fill(0);for(let i=0;i<e;i+=2){const x=edges[i],y=edges[i+1];for(let q=0;q<3;q++){b[x*3+q]+=a[y*3+q];b[y*3+q]+=a[x*3+q]}cnt[x]++;cnt[y]++}for(let i=0;i<m;i++)for(let q=0;q<3;q++)b[i*3+q]=cnt[i]?b[i*3+q]/cnt[i]*.6+a[i*3+q]*.4:a[i*3+q];a=b}
  const out=new Float32Array(n);for(let i=0;i<n;i++){const q=id[i]*3;out[i]=(a[q]-o[q])*N.getX(i)+(a[q+1]-o[q+1])*N.getY(i)+(a[q+2]-o[q+2])*N.getZ(i)}return out}
function trim(g,keep){const I=g.index.array,out=[];for(let i=0;i<I.length;i+=3)if(keep(I[i])&&keep(I[i+1])&&keep(I[i+2]))out.push(I[i],I[i+1],I[i+2]);const r=g.clone();r.setIndex(out);return r}
const nearest=(g,x,y,z)=>{const P=g.attributes.position;let b=0,d=1e9;for(let i=0;i<P.count;i++){const e=(P.getX(i)-x)**2+(P.getY(i)-y)**2+(P.getZ(i)-z)**2;if(e<d){d=e;b=i}}return b};
export function makeSteeds(asset,letter,appearanceSeed,low=false){
  const appearances=horseAppearances(appearanceSeed);
  let caves,fine;const parts={};asset.model.traverse(m=>{if(m.isMesh)parts[m.material.name]=m});
  caves=hollows(parts.Coat.geometry,26);fine=hollows(parts.Coat.geometry,5);
  const coat0=parts.Coat.geometry,lea=parts.Leather_Black.geometry,P=lea.attributes.position;
  parts.Steel.geometry=trim(parts.Steel.geometry,i=>parts.Steel.geometry.attributes.position.getY(i)>.15);
  parts.Leather_Black.geometry=trim(lea,i=>!(Math.abs(P.getX(i))>.085&&P.getZ(i)>-.135&&P.getZ(i)<-.085&&P.getY(i)<.35&&P.getY(i)>.05));
  const pick={seat:['Leather_Black',nearest(parts.Leather_Black.geometry,0,.36,-.2)],rump:['Coat',nearest(coat0,-.19,.27,-.66)]};
  function paint(c,hair){const src=(hair?parts.Hair:parts.Coat).geometry,g=new T.BufferGeometry();g.setIndex(src.index);for(const k in src.attributes)g.setAttribute(k,src.attributes[k]);g.boundingSphere=src.boundingSphere;g.boundingBox=src.boundingBox;
    const p=src.attributes.position,s=src.attributes.color,o=new Float32Array(p.count*3),body=new T.Color(c.body),pts=new T.Color(c.points),mane=new T.Color(c.mane),white=new T.Color('#e9e2d6'),pink=new T.Color('#a8857c'),q=new T.Color(),spot=new T.Color('#3b3029');
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),l=.2126*s.getX(i)+.7152*s.getY(i)+.0722*s.getZ(i);
      if(hair){q.copy(mane).multiplyScalar(.72+.7*l+.3*noise(x*60,y*14,z*60))}
      else{q.copy(body);const top=ss(.12,.42,y)*ss(-1,-.2,-Math.abs(z+.2));q.lerp(pts,.2*top);const n=noise(x*9+4,y*9,z*9);q.multiplyScalar(.9+.2*n);
        if(c.pattern==='dapple'||c.pattern==='roan'){const d=noise(x*30+c.seed,y*30,z*30);
          if(c.pattern==='dapple'){q.lerp(white,.45*ss(.52,.74,d)*ss(-.42,-.05,y)*(1-ss(.55,.75,z)*.6));q.lerp(pts,.3*(1-ss(.2,.4,d)))}else q.lerp(white,.26*noise(x*120,y*120,z*120)*ss(-.4,-.1,y)*(1-ss(.6,.75,z)))}
        const leg=c.dark?.96:.45;q.lerp(pts,leg*(1-ss(-.42,-.2,y+.07*n)));q.lerp(pts,(c.dark?.8:.35)*ss(.885,.965,z)*ss(-.1,.3,y));q.lerp(pts,.4*ss(.6,.66,y));
        const mark=coatMark(c.pattern==='dapple'||c.pattern==='roan'?{...c,pattern:'solid'}:c,x,y,z);q.lerp(white,mark.white);q.lerp(spot,mark.dark);
        if(z>.965)q.lerp(pink,.25);
        q.multiplyScalar(clamp(1-caves[i]*30-fine[i]*60,.5,1.28)*(.8+.42*l))}
      o[i*3]=q.r;o[i*3+1]=q.g;o[i*3+2]=q.b}
    g.setAttribute('color',new T.BufferAttribute(o,3));return g}
  return id=>{const c=racingCoat(appearances[id]),model=clone(asset.model),mesh={},ht={value:0},he={value:0};model.rotation.y=Math.PI/2;model.scale.set(.86,.905,.93);
    const num=new T.CanvasTexture(letter(String(id+1),'#f7f2e6','#15120f',128,128,'#f7f2e6'));num.colorSpace=T.SRGBColorSpace;num.flipY=false;
    let hide;model.traverse(m=>{if(!m.isMesh)return;m.frustumCulled=false;const s=m.material,k=s.name;mesh[k]=m;
      if(k==='Coat'){m.geometry=paint(c);hide=m.material=new T.MeshPhysicalMaterial({name:k,map:s.map,normalMap:s.normalMap,normalScale:new T.Vector2(1.5,1.5),vertexColors:true,roughness:.46,clearcoat:.28,clearcoatRoughness:.42,sheen:low?0:.55,sheenRoughness:.38,sheenColor:new T.Color(c.sheen).multiplyScalar(.5)})}
      else if(k==='Hair'){m.geometry=paint(c,true);m.material=new T.MeshPhysicalMaterial({name:k,map:s.map,normalMap:s.normalMap,vertexColors:true,side:T.DoubleSide,roughness:.5,sheen:low?0:.4,sheenRoughness:.3,sheenColor:new T.Color(c.sheen).multiplyScalar(.35)});
        m.material.onBeforeCompile=h=>{h.uniforms.ht=ht;h.uniforms.he=he;h.vertexShader='uniform float ht,he;\n'+h.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat mk=smoothstep(.1,.5,position.z)*smoothstep(1.3,1.65,position.y);float tk=smoothstep(-.9,-1.4,position.z);transformed.x+=sin(ht*13.+position.z*11.+position.y*6.)*mk*he*.035+sin(ht*9.+position.z*7.)*tk*he*.05;transformed.y+=sin(ht*13.+position.z*9.)*mk*he*.02;transformed.z-=mk*he*.03;')};m.material.customProgramCacheKey=()=>'steed-mane'}
      else{m.material=s.clone();if(k==='Cloth_Blue')m.material.color.set(SILKS[id]);if(k==='Number'){m.material.map=num;m.material.color.set('#fff')}if(k==='Eye_Brown')m.material.roughness=.05;if(k==='Wool')m.material.color.set(id%2?'#f1ece0':SILKS[id])}});
    const B=n=>model.getObjectByName(n),bones=['Neck1','Neck2','Neck3','Head','Jaw','Tail1','Tail2','Tail3','Tail4','Ear_L','Ear_R','Chest'].map(B),base=bones.map(b=>b.quaternion.clone()),[n1,n2,n3,head,jaw,t1,t2,t3,t4,eL,eR]=bones;
    const mixer=new T.AnimationMixer(model),G=mixer.clipAction(asset.gallop).play(),I=mixer.clipAction(asset.idle).play(),D=asset.gallop.duration,hoof=['Front_Hoof_L','Front_Hoof_R','Hind_Hoof_L','Hind_Hoof_R'].map(B),pt=hoof.map(()=>new T.Vector3());
    function sample(time,run,e,tired){bones.forEach((b,i)=>b.quaternion.copy(base[i]));I.setEffectiveWeight(1-run);G.setEffectiveWeight(run);const t=(time*(.8+id*.012)+id*D*.31)%D,ph=t/D;I.time=(time*.85+id*.4)%asset.idle.duration;G.time=t;mixer.update(0);bones.forEach((b,i)=>base[i].copy(b.quaternion));
      const s=Math.sin(ph*Math.PI*2),k=run;// racing outline: neck stretched low, nose out, nodding with the stride
      n1.rotateX(k*(.17+.05*e+.05*s));n2.rotateX(k*(.1+.03*s));n3.rotateX(k*(.02+.03*s));head.rotateX(-k*(.2+.05*e+.05*s));jaw?.rotateX(k*(.04+.05*tired+.03*e));
      [t1,t2,t3,t4].forEach((b,i)=>{b?.rotateX(k*(.1-.03*i)*(1+.4*e));b?.rotateY(.07*Math.sin(time*(k>.5?6:1.4)+id*1.6-i*.7))});
      eL.rotateX(-k*(.35+.45*e)+.1*Math.sin(time*.9+id));eR.rotateX(-k*(.35+.45*e)+.1*Math.sin(time*.7+id+2));
      hide.roughness=mix(.46,.27,tired);hide.clearcoat=mix(.28,.7,tired);ht.value=time+id*.7;he.value=.1+k*.9;model.updateWorldMatrix(true,true);return ph}
    const at=(k,o)=>{const[n,i]=pick[k];mesh[n].getVertexPosition(i,o);return o.applyMatrix4(mesh[n].matrixWorld)};
    return{model,sample,at,name:c.name,bit:(s,o)=>o.set(-s*.075,-.19,.16).applyMatrix4(head.matrixWorld),nose:o=>o.set(0,-.16,.3).applyMatrix4(head.matrixWorld),feet:()=>{hoof.forEach((b,i)=>pt[i].set(0,-.14,.04).applyMatrix4(b.matrixWorld));return pt}}}}
