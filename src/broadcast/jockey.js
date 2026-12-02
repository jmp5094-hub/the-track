import {SILKS} from './playback.mjs';

// Shared rider geometry keeps the race and winner procession visually identical.
export function createJockeyFactory(T){
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const geo = {
    sphere: new T.SphereGeometry(1, 18, 12),tube: new T.CylinderGeometry(1,1,1,10),
  };
  const standard = (color, rest = {}) => new T.MeshStandardMaterial({ color, roughness: .64, ...rest });
  const shape = (parent, g, material, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const node = new T.Mesh(g, material); node.position.set(x,y,z); node.scale.set(sx,sy,sz); parent.add(node); return node;
  };
  const ball = (parent, m, x, y, z, rx, ry, rz) => shape(parent, geo.sphere, m, x,y,z,rx,ry,rz);
  const join = (parent, m, a, b, at, bt = at, g = geo.sphere) => {
    const delta = b.clone().sub(a), length = delta.length();
    const middle = a.clone().lerp(b,.5);
    const node = shape(parent,g,m,middle.x,middle.y,middle.z,at,g === geo.sphere ? length * .57 : length,bt);
    node.quaternion.setFromUnitVectors(V(0,1,0), delta.normalize());
    return node;
  };
  const curve = (parent, m, points, radius, sides = 7) => {
    const path = new T.CatmullRomCurve3(points.map(p => V(...p)));
    return shape(parent, new T.TubeGeometry(path, 18, radius, sides, false),m,0,0,0);
  };
  const boots = standard('#272523',{roughness:.65});
  const pants = standard('#e6decd',{roughness:.92});
  const leather = standard('#292421',{roughness:.72});
  const skin = standard('#a77561',{roughness:.88});
  const lens = standard('#333a39',{metalness:.08,roughness:.23});
  const piping = standard('#e5d2ae',{roughness:.88});

  return function createJockey(id,root,rig){
    const jockey = new T.Group(); jockey.position.set(-.095,1.52,0);
    const torso=new T.Group();torso.name='jockey-torso';jockey.add(torso);
    const arms=[];
    const suit = standard(SILKS[id],{roughness:.91});
    ball(jockey,pants,-.05,.081,0,.153,.10,.144);
    join(torso,suit,V(-.02,.16,0),V(.42,.384,0),.122,.146);
    ball(torso,suit,.29,.318,0,.181,.099,.148);
    join(torso,suit,V(.36,.354,0),V(.45,.368,0),.084,.095);
    const face = ball(torso,skin,.49,.423,0,.117,.080,.085); face.rotation.z=.15;
    const helmet = ball(torso,suit,.455,.492,0,.126,.096,.105); helmet.rotation.z=.16;
    const visor = ball(torso,leather,.55,.473,0,.093,.024,.116); visor.rotation.z=.13;
    curve(torso,lens,[[.497,.445,-.081],[.57,.451,-.060],[.593,.45,0],[.567,.452,.06],[.497,.445,.081]],.021,6);
    for(const side of [-1,1]) {
      const leg = side * .23;
      join(jockey,pants,V(-.099,.117,side*.101),V(.168,-.016,leg),.084,.067);
      ball(jockey,pants,.163,-.016,leg,.078,.068,.075);
      join(jockey,boots,V(.168,-.032,leg),V(.002,-.304,side*.267),.049,.05);
      const shoe = ball(jockey,boots,.043,-.306,side*.266,.091,.037,.049);shoe.rotation.z=-.16;
      const shoulder = V(.30,.326,side*.13), elbow = V(.293,.199,side*.186);
      const grip = V(.556,.205,side*.157);
      const upper=new T.Group();upper.name='jockey-shoulder';upper.position.copy(shoulder);torso.add(upper);
      const lower=new T.Group();lower.name='jockey-elbow';lower.position.copy(elbow).sub(shoulder);upper.add(lower);
      join(upper,suit,V(0,0,0),elbow.clone().sub(shoulder),.061,.055);
      join(lower,suit,V(0,0,0),grip.clone().sub(elbow),.049,.045);
      join(lower,piping,V(.48,.207,side*.162).sub(elbow),V(.506,.207,side*.161).sub(elbow),.05,.053,geo.tube);
      ball(lower,leather,.559-elbow.x,.205-elbow.y,side*.154-elbow.z,.052,.029,.034);
      arms.push({upper,lower,grip:V(.559-elbow.x,.205-elbow.y,side*.154-elbow.z),side});
    }
    const reinGeometry=new T.BufferGeometry(),reinPositions=new Float32Array(2*10*2*3);
    reinGeometry.setAttribute('position',new T.BufferAttribute(reinPositions,3).setUsage(T.DynamicDrawUsage));
    const reins=new T.LineSegments(reinGeometry,new T.LineBasicMaterial({color:'#3c3025',transparent:true,opacity:.8}));reins.name='MovingReins';reins.frustumCulled=false;root.add(reins);
    const hand=V(0,0,0),bit=V(0,0,0),toLocal=new T.Matrix4();
    function poseReins(energy){
      jockey.updateWorldMatrix(true,true);toLocal.copy(root.matrixWorld).invert();let at=0;
      for(const arm of arms){
        hand.copy(arm.grip).applyMatrix4(arm.lower.matrixWorld).applyMatrix4(toLocal);rig.bitPoint(arm.side,bit).applyMatrix4(toLocal);
        for(let segment=0;segment<10;segment++)for(const step of[segment,segment+1]){
          const t=step/10;reinPositions[at++]=hand.x+(bit.x-hand.x)*t;reinPositions[at++]=hand.y+(bit.y-hand.y)*t-Math.sin(t*Math.PI)*(.085-.045*energy);reinPositions[at++]=hand.z+(bit.z-hand.z)*t;
        }
      }
      reinGeometry.attributes.position.needsUpdate=true;reins.visible=root.visible;
    }
    return {jockey,torso,arms,poseReins};
  };
}
