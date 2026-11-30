// Low-poly seasonal scenery leaves the numbered course and race rules intact.
export function christmasHat(T,elf=false){
  const group=new T.Group();group.name=elf?'ChristmasElfHat':'ChristmasSantaHat';
  const cloth=new T.MeshStandardMaterial({color:elf?'#256543':'#b9343b',roughness:.9}),trim=new T.MeshStandardMaterial({color:elf?'#b33e39':'#fff4de',roughness:1}),gold=new T.MeshStandardMaterial({color:'#e7bc62',metalness:.35,roughness:.45});
  const points=elf?[[0,.02,0],[0,.19,0],[0,.36,.045],[0,.41,.15],[0,.33,.23]]:[[0,.02,0],[0,.18,0],[0,.32,.035],[0,.37,.15],[0,.29,.22]];
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),positions=[],indices=[],rings=12,sides=12;
  for(let i=0;i<=rings;i++){const p=path.getPoint(i/rings),radius=.16*Math.pow(1-i/rings,.8)+.004;for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2;positions.push(p.x+Math.cos(a)*radius,p.y,p.z+Math.sin(a)*radius*.82);if(i<rings&&j<sides){const n=i*(sides+1)+j;indices.push(n,n+sides+1,n+1,n+1,n+sides+1,n+sides+2);}}}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();group.add(new T.Mesh(geometry,cloth));
  const brim=new T.Mesh(new T.TorusGeometry(.148,.038,6,18),trim);brim.rotation.x=Math.PI/2;brim.scale.y=.85;brim.position.y=.035;group.add(brim);
  const end=path.getPoint(1),pom=new T.Mesh(new T.SphereGeometry(elf?.043:.064,10,8),elf?gold:trim);pom.position.copy(end);group.add(pom);
  if(elf)for(let i=0;i<5;i++){const a=i/5*Math.PI*2,tip=new T.Mesh(new T.ConeGeometry(.047,.11,3),trim);tip.position.set(Math.cos(a)*.145,-.014,Math.sin(a)*.12);tip.rotation.z=Math.PI;group.add(tip);}
  group.position.set(0,.075,.015);return group;
}

export function createChristmasSnow(T,parent,{minimum=-4,maximum=4,near=-4,far=4,height=5,count=70,size=.065}={}){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
  const ctx=canvas.getContext('2d'),glow=ctx.createRadialGradient(16,16,0,16,16,15);
  glow.addColorStop(0,'#ffffff');glow.addColorStop(.35,'#ffffff');glow.addColorStop(1,'#ffffff00');ctx.fillStyle=glow;ctx.fillRect(0,0,32,32);
  const texture=new T.CanvasTexture(canvas),positions=new Float32Array(count*3),geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
  const points=new T.Points(geometry,new T.PointsMaterial({map:texture,color:'#eff8ff',size,transparent:true,opacity:.8,depthWrite:false,alphaTest:.035}));
  points.name='ChristmasSnowfall';points.frustumCulled=false;parent.add(points);
  const wrap=(value,span)=>((value%span)+span)%span;
  function update(time,reduced=false){
    points.visible=!reduced;if(reduced)return;
    for(let i=0;i<count;i++){
      positions[i*3]=minimum+wrap(i*17.317+Math.sin(time*.23+i)*.26,maximum-minimum);
      positions[i*3+1]=height-wrap(time*(.32+i%5*.065)+i*.713,height);
      positions[i*3+2]=near+wrap(i*7.371+Math.sin(time*.18+i*1.7)*.19,far-near);
    }
    geometry.attributes.position.needsUpdate=true;
  }
  update(0);return {points,update};
}

