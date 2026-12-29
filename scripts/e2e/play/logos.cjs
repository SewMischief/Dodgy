// Logos on the bunkers: a paint mark lands on top of one, and a field without any draws none.
module.exports=[['_paint covers a logo',`(async()=>{opt.size=1;opt.mode='practice';opt.stain=1;startMatch();while(phase!=='live')tick(1/60);const none=!logoG;
const c=document.createElement('canvas');c.width=c.height=8;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,8,8);LOGOS.push({id:'white',name:'',url:c.toDataURL(),w:8,h:8});
const b=B.find(b=>b.type==='can'&&!B.some(o=>o!==b&&hyp(o.x-b.x-b.c*6,o.y-b.y-b.s*6)<o.r+6));b.logo='white';await dressBunkers();for(const q of figs)if(q)q.g.visible=false;
const t=new THREE.WebGLRenderTarget(64,64),px=new Uint8Array(16384),d=[b.c,b.s],h=b.h*.555;cam.position.set(b.x+d[0]*6,h,b.y+d[1]*6);cam.lookAt(b.x,h,b.y);cam.updateMatrixWorld();now.value=-1;
const at=new THREE.Vector3(b.x+d[0]*b.r,h,b.y+d[1]*b.r).project(cam),I=(Math.round((at.y+1)*32)*64+Math.round((at.x+1)*32))*4;const mid=()=>{gl.setRenderTarget(t);gl.clear();gl.render(scene,cam);gl.readRenderTargetPixels(t,0,0,64,64,px);gl.setRenderTarget(null);return[...px.slice(I,I+3)]};
const logo=mid(),s=onSkin(b,{x:b.x+d[0]*2,y:b.y+d[1]*2,z:h,vx:-d[0],vy:-d[1],vz:0});daub(...s[0],...s[1],1.2,0);daub(...s[0],...s[1],1.2,0);const paint2=mid(),spread=p=>Math.max(...p)-Math.min(...p);
t.dispose();opt.stain=0;toMenu();return{none,logo,paint:paint2,ok:none&&logo[2]>120&&paint2[2]<60&&paint2[0]>60}})()`]];
