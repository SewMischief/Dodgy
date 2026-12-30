// While you load, there's a pod in your free hand, on either side: where it's drawn is where it was put. It once stayed behind at
// the middle of the field, where nobody saw it.
const at = `(()=>{const c=new THREE.Vector3(),v=new THREE.Vector3(),n=hand.pod.geometry.getAttribute('position').count;for(let i=0;i<n;i++){hand.pod.getVertexPosition(i,v);c.add(v.applyMatrix4(hand.pod.matrixWorld))}return c.divideScalar(n).distanceTo(new THREE.Vector3().setFromMatrixPosition(hand.pod.matrixWorld))})()`;
module.exports=[
  ['_setup', `opt.view3=0;startMatch();for(const q of P)q.safe=99;for(let i=0;phase!=='live'&&i<2000;i++)tick(1/60);undefined`],
  ...[1, -1].map((side) => [side > 0 ? 'right hand on the grip' : 'left hand on the grip', `(()=>{const me=P[0];me.hd=${side};for(let k=0;k<20;k++){me.rl=.8;draw(1/30,1)}hand.updateMatrixWorld(true);const d=${at};if(!hand.pod.visible||d>.25)throw Error('the pod is '+d.toFixed(2)+' ft from the hand');return 'pod in hand'})()`]),
];
