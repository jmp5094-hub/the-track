import * as T from 'three';
import {loadRacehorse} from '../racehorse';
import {letterTexture} from '../textures';
import {SILKS,LAND,MOVE} from '../playback.mjs';
import {buildWorld,at,lat,tex,P} from './course';
import {makeSteeds} from './steed';
import {makeRider} from './rider';
import {buildDice} from './dice';
import {SPACING as SP,NOSE_AHEAD as NOSE,PACE,ease,gateAt,ground,runPace,wireAt,decidingMove,boardPositions} from './motion.mjs';

const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,GOAL=13,WIRE=118,ALL=[0,1,2,3,4,5];
const pause=()=>new Promise(done=>setTimeout(done,0));

export function releaseScene(roots){
  const found=new Set();
  for(const root of roots)root?.traverse(node=>{
    if(node.geometry)found.add(node.geometry);if(node.skeleton)found.add(node.skeleton);if(node.isInstancedMesh)found.add(node);if(node.isLight&&node.shadow)found.add(node.shadow);
    for(const material of [node.material].flat().filter(Boolean)){found.add(material);for(const value of Object.values(material))if(value?.isTexture)found.add(value);}
  });
  for(const item of found)item.dispose();
}

// Same contract as the classic view: it draws snapshots of the shared race clock
// and never rolls dice, moves the clock or decides a result.
export async function createRace3D(container,{appearanceSeed,names=[],raceName='',condition='sunny',runFor=0}={}){
  const HOME=gateAt(runFor,P,WIRE);
  const asset=await loadRacehorse(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const low=Math.min(innerWidth,innerHeight)<560||(navigator.deviceMemory||8)<4;
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;renderer.shadowMap.enabled=!low;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.autoClear=false;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,low?1.5:1.65));container.dataset.renderScale=String(renderer.getPixelRatio());
  const canvas=renderer.domElement,scene=new T.Scene(),camera=new T.PerspectiveCamera(36,2,.1,1400);let observer,world,dice,flash,disposed=false;
  const lost=event=>{event.preventDefault();container.dataset.contextLost='true';},restored=()=>{delete container.dataset.contextLost;};
  function dispose(){
    if(disposed)return;disposed=true;observer?.disconnect();releaseScene([scene,asset.model,dice?.scene]);world?.dispose();flash?.remove();container.querySelector('.race-3d-photo')?.remove();
    canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restored);renderer.dispose();canvas.remove();
  }
  try{
  canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restored);
  world=buildWorld(scene,low);world.weather(condition);world.envMap(renderer);dice=buildDice();await pause();

  /* the ladder: twelve numbered lengths that travel with the field, then the wire */
  const glow=(color,opacity)=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,fog:false}),ladder=[];
  for(let k=0;k<GOAL;k++){
    const group=new T.Group(),line=new T.Mesh(new T.PlaneGeometry(k?.07:.16,9.2),glow('#fff6dc',.5));line.rotation.x=-Math.PI/2;line.position.y=.035;group.add(line);
    if(k){const n=new T.Mesh(new T.PlaneGeometry(1.15,1.15),new T.MeshBasicMaterial({transparent:true,opacity:.9,depthWrite:false,fog:false,map:tex(96,96,c=>{c.font='700 70px "Arial Narrow",Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff6dc';c.fillText(k,48,52);})}));n.rotation.x=-Math.PI/2;n.position.set(-SP/2,.04,5.5);group.add(n);group.number=n;}
    group.line=line;scene.add(group);ladder.push(group);
  }
  const wire=new T.Group(),curtain=new T.Mesh(new T.PlaneGeometry(9.6,2.3),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{t:{value:0},a:{value:1}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;uniform float t,a;void main(){float f=pow(1.-u.y,2.2),s=.75+.25*sin(u.x*60.+t*3.);gl_FragColor=vec4(1.,.72,.25,1.)*f*s*a;}'}));
  curtain.rotation.y=Math.PI/2;curtain.position.y=1.15;wire.add(curtain);
  const checks=(w,h,a,b)=>tex(w*16,h*16,c=>{for(let y=0;y<h;y++)for(let x=0;x<w;x++){c.fillStyle=(x+y)%2?a:b;c.fillRect(x*16,y*16,16,16);}});
  const strip=new T.Mesh(new T.PlaneGeometry(.7,9.2),new T.MeshBasicMaterial({fog:false,transparent:true,map:checks(2,26,'#17201b','#ffe1a0')}));strip.rotation.x=-Math.PI/2;strip.position.set(.35,.045,0);wire.add(strip);scene.add(wire);

  const standard=(color,rest={})=>new T.MeshStandardMaterial({color,roughness:.5,...rest}),finish=new T.Group();{
    const red=standard('#b3262b'),cream=standard('#f6f1e4'),gold=standard('#d9a94f',{metalness:.6,roughness:.3}),post=new T.CylinderGeometry(.2,.2,.85,20);
    for(const z of[-7.7,9.3]){for(let i=0;i<8;i++){const c=new T.Mesh(post,i%2?red:cream);c.position.set(0,.42+i*.85,z);finish.add(c);}const ball=new T.Mesh(new T.SphereGeometry(.34,20,14),gold);ball.position.set(0,7.05,z);finish.add(ball);}
    const beam=new T.Mesh(new T.BoxGeometry(.3,1.5,17),cream);beam.position.set(0,5.9,.8);finish.add(beam);
    const banner=new T.MeshStandardMaterial({roughness:.6,map:tex(1024,80,c=>{c.fillStyle='#14382a';c.fillRect(0,0,1024,80);for(let x=0;x<6;x++)for(let y=0;y<4;y++){c.fillStyle=(x+y)%2?'#f6f1e4':'#14201a';c.fillRect(x*20,y*20,20,20);c.fillRect(904+x*20,y*20,20,20);}c.fillStyle='#f6dfa8';c.font='700 62px Georgia,serif';c.textAlign='center';c.textBaseline='middle';c.fillText('FINISH',512,43);})});
    for(const side of[-1,1]){const face=new T.Mesh(new T.PlaneGeometry(16.6,1.3),banner);face.rotation.y=side*Math.PI/2;face.position.set(side*.17,5.9,.8);finish.add(face);}
    const line=new T.Mesh(new T.PlaneGeometry(1.1,14.8),new T.MeshStandardMaterial({roughness:.9,map:checks(3,40,'#1a1c1a','#f8f4e8')}));line.rotation.x=-Math.PI/2;line.position.set(.55,.05,.8);line.receiveShadow=true;finish.add(line);finish.visible=false;scene.add(finish);
  }
  /* light down the followed runner's lane */
  const PN=30,laneAt=new Float32Array((PN+1)*6),laneIndex=[],laneShape=new T.BufferGeometry();for(let i=0;i<PN;i++){const k=i*2;laneIndex.push(k,k+1,k+3,k,k+3,k+2);}
  laneShape.setAttribute('position',new T.BufferAttribute(laneAt,3));laneShape.setIndex(laneIndex);const lane=new T.Mesh(laneShape,glow('#fff',.42));lane.frustumCulled=false;scene.add(lane);

  const gate=new T.Group(),doors=[];{
    const green=standard('#2f7a59',{emissive:'#1f5a42',emissiveIntensity:.35}),cream=standard('#f2ead6',{emissive:'#f2ead6',emissiveIntensity:.3});
    const box=(parent,material,x,y,z,w,h,d)=>{const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);mesh.castShadow=true;parent.add(mesh);};
    for(let i=0;i<=6;i++){const z=(i-3)*1.5;box(gate,green,1.9,1.4,z,.14,2.8,.1);box(gate,green,-1.9,1.4,z,.14,2.8,.1);box(gate,cream,0,1.15,z,3.8,.5,.07);}
    box(gate,green,1.9,3,0,.5,.7,9.4);box(gate,green,-1.9,2.8,0,.2,.2,9.2);
    for(const i of ALL){
      const sign=new T.Mesh(new T.PlaneGeometry(.62,.62),new T.MeshBasicMaterial({map:tex(64,64,c=>{c.fillStyle=SILKS[i];c.fillRect(0,0,64,64);c.fillStyle='#14201a';c.font='700 50px Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(i+1,32,35);})}));sign.rotation.y=Math.PI/2;sign.position.set(2.16,3,lat(i));gate.add(sign);
      for(const side of[-1,1]){const hinge=new T.Group();hinge.position.set(1.95,0,lat(i)+side*.72);box(hinge,cream,0,.62,-side*.35,.06,.8,.66);gate.add(hinge);doors.push([hinge,side]);}
    }scene.add(gate);
  }

  /* dust, flying dirt, breath and confetti */
  const DN=low?320:700,dp=new Float32Array(DN*3),dc=new Float32Array(DN*4),dz=new Float32Array(DN),specks=Array.from({length:DN},()=>({life:0,max:1,v:[0,0,0],g:0,size:1,alpha:0})),dustShape=new T.BufferGeometry(),tint=new T.Color();let next=0;
  dustShape.setAttribute('position',new T.BufferAttribute(dp,3));dustShape.setAttribute('c',new T.BufferAttribute(dc,4));dustShape.setAttribute('z',new T.BufferAttribute(dz,1));
  const dust=new T.Points(dustShape,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{h:{value:600}},vertexShader:'attribute vec4 c;attribute float z;varying vec4 k;uniform float h;void main(){k=c;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=z*h/-p.z;gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec4 k;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(k.rgb,k.a*smoothstep(.5,.1,d));\n#include <colorspace_fragment>\n}'}));dust.frustumCulled=false;scene.add(dust);
  function puff(x,y,z,v,color,size,life,g=0,alpha=.3){const i=next++%DN;dp.set([x,y,z],i*3);tint.set(color);dc.set([tint.r,tint.g,tint.b,alpha],i*4);dz[i]=size;Object.assign(specks[i],{life,max:life,v,g,size,alpha});}
  function settleDust(dt){for(let i=0;i<DN;i++){const d=specks[i];if(d.life<=0){dc[i*4+3]=0;continue;}d.life-=dt;d.v[1]-=d.g*dt;for(let j=0;j<3;j++)dp[i*3+j]+=d.v[j]*dt;if(dp[i*3+1]<.02)dp[i*3+1]=.02;const k=clamp(d.life/d.max);dc[i*4+3]=d.alpha*k;dz[i]=d.g>3?d.size:d.size*(1+(1-k)*2.2);}for(const key of['position','c','z'])dustShape.attributes[key].needsUpdate=true;}

  const label=(name,id)=>{const text=String(name||'').replace(new RegExp('^#'+(id+1)+'\\s+'),'');return text||'Runner '+(id+1);},titles=ALL.map(id=>label(names[id],id));
  /* a runner's tag: its number always, its name for the moment it earns a move */
  const pinArt=id=>tex(96,112,c=>{c.fillStyle=SILKS[id];c.beginPath();c.roundRect(4,4,88,84,18);c.fill();c.beginPath();c.moveTo(34,86);c.lineTo(62,86);c.lineTo(48,108);c.fill();c.fillStyle='#14201a';c.font='700 68px "Arial Narrow",Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(id+1,48,50);});
  function nameArt(id){let width=0;const map=tex(640,88,c=>{let size=46;c.font=`700 ${size}px Arial,sans-serif`;while(size>24&&c.measureText(titles[id]).width>560){size-=2;c.font=`700 ${size}px Arial,sans-serif`;}width=Math.min(640,c.measureText(titles[id]).width+52);const x=(640-width)/2;c.fillStyle='#14251ee8';c.beginPath();c.roundRect(x,4,width,80,16);c.fill();c.fillStyle=SILKS[id];c.fillRect(x+14,72,width-28,5);c.fillStyle='#fff8e8';c.textAlign='center';c.textBaseline='middle';c.fillText(titles[id],320,41,580);});return map;}
  const make=makeSteeds(asset,letterTexture,appearanceSeed,low),shade=tex(64,64,c=>{const r=c.createRadialGradient(32,32,2,32,32,32);r.addColorStop(0,'#1a0f08b0');r.addColorStop(1,'#1a0f0800');c.fillStyle=r;c.fillRect(0,0,64,64);}),horses=[];
  for(const id of ALL){
    if(disposed)return null;
    const root=new T.Group(),motion=new T.Group();root.name='Runner'+(id+1);root.add(motion);scene.add(root);const rig=make(id),rider=makeRider(id);motion.add(rig.model,rider.group);
    root.traverse(mesh=>{if(!mesh.isMesh)return;if(low&&mesh.material.sheen)mesh.material.sheen=0;mesh.castShadow=!['Hair','Lash','Eye_Brown','Number'].includes(mesh.material.name);});
    const blob=new T.Mesh(new T.PlaneGeometry(3.2,1.5),new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}));blob.rotation.x=-Math.PI/2;blob.position.y=.03;root.add(blob);
    const ring=new T.Mesh(new T.RingGeometry(.82,1,48),glow(SILKS[id],0));ring.rotation.x=-Math.PI/2;ring.position.y=.05;root.add(ring);
    const sprite=map=>{const s=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,fog:false}));root.add(s);return s;},pin=sprite(pinArt(id)),name=sprite(nameArt(id));name.renderOrder=2;
    horses.push({root,motion,rig,rider,ring,pin,name,gait:id*.37,bank:0,seat:new T.Vector3,rump:new T.Vector3,bit:[new T.Vector3,new T.Vector3]});await pause();
  }
  flash=document.createElement('div');Object.assign(flash.style,{position:'absolute',inset:'0',background:'#fff',opacity:'0',pointerEvents:'none'});const photo=document.createElement('figure'),still=document.createElement('canvas'),caption=document.createElement('figcaption'),photoTitle=document.createElement('b'),photoText=document.createElement('span');photo.className='race-3d-photo';photo.hidden=true;still.width=640;still.height=360;caption.append(photoTitle,photoText);photo.append(still,caption);
  container.append(canvas,flash,photo);

  const o={},cam={fs:0,fl:0,fy:1.2,d:14,az:1,el:.2,fov:36},carried=new Map(),v=new T.Vector3,skin=color=>({skin:new T.Color(color),ink:'dark'});
  const COLORS=SILKS.map(skin),MUD={skin:new T.Color('#5d4636'),ink:'light'},GHOST=skin('#8f9c99'),IVORY=skin('#fbf3e0');
  let last=null,snap=true,cutTo='',photoOf=null,boardKey='',flashed=null,width=1,height=1;

  /* Broadcast coverage: mostly the tracking shot, with short cutaways between moves.
     Late in the race it stays wide so everyone can follow the numbers. */
  const PLAN=['wide','wide','rail','wide','wide','head','wide','wide','high','wide','rail','wide','head'];
  function coverage(f,s){
    if(reduced.matches||camera.aspect<.85||f.index<2||f.done||f.tiePending||f.tiebreak||s.finish)return f.done&&s.finish?.after>.05?'winner':'wide';
    return s.goal-Math.max(...f.active.map(id=>s.p[id]))<=2.5?'wide':PLAN[f.index%PLAN.length];
  }
  function shoot(f,s,kind){
    const aspect=camera.aspect,tall=aspect<.85,run=f.active,xs=run.map(id=>s.p[id]),still=reduced.matches;
    if(s.since<.15)return{fs:1.2,fl:0,fy:1.35,d:tall?17:12.5,az:tall?1.25:.98+(still?0:Math.sin(f.time*.12)*.12),el:.15,fov:36};
    if(f.done&&s.finish&&s.finish.after>.05){const w=f.winner;return{fs:s.p[w]*SP+s.extra+.3,fl:lat(w),fy:1.25,d:clamp(11.4/aspect,7,14),az:1.5+(still?.7:ease(s.finish.after/2.3)*.95),el:.09,fov:38};}
    const goal=s.goal,hiNow=Math.max(...xs),near=f.tiePending||goal-hiNow<=3,half=Math.tan(17*Math.PI/180)*aspect;let lo=Math.min(...xs),hi=near?Math.max(goal,hiNow)+.6:Math.min(goal,hiNow+2.2);
    const closing=Boolean(s.finish&&s.finish.after<.05&&!f.tiePending)||Boolean(f.tiePending&&s.finish?.after<.05);
    if(closing){const w=s.finish.winners[0];lo=Math.min(s.p[w],goal-1)-1.2;hi=Math.max(goal-1,s.p[w])+1.4;}else lo-=1.4;
    const far=clamp((goal-hiNow-2)/3.5),az=closing?(tall?-.75:-.58):tall?mix(.95,-1.12,far):mix(.3,-.78,far),span=(hi-lo)*SP+(closing?4.2:6.5);
    if(!closing&&kind!=='wide'&&kind!=='winner'){
      const mid=(Math.min(...xs)+hiNow)/2*SP,wide=(hiNow-Math.min(...xs))*SP+9;
      if(kind==='rail')return{fs:mid+.6,fl:0,fy:1.5,d:clamp(wide/(2*Math.tan(15*Math.PI/180)*aspect),13,19),az:.2,el:.045,fov:clamp(2*Math.atan(wide/(2*aspect*clamp(wide/(2*Math.tan(15*Math.PI/180)*aspect),13,19)))*180/Math.PI,26,52)};
      if(kind==='head')return{fs:hiNow*SP+2,fl:.6,fy:1.5,d:34,az:1.33,el:.12,fov:clamp(15*1.7/aspect,15,30)};
      return{fs:mid+2,fl:0,fy:0,d:clamp(wide/(2*half)*1.15,24,52),az:-.3,el:.62,fov:34};
    }
    return{fs:(lo+hi)/2*SP+NOSE*.5+far*(tall?-1.5:1.5),fl:0,fy:closing?(tall?1.8:2.7):.9,d:clamp((span*Math.cos(az)/(2*half)+span*Math.abs(Math.sin(az))*.42)*(tall&&!closing?1.22:1),closing?(tall?17:15.5):tall?13:9.5,46),az,el:closing?.15:tall?.33:.2,fov:34};
  }
  function draw(f,rolls=[]){
    if(disposed||container.dataset.contextLost)return false;
    const step=last===null?0:f.sceneTime-last,seek=last===null||step<0||step>.4;last=f.sceneTime;const dt=seek?0:step;if(seek){snap=true;if(f.index<0)carried.clear();}
    // Ground lost to earlier slow-motion dead heats stays lost, so nothing jumps.
    let lostBefore=0;for(const[index,value]of carried){if(index<f.index)lostBefore+=value;else if(index>f.index)carried.delete(index);}
    const move=decidingMove(f,rolls,lostBefore);if(move&&f.tiePending)carried.set(f.index,move.lostTotal-lostBefore);
    const slow=move&&f.into>=MOVE&&move.after<=0?move.rate:1,clock=f.time-(move?move.lost:lostBefore),since=clock-f.launchAt,run=runPace(since),S=HOME+ground(since),{positions:p,hidden}=boardPositions(f,rolls,move);
    const restart=f.tiePending&&move?.after>1.9,goal=restart?f.tieSpaces:move?move.goal:f.goal,extra=f.done&&move?3.4*ease(move.after/3.2):0;
    const planted=move&&move.after>0&&!restart?S-PACE*move.after:null,rail=planted??S,alpha=restart?ease((move.after-1.9)/.8):planted!==null?clamp(1-move.after/.45):1;
    const lead=Math.max(...f.active.map(id=>p[id])),heat=f.index<0?.12:f.done?1:clamp(1-(goal-lead-1)/5),state={p,finish:move,since,goal,extra};

    const kind=coverage(f,state),shot=shoot(f,state,kind);if(kind!==cutTo){if(cutTo)snap=true;cutTo=kind;}
    const k=snap||reduced.matches?1:1-Math.exp(-dt*(f.tiePending&&move?.after?9:move&&!f.done?6:1.9));snap=false;for(const key in cam)cam[key]+=(shot[key]-cam[key])*k;
    at(S+cam.fs,cam.fl,o);let lens=1;{const flat=Math.cos(cam.el)*cam.d,a=Math.sin(cam.az)*flat,reach=Math.cos(cam.az)*flat,b=Math.min(reach,19.6);lens=b<reach?reach/b:1;camera.position.set(o.x+o.dx*a+o.nx*b,Math.max(.5,cam.fy+Math.sin(cam.el)*cam.d+(reduced.matches?0:Math.sin(f.time*13)*run*.02)),o.z+o.dz*a+o.nz*b);}
    camera.fov=lens>1?Math.min(70,2*Math.atan(Math.tan(cam.fov*Math.PI/360)*Math.min(lens,1.7))*180/Math.PI):cam.fov;camera.lookAt(o.x,cam.fy,o.z);camera.updateProjectionMatrix();camera.updateMatrixWorld();

    // whole seconds since this roll's horses began to move, slowed on the deciding move
    const beat=move?(move.after>0?1.14+move.after:Math.max(0,f.into-MOVE)*move.rate):f.into-MOVE,target=f.index>=0&&f.revealed?rolls[f.index]?.positions:null,movers=target?f.active.filter(id=>target[id]>f.previous[id]):[];
    horses.forEach((h,id)=>{
      const won=f.done&&f.winner===id,cheer=won&&move?ease((move.after-.3)/1.1):0,moved=Boolean(target&&f.active.includes(id)&&target[id]>f.previous[id]),drive=Boolean(move&&move.after<=0&&f.into>=MOVE&&move.goal-p[id]<4.2&&move.field.includes(id));
      const burst=moved&&beat>=0?clamp(1-beat*.8):0,effort=clamp(.3*run+burst*.7+(drive?.4:0)),whip=(moved||drive)&&beat>0?ease(beat/.16)*(1-ease((beat-1.45)/.3))*(1-cheer):0,stroke=((beat>0?beat:0)/(.5+id*.02))%1;
      at(S+p[id]*SP+(won?extra:0)+run*Math.sin(f.time*1.1+id*2.1)*.1,lat(id)+run*Math.sin(f.time*.7+id*1.7)*.09,o);h.root.visible=!hidden[id];h.root.position.set(o.x,0,o.z);h.root.rotation.y=o.h;
      h.gait+=dt*slow*(run<.02?1:mix(.8,1.02,run)+.2*burst);const phase=h.rig.sample(h.gait,ease(run*2.2),effort,clamp((f.index+1)/26)),turning=Math.abs(o.dx)<.999?1:0;
      h.bank+=(turning*.075*run-h.bank)*(seek?1:Math.min(1,dt*2));h.motion.rotation.set(-h.bank,0,run*.026*Math.sin(phase*Math.PI*2+.9));h.motion.position.y=run*.03*Math.sin(phase*Math.PI*2-.6);h.root.updateMatrixWorld(true);
      const local=x=>h.motion.worldToLocal(x);local(h.rig.at('seat',h.seat));local(h.rig.at('rump',h.rump));local(h.rig.bit(-1,h.bit[0]));local(h.rig.bit(1,h.bit[1]));
      h.rider.pose({seat:h.seat,bit:h.bit,rump:h.rump,ph:phase,run,e:effort,whip,wph:stroke,cel:cheer});
      const mine=f.follow===id,size=clamp(camera.position.distanceTo(h.root.position)*.034*Math.tan(camera.fov*Math.PI/360)/.306*(mine?1.25:1)*(camera.aspect<.85?1.15:1),.3,1.7);
      h.ring.material.opacity=f.done?0:Math.max(burst,mine?.75:0);h.ring.scale.set(1.6*(1+burst*.25),.8*(1+burst*.25),1);
      h.pin.visible=since>.1;h.pin.scale.set(size*.86,size,1);h.pin.position.set(.2,2.65+size*.55,0);h.pin.material.opacity=1-cheer;
      const shown=f.done&&!won?0:won?1:moved&&f.revealed&&!f.tiePending?ease((f.into-LAND-.1)/.2)*(1-ease((f.into-2.9)/.35)):0;h.name.visible=shown>.01;h.name.material.opacity=shown;const wide=camera.aspect<.85?.72:1;h.name.scale.set(size*5.1*wide,size*.7*wide,1);h.name.position.set(.2,2.65+size*(1.55+.78*Math.max(0,won?0:movers.indexOf(id)))-(won?size*.7*cheer:0)+cheer*.75,0);
      if(run>.2&&dt>0&&!hidden[id]&&Math.random()<dt*slow*(low?14:26)*(1+burst)){
        const foot=h.rig.feet()[2+Math.floor(Math.random()*2)];world.hoof(foot.x,foot.z,o.h);const wet=condition==='rain',V=PACE*run;puff(foot.x,.1,foot.z,[-o.dx*1.5+o.dx*V*.55+(Math.random()-.5),.8+Math.random()*1.4,o.dz*V*.55-o.dz*1.5+(Math.random()-.5)],wet?'#8c9490':'#b99c7c',.35+Math.random()*.4,.8,1.2,.24+.2*burst);
        for(let n=0;n<2;n++)puff(foot.x,.08,foot.z,[o.dx*V*(.35+Math.random()*.3)+(Math.random()-.5)*2.4,2.2+Math.random()*3,o.dz*V*(.35+Math.random()*.3)+(Math.random()-.5)*2.4],wet?'#33261d':'#5a432f',.035+Math.random()*.06,.9,9.8,1);
        if(condition!=='sunny'&&Math.random()<.5){h.rig.nose(v);puff(v.x,v.y,v.z,[o.dx*V*.8,.3,o.dz*V*.8],'#e8eeec',.16,.6,0,.22);}
      }
    });
    ladder.forEach((g,n)=>{at(S+n*SP+NOSE,0,o);g.position.set(o.x,0,o.z);g.rotation.y=o.h;g.visible=n<goal&&alpha>0;g.line.visible=n<goal-1;g.line.material.opacity=(n?.4:.6)*alpha*(condition==='fog'?1.5:1);if(g.number)g.number.material.opacity=.92*alpha;});
    at(rail+wireAt(goal),0,o);wire.position.set(o.x,0,o.z);wire.rotation.y=o.h;wire.visible=alpha>0;curtain.material.uniforms.t.value=f.time;curtain.material.uniforms.a.value=alpha*(.75+.5*heat);strip.material.opacity=alpha;
    const raised=move&&!restart?ease((move.reveal-.05)/.4):0;strip.visible=!raised;finish.visible=raised>0;finish.position.copy(wire.position);finish.rotation.y=o.h;finish.scale.y=Math.max(.01,raised);
    lane.visible=f.follow>=0&&f.active.includes(f.follow)&&!f.done&&!f.tiePending;if(lane.visible){const id=f.follow,a=S+p[id]*SP+1.9,b=Math.max(a,S+wireAt(goal));for(let n=0;n<=PN;n++)for(let side=0;side<2;side++){at(mix(a,b,n/PN),lat(id)+(side?.62:-.62),o);laneAt.set([o.x,.028,o.z],(n*2+side)*3);}laneShape.attributes.position.needsUpdate=true;lane.material.color.set(SILKS[id]).lerp(tint.set('#fff'),.25);}
    at(HOME,0,o);gate.position.set(o.x,0,o.z);gate.rotation.y=o.h;gate.visible=S<HOME+190;const open=ease((since+.05)/.3);doors.forEach(([hinge,side])=>{hinge.rotation.y=side*open*1.7;});

    // the crossing: one soft flash, once
    const crossed=move&&p[move.winners[0]]*SP+NOSE>=wireAt(move.goal);if(!move)flashed=null;else if(crossed&&flashed!==f.index&&!seek){flashed=f.index;if(!reduced.matches)flash.animate?.([{opacity:.55},{opacity:0}],{duration:450,easing:'ease-out'});}
    if(f.done&&move?.after>0&&move.after<3.4&&!reduced.matches&&dt>0){const w=horses[f.winner].root.position;at(S,0,o);for(let n=0;n<(low?4:9);n++)puff(w.x+(Math.random()-.5)*7+o.dx*3,4.5+Math.random()*2,w.z+(Math.random()-.5)*7+o.dz*3,[o.dx*PACE+(Math.random()-.5)*2,-.5,o.dz*PACE+(Math.random()-.5)*2],[SILKS[f.winner],'#ffe1a0','#fff8e8'][n%3],.17,2.4,3.2,1);}
    settleDust(dt*slow);at(S+cam.fs,0,o);world.update(f.time,o,camera.position,reduced.matches?0:heat);

    const key=f.index+'|'+f.exact.join()+'|'+f.done+f.tiePending;if(key!==boardKey){boardKey=key;const order=[...f.active].sort((a,b)=>f.exact[b]-f.exact[a]||a-b);world.board(order.map(id=>({n:id+1,name:titles[id],color:SILKS[id],v:f.index<0?'Ready':f.done&&f.winner===id?'WINNER':f.goal-f.exact[id]+' to go'})),raceName||'The Track');}
    drawDice(f,rolls,move);if(crossed&&photoOf!==f.index&&!seek){photoOf=f.index;takePhoto(S+wireAt(move.goal),move.winners.length>1);}if(!move||restart){photoOf=move?photoOf:null;photo.hidden=true;}else if(photoOf===f.index)showPhoto(f,rolls,move);
    renderer.clear();renderer.render(scene,camera);renderer.clearDepth();renderer.render(dice.scene,dice.cam);
  }
  /* the official photo: a second camera standing exactly on the wire */
  const eye=new T.PerspectiveCamera(46,16/9,.1,900);
  function takePhoto(s,heat){
    at(s,8,o);const y=2.5,x=o.x,z=o.z;eye.position.set(x,y,z);at(s,-1,o);eye.lookAt(o.x,1.25,o.z);eye.updateMatrixWorld();
    const hide=[curtain,lane,...horses.flatMap(h=>[h.pin,h.name,h.ring])],was=hide.map(n=>n.visible);hide.forEach(n=>n.visible=false);renderer.clear();renderer.render(scene,eye);hide.forEach((n,i)=>n.visible=was[i]);
    const pen=still.getContext('2d'),w=canvas.width,h=canvas.height;
    pen.filter='saturate(.55) contrast(1.12)';pen.drawImage(canvas,0,0,w,h,0,0,still.width,still.height);pen.filter='none';pen.fillStyle='#e8353a';pen.fillRect(still.width/2-1,0,2,still.height);photoTitle.textContent=heat?'Photo finish: dead heat':'Photo finish';photoText.textContent='';
  }
  function showPhoto(f,rolls,move){
    photo.hidden=move.reveal<.6;if(!f.done||photoText.textContent)return;const spots=rolls[f.index].positions,rest=move.field.filter(id=>id!==f.winner).map(id=>spots[id]),gap=move.goal-Math.max(...rest);
    photoText.textContent=`${titles[f.winner]} by ${gap===1?'a length':gap+' lengths'}`;
  }
  function drawDice(f,rolls,move){
    const roll=rolls[f.index],show=roll&&!f.tiePending&&!f.done;dice.show(Boolean(show));if(!show){dice.spark(1,[]);return;}
    dice.scene.position.z=move?7*ease((f.into-MOVE-.05)/.4):0; // clear the finish for the horses
    dice.load(roll.dice,f.index);const out=d=>f.tiebreak&&!f.active.includes(d-1),colors=roll.dice.map((d,i)=>i===roll.mudDieIdx?MUD:i===roll.fogDieIdx?GHOST:out(d)?IVORY:COLORS[d-1]);
    dice.pose(clamp(f.into/LAND),ease((f.into-LAND)/.25),colors,false,f.time);const links=[];
    if(f.revealed)roll.dice.forEach((d,i)=>{if(i===roll.mudDieIdx||out(d))return;v.copy(horses[d-1].root.position);v.y=1.5;v.project(camera);if(v.z<1)links.push({die:i,ndc:[clamp(v.x,-1.1,1.1),clamp(v.y,-1.1,1.1)],color:i===roll.fogDieIdx?'#cfd8d4':SILKS[d-1]});});
    dice.spark(clamp((f.into-LAND-.12)/.7),links);
  }
  function resize(){
    const box=container.getBoundingClientRect();if(box.width<1||box.height<1)return;width=box.width;height=box.height;renderer.setSize(Math.round(width),Math.round(height),false);
    camera.aspect=width/height;const tall=camera.aspect<.85,px=clamp(Math.min(width*.085,height*.12),40,104);camera.setViewOffset(width,height,0,Math.round(height*(tall?.1:.07)),width,height);
    dust.material.uniforms.h.value=height*renderer.getPixelRatio()*.9;dice.aim(width,height,width/2,height-px*(tall?1.9:1.55),px);snap=true;
  }
  observer=new ResizeObserver(resize);observer.observe(container);resize();
  try{await renderer.compileAsync(scene,camera);}catch{}
  return{draw,dispose,
    reduceQuality(){const ratio=Math.max(.75,renderer.getPixelRatio()-.25);if(ratio===renderer.getPixelRatio())return;renderer.setPixelRatio(ratio);container.dataset.renderScale=String(ratio);dust.material.uniforms.h.value=height*ratio*.9;},
    retainVictory:()=>null};
  }catch(error){dispose();throw error;}
}