export function decorateChristmasArena(T,scene,{minimum,maximum,gateGroup,finishGroup,gateX,finishX}){
  const root=new T.Group();root.name='ChristmasTrackside';scene.add(root);
  const mat=(color,rest={})=>new T.MeshStandardMaterial({color,roughness:.9,...rest});
  const green=mat('#204d35'),red=mat('#a83c3c'),cream=mat('#e9dfc9'),gold=mat('#d6ad56',{metalness:.3,roughness:.5}),snow=mat('#dce8e8',{roughness:1});
  const sphere=new T.SphereGeometry(1,8,6),box=new T.BoxGeometry(1,1,1),cone=new T.ConeGeometry(1,1,8),cylinder=new T.CylinderGeometry(1,1,1,8);
  function mesh(parent,geometry,material,x,y,z,sx,sy=sx,sz=sx){const n=new T.Mesh(geometry,material);n.position.set(x,y,z);n.scale.set(sx,sy,sz);parent.add(n);return n;}
  function batch(geometry,material,items){const n=new T.InstancedMesh(geometry,material,items.length),dummy=new T.Object3D();items.forEach(([x,y,z,sx,sy,sz,color],i)=>{dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();n.setMatrixAt(i,dummy.matrix);if(color)n.setColorAt(i,new T.Color(color));});n.computeBoundingSphere();root.add(n);}
  const middle=(minimum+maximum)/2,length=maximum-minimum;
  // Snow settles on the verge, outside the six lanes and the numbered markers.
  mesh(root,box,snow,middle,-.015,12,length,.12,8.5);
  mesh(root,box,snow,middle,.015,-8.48,length,.14,2.45);
  mesh(root,box,snow,middle,8.69,-15.2,length,.11,7.3);
  for(const side of [-1,1])mesh(root,box,snow,middle,.87,side*7.17,length,.045,.14);
  const drifts=[];
  for(let x=minimum+.7,i=0;x<maximum;x+=2.1,i++)for(const side of [-1,1]){
    if(Math.abs(x-finishX)<2.5)continue;
    drifts.push([x,.02,side*(6.72+i%3*.16),1.5,.11+i%3*.035,.25+i%2*.12]);
  }
  batch(sphere,snow,drifts);
  const bulbs=[],greenery=[],colors=['#f6cf84','#d85848','#f7dda3','#80ac75'];
  // Garlands stay behind the far rail and along the grandstand roofline.
  for(const [height,z,spacing,sag] of [[2.25,-9.55,1.05,.4],[8.25,-11.6,1.35,.55]]){
    for(let x=minimum+.3,i=0;x<maximum;x+=spacing,i++){
      const y=height-sag*Math.abs(Math.sin((x-minimum)/8.6*Math.PI));
      greenery.push([x,y,z,spacing*.64,.11,.12]);
      bulbs.push([x,y-.16,z+.07,.085,.12,.085,colors[i%4]]);
    }
  }
  batch(sphere,green,greenery);batch(sphere,new T.MeshBasicMaterial({color:'#ffffff'}),bulbs);
  const leaves=[],snowCaps=[],trunks=[],ornaments=[];
  for(let x=minimum+3,i=0;x<maximum;x+=17.2,i++){
    const z=-8.35,h=i%2?2.3:2.8;
    trunks.push([x,.24,z,.12,.48,.12]);
    for(let j=0;j<3;j++){const y=.6+j*h*.23,r=.68-j*.16;leaves.push([x,y,z,r,h*.63,r]);snowCaps.push([x,y+h*.15,z,r*.62,h*.36,r*.62]);}
    for(let j=0;j<7;j++){const angle=j*2.4,y=.6+j*.2,r=.54-j*.047;ornaments.push([x+Math.cos(angle)*r,y,z+Math.sin(angle)*r,.07,.075,.07,colors[j%4]]);}
    mesh(root,sphere,gold,x,h*.84,z,.12);
    // Small gift boxes sit outside the rails, never on a racing space.
    for(let j=0;j<2;j++){const gx=x+.72+j*.42,gz=z+.15,material=j%2?green:red;mesh(root,box,material,gx,.23,gz,.36,.46,.4);mesh(root,box,gold,gx,.24,gz,.055,.49,.42);mesh(root,box,gold,gx,.47,gz,.38,.025,.07);}
  }
  batch(cone,green,leaves);batch(cone,snow,snowCaps);batch(cylinder,mat('#614d35'),trunks);batch(sphere,new T.MeshBasicMaterial({color:'#ffffff'}),ornaments);
  // Wreaths and red bows repeat along the grandstand, clear of the field.
  for(let x=minimum+5;x<maximum;x+=17.2){mesh(root,new T.TorusGeometry(.58,.13,6,14),green,x,6.35,-12.08,1);mesh(root,sphere,red,x-.17,5.82,-11.91,.22,.13,.08);mesh(root,sphere,red,x+.17,5.82,-11.91,.22,.13,.08);mesh(root,sphere,gold,x,5.82,-11.8,.07);}
  // Gate and finish decorations move with their existing groups during roll-offs.
  for(let i=0;i<13;i++)mesh(gateGroup,sphere,new T.MeshBasicMaterial({color:colors[i%4]}),gateX,2.65,(i-6)*.77,.065,.08,.065);
  for(const z of [-7.13,7.13])for(let i=0;i<5;i++)mesh(finishGroup,box,i%2?red:cream,finishX,.15+i*.18,z,.33,.17,.32);
  const snowfall=createChristmasSnow(T,root,{minimum,maximum,near:-14,far:12,height:11,count:380,size:.12});
  return {root,update:snowfall.update};
}
