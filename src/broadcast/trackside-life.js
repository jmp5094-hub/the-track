import {clamp,smooth} from './playback.mjs';

export function createTracksideLife(T,scene){
  const root=new T.Group();root.name='TrackOfficials';scene.add(root);
  const sphere=new T.SphereGeometry(1,10,7),box=new T.BoxGeometry(1,1,1);
  const cloth=new T.MeshStandardMaterial({color:'#315747',roughness:.9}),cream=new T.MeshStandardMaterial({color:'#dbcba8',roughness:.9}),skin=new T.MeshStandardMaterial({color:'#bb8b6b',roughness:.95}),dark=new T.MeshStandardMaterial({color:'#302c27',roughness:.9});
  const piece=(parent,g,material,x,y,z,sx,sy,sz)=>{const m=new T.Mesh(g,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m;};
  function official(){
    const person=new T.Group();root.add(person);
    piece(person,sphere,cloth,0,1.04,0,.22,.34,.15);piece(person,box,cream,0,.94,.145,.28,.035,.025);
    const head=new T.Group();head.position.y=1.53;person.add(head);
    piece(head,sphere,skin,0,0,0,.115,.14,.11);piece(head,sphere,cloth,0,.105,0,.13,.06,.12);piece(head,box,dark,0,.09,.105,.18,.018,.1);
    for(const side of[-1,1]){piece(person,sphere,dark,side*.095,.42,0,.07,.38,.075);piece(person,box,dark,side*.095,.065,.055,.12,.10,.22);}
    const arms=[-1,1].map(side=>{const arm=new T.Group();arm.position.set(side*.23,1.22,0);person.add(arm);piece(arm,sphere,cloth,0,-.19,0,.065,.23,.07);piece(arm,sphere,skin,0,-.43,0,.06,.065,.06);return arm;});
    return {person,head,arms};
  }
  const starter=official(),marshal=official(),finish=official();
  starter.person.name='Starter';marshal.person.name='RailMarshal';finish.person.name='FinishOfficial';
  const flag=new T.Group();flag.position.y=-.43;starter.arms[1].add(flag);
  piece(flag,box,cream,0,.33,0,.028,.72,.028);
  const fabric=new T.PlaneGeometry(.58,.35,6,2),flagMesh=new T.Mesh(fabric,new T.MeshStandardMaterial({color:'#d9bc7c',side:T.DoubleSide,roughness:.9}));flagMesh.position.set(.29,.57,0);flag.add(flagMesh);
  piece(marshal.person,box,dark,-.09,1.03,.2,.23,.31,.035);marshal.arms[0].rotation.x=-.55;
  function update(frame,reduced){
    const t=frame.time,leader=frame.world[frame.leaders[0]];
    starter.person.position.set(frame.startX-.8,0,-6.1);marshal.person.position.set(30,0,-6.2);finish.person.position.set(frame.finishX+2.5,0,-6.1);
    const raised=reduced?0:smooth(clamp((t-frame.launchAt+1)/.65))*(1-smooth(clamp((t-frame.launchAt)/.7)));
    starter.arms[1].rotation.z=-.2+raised*2.35;flag.rotation.z=-starter.arms[1].rotation.z;
    const positions=fabric.attributes.position;
    for(let i=0;i<positions.count;i++){const reach=(positions.getX(i)+.29)/.58;positions.setZ(i,reduced?0:reach*.045*Math.sin(t*4+reach*5));}positions.needsUpdate=true;
    for(const actor of[starter,marshal,finish])actor.head.rotation.y=reduced?0:clamp((leader-actor.person.position.x)*.045,-.65,.65);
    const salute=frame.done&&!reduced?smooth(clamp((frame.into-2.52)/.55)):0;
    finish.arms[1].rotation.z=-.1+salute*(1.8+.16*Math.sin(t*3));
    root.visible=frame.active.length>0;
  }
  return {root,update};
}
