import * as T from 'three';
import {mergeGeometries as merge} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const L=230,R=74,P=2*L+2*Math.PI*R,SP=2.6,NOSE=1.35;
export const lat=i=>(i-2.5)*1.5;
export function at(s,l=0,o={}){ // counterclockwise oval; l>0 is toward the outside rail
  s=((s%P)+P)%P;const C=Math.PI*R;
  if(s<L){o.x=-L/2+s;o.z=R+l;o.dx=1;o.dz=0;}
  else if(s<L+C){const a=(s-L)/R,n=Math.sin(a),c=Math.cos(a);o.x=L/2+n*(R+l);o.z=c*(R+l);o.dx=c;o.dz=-n;}
  else if(s<2*L+C){o.x=L/2-(s-L-C);o.z=-R-l;o.dx=-1;o.dz=0;}
  else{const a=(s-2*L-C)/R,n=Math.sin(a),c=Math.cos(a);o.x=-L/2-n*(R+l);o.z=-c*(R+l);o.dx=-c;o.dz=n;}
  o.nx=-o.dz;o.nz=o.dx;o.h=Math.atan2(-o.dz,o.dx);return o;
}
const canvas=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c};
export const tex=(w,h,f)=>{const t=new T.CanvasTexture(canvas(w,h,f));t.colorSpace=T.SRGBColorSpace;return t};
const rnd=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647})();
const M=(color,o={})=>new T.MeshStandardMaterial({color,roughness:.95,...o});
function ribbon(a,b,y,mat,step=4,vs=8){
  const n=Math.ceil(P/step),p=[],u=[],ix=[];
  for(let i=0;i<=n;i++){const s=i/n*P;for(const l of[a,b]){const q=at(i===n?0:s,l);p.push(q.x,y,q.z);u.push(s/vs,l/vs);}
    if(i<n){const k=i*2;ix.push(k,k+1,k+3,k,k+3,k+2);}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);g.computeVertexNormals();
  const m=new T.Mesh(g,mat);m.receiveShadow=true;return m;
}
const clampN=v=>Math.max(0,Math.min(1,v));
export const SKY={
  sunny:{top:'#2f69ad',mid:'#8fbce0',low:'#e3e6dc',ground:'#8b8468',fog:'#c3d3d6',far:[110,640],sun:'#ffe9c9',si:3.5,hemi:'#cfe0f6',hi:.8,dirt:'#ffffff',flat:'#fff6e6',clouds:1},
  rain:{top:'#4a565f',mid:'#7c8990',low:'#a2acad',ground:'#565a54',fog:'#87949a',far:[40,330],sun:'#d3e0e8',si:1.15,hemi:'#c8d6de',hi:1.15,dirt:'#8a7565',flat:'#8c9896',clouds:2},
  fog:{top:'#a7b0ae',mid:'#bcc4bf',low:'#c8cdc6',ground:'#969b92',fog:'#bac1bc',far:[16,115],sun:'#fff3dc',si:1.1,hemi:'#e6ebe6',hi:1.2,dirt:'#d3c8bb',flat:'#d0d6d0',clouds:0}};
