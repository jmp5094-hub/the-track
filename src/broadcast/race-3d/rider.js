import * as T from 'three';
import {SILKS} from '../playback.mjs';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Y=V(0,1,0),clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,sm=t=>{t=clamp(t);return t*t*(3-2*t)};
const cr=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
/* smooth tapered tube through [x,y,z,halfWidth,halfDepth] keys, with rounded ends */
export function loft(keys,{seg=18,steps=22,side=V(0,0,1),cap=[1,1],color}={}){
  const n=keys.length-1,at=t=>{const f=clamp(t)*n,i=Math.min(n-1,Math.floor(f)),u=f-i,k=j=>keys[clamp(j,0,n)];return k(i).map((_,q)=>cr(k(i-1)[q],k(i)[q],k(i+1)[q],k(i+2)[q],u))};
  const pos=[],uv=[],col=[],ix=[],rings=[];const tan=t=>{const a=at(t-.02),b=at(t+.02);return V(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()};
  if(cap[0])for(let k=0;k<5;k++)rings.push([0,-Math.cos(k/5*Math.PI/2)*cap[0],Math.sin(Math.max(.02,k/5)*Math.PI/2)]);
  for(let s=0;s<=steps;s++)rings.push([s/steps,0,1]);
  if(cap[1])for(let k=4;k>=0;k--)rings.push([1,Math.cos(k/5*Math.PI/2)*cap[1],Math.sin(Math.max(.02,k/5)*Math.PI/2)]);
  rings.forEach(([t,off,r],s)=>{const k=at(t),d=tan(t),X=side.clone().addScaledVector(d,-side.dot(d)).normalize(),Z=V().crossVectors(d,X),m=Math.min(k[3],k[4])*off;
    for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2,c=Math.cos(a)*k[3]*r,e=Math.sin(a)*k[4]*r;const p=[k[0]+d.x*m+X.x*c+Z.x*e,k[1]+d.y*m+X.y*c+Z.y*e,k[2]+d.z*m+X.z*c+Z.z*e];pos.push(...p);uv.push(i/seg,t);if(color)col.push(...color(t,a,p));
      if(s&&i){const w=seg+1,q=s*w+i;ix.push(q-w-1,q-w,q,q-w-1,q,q-1)}}});
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(color)g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(ix);g.computeVertexNormals();
  const N=g.attributes.normal,w=seg+1;for(let s=0;s<rings.length;s++){const a=s*w,b=a+seg;const v=V(N.getX(a)+N.getX(b),N.getY(a)+N.getY(b),N.getZ(a)+N.getZ(b)).normalize();N.setXYZ(a,v.x,v.y,v.z);N.setXYZ(b,v.x,v.y,v.z)}return g}
const canvas=(w,h,f,srgb=true)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);if(srgb)t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping;t.anisotropy=4;return t};
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const folds=canvas(256,256,(c,w,h)=>{c.fillStyle='#808080';c.fillRect(0,0,w,h);for(let i=0;i<70;i++){const x=rnd()*w,y=rnd()*h,l=30+rnd()*80,g=c.createLinearGradient(0,y-7,0,y+7),a=.25+rnd()*.4;g.addColorStop(0,'#80808000');g.addColorStop(.35,`rgba(225,225,225,${a})`);g.addColorStop(.65,`rgba(35,35,35,${a})`);g.addColorStop(1,'#80808000');c.save();c.translate(x,y);c.rotate((rnd()-.5)*.9);c.translate(-x,-y);c.fillStyle=g;c.fillRect(x-l/2,y-7,l,14);c.restore()}},false);folds.wrapT=T.RepeatWrapping;
const SECOND=['#f6efe0','#1b2430','#1d2a55','#f6efe0','#f4d35e','#20242b'];
const design=[
  (c,w,h)=>{for(let y=0;y<h;y+=h/4)c.fillRect(0,y,w,h/8)},
  (c,w,h)=>{for(const o of[.1,.45,.8])for(const x of[0,w/2]){c.beginPath();c.moveTo(x,h*o);c.lineTo(x+w/4,h*(o+.2));c.lineTo(x+w/2,h*o);c.lineTo(x+w/2,h*(o+.14));c.lineTo(x+w/4,h*(o+.34));c.lineTo(x,h*(o+.14));c.fill()}},
  (c,w,h)=>{for(let y=0;y<4;y++)for(let x=0;x<8;x++){const X=(x+(y%2)/2)*w/8+w/16,Z=(y+.5)*h/4;c.beginPath();c.moveTo(X,Z-h/9);c.lineTo(X+w/22,Z);c.lineTo(X,Z+h/9);c.lineTo(X-w/22,Z);c.fill()}},
  (c,w,h)=>{c.lineWidth=h*.17;c.strokeStyle=c.fillStyle;for(const x of[0,w/2]){c.beginPath();c.moveTo(x,0);c.lineTo(x+w/2,h);c.moveTo(x+w/2,0);c.lineTo(x,h);c.stroke()}},
  (c,w,h)=>{for(let y=0;y<4;y++)for(let x=0;x<8;x++){c.beginPath();c.arc((x+.5*(y%2)+.25)*w/8,(y+.5)*h/4,h*.075,0,7);c.fill()}},
  (c,w,h)=>{c.fillRect(0,0,w/4,h);c.fillRect(w/2,0,w/4,h)}];
