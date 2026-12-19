// Shared helpers for the deck films (Lemo-Opuscar: deterministic window.render(t), filmed by core/render/video.mjs).
const W=innerWidth,H=innerHeight,c=document.getElementById('c'),g=c.getContext('2d');c.width=W;c.height=H;
const INK='#0C1A14',PAPER='#F2EEE6',TXT='#14231B',SOFT='#4A5A50',MIST='#B7C8BE',PAINT='#FF7A1F',PAINTDK='#B84A08',COOL='#6CC3F0',COOLDK='#2F8FC4';
let D=null;
function boot(){fetch('data.json').then(r=>r.json()).then(j=>{D=j;return document.fonts.ready}).then(()=>Promise.all(['600 44px Lexend','600 28px Lexend','400 24px Lexend'].map(f=>document.fonts.load(f)))).then(()=>{window.READY=true})}
function txt(s,x,y,font,col,align='center',a=1){if(a<=0)return;g.globalAlpha=Math.min(1,a);g.font=font;g.fillStyle=col;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(s,x,y);g.globalAlpha=1}
function line(pts,col,w,dash){g.strokeStyle=col;g.lineWidth=w;g.lineCap='round';g.lineJoin='round';g.setLineDash(dash||[]);g.beginPath();pts.forEach((p,j)=>j?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();g.setLineDash([])}
function dot(x,y,r,fill,stroke,sw=3,a=1){g.globalAlpha=a;g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=fill;g.fill();if(stroke){g.lineWidth=sw;g.strokeStyle=stroke;g.stroke()}g.globalAlpha=1}
// pts rows start with time; returns rows up to tt with the last one interpolated
function upto(pts,tt){const o=[];for(const p of pts){if(p[0]<=tt)o.push(p);else{const q=o[o.length-1]||pts[0];const f=(tt-q[0])/((p[0]-q[0])||1);o.push(p.map((v,i)=>q[i]+f*(v-q[i])));break}}return o}
// timeline: pause, real time, hold, fade, replay slower, hold
function timeline(T1,slow=4,P0=0.6,HOLD1=1.4,FADE=0.4,HOLD2=1.8){const S2=P0+T1+HOLD1+FADE;const DUR=+(S2+(slow?T1*slow+HOLD2:0)).toFixed(2);
 return {DUR,at(t){let tt,mode,alpha=1;if(t<S2-FADE){tt=Math.max(0,t-P0);mode='Real time'}else if(t<S2){tt=T1+1;mode='Real time';alpha=1-(t-(S2-FADE))/FADE}else{tt=(t-S2)/slow;mode=slow+'× slower'}
  alpha*=Math.min(1,Math.max(0,(DUR-t)/0.3));if(!slow&&t>=S2-FADE){alpha=Math.min(alpha,1)}return{tt,mode,alpha,real:mode=='Real time'}}}}
function clock(v,mode,dark,x=W-10){txt(v.toFixed(2)+' s',x,52,'600 56px Lexend',dark?PAPER:TXT,'right');txt(mode,x,86,'600 24px Lexend',mode=='Real time'?(dark?PAINT:PAINTDK):(dark?COOL:COOLDK),'right')}
window.TEXTS=()=>[];