const NOISE=`float hq(vec2 p){p=fract(p*vec2(.1031,.1137));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float nq(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hq(i),hq(i+vec2(1,0)),f.x),mix(hq(i+vec2(0,1)),hq(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return nq(p)*.5+nq(p*2.03+7.1)*.25+nq(p*4.1+3.7)*.125+nq(p*8.3+1.9)*.0625;}
`;
// Large, soft variation over a repeating texture, so ground never looks tiled.
function ground(material,uniforms,color,rough=''){
  material.onBeforeCompile=h=>{Object.assign(h.uniforms,uniforms);h.vertexShader='varying vec3 vW;\n'+h.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    h.fragmentShader='varying vec3 vW;uniform float uWet,uTime;\n'+NOISE+h.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n'+color).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+rough);};
  material.customProgramCacheKey=()=>color+rough;return material;
}
/* flat cut-outs that always face the camera: distant trees and people */
function cutouts(map,items,cols,rows,shared,motion){
  const g=new T.InstancedBufferGeometry(),q=new T.PlaneGeometry(1,1).translate(0,.5,0);g.index=q.index;g.setAttribute('position',q.attributes.position);g.setAttribute('uv',q.attributes.uv);g.setAttribute('normal',q.attributes.normal);
  const a=new Float32Array(items.length*3),b=new Float32Array(items.length*4),c=new Float32Array(items.length*3);items.forEach((t,i)=>{a.set([t.x,t.y,t.z],i*3);b.set([t.w,t.h,t.p,t.k],i*4);c.set(t.c||[1,1,1],i*3);});
  g.setAttribute('aAt',new T.InstancedBufferAttribute(a,3));g.setAttribute('aS',new T.InstancedBufferAttribute(b,4));g.setAttribute('aC',new T.InstancedBufferAttribute(c,3));g.instanceCount=items.length;
  const m=new T.MeshBasicMaterial({map,alphaTest:.42,side:T.DoubleSide});
  m.onBeforeCompile=h=>{h.uniforms.uTime=shared.uTime;h.uniforms.uHeat=shared.uHeat;h.vertexShader='attribute vec3 aAt,aC;attribute vec4 aS;uniform float uTime,uHeat;varying vec3 vC;\n'+h.vertexShader
    .replace('#include <uv_vertex>',`#include <uv_vertex>\nfloat pose=0.;${motion==='crowd'?'pose=step(1.-uHeat*.72,fract(aS.z*3.7+floor(uTime*2.2+aS.z*9.)*.37));':''}\nvMapUv=vec2((uv.x+aS.w)/${cols}.,(uv.y+${rows>1?'1.-pose':'0.'})/${rows}.);vC=aC;`)
    .replace('#include <project_vertex>',`vec4 mvPosition=viewMatrix*modelMatrix*vec4(aAt,1.);vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;float sway=${motion==='crowd'?'uHeat*.05*sin(uTime*6.+aS.z*20.)':'.012*sin(uTime*.9+aS.z*20.)'}*position.y;float lift=${motion==='crowd'?'uHeat*.16*max(0.,sin(uTime*7.+aS.z*40.))':'0.'};mvPosition.xyz+=vec3((position.x+sway)*aS.x,0.,0.)+up*(position.y*aS.y+lift);gl_Position=projectionMatrix*mvPosition;`);
    h.fragmentShader='varying vec3 vC;\n'+h.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb*=vC;');};
  m.customProgramCacheKey=()=>'cutout'+motion+cols+rows;const mesh=new T.Mesh(g,m);mesh.frustumCulled=false;return mesh;
}
function treeArt(){ // four species side by side
  return tex(2048,640,c=>{
    [[96,26,.40,.33,.40,'#4b3d30'],[84,30,.34,.38,.40,'#5a4a3a'],[108,22,.43,.29,.38,'#43372c'],[90,34,.30,.36,.42,'#54453a']].forEach(([hue,sat,rx,ry,cy,bark],q)=>{
      const W=512,H=640,X0=q*W;c.save();c.beginPath();c.rect(X0+4,0,W-8,H);c.clip();c.strokeStyle=bark;c.lineCap='round';
      const branch=(x,y,a,l,k)=>{const X=x+Math.cos(a)*l,Z=y+Math.sin(a)*l;c.lineWidth=k;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+(X-x)*.4+rnd()*6-3,y+(Z-y)*.5,X,Z);c.stroke();if(k>2.4)for(let i=0;i<3;i++)branch(X,Z,a+(rnd()-.5)*1.45,l*(.62+rnd()*.2),k*.6)};branch(X0+W/2,H,-Math.PI/2,H*.2,20);
      const puffs=Array.from({length:34},()=>{const a=rnd()*6.3,d=Math.pow(rnd(),.55);return[X0+W/2+Math.cos(a)*d*W*rx*.82,H*cy+Math.sin(a)*d*H*ry*.8,W*(.07+rnd()*.075)]});
      for(let pass=0;pass<3;pass++)for(const[x,y,r]of puffs)for(let i=0;i<(pass?300:170);i++){
        const a=rnd()*6.3,d=Math.sqrt(rnd())*r*(pass?1:1.12),px=x+Math.cos(a)*d,py=y+Math.sin(a)*d*.82,rise=clampN(.52-(py-y)/r*.36-(px-x)/r*.24),high=clampN(1-(py/H-.08)/.62),lit=pass===0?0:clampN(rise*.62+high*.42-.2)*(pass===1?.72:1);
        if(pass===2&&lit<.45)continue;c.fillStyle=`hsl(${hue-lit*16+rnd()*14-7},${sat+rnd()*8}%,${11+lit*40+rnd()*6}%)`;const z=pass===0?4.6:1.5+rnd()*2;c.beginPath();c.ellipse(px,py,z,z*.55,rnd()*3.1,0,7);c.fill();}
      c.restore();});});
}
function peopleArt(){ // eight race-goers; top row at ease, bottom row cheering
  const skin=['#e3b594','#b98260','#7c553d','#d6a07a','#5d3f2e','#edc3a3','#a87352','#c98f6c'],wear=[['#f3ead9','#c7a25a'],['#c33f49','#f6efe0'],['#24395c','#d9e3ea'],['#e8b93d','#f7efe0'],['#3d7a5a','#f3dfe2'],['#e59bb0','#fff6ee'],['#2b2d33','#b8343e'],['#6fa3c7','#fdf8ee']];
  return tex(1024,512,c=>{for(let row=0;row<2;row++)for(let i=0;i<8;i++){
    c.save();c.translate(i*128+64,row*256);const[a,b]=wear[i],s=skin[i],dress=i%2===1;c.lineCap='round';
    c.fillStyle=dress?a:'#2d3440';c.beginPath();if(dress){c.moveTo(-20,142);c.lineTo(20,142);c.lineTo(32,226);c.lineTo(-32,226)}else c.rect(-20,150,40,92);c.fill();if(dress){c.strokeStyle=s;c.lineWidth=9;for(const x of[-10,10]){c.beginPath();c.moveTo(x,226);c.lineTo(x,252);c.stroke()}}else{c.fillStyle='#1b1d22';c.fillRect(-2,170,4,80)}
    const g=c.createLinearGradient(-26,0,26,0);g.addColorStop(0,a);g.addColorStop(.55,a);g.addColorStop(1,'#0003');c.fillStyle=a;c.beginPath();c.roundRect(-25,82,50,76,13);c.fill();c.fillStyle=g;c.fill();
    if(!dress){c.fillStyle=b;c.beginPath();c.moveTo(-8,82);c.lineTo(8,82);c.lineTo(0,122);c.fill()}else{c.fillStyle=b;c.fillRect(-24,136,48,7)}
    c.lineWidth=12;c.strokeStyle=a;const arm=(x,p)=>{c.strokeStyle=dress?s:a;c.beginPath();c.moveTo(x,94);for(const[X,Y]of p)c.lineTo(X,Y);c.stroke();const e=p[p.length-1];c.fillStyle=s;c.beginPath();c.arc(e[0],e[1],7,0,7);c.fill()};
    if(row){arm(-24,[[-40,68],[-34+i%3*4,30]]);arm(24,[[42,72],[38-i%4*3,26+i%3*8]]);if(i%3===0){c.fillStyle='#fffdf2';c.fillRect(26,8,20,16)}}else{arm(-25,[[-33,126],[-20,150]]);arm(25,[[34,124],[14+i%2*14,138]])}
    c.fillStyle=s;c.fillRect(-7,68,14,18);c.beginPath();c.ellipse(0,54,17,21,0,0,7);c.fill();c.fillStyle='#0002';c.beginPath();c.ellipse(7,56,10,19,0,0,7);c.fill();
    c.fillStyle=['#3a2a1e','#6b4426','#1d1715','#a77a45','#15110f','#7b3f22','#2a1e18','#8a6238'][i];c.beginPath();c.ellipse(0,42,19,14,0,Math.PI,0);c.fill();if(dress){c.fillRect(-19,42,7,28);c.fillRect(12,42,7,28)}
    if(i!==4&&i!==2){c.fillStyle=b;const w=dress?42:27;c.beginPath();c.ellipse(0,38,w,dress?8:5,dress?-.1:0,0,7);c.fill();c.beginPath();c.ellipse(0,31,17,14,0,Math.PI,0);c.fill();c.fillStyle=a;c.fillRect(-17,30,34,6);if(dress){for(let k=0;k<5;k++){c.fillStyle=k%2?a:'#fff4e6';c.beginPath();c.arc(12+k*4,27-k%2*6,6,0,7);c.fill()}}}
    c.restore();}});
}
export function buildWorld(scene,low){
  const D=new T.Object3D(),shared={uTime:{value:0},uHeat:{value:0},uWet:{value:0}},wrap=(t,srgb=true)=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;if(!srgb)t.colorSpace=T.NoColorSpace;return t};
  /* footing: harrowed sandy loam */
  const soil=relief=>(c,w,h)=>{c.fillStyle=relief?'#808080':'#8d6c50';c.fillRect(0,0,w,h);const K=relief?'0,0,0':'52,33,20',B=relief?'255,255,255':'224,192,156';
    for(let y=0;y<h;y+=7){c.fillStyle=`rgba(${K},${.05+rnd()*.1})`;c.fillRect(0,y+rnd()*3,w,2);c.fillStyle=`rgba(${B},${.04+rnd()*.07})`;c.fillRect(0,y+4,w,1.5)}
    for(let i=0;i<52000;i++){c.fillStyle=`rgba(${rnd()<.5?K:B},${.04+rnd()*.17})`;const q=.8+rnd()*2.2;c.fillRect(rnd()*w,rnd()*h,q*1.3,q)}
    for(let i=0;i<260;i++){const x=rnd()*w,y=rnd()*h,q=2+rnd()*3.5;c.fillStyle=`rgba(${K},.3)`;c.beginPath();c.ellipse(x+1,y+1.5,q,q*.7,rnd()*3,0,7);c.fill();c.fillStyle=`rgba(${B},.32)`;c.beginPath();c.ellipse(x,y,q*.8,q*.5,rnd()*3,0,7);c.fill()}};
  const dirt=ground(M('#fff',{map:wrap(tex(1024,1024,soil(0))),bumpMap:wrap(tex(1024,1024,soil(1)),false),bumpScale:4}),shared,
    `{float a=fbm(vW.xz*.055),b=fbm(vW.xz*.42+9.);diffuseColor.rgb*=.8+.36*a+.22*b;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.68,.66),smoothstep(.5,.62,b)*.5);float pool=smoothstep(.47,.6,fbm(vW.xz*.23+3.))*uWet;diffuseColor.rgb*=1.-.45*pool;}`,
    `{float pool=smoothstep(.47,.6,fbm(vW.xz*.23+3.))*uWet;roughnessFactor=mix(roughnessFactor,.12,pool);}`);
  {const base=dirt.onBeforeCompile;dirt.onBeforeCompile=h=>{base(h);h.fragmentShader=h.fragmentShader.replace('#include <normal_fragment_maps>','vec3 flatN=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,flatN,.94*uWet*smoothstep(.45,.56,fbm(vW.xz*.23+3.))));')};}
  scene.add(ribbon(-6.6,8.2,0,dirt,3,8.5));
  /* turf: fine blades, mown bands, sun-bleached patches */
  const blades=wrap(tex(1024,1024,(c,w,h)=>{c.fillStyle='#4a6d31';c.fillRect(0,0,w,h);for(let i=0;i<120000;i++){const l=rnd();c.strokeStyle=`hsla(${80+rnd()*26},${30+rnd()*18}%,${17+l*26}%,.55)`;c.lineWidth=.8+rnd();const x=rnd()*w,y=rnd()*h;c.beginPath();c.moveTo(x,y);c.lineTo(x+rnd()*5-2.5,y-3-rnd()*6);c.stroke()}}));
  const lawn=(bands,tone)=>ground(M(tone,{map:blades}),shared,`{float a=fbm(vW.xz*.03),b=fbm(vW.xz*.21+4.),c=fbm(vW.xz*1.1);diffuseColor.rgb*=.92+.42*a+.26*b+.24*c;diffuseColor.rgb*=vec3(1.1,1.,.86);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.3,1.16,.78),smoothstep(.46,.66,b)*.42);${bands?`float s=sin(vMapUv.x*${bands});diffuseColor.rgb*=1.+.085*smoothstep(-.12,.12,s)-.0425;`:''}}`);
  scene.add(ribbon(-10.4,-6.6,-.02,lawn(0,'#e9f0dc'),4,5),ribbon(-23.4,-10.4,-.015,lawn(3.1,'#ffffff'),4,5),ribbon(8.2,20.5,-.02,lawn(2.1,'#f1f4e2'),4,5));
  scene.add(ribbon(20.5,33.5,-.03,ground(M('#a49c8f'),shared,'{diffuseColor.rgb*=.78+.4*fbm(vW.xz*.3)+.12*nq(vW.xz*9.);}'),4));
  {const g=new T.PlaneGeometry(1800,1800);g.rotateX(-Math.PI/2);const p=g.attributes.position,u=g.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,p.getX(i)/6,p.getZ(i)/6);const land=new T.Mesh(g,lawn(0,'#eef2dd'));land.position.y=-.1;land.receiveShadow=true;scene.add(land);}
  /* loose tufts soften the foot of both rails */
  {const g=new T.BufferGeometry(),p=[],col=[];for(let k=0;k<5;k++){const a=k*1.26+rnd(),x=Math.cos(a)*.05,z=Math.sin(a)*.05,b=Math.cos(a+1.6)*.012,d=Math.sin(a+1.6)*.012,h=.1+rnd()*.09;p.push(x-b,0,z-d,x+b,0,z+d,x*2.6,h,z*2.6);col.push(.1,.17,.05,.1,.17,.05,.25,.36,.12)}g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    const n=low?1800:9000,m=new T.InstancedMesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),n);for(let i=0;i<n;i++){const out=i%3,q=at(rnd()*P,out?8.32+Math.pow(rnd(),3)*1.5:-6.75-Math.pow(rnd(),3)*1.1);D.position.set(q.x,-.01,q.z);D.rotation.set(0,rnd()*6,0);D.scale.setScalar(.7+rnd()*1.1);D.updateMatrix();m.setMatrixAt(i,D.matrix)}m.frustumCulled=false;scene.add(m);shared.tufts=m.material;}
  /* rails: rounded cap on angled posts, plus the inner turf rail */
  const white=M('#f6f3ea',{roughness:.38}),post=new T.CylinderGeometry(.04,.05,1.12,7);
  for(const[l,tilt]of[[-6.9,.22],[8.5,-.22],[-23.7,.22]]){
    class C extends T.Curve{getPoint(t,v=new T.Vector3()){const q=at(t*P,l);return v.set(q.x,1.08,q.z)}}
    const tube=new T.Mesh(new T.TubeGeometry(new C,520,.085,8,true),white);tube.castShadow=!low;scene.add(tube);const n=Math.floor(P/2.6),posts=new T.InstancedMesh(post,white,n);
    for(let i=0;i<n;i++){const q=at(i*P/n,l);D.position.set(q.x+q.nx*tilt*-.5,.53,q.z+q.nz*tilt*-.5);D.rotation.set(0,q.h,0);D.rotateX(-tilt);D.scale.set(1,1,1);D.updateMatrix();posts.setMatrixAt(i,D.matrix)}posts.castShadow=!low;posts.frustumCulled=false;scene.add(posts);}
  const pole=new T.InstancedMesh(new T.CylinderGeometry(.11,.11,3.4,12),M('#fff',{roughness:.45}),52);
  for(let i=0;i<48;i++){const q=at(Math.floor(i/4)*P/12+20,-7.9);D.position.set(q.x,.42+(i%4)*.84,q.z);D.rotation.set(0,0,0);D.scale.set(1,.247,1);D.updateMatrix();pole.setMatrixAt(i,D.matrix);pole.setColorAt(i,new T.Color(i%2?'#f6f0de':'#1d5a3c'))}pole.count=48;pole.frustumCulled=false;scene.add(pole);
  /* clipped box hedge with seasonal beds in front of the stand */
  const wall=(l,h,mat,vs,s0=0,s1=P,y=0)=>{const n=Math.ceil((s1-s0)/4),p=[],u=[],x=[];for(let i=0;i<=n;i++){const s=s0+i/n*(s1-s0),q=at(s,l);p.push(q.x,y,q.z,q.x,y+h,q.z);u.push(s/vs,0,s/vs,1);if(i<n){const k=i*2;x.push(k,k+1,k+3,k,k+3,k+2)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(x);g.computeVertexNormals();const m=new T.Mesh(g,mat);scene.add(m);return m};
  const leaf=wrap(tex(1024,256,(c,w,h)=>{c.fillStyle='#16290f';c.fillRect(0,0,w,h);for(let i=0;i<26000;i++){const y=rnd()*h,l=(12+24*(1-y/h)+rnd()*13)*.92;c.fillStyle=`hsl(${88+rnd()*24},${28+rnd()*16}%,${l}%)`;c.beginPath();c.ellipse(rnd()*w,y,2+rnd()*2.4,1.1+rnd()*1.2,rnd()*3,0,7);c.fill()}})),hedge=M('#fff',{map:leaf,side:T.DoubleSide});
  scene.add(ribbon(-10.5,-9.5,.72,hedge,4,3.4));wall(-10.5,.72,hedge,3.4);wall(-9.5,.72,hedge,3.4);
  const bloom=wrap(tex(512,128,(c,w,h)=>{c.fillStyle='#2c4a20';c.fillRect(0,0,w,h);for(let i=0;i<5200;i++){const x=rnd()*w,y=rnd()*h,b=((Math.floor(x/w*4+(rnd()-.5)*1.7)%4)+4)%4;c.fillStyle=rnd()<.3?`hsl(${95+rnd()*20},34%,${18+rnd()*16}%)`:[['#f6efe2','#ffffff'],['#c5283d','#e0485a'],['#f2b632','#ffd56a'],['#d9527e','#f3a0b8']][b][rnd()*2|0];c.beginPath();c.arc(x,y,1.4+rnd()*2.1,0,7);c.fill()}})),beds=M('#fff',{map:bloom,side:T.DoubleSide});
  for(const l of[-9.45,-8.7])wall(l,.3,beds,5,30,200);{const g=ribbon(-9.45,-8.7,.3,beds,4,5);const a=g.geometry.index.array,keep=[];for(let i=0;i<a.length;i+=6){const s=i/6*4;if(s>28&&s<200)keep.push(...a.slice(i,i+6))}g.geometry.setIndex(keep);scene.add(g);}
  /* water, with a planted bank */
  const lake=new T.Mesh(new T.CircleGeometry(1,72),M('#274653',{roughness:.09,metalness:0}));lake.rotation.x=-Math.PI/2;lake.scale.set(58,19,1);lake.position.set(-48,.0,2);
  ground(lake.material,shared,'{float w=fbm(vW.xz*.18+uTime*.05);diffuseColor.rgb*=.8+.5*w;}');const compile=lake.material.onBeforeCompile;lake.material.onBeforeCompile=h=>{compile(h);h.fragmentShader=h.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n{vec2 q=vW.xz*.9;float e=.06;float a=fbm(q+uTime*.22),b=fbm(q+vec2(e,0.)+uTime*.22),c=fbm(q+vec2(0.,e)+uTime*.22);normal=normalize(normal+(viewMatrix*vec4((a-b)/e*.05,0.,(a-c)/e*.05,0.)).xyz);}')};scene.add(lake);
  {const bank=new T.Mesh(new T.RingGeometry(.985,1.035,90),M('#7d7258'));bank.rotation.x=-Math.PI/2;bank.scale.copy(lake.scale);bank.position.set(-48,.02,2);scene.add(bank);}
  /* trees */
  const trees=[],shade=[],plant=(x,z,h,k)=>{const v=.8+rnd()*.32,w=h*(k===3?.72:.86);trees.push({x,y:-.25,z,w,h,p:rnd(),k,c:[v*(.96+rnd()*.1),v,v*(.92+rnd()*.1)]});shade.push([x,z,w*.52])};
  const count=low?200:430;for(let i=0;i<count;i++){let s;do s=rnd()*P;while(s>-5&&s<L+8&&rnd()<.985);const q=at(s,42+rnd()*rnd()*85);plant(q.x,q.z,10+rnd()*9,Math.floor(rnd()*4))}
  for(let i=0;i<(low?14:30);i++){const a=rnd()*6.3,x=-48+Math.cos(a)*(63+rnd()*5),z=2+Math.sin(a)*(24+rnd()*6);if(Math.abs(z)<44&&!(Math.abs(x-18)<24&&Math.abs(z-2)<26))plant(x,z,6+rnd()*4,3)}
  for(let i=0;i<(low?12:26);i++){const x=52+rnd()*70,z=-34+rnd()*62;if(Math.hypot(x-18,z-2)>30)plant(x,z,7+rnd()*5,Math.floor(rnd()*4))}
  const wood=cutouts(treeArt(),trees,4,1,shared,'tree');scene.add(wood);
  {const m=new T.InstancedMesh(new T.CircleGeometry(1,20).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#142408',transparent:true,opacity:.36,depthWrite:false}),shade.length);shade.forEach(([x,z,r],i)=>{D.position.set(x+r*.5,.0+(i%7)*.002,z-r*.35);D.rotation.set(0,0,0);D.scale.set(r,1,r*.62);D.updateMatrix();m.setMatrixAt(i,D.matrix)});m.frustumCulled=false;scene.add(m);}
  // continuous wood behind, then soft hills
  const line=wrap(tex(2048,256,(c,w,h)=>{c.clearRect(0,0,w,h);for(let pass=0;pass<3;pass++)for(let i=0;i<120;i++){const x=rnd()*w,r=26+rnd()*40,y=h*.44+rnd()*50+pass*18;for(let j=0;j<150;j++){const a=rnd()*6.3,d=Math.sqrt(rnd())*r,lit=clampN(.5-Math.sin(a)*d/r*.5);c.fillStyle=`hsl(${92+rnd()*18},${20+rnd()*10}%,${11+pass*2+lit*20}%)`;for(const o of[-w,0,w]){c.beginPath();c.ellipse(x+Math.cos(a)*d+o,y+Math.sin(a)*d*.8,4,2.6,rnd()*3,0,7);c.fill()}}}c.fillStyle='#1c2b14';c.fillRect(0,h*.78,w,h*.22)})),woodline=new T.MeshBasicMaterial({map:line,alphaTest:.4,side:T.DoubleSide});wall(136,19,woodline,92,0,P,-1);
  for(const[rad,h,col]of[[520,30,'#6d8a74'],[690,62,'#8ea6b0']]){const n=120,p=[],ix=[];for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,y=h*(.5+.22*Math.sin(a*4+rad)+.13*Math.sin(a*9)+.07*Math.sin(a*21));p.push(Math.cos(a)*rad,-2,Math.sin(a)*rad,Math.cos(a)*rad*1.05,y,Math.sin(a)*rad*1.05);if(i<n){const k=i*2;ix.push(k,k+1,k+2,k+1,k+3,k+2)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();scene.add(new T.Mesh(g,M(col,{side:T.DoubleSide})))}

  /* grandstand: two raked decks, an arcaded clubhouse between them, copper-green roof */
  const G=new T.Group();G.position.set(0,0,R+35);scene.add(G);const parts=new Map(),box=(m,x,y,z,w,h,d,rx=0)=>{const g=new T.BoxGeometry(w,h,d);if(rx)g.rotateX(rx);g.translate(x,y,z);if(!parts.has(m))parts.set(m,[]);parts.get(m).push(g)},shape=(m,g)=>{if(g.index===null)throw Error('indexed');if(!parts.has(m))parts.set(m,[]);parts.get(m).push(g)};
  const stone=M('#d8cfbd'),step=M('#b5ada0'),trim=M('#f4efe3',{roughness:.6}),copper=M('#5d8574',{roughness:.6,metalness:.15}),iron=M('#1f4635',{roughness:.5}),dark=M('#2a2a26');
  const arcade=wrap(tex(512,256,(c,w,h)=>{c.fillStyle='#d6cbb6';c.fillRect(0,0,w,h);for(let i=0;i<5000;i++){c.fillStyle=rnd()<.5?'#0000000a':'#ffffff14';c.fillRect(rnd()*w,rnd()*h,5,2)}for(let i=0;i<4;i++){const x=i*128+64;const g=c.createLinearGradient(0,40,0,230);g.addColorStop(0,'#33505c');g.addColorStop(.55,'#22363d');g.addColorStop(1,'#6b5638');for(const[r,f]of[[50,'#f3ecdd'],[43,g]]){c.fillStyle=f;c.beginPath();c.arc(x,92,r,Math.PI,0);c.lineTo(x+r,232);c.lineTo(x-r,232);c.fill()}c.strokeStyle='#f3ecdd';c.lineWidth=4;c.beginPath();c.moveTo(x,50);c.lineTo(x,232);c.moveTo(x-43,120);c.lineTo(x+43,120);c.moveTo(x-43,176);c.lineTo(x+43,176);c.stroke()}
    for(let i=0;i<2600;i++){const x=rnd()*w,y=h-Math.pow(rnd(),1.7)*110*(1+.6*Math.sin(x*.05));c.fillStyle=`hsl(${95+rnd()*20},32%,${16+rnd()*18}%)`;c.beginPath();c.ellipse(x,y,4,2.6,rnd()*3,0,7);c.fill()}}));
  const LEN=206,N1=12,N2=11;for(let r=0;r<N1;r++)box(step,0,.45+r*.42,r*.86,LEN,.9+r*.02,.9);box(iron,0,1.15,-.75,LEN,.08,.08);
  {const g=new T.PlaneGeometry(LEN,5.4);g.rotateY(Math.PI);g.translate(0,8.1,N1*.86+.1);const u=g.attributes.uv;for(let i=0;i<4;i++)u.setX(i,u.getX(i)*LEN/22);const m=new T.Mesh(g,M('#fff',{map:arcade}));G.add(m);}
  for(let r=0;r<N2;r++)box(step,0,11.2+r*.5,5.4+r*.86,LEN,.6,.9);
  box(trim,0,10.75,4.9,LEN+.6,1.5,.3);box(iron,0,12.0,4.95,LEN,.07,.07);box(stone,0,11,17.5,LEN+2,22,4);
  const swag=wrap(tex(512,96,(c,w,h)=>{c.clearRect(0,0,w,h);for(let i=0;i<4;i++)for(const[r,f]of[[62,'#1f5a3f'],[46,'#f7f1e2'],[30,'#b23a3f']]){c.fillStyle=f;c.beginPath();c.ellipse(i*128+64,2,r,r*1.35,0,0,Math.PI);c.fill()}}));{const g=new T.PlaneGeometry(LEN,1.35);g.rotateY(Math.PI);g.translate(0,10.75,4.72);const u=g.attributes.uv;for(let i=0;i<4;i++)u.setX(i,u.getX(i)*LEN/12);G.add(new T.Mesh(g,M('#fff',{map:swag,transparent:true,alphaTest:.5})));}
  box(copper,0,21.4,9.2,LEN+8,.35,19,.09);box(trim,0,20.35,-.3,LEN+8,.75,.35);box(dark,0,20.7,9,LEN+6,.1,17,.09);
  for(let x=-LEN/2+3;x<=LEN/2;x+=12.5){box(iron,x,10.2,4.6,.34,20.4,.34);box(iron,x,20,2.2,.2,.25,5.4,-.12)}
  for(let i=0;i<7;i++){const x=(i-3)*32,g=new T.CylinderGeometry(.2,2.4,3.2,8);g.translate(x,25.6,9.5);shape(copper,g);box(trim,x,23.1,9.5,2.8,2.4,2.8);box(iron,x,29.6,9.5,.1,5.4,.1)}
  for(const e of[-1,1])for(let k=0;k<3;k++)box(stone,e*(LEN/2+2.2+k*3.4),7.4-k*2.6,9-k*.4,3.6,14.8-k*5.2,17-k*2.5);
  {box(trim,0,24.2,-.4,17,5.2,.8);const g=new T.CylinderGeometry(2.1,2.1,.3,36);g.rotateX(Math.PI/2);g.translate(0,24.4,-.95);shape(iron,g);const f=new T.CylinderGeometry(1.8,1.8,.34,36);f.rotateX(Math.PI/2);f.translate(0,24.4,-.97);shape(M('#fbf7ea',{roughness:.4}),f);box(dark,0,24.9,-1.2,.13,1.1,.05);box(dark,.4,24.4,-1.2,.85,.13,.05)}
  for(const[m,list]of parts){const mesh=new T.Mesh(merge(list),m);mesh.receiveShadow=false;G.add(mesh);list.forEach(g=>g.dispose())}
  /* tents and hospitality on the infield */
  {const cone=new T.ConeGeometry(4.6,3,4);cone.rotateY(Math.PI/4);const n=9,tops=new T.InstancedMesh(cone,M('#fbf8ef',{roughness:.7,side:T.DoubleSide}),n),sides=new T.InstancedMesh(new T.BoxGeometry(6.4,.7,6.4),M('#f3eee0'),n),legs=new T.InstancedMesh(new T.CylinderGeometry(.06,.06,3,6),white,n*4);for(let i=0;i<n;i++){const x=44+i*8.2,z=36;D.rotation.set(0,0,0);D.scale.set(1,1,1);D.position.set(x,5,z);D.updateMatrix();tops.setMatrixAt(i,D.matrix);D.position.y=3.3;D.updateMatrix();sides.setMatrixAt(i,D.matrix);for(let k=0;k<4;k++){D.position.set(x+(k&1?3:-3),1.5,z+(k&2?3:-3));D.updateMatrix();legs.setMatrixAt(i*4+k,D.matrix)}}scene.add(tops,sides,legs);}
  /* race-goers */
  const folk=[],person=(x,y,z,h=1.75)=>{const v=.82+rnd()*.25;folk.push({x,y,z,w:h*.52,h:h*1.08,p:rnd(),k:Math.floor(rnd()*8),c:[v,v,v]})};
  for(let i=0;i<(low?900:3000);i++){const up=rnd()<.45;const r=Math.floor(rnd()*(up?N2:N1)),x=(rnd()-.5)*(LEN-3);up?person(x,11.35+r*.5,R+35+5.4+r*.86):person(x,.85+r*.42,R+35+r*.86)}
  for(let i=0;i<(low?260:1000);i++)person((rnd()-.5)*214,.02,R+21.6+rnd()*rnd()*10);
  for(let i=0;i<(low?30:120);i++)person(40+rnd()*74,.0,30+rnd()*12);
  const crowd=cutouts(peopleArt(),folk,8,2,shared,'crowd');scene.add(crowd);
  /* flags that actually fly */
  const flags=[];for(let i=0;i<7;i++)flags.push([(i-3)*32,31.4,R+44.5,i]);for(let i=0;i<14;i++){const x=36+i*4.9;flags.push([x,7.4,-13,i])}
  {const g=new T.PlaneGeometry(1.9,1.15,10,1).translate(.95,0,0),m=new T.InstancedMesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}),flags.length),poles=new T.InstancedMesh(new T.CylinderGeometry(.05,.07,8,6),white,14);m.material.onBeforeCompile=h=>{h.uniforms.uTime=shared.uTime;h.vertexShader='uniform float uTime;\n'+h.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat fw=position.x*2.6-uTime*7.+instanceMatrix[3][0];transformed.z+=sin(fw)*.16*position.x;transformed.y-=position.x*position.x*.05;')};
    flags.forEach(([x,y,z,i],k)=>{D.position.set(x,y,z);D.rotation.set(0,.5,0);D.scale.setScalar(k<7?1.5:1);D.updateMatrix();m.setMatrixAt(k,D.matrix);m.setColorAt(k,new T.Color(['#1f6a47','#f5eedd','#b5343c','#e0b04a','#2d4f86'][i%5]))});for(let i=0;i<14;i++){D.position.set(36+i*4.9,4,-13);D.rotation.set(0,0,0);D.scale.set(1,1,1);D.updateMatrix();poles.setMatrixAt(i,D.matrix)}m.frustumCulled=false;scene.add(m,poles);}

  /* infield board shows the live order, on both faces */
  const face=document.createElement('canvas');face.width=1024;face.height=512;const bt=new T.CanvasTexture(face);bt.colorSpace=T.SRGBColorSpace;bt.anisotropy=4;
  const tote=new T.Group();tote.position.set(18,0,2);scene.add(tote);
  for(const f of[1,-1]){const m=new T.Mesh(new T.PlaneGeometry(28,14),new T.MeshBasicMaterial({map:bt}));m.position.set(0,10.5,f*.7);if(f<0)m.rotation.y=Math.PI;tote.add(m)}
  for(const[x,y,w,h,m,d]of[[0,10.5,29.4,15.2,iron,1.2],[-10,1.6,1.6,4,stone,1.6],[10,1.6,1.6,4,stone,1.6],[0,18.6,30.4,.8,trim,1.8],[0,2.7,30.4,.5,trim,1.8]]){const b=new T.Mesh(new T.BoxGeometry(w,h,d),m);b.position.set(x,y,0);tote.add(b)}
  {const bed=new T.Mesh(new T.CircleGeometry(1,48),beds);bed.rotation.x=-Math.PI/2;bed.scale.set(18,4.2,1);bed.position.set(0,.04,0);tote.add(bed);}
  function board(rows,title){const c=face.getContext('2d');c.fillStyle='#0c1712';c.fillRect(0,0,1024,512);c.fillStyle='#e9cf96';c.font='600 46px Georgia';c.textBaseline='middle';{let q=46;while(q>24&&c.measureText(title).width>950){q-=2;c.font='600 '+q+'px Georgia'}}c.fillText(title,34,46);
    rows.forEach((r,i)=>{const y=112+i*70;c.fillStyle=r.color;c.fillRect(34,y-28,56,56);c.fillStyle='#122018';c.font='700 44px sans-serif';c.textAlign='center';c.fillText(r.n,62,y+2);c.textAlign='left';c.fillStyle='#f5efdc';{let q=44;while(q>22&&c.measureText(r.name).width>640){q-=2;c.font='700 '+q+'px sans-serif'}}c.fillText(r.name,112,y+2);c.font='700 44px sans-serif';c.textAlign='right';c.fillStyle='#ffc861';c.fillText(r.v,990,y+2);c.textAlign='left'});bt.needsUpdate=true}

  /* hoofprints left by this race */
  const PR=low?260:900,print=new T.InstancedMesh(new T.PlaneGeometry(.3,.26).rotateX(-Math.PI/2),new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity:.5,polygonOffset:true,polygonOffsetFactor:-2,map:tex(64,64,c=>{c.strokeStyle='#24150c';c.lineWidth=13;c.lineCap='round';c.beginPath();c.arc(34,32,17,-2.2,2.2);c.stroke();c.fillStyle='#24150c66';c.beginPath();c.arc(32,32,16,0,7);c.fill()})}),PR);let stamp=0;print.count=0;print.frustumCulled=false;scene.add(print);
  function hoof(x,z,h){D.position.set(x,.012,z);D.rotation.set(0,h+(rnd()-.5)*.4,0);D.scale.setScalar(.85+rnd()*.35);D.updateMatrix();print.setMatrixAt(stamp++%PR,D.matrix);print.count=Math.min(PR,stamp);print.instanceMatrix.needsUpdate=true}

  /* sky and light */
  const U={top:{value:new T.Color},mid:{value:new T.Color},low:{value:new T.Color},ground:{value:new T.Color},glow:{value:1},cover:{value:1},uTime:shared.uTime};
  const sky=new T.Mesh(new T.SphereGeometry(850,40,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:U,vertexShader:'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec3 v;uniform vec3 top,mid,low,ground;uniform float glow,cover,uTime;\n'+NOISE+`
    void main(){vec3 d=normalize(v);float y=d.y;vec3 c=mix(low,mid,smoothstep(0.,.17,y));c=mix(c,top,smoothstep(.1,.62,y));vec3 sd=normalize(vec3(-.66,.5,.36));float s=max(dot(d,sd),0.);
    if(y>0.&&cover>.0){vec2 q=d.xz/(y+.16)*1.15+uTime*.002;float k=fbm(q+fbm(q*1.7)*.35),e=fbm(q+vec2(-.07,.05)+fbm(q*1.7)*.35);float a=smoothstep(cover>1.5?.3:.485,cover>1.5?.6:.66,k)*smoothstep(.015,.14,y);float lit=clamp(.62+(k-e)*5.,0.,1.);vec3 cloud=cover>1.5?mix(mid*.72,low,lit):mix(mix(mid,vec3(.66,.72,.79),.6),vec3(1.,.985,.95),lit);c=mix(c,cloud,a*.92);}
    c+=glow*(vec3(1.,.86,.62)*pow(s,9.)*.16+vec3(1.,.95,.82)*pow(s,700.)*2.);c=mix(c,ground,smoothstep(0.,-.05,y));gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    }`}));scene.add(sky);
  const hemi=new T.HemisphereLight('#fff','#6f6a44',1.2),sun=new T.DirectionalLight('#fff',3);sun.castShadow=!low;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-28,right:28,top:24,bottom:-24,near:1,far:150});sun.shadow.bias=-.0005;sun.shadow.normalBias=.04;sun.shadow.radius=2.5;scene.add(hemi,sun,sun.target);scene.fog=new T.Fog('#fff',100,400);
  const rn=low?500:900,rp=new Float32Array(rn*6),rg=new T.BufferGeometry();rg.setAttribute('position',new T.BufferAttribute(rp,3));const rain=new T.LineSegments(rg,new T.LineBasicMaterial({color:'#dbe8ee',transparent:true,opacity:.34,fog:false}));rain.frustumCulled=false;scene.add(rain);
  const drops=Array.from({length:rn},()=>[rnd()*44-22,rnd()*18,rnd()*44-22]);
  function weather(w){const c=SKY[w];for(const k of['top','mid','low','ground'])U[k].value.set(c[k]);U.glow.value=w==='sunny'?1:.05;U.cover.value=c.clouds;shared.uWet.value=w==='rain'?1:0;scene.fog.color.set(c.fog);scene.fog.near=c.far[0];scene.fog.far=c.far[1];sun.color.set(c.sun);sun.intensity=c.si;for(const m of[wood.material,crowd.material,woodline,shared.tufts])m.color.set(c.flat);hemi.color.set(c.hemi);hemi.intensity=c.hi;dirt.color.set(c.dirt);dirt.roughness=w==='rain'?.55:.96;rain.visible=w==='rain'}
  function update(t,f,cam,e){shared.uTime.value=t%3600;shared.uHeat.value=e;sun.target.position.set(f.x,0,f.z);sun.position.set(f.x-46,38,f.z+27);sky.position.set(cam.x,0,cam.z);
    if(rain.visible){drops.forEach((d,i)=>{const y=((d[1]-t*17)%18+18)%18;rp.set([cam.x+d[0],y,cam.z+d[2],cam.x+d[0]-.1,y+.7,cam.z+d[2]],i*6)});rg.attributes.position.needsUpdate=true}}
  let envTarget;
  function envMap(ren){const e=new T.Scene(),d=new T.Mesh(sky.geometry,sky.material),f=new T.Mesh(new T.CircleGeometry(700,32),new T.MeshBasicMaterial({color:'#5d5a3c'}));f.rotation.x=-Math.PI/2;f.position.y=-2;e.add(d,f);const p=new T.PMREMGenerator(ren),t=p.fromScene(e,.02,1,2000);p.dispose();envTarget?.dispose();envTarget=t;scene.environment=t.texture;f.geometry.dispose();f.material.dispose()}
  return{weather,update,board,hoof,envMap,dispose:()=>envTarget?.dispose()};
}