const std=(color,o={})=>new T.MeshStandardMaterial({color,roughness:.7,...o}),phys=(color,o={})=>new T.MeshPhysicalMaterial({color,roughness:.6,...o});
const SKINS=['#c98f6c','#8d5a3e','#d9a582','#b57b57','#6f4530','#cf9874'];

function headGeo(tone){ // face looks along +x
  const g=new T.SphereGeometry(1,56,44),p=g.attributes.position,col=[],C=new T.Color(tone),lip=C.clone().lerp(new T.Color('#9c3f3a'),.45),dark=C.clone().multiplyScalar(.45),G=(a,s)=>Math.exp(-(a*a)/(s*s));
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=sm((x+.1)/.6);let X=x*.094,W=z*.074,H=y*.116;
    if(y<0){W*=1-.34*Math.pow(-y,1.6);X*=x<0?1-.45*Math.pow(-y,1.2):1}
    X+=f*(.03*G(z,.17)*sm((.34-y)/.42)*(1-sm((-.1-y)/.1))+.006*G(y-.3,.12)*G(z,.6)-.012*G(y-.14,.12)*G(Math.abs(z)-.36,.2)+.009*G(y+.43,.09)*G(z,.3)-.006*G(y+.35,.035)*G(z,.28)+.013*G(y+.78,.2)*G(z,.4));
    W+=Math.sign(z)*.005*G(y+.12,.2)*f*(Math.abs(z)>.4?1:0);p.setXYZ(i,X,H,W);
    const c=C.clone();c.lerp(lip,f*G(y+.38,.07)*G(z,.26)*.85);c.lerp(new T.Color('#c4574a'),f*.2*G(y+.1,.18)*G(Math.abs(z)-.5,.25));c.lerp(dark,f*.75*G(y-.27,.035)*G(Math.abs(z)-.35,.2));c.lerp(dark,.22*sm((-.3-y)/.3));col.push(c.r,c.g,c.b)}
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals();return g}

