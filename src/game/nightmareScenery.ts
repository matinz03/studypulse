import * as THREE from 'three';

function surface(color: string, metalness = 0.1) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.66, metalness, flatShading:true });
}

function piece(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material,
  x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  mesh.scale.set(sx,sy,sz);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

export function disposeScene(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

export function buildLandmark(act: number) {
  const group = new THREE.Group();
  const rock = surface(['','#405367','#752e40','#394952','#672034','#645957'][act] || '#405367');
  const pale = surface(act === 1 ? '#d9e8ed' : '#b79b84');
  const brass = surface('#c59858',0.55);
  const box = new THREE.BoxGeometry();
  const peak = new THREE.ConeGeometry(1,1,6);
  if (act === 1) {
    for(let i=0;i<9;i++) {
      const height = 3 + Math.sin(i*2.7)**2 * 5;
      const x = (i-4)*2.8, z = -6-Math.cos(i)*2;
      piece(group,peak,rock,x,height/2-.6,z,3.8,height,3.5);
      piece(group,peak,pale,x,height*.86-.59,z,1.08,height*.28,1);
    }
  } else if (act === 2) {
    for(let i=0;i<15;i++) {
      const x=(i%8-3.5)*2.4, z=-4.5-Math.floor(i/8)*3;
      const h=1.5+Math.abs(Math.sin(i*3.5))*2.4;
      piece(group,peak,rock,x,h/2,z,.36,h,.4);
      for(const side of [-1,1]) piece(group,peak,rock,x+side*.4,h*.58,z,.21,h*.58,.2).rotation.z=-side*.64;
    }
  } else if(act===3) {
    for(let i=0;i<9;i++) {
      const x=(i-4)*1.8, h=2+Math.abs(Math.cos(i*1.6))*2.5;
      piece(group,box,rock,x,h/2,-6,1.45,h,1.6);
      piece(group,box,pale,x,h,-6,1.56,.16,1.7);
      piece(group,box,brass,x,h*.66,-5.18,.13,.42,.04);
    }
  } else if(act===4) {
    for(let i=-2;i<=2;i++) {
      const h=9-Math.abs(i)*2.4;
      piece(group,peak,rock,i*1.15,h/2,-7,.9,h,1.2).rotation.z=i*.075;
    }
  } else {
    for (const x of [-2,2]) {
      piece(group,box,rock,x,2.4,-5.5,.65,5,1.2);
      piece(group,box,pale,x,4.7,-5.5,.85,.23,1.45);
    }
    piece(group,box,rock,0,5,-5.5,5.2,.65,1.25);
    piece(group,box,brass,0,4.3,-5.5,.13,1.2,.13);
    piece(group,new THREE.CylinderGeometry(.42,1.03,1.48,16),brass,0,3.15,-5.5);
    piece(group,new THREE.SphereGeometry(.22,12,8),brass,0,2.27,-5.5);
  }
  return group;
}

export function creatureRig(key: string) {
  const group = new THREE.Group();
  const shell=surface('#515465',.45), ivory=surface('#e3ceaa'), bronze=surface('#af854d',.5);
  const eye=new THREE.MeshBasicMaterial({color:'#ffad75'});
  const sphere=new THREE.IcosahedronGeometry(1,1), spike=new THREE.ConeGeometry(1,1,5), box=new THREE.BoxGeometry();
  if (key==='keeper' || key==='wraith') {
    piece(group,new THREE.ConeGeometry(.38,1.05,9),shell,0,.68,0);
    piece(group,sphere,ivory,0,1.23,.02,.17,.22,.15);
    for(const side of [-1,1]) piece(group,box,shell,side*.36,.85,0,.1,.56,.12).rotation.z=side*.65;
    if (key === 'keeper') {
      piece(group,new THREE.CylinderGeometry(.14,.41,.42,12),bronze,0,1.53,0);
      const rim = piece(group,new THREE.TorusGeometry(.4,.04,5,16),ivory,0,1.33,0);
      rim.rotation.x=Math.PI/2;
      for(let i=0;i<7;i++) {
        const angle=i*Math.PI*2/7;
        piece(group,spike,bronze,Math.sin(angle)*.29,.35,Math.cos(angle)*.29,.06,.42,.055).rotation.z=Math.PI;
      }
      piece(group,new THREE.TorusGeometry(.16,.035,5,10),bronze,.54,.51,.02);
      piece(group,box,ivory,-.51,.47,.02,.055,.47,.06);
    }
  } else if (key==='bat' || key==='dragon') {
    piece(group,sphere,shell,0,.7,0,.22,.32,.5);
    for(const side of [-1,1]) {
      piece(group,spike,shell,side*.56,.88,0,.42,1.1,.13).rotation.z=-side*.92;
      piece(group,spike,ivory,side*.16,1.08,.35,.08,.28,.08);
    }
    piece(group,sphere,shell,0,.88,.4,.21,.23,.22);
  } else if (['golem','armor','skeleton'].includes(key)) {
    const broad=key==='skeleton'?.25:.45;
    piece(group,box,shell,0,.7,0,broad*1.65,.62,.32);
    piece(group,sphere,ivory,0,1.18,0,.19,.23,.17);
    for(const side of [-1,1]) {
      piece(group,box,shell,side*broad,.73,0,.17,.61,.23).rotation.z=side*.18;
      piece(group,box,shell,side*.16,.23,0,.17,.44,.2);
    }
  } else {
    piece(group,sphere,shell,0,.45,0,.5,.28,.41);
    for(const side of [-1,1]) {
      for(let leg=0;leg<3;leg++) piece(group,spike,shell,side*.46,.27,(leg-1)*.26,.11,.73,.11).rotation.z=-side*.9;
      piece(group,sphere,bronze,side*.4,.47,.44,.2,.13,.28);
      piece(group,spike,ivory,side*.41,.55,.69,.1,.23,.12).rotation.x=.85;
    }
  }
  for(const side of [-1,1]) piece(group,sphere,eye,side*.095,key==='keeper'||key==='wraith'?1.24:key==='slime'||key==='mimic'?.54:.91,key==='bat'||key==='dragon'?.59:.31,.045,.033,.035);
  return group;
}
