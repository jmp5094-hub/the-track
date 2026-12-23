import * as T from 'three';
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
  sunny:{top:'#2a4f7a',mid:'#dfa987',low:'#ffdcae',ground:'#8c6a4a',fog:'#dbb596',far:[120,520],sun:'#ffd6ac',si:3.3,hemi:'#d3def2',hi:.75,dirt:'#ffffff'},
  rain:{top:'#3c4a55',mid:'#74838a',low:'#98a4a6',ground:'#4a4d4a',fog:'#7d8a8d',far:[45,300],sun:'#cfe0ea',si:1.2,hemi:'#c8d6de',hi:1.1,dirt:'#9b8577'},
  fog:{top:'#9aa6a4',mid:'#b9c1bb',low:'#c6cbc3',ground:'#8d938b',fog:'#b4bcb6',far:[14,95],sun:'#fff3dc',si:1.1,hemi:'#e6ebe6',hi:1.2,dirt:'#d8cdc0'}};
export function buildWorld(scene,low){
  const soil=relief=>(c,w,h)=>{c.fillStyle=relief?'#808080':'#8f6b4b';c.fillRect(0,0,w,h);const D=relief?'0,0,0':'48,28,16',B=relief?'255,255,255':'222,186,146';
    for(let y=0;y<h;y+=10){c.fillStyle=`rgba(${D},${.08+rnd()*.12})`;c.fillRect(0,y+rnd()*3,w,3);c.fillStyle=`rgba(${B},${.05+rnd()*.08})`;c.fillRect(0,y+5,w,2)}
    for(let i=0;i<26000;i++){c.fillStyle=`rgba(${rnd()<.5?D:B},${.05+rnd()*.2})`;const q=1+rnd()*2.6;c.fillRect(rnd()*w,rnd()*h,q*1.4,q)}
    for(let i=0;i<46;i++){const x=rnd()*w,y=rnd()*h,q=5+rnd()*4;c.lineWidth=3;c.strokeStyle=`rgba(${D},${.1+rnd()*.18})`;c.beginPath();c.arc(x,y,q,-2.3,2.3);c.stroke();c.lineWidth=2;c.strokeStyle=`rgba(${B},.1)`;c.beginPath();c.arc(x-1,y-1,q+3,-2,2);c.stroke()}};
  const grain=tex(512,512,soil(0)),rough=tex(512,512,soil(1));rough.colorSpace=T.NoColorSpace;rough.wrapS=rough.wrapT=T.RepeatWrapping;rough.anisotropy=8;
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.anisotropy=8;
  const mow=tex(1024,1024,(c,w,h)=>{c.fillStyle='#4d7434';c.fillRect(0,0,w,h);c.fillStyle='#5d873d';c.fillRect(0,0,w/2,h);for(let i=0;i<60000;i++){c.fillStyle=['#36562599','#7fa3524d','#93a85a40','#2c481f80'][i&3];c.fillRect(rnd()*w,rnd()*h,1+rnd(),2+rnd()*5);}});
  mow.wrapS=mow.wrapT=T.RepeatWrapping;mow.anisotropy=8;
  const dirt=M('#fff',{map:grain,bumpMap:rough,bumpScale:5});scene.add(ribbon(-6.6,8.2,0,dirt,3,8.5));
  scene.add(ribbon(-24,-6.6,-.02,M('#fff',{map:mow}),4,16),ribbon(8.2,20,-.02,M('#fff',{map:mow}),4,16));
  scene.add(ribbon(20,34,-.03,M('#8b8377')));
  const land=new T.Mesh(new T.CircleGeometry(900,48),M('#567a3a'));land.rotation.x=-Math.PI/2;land.position.y=-.12;land.receiveShadow=true;scene.add(land);
  const lake=new T.Mesh(new T.CircleGeometry(1,48),M('#3f6276',{roughness:.3,metalness:.1,envMapIntensity:.45}));lake.rotation.x=-Math.PI/2;lake.scale.set(62,21,1);lake.position.set(-52,-.05,4);scene.add(lake);
  // rails
  const white=M('#f4efe2',{roughness:.5}),D=new T.Object3D();
  for(const l of[-6.9,8.5]){
    class C extends T.Curve{getPoint(t,v=new T.Vector3()){const q=at(t*P,l);return v.set(q.x,1.05,q.z)}}
    scene.add(new T.Mesh(new T.TubeGeometry(new C,420,.075,6,true),white));
    const n=Math.floor(P/4),posts=new T.InstancedMesh(new T.CylinderGeometry(.045,.045,1.05,6),white,n);
    for(let i=0;i<n;i++){const q=at(i*P/n,l);D.position.set(q.x,.52,q.z);D.rotation.set(0,0,0);D.scale.set(1,1,1);D.updateMatrix();posts.setMatrixAt(i,D.matrix);}scene.add(posts);
  }
  // furlong poles and clipped hedges give the scrolling ground a beat
  const pole=new T.InstancedMesh(new T.CylinderGeometry(.13,.13,3.4,10),M('#fff'),36);
  for(let i=0;i<36;i++){const q=at(Math.floor(i/3)*P/12+20,-7.8);D.position.set(q.x,.55+(i%3)*1.05,q.z);D.scale.set(1,.31,1);D.updateMatrix();pole.setMatrixAt(i,D.matrix);pole.setColorAt(i,new T.Color(i%3===1?'#f6f0de':'#23523c'));}scene.add(pole);
  const leaf=tex(512,128,(c,w,h)=>{c.fillStyle='#223d1d';c.fillRect(0,0,w,h);for(let i=0;i<9000;i++){const y=rnd()*h,l=22+26*(1-y/h)+rnd()*16;c.fillStyle=`hsl(${95+rnd()*22},${34+rnd()*18}%,${l*.62}%)`;c.beginPath();c.ellipse(rnd()*w,y,2.2+rnd()*2,1.2+rnd(),rnd()*3,0,7);c.fill()}});leaf.wrapS=leaf.wrapT=T.RepeatWrapping;leaf.anisotropy=8;
  const hedge=M('#fff',{map:leaf,side:T.DoubleSide});scene.add(ribbon(-14.4,-13.1,1,hedge,4,5));
  for(const l of[-14.4,-13.1]){const n=Math.ceil(P/4),p=[],u=[],x=[];for(let i=0;i<=n;i++){const q=at(i===n?0:i/n*P,l);p.push(q.x,0,q.z,q.x,1,q.z);u.push(i/n*P/5,0,i/n*P/5,1);if(i<n){const k=i*2;x.push(k,k+1,k+3,k,k+3,k+2)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(x);g.computeVertexNormals();const m=new T.Mesh(g,hedge);m.receiveShadow=true;scene.add(m)}
  // flower beds along the inside of the hedge, in short runs
  const fl=tex(256,64,(c,w,h)=>{c.fillStyle='#2f4f26';c.fillRect(0,0,w,h);for(let i=0;i<1500;i++){c.fillStyle=['#e8d9b0','#c93f4a','#f1b93c','#fff6ea','#4c7a37'][Math.floor(rnd()*5)];c.beginPath();c.arc(rnd()*w,rnd()*h,1.6+rnd()*2,0,7);c.fill()}});fl.wrapS=fl.wrapT=T.RepeatWrapping;scene.add(ribbon(-12.9,-11.8,.12,M('#fff',{map:fl}),4,4));
  // trees: outside ring plus infield groves
  const tn=low?170:330,kinds=[[88,24,'#5a4632'],[70,30,'#4e3c2b'],[46,48,'#5b4530'],[102,26,'#6a553d']].map(([hue,sat,bark],q)=>{const t=tex(512,512,(c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle=bark;c.lineCap='round';
      const br=(x,y,a,l,k)=>{const X=x+Math.cos(a)*l,Z=y+Math.sin(a)*l;c.lineWidth=k;c.beginPath();c.moveTo(x,y);c.lineTo(X,Z);c.stroke();if(k>3)for(let i=0;i<3;i++)br(X,Z,a+(rnd()-.5)*1.5,l*(.6+rnd()*.2),k*.58)};br(w/2,h,-Math.PI/2,h*.24,24);
      const pf=Array.from({length:20},()=>{const a=rnd()*6.3,d=Math.sqrt(rnd());return[w/2+Math.cos(a)*d*w*.31,h*.4+Math.sin(a)*d*h*.25,w*(.09+rnd()*.06)]}).sort((a,b)=>b[1]-a[1]);
      for(const[x,y,R]of pf)for(let i=0;i<620;i++){const a=rnd()*6.3,d=Math.sqrt(rnd())*R,X=x+Math.cos(a)*d,Z=y+Math.sin(a)*d*.85,lit=clampN(.5-(Z-y)/R*.32-(X-x)/R*.2+(.42-y/h)*.5);c.fillStyle=`hsl(${hue+rnd()*16-8-lit*14},${sat+lit*14}%,${11+lit*30+rnd()*6}%)`;c.beginPath();c.ellipse(X,Z,2.4+rnd()*3.2,1.4+rnd()*1.8,rnd()*3,0,7);c.fill()}});
    const g=new T.BufferGeometry(),p=[],u=[],n=[],x=[];for(let k=0;k<3;k++){const a=k*Math.PI/3,cx=Math.cos(a)*.5,cz=Math.sin(a)*.5,o=k*4;p.push(-cx,0,-cz,cx,0,cz,cx,1,cz,-cx,1,-cz);u.push(0,0,1,0,1,1,0,1);for(let i=0;i<4;i++)n.push(0,1,0);x.push(o,o+1,o+2,o,o+2,o+3)}g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setIndex(x);
    const m=new T.InstancedMesh(g,new T.MeshBasicMaterial({map:t,alphaTest:.45,side:T.DoubleSide}),Math.ceil(tn/4));m.frustumCulled=false;scene.add(m);return m});
  for(let i=0;i<Math.floor(tn/4)*4;i++){let x,z;if(i%6===0){const a=rnd()*6.3,r=Math.sqrt(rnd());x=62+Math.cos(a)*r*52;z=-14+Math.sin(a)*r*26;if(Math.hypot(x-18,z-2)<26)x+=44}else{let s;do s=rnd()*P;while(s>5&&s<L-5&&rnd()<.96);const q=at(s,42+rnd()*rnd()*90);x=q.x;z=q.z}
    const h=9+rnd()*8;D.position.set(x,-.2,z);D.rotation.set(0,rnd()*6,0);D.scale.set(h*(.95+rnd()*.25),h,h*(.95+rnd()*.25));D.updateMatrix();kinds[i%4].setMatrixAt(i>>2,D.matrix);kinds[i%4].setColorAt(i>>2,new T.Color().setScalar(.85+rnd()*.3))}
  for(const[rad,h,c]of[[430,34,'#6f7f6a'],[620,70,'#8a8a8c']]){ // hills
    const n=90,p=[],ix=[];for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,y=h*(.45+.28*Math.sin(a*5+rad)+.17*Math.sin(a*11)+.1*Math.sin(a*23));p.push(Math.cos(a)*rad,-2,Math.sin(a)*rad,Math.cos(a)*rad*1.05,y,Math.sin(a)*rad*1.05);if(i<n){const k=i*2;ix.push(k,k+1,k+2,k+1,k+3,k+2);}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();scene.add(new T.Mesh(g,M(c,{side:T.DoubleSide})));}
  // grandstand on the front straight
  const G=new T.Group();G.position.set(0,0,R+34);scene.add(G);
  const box=(m,x,y,z,w,h,d)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,d),m);b.position.set(x,y,z);G.add(b);return b};
  const con=M('#cfc4ae'),gr=M('#1f4a38'),brass=M('#c79a52',{metalness:.5,roughness:.35}),glow=new T.MeshBasicMaterial({color:'#ffe2ae'});
  for(let r=0;r<10;r++)box(con,0,.6+r*.75,r*1.5,150,1.5+r*.1,1.5);
  box(gr,0,17.5,9,156,.7,22);box(brass,0,17.4,-2,156,.35,.3);box(M('#34443c',{emissive:'#ffbe73',emissiveIntensity:.35}),0,12.2,16,150,6,1);
  for(let x=-72;x<=72;x+=18){box(gr,x,9,2,.5,17,.5);box(glow,x+9,16.9,3,9,.14,.6);}
  const rail=low?160:420,n=(low?700:1500)+rail,body=new T.InstancedMesh(new T.CapsuleGeometry(.24,.5,2,6),M('#fff'),n),head=new T.InstancedMesh(new T.SphereGeometry(.17,6,5),M('#fff'),n),seats=[];
  const cl=['#e9dfcc','#b5483c','#31506e','#d9a441','#3d6b52','#7d4a63','#c7cfd4','#26303a'],sk=['#e0b08c','#a9764f','#6d4a35','#c99472'];
  for(let i=0;i<n;i++){const r=i%10,x=-73+rnd()*146,g=i<rail,y=g?1.02:1.9+r*.8,z=g?-13+rnd()*rnd()*9:r*1.5;seats.push([x,y,z,rnd()*6]);body.setColorAt(i,new T.Color(cl[Math.floor(rnd()*8)]));head.setColorAt(i,new T.Color(sk[Math.floor(rnd()*4)]));}
  G.add(body,head);
  function cheer(t,e){for(let i=0;i<n;i++){const[x,y,z,p]=seats[i],j=e*Math.max(0,Math.sin(t*7+p))*.35;D.rotation.set(0,0,0);D.scale.set(1,1,1);D.position.set(x,y+j,z);D.updateMatrix();body.setMatrixAt(i,D.matrix);D.position.y+=.58;D.updateMatrix();head.setMatrixAt(i,D.matrix);}body.instanceMatrix.needsUpdate=head.instanceMatrix.needsUpdate=true;}
  cheer(0,0);body.computeBoundingSphere();head.computeBoundingSphere();
  // infield board shows the live order, on both faces
  const face=document.createElement('canvas');face.width=1024;face.height=512;const bt=new T.CanvasTexture(face);bt.colorSpace=T.SRGBColorSpace;
  const tote=new T.Group();tote.position.set(18,0,2);scene.add(tote);
  for(const f of[1,-1]){const m=new T.Mesh(new T.PlaneGeometry(30,15),new T.MeshBasicMaterial({map:bt}));m.position.set(0,12,f*.7);if(f<0)m.rotation.y=Math.PI;tote.add(m);}
  for(const[x,y,w,h,m]of[[0,12,31.5,16.5,gr],[-11,2.5,1,5,gr],[11,2.5,1,5,gr],[0,20.6,31.5,.5,brass]]){const b=new T.Mesh(new T.BoxGeometry(w,h,1.2),m);b.position.set(x,y,0);tote.add(b);}
  function board(rows,title){const c=face.getContext('2d');c.fillStyle='#0f1f18';c.fillRect(0,0,1024,512);c.fillStyle='#e4c48b';c.font='600 46px Georgia';c.textBaseline='middle';{let q=46;while(q>24&&c.measureText(title).width>950){q-=2;c.font='600 '+q+'px Georgia'}}c.fillText(title,34,46);
    rows.forEach((r,i)=>{const y=112+i*70;c.fillStyle=r.color;c.fillRect(34,y-28,56,56);c.fillStyle='#122018';c.font='700 44px sans-serif';c.textAlign='center';c.fillText(r.n,62,y+2);c.textAlign='left';c.fillStyle='#f5efdc';{let q=44;while(q>22&&c.measureText(r.name).width>640){q-=2;c.font='700 '+q+'px sans-serif'}}c.fillText(r.name,112,y+2);c.font='700 44px sans-serif';c.textAlign='right';c.fillStyle='#e4c48b';c.fillText(r.v,990,y+2);c.textAlign='left';});bt.needsUpdate=true;}
  // sky and light
  const U={top:{value:new T.Color},mid:{value:new T.Color},low:{value:new T.Color},ground:{value:new T.Color},glow:{value:1}};
  const sky=new T.Mesh(new T.SphereGeometry(850,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:U,vertexShader:'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 v;uniform vec3 top,mid,low,ground;uniform float glow;
    float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 d=normalize(v);float y=d.y;vec3 c=mix(low,mid,smoothstep(0.,.13,y));c=mix(c,top,smoothstep(.08,.55,y));
    vec2 q=d.xz/(max(y,.02)+.12)*1.4;float k=n(q)*.55+n(q*2.3)*.3+n(q*5.)*.15;c=mix(c,mix(mid,vec3(1.,.93,.86),.55),smoothstep(.52,.78,k)*smoothstep(.02,.2,y)*.6);
    float s=max(dot(d,normalize(vec3(-.8,.13,-.6))),0.);c+=glow*(vec3(1.,.75,.45)*pow(s,14.)*.45+vec3(1.,.9,.7)*pow(s,900.)*2.);c=mix(c,ground,smoothstep(0.,-.05,y));gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    }`}));scene.add(sky);
  const hemi=new T.HemisphereLight('#fff','#6b5236',1.2),sun=new T.DirectionalLight('#fff',3);sun.castShadow=!low;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-26,right:26,top:26,bottom:-26,near:1,far:140});sun.shadow.bias=-.0006;sun.shadow.normalBias=.04;scene.add(hemi,sun,sun.target);scene.fog=new T.Fog('#fff',100,400);
  const rn=700,rp=new Float32Array(rn*6),rg=new T.BufferGeometry();rg.setAttribute('position',new T.BufferAttribute(rp,3));const rain=new T.LineSegments(rg,new T.LineBasicMaterial({color:'#dbe8ee',transparent:true,opacity:.38,fog:false}));rain.frustumCulled=false;scene.add(rain);
  const drops=Array.from({length:rn},()=>[rnd()*44-22,rnd()*18,rnd()*44-22]);
  function weather(w){const c=SKY[w];for(const k of['top','mid','low','ground'])U[k].value.set(c[k]);U.glow.value=w==='sunny'?1:.12;scene.fog.color.set(c.fog);scene.fog.near=c.far[0];scene.fog.far=c.far[1];sun.color.set(c.sun);sun.intensity=c.si;kinds.forEach(k=>k.material.color.set({sunny:'#fff0dc',rain:'#8f9c98',fog:'#cfd6cf'}[w]));hemi.color.set(c.hemi);hemi.intensity=c.hi;dirt.color.set(c.dirt);dirt.roughness=w==='rain'?.42:.95;rain.visible=w==='rain';}
  function update(t,f,cam,e){sun.target.position.set(f.x,0,f.z);sun.position.set(f.x-34,40,f.z+26);sky.position.set(cam.x,0,cam.z);
    if(rain.visible){drops.forEach((d,i)=>{const y=((d[1]-t*17)%18+18)%18;rp.set([cam.x+d[0],y,cam.z+d[2],cam.x+d[0]-.1,y+.7,cam.z+d[2]],i*6)});rg.attributes.position.needsUpdate=true;}
    if(e>.02)cheer(t,e);}
  let envTarget;
  function envMap(ren){const e=new T.Scene(),d=new T.Mesh(sky.geometry,sky.material),f=new T.Mesh(new T.CircleGeometry(700,32),new T.MeshBasicMaterial({color:'#5f4a35'}));f.rotation.x=-Math.PI/2;f.position.y=-2;e.add(d,f);const p=new T.PMREMGenerator(ren),t=p.fromScene(e,.03,1,2000);p.dispose();envTarget?.dispose();envTarget=t;scene.environment=t.texture;f.geometry.dispose();f.material.dispose()}
  return{weather,update,board,envMap,dispose:()=>envTarget?.dispose()};
}
