import json
sc=open('/tmp/dz/scene.json').read()
html='''<!DOCTYPE html><html><head><style>html,body{margin:0;background:#0C1A14}</style>
<script type="importmap">{"imports":{"three":"file:///tmp/dz3/node_modules/three/build/three.module.js","three/addons/":"file:///tmp/dz3/node_modules/three/examples/jsm/"}}</script></head><body>
<script type="module">
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
const S=%s; const W=+(new URLSearchParams(location.search).get('w')||3328), H=+(new URLSearchParams(location.search).get('h')||1240);
const r=new THREE.WebGLRenderer({antialias:true}); r.setSize(W,H); r.setClearColor(0x0C1A14); document.body.appendChild(r.domElement);
r.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff,0x1d3a2c,1.6));
const sun=new THREE.DirectionalLight(0xffffff,1.6); sun.position.set(40,120,160); scene.add(sun);
const tex=new THREE.TextureLoader().load('file:///tmp/dz/ground1.png',()=>{draw()});
tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=16;
const g=new THREE.Mesh(new THREE.PlaneGeometry(150,120),new THREE.MeshBasicMaterial({map:tex}));
g.rotation.x=-Math.PI/2; g.position.set(75,0,60); scene.add(g);
const mat=new THREE.MeshStandardMaterial({color:0xB7C8BE,roughness:0.75,metalness:0});
for(const it of S.items){
  let geo;
  if(it.m){const d=S.shapes[it.m],q=d.q||1,s=[it.L/q,it.H/q,it.W/q],p=new Float32Array(d.position.length);
    for(let i=0;i<p.length;i++)p[i]=d.position[i]*s[i%%3];
    geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(p,3));geo.setIndex(d.index);geo=toCreasedNormals(geo,Math.PI/3);}
  else geo=new THREE.CylinderGeometry(it.L/2,it.L/2,it.H,24).translate(0,it.H/2,0);
  const m=new THREE.Mesh(geo,mat); const o=new THREE.Group(); o.add(m);
  if(it.mode==='lie'){m.rotation.z=Math.PI/2; o.rotation.y=Math.PI/2;}
  else if(it.mode==='side'){o.rotation.y=Math.PI/2;}
  else o.rotation.y=it.ry;
  o.updateMatrixWorld(true); const b=new THREE.Box3().setFromObject(o); const c=b.getCenter(new THREE.Vector3());
  o.position.set(it.x-c.x,-b.min.y,it.z-c.z); scene.add(o);
}
const cam=new THREE.PerspectiveCamera(+(new URLSearchParams(location.search).get('fov')||26),W/H,1,1000);
const P=(new URLSearchParams(location.search).get('cam')||'75,105,215').split(',').map(Number); cam.position.set(...P); cam.lookAt(...(new URLSearchParams(location.search).get('look')||'75,0,68').split(',').map(Number));
function draw(){r.render(scene,cam); window.done=true;}
</script></body></html>'''%sc
open('/tmp/dz/scene3d1.html','w').write(html)