export function makeRider(id){
  const g=new T.Group(),add=(p,geo,m,x=0,y=0,z=0)=>{const e=new T.Mesh(geo,m);e.position.set(x,y,z);e.castShadow=true;p.add(e);return e},main=SILKS[id],sec=SECOND[id];
  const cloth=(w,h,f)=>canvas(w,h,(c)=>{c.fillStyle=main;c.fillRect(0,0,w,h);c.fillStyle=sec;f&&f(c,w,h)});
  const silkO={roughness:.42,sheen:.8,sheenRoughness:.35,sheenColor:new T.Color('#fff').lerp(new T.Color(main),.4),bumpMap:folds,bumpScale:.9};
  const silk=phys('#fff',{...silkO,map:cloth(512,256,design[id])}),sleeve=phys('#fff',{...silkO,map:cloth(128,128,(c,w,h)=>{c.fillRect(0,h*.18,w,h*.14);c.fillRect(0,h*.5,w,h*.14)})}),plain=phys(main,silkO);
  const breech=phys('#f1ece0',{roughness:.7,bumpMap:folds,bumpScale:.5,sheen:.3}),boot=phys('#15120f',{roughness:.3,clearcoat:.6,clearcoatRoughness:.25}),glove=std('#1c1b1a',{roughness:.6}),skin=phys('#fff',{vertexColors:true,roughness:.55,sheen:.25,sheenColor:new T.Color('#ff9a7a')}),flesh=phys(SKINS[id],{roughness:.55}),steel=std('#c9ced2',{metalness:.9,roughness:.25}),strap=std('#1d1a17',{roughness:.5});
  // pelvis and torso
  const pelvis=new T.Group();g.add(pelvis);
  add(pelvis,loft([[-.03,-.075,0,.12,.1],[-.035,0,0,.155,.128],[-.015,.075,0,.125,.098]],{steps:12}),breech);
  const torso=new T.Group();pelvis.add(torso);
  add(torso,loft([[0,.04,0,.124,.1],[-.014,.13,0,.124,.096],[-.034,.25,0,.15,.113],[-.04,.36,0,.17,.113],[-.022,.44,0,.158,.088],[.002,.49,0,.088,.066]],{seg:32,steps:36}),silk);
  add(torso,loft([[0,.03,0,.126,.102],[0,.06,0,.126,.102]],{steps:2,cap:[0,0],seg:28}),strap);
  add(torso,loft([[.0,.485,0,.063,.06],[.008,.52,0,.057,.055]],{steps:3,cap:[.3,.3]}),std('#f7f3e8'));
  add(torso,loft([[0,.48,0,.05,.052],[.03,.56,0,.047,.05]],{steps:6}),flesh);
  const head=new T.Group();head.position.set(.045,.61,0);torso.add(head);
  add(head,headGeo(SKINS[id]),skin);
  for(const s of[-1,1]){const e=add(head,new T.SphereGeometry(1,12,10),flesh,-.008,-.012,s*.073);e.scale.set(.018,.03,.01);
    add(head,loft([[-.005,.03,s*.079,.004,.007],[.02,-.05,s*.071,.004,.007],[.055,-.112,s*.018,.004,.007]],{seg:6,steps:10}),strap)}
  const quarters=canvas(256,64,(c,w,h)=>{for(let i=0;i<8;i++){c.fillStyle=i%2?sec:main;c.fillRect(i*w/8,0,w/8+1,h)}});
  const cap=add(head,new T.SphereGeometry(1,40,20,0,Math.PI*2,0,Math.PI*.55),phys('#fff',{map:quarters,roughness:.4,sheen:.6,bumpMap:folds,bumpScale:.35}),-.008,.036,0);cap.scale.set(.124,.112,.1);cap.rotation.z=.1;
  const rim=add(head,new T.TorusGeometry(1,.045,8,40),strap,-.006,.026,0);rim.rotation.set(Math.PI/2,.1,0);rim.scale.set(.122,.099,.16);
  const peak=add(head,new T.SphereGeometry(1,24,8,0,Math.PI*2,0,Math.PI/2),phys(sec,{roughness:.4}),.095,.036,0);peak.scale.set(.068,.014,.078);peak.rotation.z=-.16;
  add(head,new T.SphereGeometry(.016,12,8),plain,-.018,.15,0);
  // goggles
  const lens=phys('#20262c',{roughness:.06,metalness:.3,clearcoat:1,clearcoatRoughness:.03});
  const L=add(head,new T.SphereGeometry(1,28,14,Math.PI*.71,Math.PI*.58,Math.PI*.37,Math.PI*.23),lens,0,.012,0);L.scale.set(.107,.085,.083);
  add(head,loft([[-.12,.06,0,.003,.011],[-.07,.045,.084,.003,.011],[.02,.022,.088,.003,.011],[.06,.018,.076,.003,.011]],{seg:6,steps:20,side:V(0,0,1)}),strap);add(head,loft([[-.12,.06,0,.003,.011],[-.07,.045,-.084,.003,.011],[.02,.022,-.088,.003,.011],[.06,.018,-.076,.003,.011]],{seg:6,steps:20}),strap);
  // limbs, each built along +y from its joint
  const seg=(geo,m)=>{const e=new T.Group();add(e,geo,m);g.add(e);return e};
  const hand=()=>{const h=new T.Group(),p=add(h,loft([[0,-.02,0,.022,.016],[0,.03,0,.031,.019],[.004,.062,0,.029,.018]],{steps:8,seg:12}),glove);
    for(let i=0;i<4;i++){const f=add(h,new T.TorusGeometry(.02,.0098,7,12,Math.PI*1.35),glove,.017,.062,(i-1.5)*.0165);f.rotation.z=-.5}
    const t=add(h,loft([[.004,.02,-.026,.011,.011],[.03,.045,-.03,.01,.01],[.042,.062,-.018,.009,.009]],{steps:6,seg:8}),glove);return h};
  const arms=[-1,1].map(s=>{const u=seg(loft([[0,0,0,.064,.066],[.004,.08,0,.06,.062],[0,.18,0,.05,.05],[0,.27,0,.043,.045]]),sleeve),l=seg(loft([[0,0,0,.044,.046],[0,.07,0,.047,.048],[0,.17,0,.036,.036],[0,.215,0,.031,.031]]),sleeve);
    add(l,loft([[0,.205,0,.032,.032],[0,.232,0,.031,.031]],{steps:2,cap:[.2,.2],seg:14}),std(sec));const h=hand();h.position.y=.255;l.add(h);return{s,u,l}});
  const legs=[-1,1].map(s=>{const u=seg(loft([[0,0,0,.09,.1],[.012,.12,0,.088,.096],[.01,.28,0,.07,.074],[.004,.42,0,.056,.06]]),breech),l=seg(loft([[0,-.005,0,.058,.063],[-.006,.07,0,.056,.06]],{steps:4}),breech);
    add(l,loft([[-.004,.07,0,.059,.063],[-.014,.15,0,.06,.066],[-.006,.28,0,.046,.048],[0,.37,0,.037,.041],[.004,.41,0,.039,.043]]),boot);add(l,loft([[-.004,.062,0,.061,.065],[-.008,.1,0,.061,.066]],{steps:3,cap:[.1,.1]}),std('#8a5a34',{roughness:.4}));
    const f=new T.Group();g.add(f);add(f,loft([[-.055,.0,0,.032,.034],[-.01,.004,0,.037,.044],[.06,-.012,0,.042,.031],[.13,-.022,0,.039,.022],[.165,-.024,0,.026,.015]],{side:V(0,0,1)}),boot);
    add(f,loft([[-.07,-.036,0,.031,.007],[.05,-.042,0,.041,.007],[.17,-.04,0,.026,.006]],{steps:10}),strap);
    const iron=add(f,new T.TorusGeometry(.062,.006,8,22,Math.PI*1.15),steel,.062,-.02,0);iron.rotation.set(0,Math.PI/2,0);iron.rotation.order='YXZ';iron.rotation.z=-.24;const tr=add(f,new T.BoxGeometry(.04,.008,.12),steel,.062,-.05,0);
    const lea=seg(loft([[0,0,0,.004,.013],[0,1,0,.004,.013]],{steps:2,seg:6,cap:[0,0]}),strap);return{s,u,l,f,lea}});
  // whip: grip, shaft, padded end
  const whip=new T.Group();g.add(whip);add(whip,loft([[0,-.07,0,.011,.011],[0,.08,0,.0095,.0095]],{steps:3,seg:9}),std('#6b2f22'));add(whip,new T.SphereGeometry(.015,10,8),strap,0,-.08,0);
  const shaft=add(whip,loft([[0,.06,0,.0075,.0075],[0,.3,0,.0065,.0065],[0,.56,0,.005,.005]],{steps:12,seg:8}),strap),pad=add(whip,loft([[0,.52,0,.012,.006],[0,.6,0,.022,.01],[0,.7,0,.022,.009]],{steps:8,seg:10}),std(sec,{roughness:.8}));
  // reins as thin leather ribbons
  const RN=14,rp=new Float32Array(2*(RN+1)*2*3),ri=[];for(let k=0;k<2;k++)for(let i=0;i<RN;i++){const q=k*(RN+1)*2+i*2;ri.push(q,q+1,q+3,q,q+3,q+2)}
  const rg=new T.BufferGeometry();rg.setAttribute('position',new T.BufferAttribute(rp,3));rg.setIndex(ri);const reins=new T.Mesh(rg,new T.MeshBasicMaterial({color:'#1b1410',side:T.DoubleSide}));reins.frustumCulled=false;g.add(reins);

  const a=V(),b=V(),c=V(),d=V(),e=V(),m=new T.Matrix4(),hands=[V(),V()],wd=V();
  const aim=(o,from,to,front)=>{a.copy(to).sub(from).normalize();b.copy(front).addScaledVector(a,-front.dot(a)).normalize();c.crossVectors(b,a);m.makeBasis(b,a,c);o.quaternion.setFromRotationMatrix(m);o.position.copy(from)};
  const ik=(root,target,l1,l2,pole,out)=>{d.copy(target).sub(root);let L=d.length();const mx=(l1+l2)*.995;if(L>mx){target.copy(root).addScaledVector(d,mx/L);L=mx}d.normalize();const x=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-x*x));e.copy(pole).addScaledVector(d,-pole.dot(d)).normalize();return out.copy(root).addScaledVector(d,x).addScaledVector(e,h)};
  const KEY=[[0,[.02,.68,.44]],[.2,[-.02,.56,.47]],[.34,[-.13,.24,.43]],[.5,[-.15,.22,.43]],[.75,[-.08,.5,.48]],[1,[.02,.68,.44]]];
  const track=(t,o)=>{let i=0;while(i<KEY.length-2&&t>KEY[i+1][0])i++;const k=sm((t-KEY[i][0])/(KEY[i+1][0]-KEY[i][0]));return o.fromArray(KEY[i][1]).lerp(c.fromArray(KEY[i+1][1]),k)};
  const hip=V(),sh=V(),kn=V(),an=V(),el=V(),tg=V(),wt=V(),pole=V();
  /* everything is in the horse's local frame: x forward, y up, z toward the outside rail */
  function pose({seat,bit,rump,ph,run,e:eff,whip:w,wph,cel}){
    const s=Math.sin(ph*Math.PI*2+.4),s2=Math.sin(ph*Math.PI*2+1.5),r=sm(run),th=mix(mix(1.02,.3,r)-eff*(.05+.07*s)+(1-eff)*r*.03*s,1.28,cel);
    pelvis.position.set(seat.x+mix(-.1,-.2,r)-eff*.03*s+cel*.05,seat.y+mix(.1,.245,r)+r*.018*s2+eff*.02*s-cel*.05,0);pelvis.rotation.set(w*.05,0,mix(0,-.55,r)*(1-cel));
    torso.rotation.set(0,w*.16,th-Math.PI/2-pelvis.rotation.z);head.rotation.z=-(th-Math.PI/2)-.1+.03*s-cel*.1;head.rotation.y=w*-.06;
    g.updateMatrixWorld(true);const inv=m.copy(g.matrixWorld).invert().clone();
    for(const o of legs){hip.set(.0,-.015,o.s*.083).applyMatrix4(pelvis.matrixWorld).applyMatrix4(inv);an.set(seat.x+mix(.06,-.03,r),seat.y-mix(.42,.36,r),o.s*.268);pole.set(1,.25,o.s*.45);ik(hip,an,.42,.41,pole,kn);aim(o.u,hip,kn,pole);aim(o.l,kn,an,pole);
      o.f.position.set(an.x+.006,an.y-.035,an.z);o.f.rotation.set(0,-o.s*.12,-.08+.05*s*r);const top=tg.set(seat.x+.07,seat.y-.06,o.s*.2),bot=wt.set(an.x+.065,an.y-.01,an.z);o.lea.scale.set(1,top.distanceTo(bot),1);aim(o.lea,top,bot,pole)}
    arms.forEach((o,k)=>{sh.set(-.02,.425,o.s*.152).applyMatrix4(torso.matrixWorld).applyMatrix4(inv);const push=r*(.03*s+eff*.075*s);tg.set(seat.x+mix(.3,.47,r)+push,seat.y+mix(.17,.2,r)+.012*s2,o.s*.075);pole.set(-.45,-.85,o.s*.6);
      if(k===1){track(wph,wt);wt.x+=seat.x;wt.y+=seat.y;tg.lerp(wt,w);pole.lerp(c.set(-.7,.1,.8),w);tg.lerp(wt.copy(sh).add(c.set(.14,.5,.12)),cel)}
      ik(sh,tg,.27,.255,pole,el);aim(o.u,sh,el,pole);aim(o.l,el,tg,pole.set(0,-1,0));hands[k].copy(tg)});
    // the whip rides down the shoulder, cocks back, then its padded end meets the hindquarter
    wd.set(-.62,-.72,.3).normalize();if(w>.01){const hit=sm((wph-.14)/.2)*(1-sm((wph-.5)/.24));wt.copy(rump).sub(hands[1]).normalize();c.set(-.35,.92,.12).normalize().lerp(wt,hit).normalize();wd.lerp(c,w).normalize()}if(cel)wd.lerp(c.set(.25,.95,.1),cel).normalize();
    aim(whip,hands[1],tg.copy(hands[1]).add(wd),pole.set(1,.2,0));
    const lag=w*(Math.sin(wph*Math.PI*2-.6))*.16;shaft.rotation.z=pad.rotation.z=lag;
    let q=0;for(let k=0;k<2;k++)for(let i=0;i<=RN;i++){const t=i/RN,h=k===1&&w>.02?wt.copy(hands[0]).setZ(mix(hands[1].z,.03,Math.min(1,w*3))):hands[k],x=mix(h.x,bit[k].x,t),y=mix(h.y,bit[k].y,t)-Math.sin(t*Math.PI)*mix(.09,.035,r),z=mix(h.z,bit[k].z,t);rp[q++]=x;rp[q++]=y+.008;rp[q++]=z;rp[q++]=x;rp[q++]=y-.008;rp[q++]=z}rg.attributes.position.needsUpdate=true}
  return{group:g,pose}}
