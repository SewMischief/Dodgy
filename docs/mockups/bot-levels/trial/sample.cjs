// A made-up breakout with marks on World Cup 2026, for each side, saved the way Breakouts saves them. sample.cjs <repo>; .routes are the lines, in feet.
const ours=[[[4,57],[16,56],[28.6,49.5]],[[4,58],[9,40],[18.7,21.7]],[[4,60],[8.8,60.7]],[[4,62],[11,70],[24,73],[38,79],[48,91],[58,99],[65.5,99]],[[4,63],[8,80],[13,92],[18.9,98.9]]],
 top=[[[4,57],[16,56],[28.6,49.5]],[[4,58],[9,40],[18.7,21.7]],[[4,60],[8.8,60.7]],[[4,62],[18,66],[38.4,67.5]],[[4,63],[8,80],[13,92],[18.9,98.9]]];
const smooth=(L,n=8)=>{if(L.length<3)return L;const o=[];for(let i=0;i<L.length-1;i++){const[p,a,b,q]=[L[i-1]||L[i],L[i],L[i+1],L[i+2]||L[i+1]];for(let k=0;k<n;k++){const t=k/n,f=j=>+(.5*(2*a[j]+(b[j]-p[j])*t+(2*p[j]-5*a[j]+4*b[j]-q[j])*t*t+(3*a[j]-p[j]-3*b[j]+q[j])*t**3)).toFixed(1);o.push([f(0),f(1)])}}o.push(L.at(-1));return o};
const R=ours.map(L=>smooth(L)),U=top.map(L=>smooth(L));
module.exports=root=>{const{teach}=require(root+'/src/play/lessons.ts'),{along}=require(root+'/src/track/runs.ts');
const mk=(id,routes,on,acts)=>({b:{id,layoutId:'l',name:id,own:true,updatedAt:1,slots:routes.map((L,i)=>{const a=acts[i]||{},e=L.at(-1);return{label:'P'+i,steps:[{beat:1,x:e[0],y:e[1],path:L.flat(),...(a.shots?{shots:a.shots}:{}),...(a.marks?{marks:a.marks.map(([k,p])=>({k,at:p===1?1:+along(p,L).toFixed(3)}))}:{})}]}})},name:id,on});
return teach([mk('ours',R,false,[{},{shots:[{a:0,b:.8,tx:130,ty:16}],marks:[['slide',1]]},{shots:[{a:0,b:1,tx:143,ty:51}]},{shots:[{a:0,b:0,tx:142,ty:51,still:true,secs:1.5}],marks:[['dive',[36,78]]]},{shots:[{a:0,b:.8,tx:142,ty:81}],marks:[['slide',1]]}]),
 mk('theirs',U,true,[{},{shots:[{a:0,b:.5,tx:130,ty:87}]},{shots:[{a:0,b:.5,tx:130,ty:69}]},{shots:[{a:0,b:1,tx:134,ty:96}]},{shots:[{a:0,b:.5,tx:120,ty:102}]}])])};
module.exports.routes=R;
