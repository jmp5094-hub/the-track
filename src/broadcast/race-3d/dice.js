import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const N=[[1,0,0],[0,1,0],[0,0,1],[0,0,-1],[0,-1,0],[-1,0,0]].map(a=>new T.Vector3(...a)),UP=new T.Vector3(0,1,0);
const PIP=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
export function buildDice(){
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(24,1,.1,200);
  scene.add(new T.HemisphereLight('#fff','#9a8468',1.7));const key=new T.DirectionalLight('#fff3dc',2.6);key.position.set(-4,9,5);scene.add(key);
  const geo=new RoundedBoxGeometry(1,1,1,5,.15),disc=new T.CircleGeometry(.092,18);
  const blob=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,4,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(1,'#fff0');x.fillStyle=g;x.fillRect(0,0,64,64);return new T.CanvasTexture(c)})();
  const dice=[0,1].map(i=>{
    const g=new T.Group(),skin=new T.MeshStandardMaterial({color:'#fbf3e0',roughness:.28}),ink=new T.MeshStandardMaterial({color:'#1c2420',roughness:.5});
    g.add(new T.Mesh(geo,skin));
    N.forEach((n,v)=>{const f=new T.Group();f.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),n);for(const p of PIP[v+1]){const d=new T.Mesh(disc,ink);d.position.set((p%3-1)*.25,(Math.floor(p/3)-1)*.25,.503);f.add(d);}g.add(f);});
    const sh=new T.Mesh(new T.PlaneGeometry(2.1,2.1),new T.MeshBasicMaterial({map:blob,color:'#000',transparent:true,opacity:.5,depthWrite:false}));sh.rotation.x=-Math.PI/2;
    scene.add(g,sh);return{g,skin,ink,sh,q:new T.Quaternion,axis:new T.Vector3(1,0,0),x:(i-.5)*1.55,yaw:0};
  });
  const sparks=Array.from({length:14},()=>{const s=new T.Sprite(new T.SpriteMaterial({map:blob,transparent:true,depthTest:false}));s.visible=false;scene.add(s);return s});
  const ivory=new T.Color('#fbf3e0'),dark=new T.Color('#1c2420'),pale=new T.Color('#fff'),A=new T.Quaternion,E=new T.Vector3;let layout={};
  return{scene,cam,
    aim(w,h,cx,cy,px){const D=h/(2*Math.tan(12*Math.PI/180)*px);cam.aspect=w/h;cam.position.set(0,D*.87,D*.49);cam.lookAt(0,.2,0);cam.setViewOffset(w,h,w/2-cx,h/2-cy,w,h);cam.updateProjectionMatrix();cam.updateMatrixWorld();layout={D};},
    load(vals,side){dice.forEach((d,i)=>{d.q.setFromUnitVectors(N[vals[i]-1],UP);d.yaw=(Math.sin(vals[0]*7+vals[1]*3+i*5+side)*.35);d.q.premultiply(A.setFromAxisAngle(UP,d.yaw));d.axis.set(Math.sin(side*3+i),.4,Math.cos(side*2+i*2)).normalize();d.side=side%2?1:-1;});},
    pose(k,tint,colors,shake,time){ // k 0..1 toss, tint 0..1 colour reveal
      dice.forEach((d,i)=>{const r=1-k,x=d.x+d.side*r*r*(7+i*2),y=.5+2.8*Math.pow(r,1.3)*Math.abs(Math.cos(k*Math.PI*3.5+i*.35))*(k<1?1:0),z=r*r*(3+i);
        d.g.position.set(x,y,z);d.g.quaternion.copy(d.q).premultiply(A.setFromAxisAngle(d.axis,r*r*(15+i*4)));
        if(shake){d.g.position.x+=Math.sin(time*47+i*2)*.13;d.g.position.y+=.35+Math.abs(Math.sin(time*31+i))*.5;d.g.quaternion.premultiply(A.setFromAxisAngle(d.axis,Math.sin(time*23+i)*1.1));}
        d.sh.position.set(d.g.position.x,.01,d.g.position.z);const lift=d.g.position.y-.5;d.sh.material.opacity=.5/(1+lift*1.4);
        d.skin.color.copy(ivory).lerp(E.set?colors[i].skin:ivory,tint);d.ink.color.copy(dark).lerp(colors[i].ink==='light'?pale:dark,tint);d.g.scale.setScalar(1+Math.sin(Math.min(1,tint)*Math.PI)*.12);});},
    spark(k,links){let n=0;for(const l of links){for(let j=0;j<7;j++){const s=sparks[n++];if(!s)break;const t=Math.min(1,Math.max(0,k*1.5-j*.07));s.visible=t>0&&t<1&&k<1;if(!s.visible)continue;
        E.set(l.ndc[0],l.ndc[1],.5).unproject(cam).sub(cam.position);const f=cam.getWorldDirection(new T.Vector3);E.multiplyScalar((layout.D-1)/E.dot(f)).add(cam.position);
        const e=t*t*(3-2*t);s.position.set(dice[l.die].x,.6,0).lerp(E,e);s.position.y+=Math.sin(e*Math.PI)*.8;s.material.color.set(l.color);s.scale.setScalar((.75-j*.08)*(1-.3*t));}}
      while(n<sparks.length)sparks[n++].visible=false;},
    show(v){dice.forEach(d=>d.g.visible=d.sh.visible=v)}};
}
