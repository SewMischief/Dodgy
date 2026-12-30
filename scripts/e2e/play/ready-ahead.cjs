// Everything a match shows gets ready while the menu is up. A new drawing style, picture, or shape in the middle of a point makes the game stutter,
// and each drawing style adds about a tenth of a second the first time a phone opens Play, so there are only a few. The tenth is for logos, which the worn DBS kit puts on every field (Goldy, Dec 29).
const F=s=>`(()=>{${s}})()`;
module.exports=[['_nothing new to get ready in a match',F(`const I=()=>[gl.info.programs.length,gl.info.memory.textures,gl.info.memory.geometries],seen={},step=(what,n,each=()=>{})=>{for(let i=0;i<n;i++){each(i);tick(1/60);if(i%4===0)draw(1/15,1)}seen[what]=I().map((v,k)=>v-was[k]).join()};
draw(0,1);while(soon.length)soon.shift()();draw(0,1);const was=I(),safe=()=>{for(const p of P)p.safe=99};opt.size=5;opt.view3=0;startMatch();step('before the start',320);if(phase!=='live')throw Error('not live yet: '+phase);
S.fire.add(1);step('running and shooting',120,safe);S.fire.clear();S.rel=true;step('reloading',120,safe);S.zoom=true;step('zoomed in',20,safe);S.zoom=false;P[0].hd=-1;step('left hand',30,safe);opt.view3=1;step('from behind',30,safe);opt.view3=0;
for(let i=1;i<P.length;i++){const p=P[i],a=i*.6,d=8+i*9;p.x=p.x0=clamp(P[0].x+Math.cos(a)*d,20,130);p.y=p.y0=P[0].y+Math.sin(a)*d}step('players near and far',8,safe);
const me=P[0],o=P.find(p=>p.side&&!p.out);me.safe=0;hit(me,{o:o.i,x:me.x,y:me.y,z:4,ox:o.x,oy:o.y});tick(1/60);if(phase!=='recap')throw Error('no replay: '+phase);step('hit, and the replay',300);
const styles=I()[0];for(const[k,v]of Object.entries(seen)){const[a,b,c]=v.split(',').map(Number);if(a||b||c>1)throw Error(k+' needed new styles, pictures, or shapes: '+v)}if(styles>10)throw Error(styles+' drawing styles, and there should be 10 at most');return{styles,...seen}`)]];
