// While you load, there's a pod in your free hand, on either side: where it's drawn is where it was put. It once stayed behind at
// the middle of the field, where nobody saw it. The hand is down by the opening, with its palm away from you (Goldy, Dec 29).
const at = `(()=>{const c=new THREE.Vector3(),v=new THREE.Vector3(),n=hand.pod.geometry.getAttribute('position').count;for(let i=0;i<n;i++){hand.pod.getVertexPosition(i,v);c.add(v.applyMatrix4(hand.pod.matrixWorld))}return c.divideScalar(n).distanceTo(new THREE.Vector3().setFromMatrixPosition(hand.pod.matrixWorld))})()`;
// the free glove's points, in the pod's own space (y runs from the opening to the round end) and in the marker's (x is ahead of you)
const glove = `(()=>{const g=hand.who.mesh.geometry,J=g.getAttribute('skinIndex'),p=new THREE.Vector3(),b=hand.pod.matrix.clone().invert(),o=[0,0];let n=0;for(let i=0;i<J.count;i++)if(J.getX(i)===JT.handL){hand.who.mesh.getVertexPosition(i,p);o[1]+=p.x-hand.pod.position.x;p.applyMatrix4(b);o[0]+=p.y;n++}return o.map(v=>v/n)})()`;
module.exports=[
  ['_setup', `opt.view3=0;startMatch();for(const q of P)q.safe=99;for(let i=0;phase!=='live'&&i<2000;i++)tick(1/60);undefined`],
  ...[1, -1].map((side) => [side > 0 ? 'right hand on the grip' : 'left hand on the grip', `(()=>{const me=P[0];me.hd=${side};for(let k=0;k<20;k++){me.rl=.8;draw(1/30,1)}hand.updateMatrixWorld(true);const d=${at};if(!hand.pod.visible||d>.25)throw Error('the pod is '+d.toFixed(2)+' ft from the hand');const[y,x]=${glove};if(y>-.1||y<-.35)throw Error('the hand is '+y.toFixed(2)+' ft from the middle of the pod');if(x>0)throw Error('the palm faces you: the glove is ahead of the pod');return 'pod in hand, by the opening, palm away'})()`]),
];
