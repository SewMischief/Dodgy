// First-person speedball: the whole game, in one scope. It started as its own page, so the parts share their names on purpose.
// It runs in its own small page (play.html), which PlayGame.tsx shows over the field. kit.ts gives it fields, bunkers, and colors,
// as copies: nothing here can reach a saved field.
// In order: rules, players, and computer opponents; controls; the 3D field; the view, menus, and sound; Plays; shooting a lane; two phones.
import * as THREE from 'three';
import { isBack } from './back';
import { opening, splitOf, thirdThere } from './opening';
import { plant, stride, take } from './gait';
import { across, boxAt, COUNT, countAt, fit, fromBox, fromOldRow, inOrder, INTO, SCALE, setBoxes, spotAt, spotHere, spotsFor, STANCES, upField } from './start';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bannerGeometry } from '../lib/banners';
import { fogSheets, zoneMaterial } from '../lib/fogGround';
import { EdgeWall } from '../lib/edgeWall';
import { uiFont } from '../lib/font';
import { inverted, setInverted, sign } from '../lib/invert';
import { findRoom, fromPlace, inRoom, loadButtons, mirrored, noChanges, roomFor, saveButtons, toPlace } from './buttons';
import { bestOf, loadTimes, saveTimes } from './drill';
import { aimedAt, loadGames, MAX_GAMES, MAX_POINTS, playerName, PointLog, saveGames, sumUp } from './matchlog';
import { kind, LANE, LAYOUTS, LOGOS, LOOK, NET, NUMBER, onLeave, onOpen, onShot, onSlide, onTaught, onTeach, PHONE, poseOf, TAUGHT, VINYL } from './kit';
import { bodyOf, touches } from './body';
import { load, loadOwn } from './model';
import { numbersOf, readShot, sayShot } from '../lanes/read';
import { choose, otherEnd, parts, takeTurns, within } from './lessons';
import { CELL as HC, cellAt, middle, N as HN, setUp, shotAt, together, W as HW, wayFrom, waysIn, worth } from './holds';
import { anyHabits, forget, habitsOn, learn, remember, Watch } from './habits';
import { STAND_FOR } from '../track/breakoutPlay';
import { KITS } from '../lib/logos';
import { faded, WEAR_GLSL, wearAt, wearFrom, wearMap, WORN_LOGO, wrapWear } from '../lib/wear';

const FF = uiFont();
/* ---------- helpers ---------- */
const $=i=>document.getElementById(i),TAU=Math.PI*2,DEG=Math.PI/180,FW=150,FH=120;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a=1,b=0)=>b+(a-b)*Math.random(),hyp=Math.hypot;
const adiff=(a,b)=>{let d=(a-b)%TAU;return d>Math.PI?d-TAU:d<-Math.PI?d+TAU:d};
const gauss=()=>Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(TAU*Math.random());

/* ---------- options ---------- */
/* On iPhone the buttons your thumbs can already do without start hidden: tap the stick to crouch, flick up to dive, or down to lie down,
   and find View on Pause (Goldy, Dec 25). iPad starts with them all. The Controls card, in Settings, moves and removes them one by one
   (Goldy, Dec 29); `all` only says what a device starts with, and keeps what anyone picked back when it was a setting. */
/* The heights a player can have, in inches (Goldy, Jan 1: "can we make set heights?"). Everyone is 6 ft until you change it. Yours is one setting (tall), and it counts everywhere you play.
   Anyone else's is only for Practice, and is kept as tall, with where they're placed ("Practice, and me in matches"). */
const TALLS=[60,66,72,76],feet=n=>(n/12|0)+'′'+n%12+'″',tallOf=q=>q.tall||72;
const DEF={all:!PHONE,layout:0,kit:1,mode:'match',dk:'hits',bopp:true,size:5,div:0,marker:'electro',full:0,race:6,raceTo:6,style:'any',help:0,look:1,duck:true,snap:true,gunrun:0,marks:true,xh:0,stain:0,fps:290,ptype:1,otype:0,tilt:false,sound:true,sideLean:true,chat:false,color:0,swap:false,left:false,recap:true,map:true,mapUs:true,mapOpp:false,mapDead:false,lit:0,wall:0,view3:0,mk1:1,pl1:1,mk3:1,pl3:1,vd:5,vh:1,vs:.2,vw:-20,vw1:0,prac:'shoot',pracUs:'shoot',way0:'auto',way1:'auto',spot1:2,spot2:1,spot3:1,spot5:0,spotD:2,run:{},learn:{},stayOut:false,seen:0,sharp:0,ms:1,rmb:0,ps:1,pr:1,px:false,pw:false,pm:null,keys:{},tall:72,v:6};
/* Your paint. Real grades differ in shell and fill: cheap paint has a thicker shell that bounces more and flies less true, premium breaks
   easiest and flies truest (bunkerkings.com, "Paintball Grades Explained"). Goldy picked the names and the top two spreads (Dec 31): 9 of 10 shots
   land in a circle 23 inches wide at 100 ft with premium, and 19 with tournament, with the electro, standing still. In degrees each way that's .26 and
   .21, and field is .42. Real tests, gun held still: the best paint in Skroch's (2005, skroch.org) ran about .26, and the Army's ordinary paint (2007,
   ARL-MR-674) .37 to .47. Tournament is an estimate, because no test of today's tournament paint was found. The bouncing is a guess. Opps shoot the
   same four, picked on their own (otype), and start on Rental, the worst (Goldy, Jan 1). Your teammates shoot AIPAINT, which none of this changes. */
const PAINT=[{n:'Rental',bn:3,sp:1.35,t:'Thicker shell. It bounces more, and doesn’t fly as straight.'},{n:'Field',bn:1,sp:.8,t:'Breaks well, and flies pretty straight.'},{n:'Premium',bn:.4,sp:.49,t:'Breaks the easiest, and flies very straight.'},{n:'Tournament',bn:.4,sp:.4,t:'Breaks like Premium, and flies the straightest.'}],AIPAINT={bn:1,sp:1};
let opt={...DEF};try{const o=JSON.parse(localStorage.getItem('dodgy:fps:settings')||'{}');for(const k in DEF)if(k in o)opt[k]=o[k];opt.help=o.v>=5&&(o.help===1||o.help===2)?o.help:0;if(!['match','drill','practice'].includes(opt.mode))opt.mode='match';if(!(opt.raceTo>=1&&opt.raceTo<=11&&opt.raceTo%1===0))opt.raceTo=6;if(opt.race!==0)opt.race=opt.raceTo;if(![300,290,280,270].includes(opt.fps))opt.fps=290;if(!TALLS.includes(opt.tall))opt.tall=72;if(!PAINT[opt.ptype])opt.ptype=1;if(!PAINT[opt.otype])opt.otype=0;if(![1,3,5].includes(opt.full))opt.full=0;if(!('lit'in o))opt.lit=o.fog?1:0;if(opt.lit!==1)opt.lit=0;for(const k of['way0','way1'])if(!['auto','hold','push',k==='way1'&&'post'].includes(opt[k]))opt[k]='auto';if(![0,1,2].includes(opt.wall))opt.wall=0;if(![0,1,2,3].includes(opt.xh))opt.xh=0;opt.vs=Math.abs(opt.vs);for(const k of['mk1','pl1','mk3','pl3'])opt[k]=clamp(+opt[k]||1,.05,1);/* Once, for what was saved before version 6: third person starts at the view Goldy picked (Jan 1), your own view keeps its Width, and Dot, which everyone had, becomes Cross */if(!(o.v>=6)){for(const k of['vd','vh','vs','vw'])opt[k]=DEF[k];opt.vw1=+o.vw||0;if(opt.xh===1)opt.xh=0}opt.v=6;if(!opt.keys||typeof opt.keys!=='object')opt.keys={};if(!opt.run||typeof opt.run!=='object')opt.run={};if(!opt.learn||typeof opt.learn!=='object')opt.learn={};opt.ms=clamp(+opt.ms||1,.2,4);opt.ps=clamp(+opt.ps||1,.2,2.5);if(![0,1,2].includes(opt.pr))opt.pr=1;if(opt.gunrun!==1)opt.gunrun=0}catch(e){}
// Inverted looking is one setting with the app's 3D view (lib/invert), so it's saved there, not with these
for(const k of['lookY','lookX'])Object.defineProperty(opt,k,{get:()=>inverted(k),set:v=>setInverted(k,v)});
const save=()=>{if(LANE)return;try{localStorage.setItem('dodgy:fps:settings',JSON.stringify(opt))}catch(e){}};
/* fight: a pro wins a gunfight on volume. They stay out and keep the edge you were on full of paint, only tuck in for paint that would
   hit them, and come right back out (Goldy, Dec 29: "It felt like they weren't trying to shoot more paint than I was").
   "The pro difficulty should be really really skilled", so their aim is more than twice as tight as Semi-pro's (it was 1.1). */
/* duel: one on one, once they know where you are (they saw you, or heard you shoot), paint on you is steady at any level: how fast, as a
   share of the marker's full rate. "In 1v1, the bad guy should be shooting like 5x what they are", and "If they know where you are, it
   should be pretty consistent" (Goldy, Dec 29). */
/* What they notice, in degrees and seconds. side and busy: how far to each side they see, looking around and while aiming down a lane. tell: how
   long a teammate's call takes, and rough: how many feet off it can easily be. look: how often they check a side while tucked in. */
/* run: off the break, how far off, in degrees, they are leading someone who's running and gunning. SPRINTAIM more on someone flat out and
   not shooting. Set by measuring runs to the corners with paint coming at them: hit about 5% of the time by Rec, 50% by Pro, and even
   steps in between, and half that when sprinting (Goldy, Dec 30). scripts/e2e/play/corner-runs.cjs holds the numbers. */
/* lag: the share of the lead they give someone flat out and not shooting. Beginners shoot behind a sprinter, which brought Rec from about 7% to 3%. Looser aim didn't. */
/* team: with more than two players left, Semi-pros and pros play the point: this many times as long at each bunker, and no step around it into
   someone else's view. Pros don't stay leaned out for long through paint then, and wait longer between snaps. Staying out through paint is for one on one. "Pro points are way too quick", "Real life they're usually 45sec"
   (Goldy, Dec 31): they were about 15 seconds, and Semi-pro's about 25. Set again Jan 1, once hits counted only on the drawn body and opps shot Rental. scripts/e2e/play/pro-points.cjs holds the number. */
const TEAMPLAY={peek:[.95,.45],hide:[2.3,.9],low:[4,2],duck:.6},teamPlay=A=>!!A.team&&alive(0)+alive(1)>2;
const SPRINTAIM=7;
/* press: pros shoot a lot, off the break and at the bunker you're behind (Goldy, Jan 1: "pro needs to shoot more off the break, and more just at a player's
   bunker. Seems like i can just run by everyone still."). They shot less than D3 and Rookie.
   lanes, laneT, go: off the break about half of them stop and fill a lane, for longer, and the ones who run shoot on the way. arc: how far from their lane
   they turn onto a runner, and spread: how much they'd rather take one nobody is on.
   Bots who shoot on the way are still led as loosely as if they sprinted, or the break would end most points.
   peek, hide: with no paint coming at them they stay out on you, past both edges of your bunker, and duck when it does. keep: for this many seconds after they
   last knew you were there. sprint: their SPRINTAIM on you, looser now that they come off the box without running into each other. scripts/e2e/play/pressure.cjs holds the numbers. */
/* few players (Goldy, Jan 1: "They should probably shoot more in a 1v1 or 3v3."). In 3 on 3 and 1 on 1 more of them stop to fill a lane (lanes3, lane1), and the rest
   shoot on every run off the break. With this many left (few), they stay out longer and tuck in for less time (peekF, hideF, and low after paint came close).
   On their last pod, with nobody showing, they shoot this share of the time (save), so two players don't both run dry. 5 on 5 plays just as it did. */
const PRESS={lanes:.5,laneT:[4.2,2.6],go:.55,arc:40*DEG,spread:.6,peek:[3.4,1.4],hide:[1,.4],keep:15,few:6,lanes3:.85,lane1:.65,peekF:[4.8,2.2],hideF:[.5,.2],save:.7,low:[1.3,.6],sprint:11};
/* pour: the simpler levels shoot a lot, and not only at what they see (Goldy, Jan 1). They stay out this many times as long, and with nobody to
   shoot at they fill a gap, a bunker's edge, or the last place they knew of: fill(). runRate is their own pace at a runner off the break,
   so those hit rates stay, and Rec and Rookie miss wide like D3 does, so more paint comes at you without many more hits. scripts/e2e/play/opp-paint.cjs */
/* wide: how far past you, in feet, they put it on purpose. "Make D3 shoot lots of paint, but miss by a little a lot" (Goldy, Dec 31). On a
   runner off the break they shoot at their own pace (runRate) and aim as before, so those hit rates stay. scripts/e2e/play/d3-paint.cjs */
/* slip: how well they run it (Goldy, per AC, Jan 1: "as the skill level decreases, the execution is what fails just as much as the playstyle, so it still 'feels real'").
   D3 and up make the same moves, and a coin toss each run decides between two ways to do it: in early, up to shoot on the way down the snake, and a short slide with a step in, or
   in late, straight through, and all the way in. Each level up is closer to what was drawn, and Pro does it exactly. Rookie and Rec get it wrong `odds` of the time.
   late: seconds after the buzzer. wait: how much of their own delay they stand for, each way. sway: feet off a drawn line. gun: what shooting on the run does to them. dive: how many
   feet early or late, or what they do instead. pop: how long they're up to shoot. short: how far from the end a slide stops, and low is stepping in low. home: how often
   they pick the safer spot nearby, see homeFor(). scripts/e2e/play/bot-levels.cjs */
const SLIPS=[
 {odds:.75,late:.9,wait:[1.5,1.5],sway:2.2,gun:'down',dive:'halt',slide:'stand',short:0,home:0},
 {odds:.67,late:.45,wait:[2.5,2.5],sway:1.6,gun:'slow',dive:'duck',slide:'past',short:0,home:0},
 {odds:0,late:.15,wait:[.9,1.35],sway:.8,dive:6,pop:1.1,short:4,home:.5},
 {odds:0,late:.07,wait:[1,1],sway:.3,dive:3,pop:.8,short:3.5,low:true,home:.8},
 {odds:0,late:0,wait:[1,1],sway:0,dive:0,pop:.5,short:0,low:true,home:1}];
const DIVS=[ // react s, aim error deg, share of full fire rate, dodge, nerve, speed
 {n:'Rec',react:1,err:4,rate:.85,runRate:.28,pour:2,wide:[3.4,1.6],dodge:0,nerve:.4,sp:.76,run:3.4,lag:.5,duel:.5,side:65,busy:30,tell:2,rough:6,look:0},
 {n:'Rookie',react:.6,err:3,rate:1,runRate:.7,pour:2,wide:[3.4,1.6],dodge:0,nerve:.5,sp:.84,run:.95,duel:.6,side:70,busy:38,tell:1.5,rough:5,look:0},
 {n:'D3',react:.4,err:2.2,rate:1,dodge:.3,nerve:.8,sp:.92,run:.62,runRate:.9,pour:1.85,duel:.95,wide:[3.4,1.6],side:75,busy:45,tell:1.1,rough:4,look:.2},
 {n:'Semi-pro',react:.2,err:1.6,rate:.85,dodge:.6,nerve:.95,sp:.98,run:.72,duel:.9,team:1.7,side:80,busy:55,tell:.8,rough:3,look:.4},
 {n:'Pro',far:.3,react:.1,err:.25,rate:1,dodge:.9,nerve:1.05,sp:1.03,run:.84,duel:1,fight:true,press:true,team:3.3,side:80,busy:65,tell:.5,rough:2,look:.6}];
DIVS.forEach((d,i)=>d.slip=SLIPS[i]);
const MARK={electro:{n:'Electro',bps:10.5,spread:1.15,hop:200,pod:140,pods:3},semi:{n:'Semi',bps:6,spread:.95,hop:200,pod:140,pods:2},pump:{n:'Pump',bps:2.1,spread:.55,hop:50,pod:50,pods:3}};
const TC=['#ffd21a','#ff3d9a','#ff8a1a','#36d64a','#a45bff','#2fc4ff','#f4f4f4'],TCD=['#1b1f22','#5a0f38','#4a2208','#0f3d1a','#2b1452','#0c3350','#2b3034'],TCN=['Yellow','Pink','Orange','Green','Purple','Sky blue','White'];
let drill=false,RC={m:0,w:0,pts:0,hits:0,shots:0,long:0,run:0,drill:0};
try{Object.assign(RC,JSON.parse(localStorage.getItem('dodgy:fps:record')||'{}'))}catch(e){}
const saveAll=()=>{try{localStorage.setItem('dodgy:fps:record',JSON.stringify(RC))}catch(e){}};
// The level is read as each point starts, so a new pick while you play waits for the next one. faced: every level played in this match
let pointLv=0,faced=[];
const level=()=>opt.div,big=()=>opt.size>1,small=()=>opt.size<5&&!drill;
const STY={snake:{n:'Snake',y:98,d0:48,d1:82},dorito:{n:'Dorito',y:19,d0:46,d1:80},back:{n:'Back',y:62,d0:20,d1:52},center:{n:'Center',y:56,d0:52,d1:78}};

/* ---------- layout ---------- */
let B=[],grid,occ,layoutName,layoutKey;const GS=1.5,GW=100,GH=80;
function pip(p,x,y){let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c}
function near(p,x,y){let m=1e9,nx=0,ny=0;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[j],b=p[i],dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1),0,1),qx=a[0]+dx*t,qy=a[1]+dy*t,d=hyp(x-qx,y-qy);if(d<m){m=d;nx=qx;ny=qy}}return[m,nx,ny]}
// how much narrower the top is than the base, for bunkers that slope
const TOPS={dorito:.12,babydorito:.12,temple:.5,maya:.42};
function place(type,x,y,rot,flip,col=VINYL){const T=kind(type),a=rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a),
 f=(q)=>{const v=flip?-q[1]:q[1];return[x+q[0]*c-v*s,y+q[0]*s+v*c]};
 const p=T.p.map(f);let ar=0;for(let i=0,j=p.length-1;i<p.length;j=i++)ar+=p[j][0]*p[i][1]-p[i][0]*p[j][1];if(ar<0)p.reverse();
 const r=Math.max(...p.map(q=>hyp(q[0]-x,q[1]-y)));
 return{type,col,n:T.n,h:T.h,p,x,y,r,k:f(TOPS[type]&&T.k?T.k:[0,0]),top:TOPS[type]||1,c,s,flip,rot:a,map:shapeOf(type).map}}
function hAt(b,x,y){const m=b.map,dx=x-b.x,dy=y-b.y,u=dx*b.c+dy*b.s,v=(dy*b.c-dx*b.s)*(b.flip?-1:1),i=Math.round((u-m.x0)/m.d),j=Math.round((v-m.y0)/m.d);return i<0||j<0||i>=m.w||j>=m.h?0:m.z[j*m.w+i]}
const loAt=(b,x,y)=>{const m=b.map,dx=x-b.x,dy=y-b.y,i=Math.round((dx*b.c+dy*b.s-m.x0)/m.d),j=Math.round(((dy*b.c-dx*b.s)*(b.flip?-1:1)-m.y0)/m.d);return i<0||j<0||i>=m.w||j>=m.h?99:m.lo[j*m.w+i]};
// is this spot inside a bunker? foot: is there any bunker over this spot (for where a body can go)
function solid(x,y,z,foot){if(x<0||y<0||x>=FW||y>=FH||!occ[(y/GS|0)*GW+(x/GS|0)])return null;for(const b of B){const dx=x-b.x,dy=y-b.y;if(z<b.h&&dx*dx+dy*dy<b.r*b.r&&pip(b.p,x,y)&&hAt(b,x,y)>z&&(foot||loAt(b,x,y)<=z))return b}return null}
// 0 normal, 1 worn, 2 Worn DBS. A field's own pick in Build wins.
const kitNow=()=>LAYOUTS[opt.layout].kit??opt.kit;
/* A 1v1 layout is only for 1v1 or 2v2 (Goldy, Jan 2, 2027: "hormesis should only be a 1v1 field anyway. maybe 2v2"). Picking one, or opening Play on it, picks 1v1.
   The size you had is kept as `full` until you're back on another layout. */
const duel=()=>!!LAYOUTS[opt.layout].startBoxes,sizes=()=>duel()?[1,2]:[1,3,5];
function fitSize(picked){if(duel()){if(picked||!opt.full){opt.full=opt.full||opt.size;opt.size=1}}else if(opt.full){opt.size=opt.full;opt.full=0}if(!sizes().includes(opt.size))opt.size=duel()?1:5}
function loadLayout(i){const n=LAYOUTS.length;opt.layout=i=((i%n)+n)%n;layoutName=LAYOUTS[i].name;layoutKey=LAYOUTS[i].key;setBoxes(LAYOUTS[i]);B=[];
 for(const b of LAYOUTS[i].bunkers)B.push(Object.assign(place(b.type,b.x,b.y,b.rot,b.flip,b.col),{label:b.label,logo:b.logo,dbsLogo:b.dbsLogo}));
 for(const s of[0,1])B.push(place('start',...boxAt(s,kind('start').w/2),90,false));
 homeAt=new Map();homeQ=[];hitAt=[];guns=[];noPlans();grid=new Uint8Array(GW*GH);occ=new Uint8Array(GW*GH);for(let j=0;j<GH;j++)for(let k=0;k<GW;k++){const x=(k+.5)*GS,y=(j+.5)*GS;let bad=x<1||x>149||y<1||y>119;for(const b of B)if(hyp(x-b.x,y-b.y)<b.r+1.2){const d=pip(b.p,x,y)?0:near(b.p,x,y)[0];if(d<1.15)occ[j*GW+k]=1;if(d<1.02)bad=true}grid[j*GW+k]=bad?1:0}
 reach.fill(0);const seen=reach,q=[freeCell(cell(...boxAt(0)))];seen[q[0]]=1;while(q.length){const c=q.pop(),x=c%GW;for(const n of[c-GW,c+GW,x?c-1:-1,x<GW-1?c+1:-1])if(n>=0&&n<GW*GH&&!grid[n]&&!seen[n]){seen[n]=1;q.push(n)}}homes=[0,1].map(s=>{const[x,y]=boxAt(s);return B.filter(b=>b.type!=='start').sort((a,b)=>hyp(a.x-x,a.y-y)-hyp(b.x-x,b.y-y))[0]});buildField();$('ln').textContent=layoutName}
// line of sight between two points at heights
function sees(ax,ay,az,bx,by,bz){const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy||1;for(const b of B){const t=clamp(((b.x-ax)*dx+(b.y-ay)*dy)/L,0,1);if(hyp(ax+dx*t-b.x,ay+dy*t-b.y)>b.r||b.h<Math.min(az,bz))continue;
  const p=b.p;let t0=2,t1=-1;if(pip(p,ax,ay))t0=0;if(pip(p,bx,by))t1=1;
  for(let i=0,j=p.length-1;i<p.length;j=i++){const ex=p[i][0]-p[j][0],ey=p[i][1]-p[j][1],D=dx*ey-dy*ex;if(Math.abs(D)<1e-9)continue;const wx=p[j][0]-ax,wy=p[j][1]-ay,u=(wx*ey-wy*ex)/D,v=(wx*dy-wy*dx)/D;if(u>=0&&u<=1&&v>=0&&v<=1){t0=Math.min(t0,u);t1=Math.max(t1,u)}}
  if(t1<0||t0>1)continue;for(const f of[.1,.35,.5,.65,.9]){const u=t0+(t1-t0)*f;const X=ax+dx*u,Y=ay+dy*u,Z=az+(bz-az)*u;if(hAt(b,X,Y)>Z&&loAt(b,X,Y)<=Z)return false}}return true}

/* ---------- path finding ---------- */
const cell=(x,y)=>clamp(y/GS|0,0,GH-1)*GW+clamp(x/GS|0,0,GW-1);
function freeCell(c){if(!grid[c])return c;const cx=c%GW,cy=c/GW|0;for(let r=1;r<9;r++){let best=-1,bd=1e9;for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){const x=cx+i,y=cy+j;if(x<0||y<0||x>=GW||y>=GH)continue;const q=y*GW+x,d=i*i+j*j;if(!grid[q]&&d<bd){bd=d;best=q}}if(best>=0)return best}return c}
function clearWalk(ax,ay,bx,by){const d=hyp(bx-ax,by-ay),n=Math.ceil(d/.7);for(let i=1;i<n;i++)if(grid[cell(ax+(bx-ax)*i/n,ay+(by-ay)*i/n)])return false;return true}
const gG=new Float32Array(GW*GH),gP=new Int32Array(GW*GH);
function findPath(ax,ay,bx,by){const s=freeCell(cell(ax,ay)),g=freeCell(cell(bx,by));gG.fill(1e9);gP.fill(-1);const H=[],F=[],gx=g%GW,gy=g/GW|0;
 const push=(c,f)=>{let i=H.length;H.push(c);F.push(f);while(i){const p=(i-1)>>1;if(F[p]<=F[i])break;[H[p],H[i]]=[H[i],H[p]];[F[p],F[i]]=[F[i],F[p]];i=p}};
 const pop=()=>{const r=H[0],c=H.pop(),f=F.pop();if(H.length){H[0]=c;F[0]=f;let i=0;for(;;){let l=2*i+1;if(l>=H.length)break;if(l+1<H.length&&F[l+1]<F[l])l++;if(F[l]>=F[i])break;[H[l],H[i]]=[H[i],H[l]];[F[l],F[i]]=[F[i],F[l]];i=l}}return r};
 gG[s]=0;push(s,0);let ok=false;while(H.length){const c=pop();if(c===g){ok=true;break}const x=c%GW,y=c/GW|0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){if(!i&&!j)continue;const X=x+i,Y=y+j;if(X<0||Y<0||X>=GW||Y>=GH)continue;const q=Y*GW+X;if(grid[q]||(i&&j&&(grid[y*GW+X]||grid[Y*GW+x])))continue;const n=gG[c]+(i&&j?1.414:1);if(n<gG[q]-1e-4){gG[q]=n;gP[q]=c;push(q,n+hyp(X-gx,Y-gy))}}}
 if(!ok)return[[bx,by]];const P=[];for(let c=g;c!==-1;c=gP[c])P.push([(c%GW+.5)*GS,((c/GW|0)+.5)*GS]);P.reverse();if(P.length)P[P.length-1]=[bx,by];
 const o=[];let cur=[ax,ay],i=0;while(i<P.length){let k=i;for(let j=Math.min(P.length-1,i+40);j>i;j--)if(clearWalk(cur[0],cur[1],P[j][0],P[j][1])){k=j;break}o.push(P[k]);cur=P[k];i=k+1}return o}

/* ---------- players ---------- */
const HT=[6,3.9,1.7],MZ=[4.9,3.1,1.15],EYE=[5.5,3.4,2.7],RAD=.95,V0=290,KD=.0071,G=32.2;
/* Those are for someone 6 ft tall. tall is a player's own height as a share of that, sunk is how many feet farther down they get behind a low bunker (sink), and lift is
   how far they've come up out of a crouch, from 0 to 1, where 1 is standing at their full height (popTo). Every eye, marker, and body height goes through tallAt(). */
const tallAt=(p,A,st=p.st,up=st===p.st?p.lift:0)=>{const h=A[st]*p.tall;return st===1?lerp(h-p.sunk,A[0]*p.tall,up):h};
/* Down at a low bunker, everyone gets their whole head under the top of it, however tall they are (Goldy, Jan 1: "players of all height should be able to hide under the
   height of all bunkers naturally, as players do"). Snake beams are for lying down. HEAD is how high a mask is drawn, standing and crouched. */
const HEAD=[6,4.15],UNDER=.1;
const sinkTo=p=>{const b=p.low&&!p.prone?bunkerBy(p):null;return b&&b.type!=='start'&&restStance(b)<2?Math.max(0,HEAD[1]*p.tall+UNDER-b.h):0};
function sink(p,dt){const to=sinkTo(p);p.sunk+=(to-p.sunk)*(1-Math.exp(-dt*12));if(Math.abs(to-p.sunk)<.005)p.sunk=to}
/* Real .68 caliber paint: about 3 grams, leaving at 290 ft per second. Air drag takes speed off as exp(-KD * feet).
   KD comes from a chronograph test, 290.5 fps at the barrel and 205.7 at 50 ft (mcarterbrown.com, external ballistics thread),
   corrected from 1,000 ft up to sea level. Everyone's paint uses the same numbers, except that you can set your own marker to 300, 290, 280, or 270. */
const vel=p=>p.ai?V0:opt.fps,flight=(d,v=V0)=>(Math.exp(KD*d)-1)/(KD*v),drop=(d,v=V0)=>G/(4*KD*KD*v*v)*(Math.exp(2*KD*d)-2*KD*d-1);
function mk(side,ai,i=0,y=boxAt(side)[1],x=boxAt(side)[0]){return{side,ai,i,bid:i,eyes:[],mem:[],x,y,vx:0,vy:0,a:side?Math.PI:0,st:0,low:false,auto:false,lx:0,ly:0,tx:0,ty:0,pop:-1,cd:0,hop:0,pods:0,rl:0,dive:0,ez:5.35,rest:0,pl:0,pst:null,dir:0,sl:0,sst:0,stay:false,x0:x,y0:y,dvx:0,dvy:0,dv:25,slide:0,prone:false,pref:1,hd:1,cx:false,cr:0,sw:0,tw:0,yb:0,yto:null,sv:false,rh:0,out:false,step:0,lead:null,tall:1,sunk:0,lift:0,liftTo:0,popZ:null,aimD:110,aimZ:4,lastFire:-9,resp:0,
 stats:{shots:0,elims:0,bunk:0,run:0,long:0},seenT:0,visT:0,last:null}}
// A dive falls and a slide drops, instead of being low at once. `low01` runs from 0, still up, to 1, all the way down.
const fall=u=>u*(1+u)/2,ease=k=>{k=clamp(k,0,1);return k*k*(3-2*k)},airU=p=>clamp(1-p.dive/p.air,0,1),hop=p=>p.dive>0?4*p.arc*airU(p)*(1-airU(p)):0,low01=p=>p.dive>0?fall(airU(p)):p.slide>0?ease((p.sT-p.slide)/SLIDE.drop):1;
// How far a slide has you stretched out on your hip, 0 to 1. It lowers your eyes, your marker, and what paint can hit by up to LAID feet.
const LAID=.9,laid=p=>p.slide>0?low01(p)*(1-ease((.55-p.slide/p.sT)/.55)):0;
// Coming up out of a slide cancel, from 1 down to 0.
const rising=p=>p.rise>0&&p.st<2?ease(p.rise/SLIDE.rise):0;
const topOf=e=>{const u=rising(e);if(u)return lerp(tallAt(e,HT),tallAt(e,HT,1)-LAID*e.l0,u);const k=low01(e),h=tallAt(e,HT);return(k<1?e.t0+(h-e.t0)*k:h)+hop(e)-LAID*laid(e)},gunZ=p=>tallAt(p,MZ)-LAID*laid(p);
const breaking=e=>phase==='live'&&pointT<6&&!(play&&play.kind!=='break')&&hyp(e.vx,e.vy)>12,wide=e=>e.st===2?1.15:breaking(e)?.72:RAD;
/* Leaning tips your back over, up to 41 degrees at a full lean: 22 at the waist and the rest at the hips, about as far as those joints go
   (the pose Goldy picked, Dec 29). Past that your hips follow, and your near foot steps out under them, with the other leg stretched back
   toward the bunker. tipped() is how far sideways your collar is from your hips, 2 ft up your back, and bend() is how much of the lean each
   height of you gets: all of it from the collar up. What paint hits is the drawn body itself (touched). */
const TIPS=2*Math.sin(41*DEG),tipped=l=>TIPS*Math.tanh(l/TIPS),HIPH=[.52,.38,1];
const bend=(e,z)=>{const l=hyp(e.lx,e.ly);if(e.st===2||l<.01)return 1;const u=z/tallAt(e,HT),h=HIPH[e.st],k=1-tipped(l)/l;return u<h?k*lerp(.55,1,Math.max(0,u)/h):Math.min(1,k+(1-k)*(u-h)/(.85-h))};
const px=p=>p.x+p.lx,py=p=>p.y+p.ly;
let P=[],balls=[],T=0,fx=[],calling=[],tk=0,planT=0;const alive=s=>P.reduce((n,p)=>n+(p.side===s&&!p.out),0),foes=p=>P.filter(e=>e.side!==p.side&&!e.out);
/* Who a computer player notices. They see `side` degrees each way from where they face, and only `busy` while they're leaned out or shooting
   down a lane. Behind them, they notice you inside 5 ft, or 12 if you run or shoot (Goldy, Jan 1, 2027: "if he's facing one way, He
   shouldn't know i'm moving in another direction entirely"). Your own eyes stay as they were: they only decide what gets marked for you. */
const NEAR=5,LOUD=12,loud=e=>T-e.lastFire<.5||e.st===0&&hyp(e.vx,e.vy)>14,busy=p=>p.ai.peek>0&&p.ai.state==='cover'||p.ai.state==='lane'||T-p.lastFire<.5;
const inView=(p,e)=>{const A=p.ai;return hyp(e.x-p.x,e.y-p.y)<(A&&!loud(e)?NEAR:LOUD)||Math.abs(adiff(Math.atan2(e.y-p.y,e.x-p.x),p.a))<(A?busy(p)?A.busy:A.side:80)*DEG};
function canSee(p,e){return !e.out&&inView(p,e)&&(sees(px(p),py(p),tallAt(p,EYE),px(e),py(e),tallAt(e,HT)*.86)||sees(px(p),py(p),tallAt(p,EYE),px(e)+.6*-Math.sin(e.a),py(e)+.6*Math.cos(e.a),tallAt(e,HT)*.7))}
function gunClear(x,y,z,a){const c=Math.cos(a),s=Math.sin(a);for(let d=.4;d<7.5;d+=.15)if(solid(x+c*d,y+s*d,z-.08))return false;return true}
// Snap shooting: find the smallest lean, or the lowest pop-up, that clears the bunker you are on
// Once they're out they stay on that side, at that height, while any of it still works, instead of hopping about. This gives back whether there's a way out.
function setLean(p,a){const side=p.snap?Math.sign(p.ty*Math.cos(a)-p.tx*Math.sin(a)):0,q=side||p.pref,nx=-Math.sin(a),ny=Math.cos(a);
 const r=p.low?p.rest:p.st;for(let st=p.snap&&p.pop>=0&&p.pop<r?p.pop:r;st>=0;st--){if(st===r||p.low){for(const l0 of side?[p.sl,.5,1,1.5,2,2.5,0]:[0,.5,-.5,1,-1,1.5,-1.5,2,-2,2.5,-2.5]){const l=l0*q;if(st!==r&&Math.abs(l)>1.6)continue;const x=p.x+nx*l,y=p.y+ny*l;if(l&&solid(x,y,.3,1))continue;if(gunClear(x,y,tallAt(p,MZ,st,0),a)){p.sl=Math.abs(l);p.tx=nx*l;p.ty=ny*l;p.pop=st===r?-1:st;return true}}}}return false}
/* The computer's players snap out and back at the speed you can lean (Goldy, Dec 30: "it just flashes on the screen. they should move slightly slower in and out").
   Out, they stay at least SNAP.out seconds, and in, at least SNAP.in, so nobody is out for a single picture. p.snap is whether they're out, and p.snapT for how long. */
const SNAP={out:.3,in:.2};
function snapLean(p,c,want,mag,dt){const A=p.ai,still=hyp(p.vx,p.vy)<=10&&p.dive<=0&&mag<.5;p.snapT=(p.snapT||0)+dt;
 const ok=still&&want&&(p.snap||p.snapT>=SNAP.in)&&setLean(p,c.aim??p.a);if(!ok&&!(still&&p.snap&&p.snapT<SNAP.out)){p.tx=p.ty=0;p.pop=-1}
 const out=!!(p.tx||p.ty||p.pop>=0);if(out!==!!p.snap){p.snap=out;p.snapT=0}
 // seen while tucked in, and they had to lean to shoot back: that's a snap like any other, not a twitch
 if(out&&A.ex>0&&A.peek<=0){A.ex=A.hide=0;A.peek=rnd(.62,.32)}}
// You: same idea, but once you are out on one side you stay on it while it still works
const SIDE=.66; // how far the marker sits to your shooting side: at the shoulder (Goldy, Dec 29). What fits past a bunker's edge goes by this
/* The hold (Goldy, Dec 30): the back of the tank sits in the pocket of your shoulder, the marker tilts inward so less of the hopper shows, and you look over
   the top of it, down the barrel. That tilt brings the barrel in from the shoulder, almost under your eye: BORE is how far to the side it ends up. */
const INWARD=45*DEG,BORE=.36,bore=p=>handOf(p)*lerp(BORE,1,p.cr||0); // cross-handed, the roll swings the barrel out instead
const CE=[5.35,3.4,1.45],CG=[5.15,3.2,1.25]; // your eye and marker heights: standing, ducked, lying down
function setPeek(p,a){const top=p.prone?2:0;if(hyp(p.vx,p.vy)>10||p.dive>0){p.tx=p.ty=0;p.pop=-1;return}const r=p.low?p.rest:0,ok=(l,st)=>{const x=p.x-Math.sin(a)*l,y=p.y+Math.cos(a)*l;return!(l&&solid(x,y,.3,1))&&gunClear(x,y,tallAt(p,CG,st,0),a)&&gunClear(x,y,tallAt(p,CE,st,0),a)},put=(l,st)=>{p.pl=l;p.tx=-Math.sin(a)*l;p.ty=Math.cos(a)*l;p.pop=st===r?-1:st;p.pst=st;return true};
 if(p.pst!=null&&(p.pst<=r)&&ok(p.pl,p.pst))return put(p.pl,p.pst);
 for(let st=r;st>=top;st--){for(const l0 of[0,.6,-.6,1.2,-1.2,1.8,-1.8,2.4,-2.4]){const l=l0*p.hd;if(ok(l,st)){const m=l+.2*Math.sign(l);return put(ok(m,st)?m:l,st)}}} // a touch past the edge, so nothing grazes
 return p.pst!=null&&p.pst<=r?put(p.pl,p.pst):put(0,r)}
/* The short line above the Run circle (Goldy, Jan 1: "pop the top, and stand up just enough to peek over the top of a bunker, then slide back down again"). It works like the two
   beside it, but up: far runs from 0, all the way down, through 1, as high as you can be with your head still hidden, and CLEAR, just high enough to shoot over, to 2, your own
   full height. Nobody gets taller than that, so someone short can't shoot over a tall bunker. How high the bunker is in front of you is looked up once, when your thumb
   lands, so turning never moves you up or down. */
function popTo(p,far){if(p.st!==1||p.prone)return 0;const lo=tallAt(p,CE,1,0),hi=CE[0]*p.tall,eye=z=>clamp((z-lo)/(hi-lo),0,1);
 if(p.popZ==null){let z=lo-OVER;while(z<hi&&!gunClear(p.x,p.y,z,p.a))z+=.05;p.popZ=z}
 const z=p.popZ,open=z<=lo-OVER,clear=open?0:eye(z+OVER+.05),h0=HEAD[1]*p.tall-p.sunk,hid=open?0:clamp((z-UNDER-h0)/(HEAD[0]*p.tall-h0),0,clear);
 return far<CLEAR?hid*Math.min(1,far):lerp(z+OVER<=hi?clear:hid,1,clamp((far-CLEAR)/(2-CLEAR),0,1))}
// Leaning out on one side only, just far enough to clear the bunker. Where the way is blocked (the middle of a snake), come up
// over the top on that side instead, but a tip of the device alone (flat) keeps you as low as you were (Goldy, Dec 29): only shooting brings you up. You can lean anywhere (Goldy, Dec 29): with no bunker
// within LEANBY feet there's no edge to clear, so you lean out OPENLEAN feet, about a body's width.
const LEANBY=5,OPENLEAN=1.8;
/* Your thumb's lean follows your thumb (Goldy, Jan 1: "actually have it follow my finger so that I can determine what's too much or too little"). The touch only brings the marker up, with you
   still tucked in, and each bit you slide out takes you out that much more, up to FAROUT feet. Shoot moves you only from tucked in, just far enough to clear the edge, as it does with no
   thumb there. Once you've slid, it never does. far is 1 tucked in and 2 all the way out. */
const CLEAR=1.35,FAROUT=3.2;
// Slid across to the other side (Goldy, Dec 30), your marker stays in the hand it was in, so you lean far enough for it to clear the edge too, where you can reach.
function setSide(p,a,dir,far=1,flat=false,slide=false,fire=false){const r=p.low?p.rest:0,top=flat?r:p.prone?2:0,B0=a+p.tw,at=l=>[p.x-Math.sin(B0)*l*dir,p.y+Math.cos(B0)*l*dir],free=l=>!solid(...at(l),.3,1),over=!p.ai&&p.hd*dir<0,clear=(l,st,m)=>free(l)&&gunClear(...at(l),tallAt(p,CG,st,0),a)&&gunClear(...at(l),tallAt(p,CE,st,0),a)&&(!m||gunClear(...at(l-SIDE),tallAt(p,CG,st,0),a));
 if(p.dir!==dir||p.sr!==r||flat&&p.sst<r||!clear(p.sl,p.sst,p.sm)){let best=null;p.sm=false;for(let st=r;st>=top&&!best;st--)for(const m of over?[true,false]:[false]){for(let l=st===r&&!slide?.6:st===r?.5:.4;l<(st===r?2.9:1.1);l+=.2)if(clear(l,st,m)){if(slide){for(let i=0;i<3&&l>.5&&clear(l-.05,st,m);i++)l-=.05;best=[l,st]}else best=[clear(l+.2,st,m)?l+.2:l,st];p.sm=m;break}if(best)break}
  if(!best){let l=.6;while(l<1.4&&free(l+.2))l+=.2;best=[free(l)?l:0,r]}if(best[1]===r&&!bunkerBy(p,LEANBY))while(!slide&&best[0]<OPENLEAN-.1&&clear(best[0]+.2,r))best[0]+=.2;p.dir=dir;p.sr=r;[p.sl,p.sst]=best}
 p.pst=null;if(slide){const u=Math.max(0,far-1);p.sf=fire&&(p.sf||!u&&opt.snap&&!clear(0,r));let l=u*FAROUT;if(p.sf)l=Math.max(l,clear(p.sl+.2,p.sst,p.sm)?p.sl+.2:p.sl);p.pop=p.sst===r||u<.25&&!p.sf?-1:p.sst;while(l>0&&!free(l))l=Math.max(0,l-.05);p.tx=-Math.sin(B0)*l*dir;p.ty=Math.cos(B0)*l*dir;return}
 // far runs from 0, tucked in, through 1, just clear of the edge, to 2, as far as you can lean
 p.pop=p.sst===r||far<.5?-1:p.sst;let l=p.sl*Math.min(1,far);if(far>1)for(const w=p.sl+(far-1)*Math.max(0,FAROUT-p.sl);l+.1<=w&&free(l+.1);)l+=.1;p.tx=-Math.sin(B0)*l*dir;p.ty=Math.cos(B0)*l*dir}
function bunkerBy(p,far=1.5){let m=far,o=null;for(const b of B){if(hyp(p.x-b.x,p.y-b.y)>b.r+far+1.5)continue;const d=near(b.p,p.x,p.y)[0]-RAD;if(d<m){m=d;o=b}}return o}
function restStance(b){return!b?1:b.h>=5.7?0:b.h>=3.4?1:2}
// Shooting on the run is RUNGUN of the sprint the whole way, getting up to speed too (Goldy, Dec 29).
const RUNGUN=.8;
/* You set off in a sprint, with your gun down. Shooting brings it up, and it stays up, at RUNGUN, until you've let go of the stick for LETGO seconds (Goldy, Jan 1: "default sprint first, but
   stay gun up (and 80%) if I start shooting"). Start running with Gun up keeps it up the whole way. A computer's player has it up only while shooting.
   p.gun is whether it's up, and p.full whether that's a full push, because a jog keeps it up too, at no cost.
   Off the box no one can shoot for GUNUP seconds (c.want is that you're trying to). Your gun still comes up then, and stays, but it doesn't slow you until it can shoot. Carrying on as a teammate
   after a hit, you don't move on the way over, so there c.on says whether you're still on the stick. */
const LETGO=.15;
function gunFor(p,c,mag,dt){p.idle=mag>.1||c.on?0:(p.idle||0)+dt;p.full=mag>.72;p.gun=c.fire||!!c.want||p.idle<LETGO&&(!!opt.gunrun||!!p.gun)}
/* Getting up to speed in gear. Goldy's own times: 10 yards in 2 seconds, 20 in 3, and 40 in 5.
   The first steps are quick, the top end builds, and stopping or turning is sharp.
   OFF is yours: your first steps are quicker still, up to 16 ft/s in about .3 s, and the rest builds slower, so those times hold (Goldy, Dec 30: "feels like im
   running through mud when trying to start sprinting"). The computer's players keep their own, in BOT. to: how fast the first steps get you, by: how hard they push, and
   build: how long the rest takes. */
const OFF={to:16,by:55,build:2.1};
// Just out of a slide and standing: you keep your speed until your thumb is back, and that foot turns you onto your new line without losing any. Then you run as usual.
function popUp(p,mx,my,mag,dt){if(p.low){p.cut-=dt;return false}if(mag<.3){p.cut-=dt;return true}const a=Math.atan2(p.vy,p.vx),d=adiff(Math.atan2(my,mx),a),v=hyp(p.vx,p.vy);if(Math.abs(d)<.1||Math.abs(d)>1.9){p.cut=0;return false}const b=a+clamp(d,-SLIDE.turn*dt,SLIDE.turn*dt);p.vx=Math.cos(b)*v;p.vy=Math.sin(b)*v;return true}
function run(p,mx,my,v,mag,dt,q=1){const k=1-Math.exp(-dt*9),tv=mag*v;if(tv<.5){p.vx-=p.vx*k;p.vy-=p.vy*k;return}
 const h=hyp(mx,my),ux=mx/h,uy=my/h,o=p.ai?BOT:OFF;let a=p.vx*ux+p.vy*uy,sx=(p.vx-a*ux)*(1-k),sy=(p.vy-a*uy)*(1-k);a+=a>tv?(tv-a)*k:Math.min(tv-a,q*(a<0?90:a<o.to*q?o.by:Math.max(3/1.15,((p.ai?BOT.run:30)-a/q)/o.build))*dt);p.vx=a*ux+sx;p.vy=a*uy+sy}
/* A dive is a push off at DIVE.push over your running speed, held for DIVE.air seconds, then DIVE.skid feet on your belly to a stop (2 more than the timed run, Goldy, Dec 30).
   With CRAWL (about 6.9 once you count getting going) it matches a World Cup 2026 run to the snake that Goldy timed (Dec 29). A slide is on the ground the whole way, and
   SLIDE.more is how many feet farther it carries than it used to, and SLIDE.drop is how long you take to get down.
   A tap in the middle of one is a slide cancel (Goldy, Dec 30): SLIDE.up seconds in, at the soonest, it ends, and you come up over your front foot into a crouch, still moving if you push.
   A second tap takes you on up to a run, with the speed you had at that tap, but never more than you ran in with, so it can't make you faster. Your stride picks up with that foot planted (step). SLIDE.rise is how long that lasts while your thumb gets back to the stick (popUp). */
const DIVE={push:5,air:.35,skid:4.9},CRAWL=7.2,SLIDE={more:2,t0:.375,drop:.25,up:.3,rise:.3,turn:7};
/* Every speed the computer's players have, in ft/s, apart from yours. A level's `sp` is its share of the first three. gun: the share of a run they keep while shooting. to, by, and build: see OFF. */
const BOT={run:30,crouch:8.5,crawl:CRAWL,gun:RUNGUN,to:8,by:45,build:1.15};
/* You can dive and slide from a standstill too (Goldy, Dec 30: "slides, sideways moves between bunkers are common", and "take a step and kinda jump into the dive, and
   make the player take a step first too"). STEP.t is how long that step takes, STEP.hop how high the jump is, and STEP.air how much longer you're in it. They shrink with the
   speed you already have, and at STEP.under ft/s there's no step. STEP.v is how fast a standing dive leaves, and it grows until at 15 ft/s it's the running dive.
   From a crouch you don't get as much push, so neither goes as far (Goldy, Dec 31). LOWGO is how much of the speed you get.
   The computer's players use only the speeds, in a breakout's drawn dives and slides. */
const LOWGO=.78,lowGo=p=>p.low&&!p.ai?LOWGO:1,STEP={t:.34,under:8,v:14,hop:.9,air:.07},diveV=sp=>sp<15?lerp(STEP.v,24,sp/15):clamp(sp+DIVE.push,24,32),slideV=sp=>clamp(sp+6,14,28),busyNow=p=>!!p.lead||p.dive>0||p.slide>0||p.glide>0;
/* You can dive over a snake beam, and only that bunker (Goldy, Dec 29). This looks down the line of the dive for one to clear: the way across
   has to be short, so never down its length, and the grass past it open. It gives back how far to fly and how high to hop, or nothing. */
function overBeam(p,a,v){const x=Math.cos(a),y=Math.sin(a),at=(t,beam,r)=>B.some(b=>(b.type==='snake')===beam&&hyp(p.x+x*t-b.x,p.y+y*t-b.y)<b.r+r&&(pip(b.p,p.x+x*t,p.y+y*t)||near(b.p,p.x+x*t,p.y+y*t)[0]<r));
 let i=0;while(i<9&&!at(i,true,.01))i+=.1;if(i>=9)return null;let o=i;while(o<i+6.5&&at(o,true,RAD+.1))o+=.1;if(o>=i+6.5)return null;
 const d=Math.max(v*DIVE.air,o+3.5),ex=p.x+x*d,ey=p.y+y*d;if(ex<1||ex>149||ey<1||ey>119||at(d,true,RAD+.1))return null;for(let t=0;t<d+.3;t+=.3)if(at(t,false,RAD))return null;
 const h=Math.max(...B.filter(b=>b.type==='snake').map(b=>b.h));let arc=0;for(const t of[i,(i+o)/2,o-1]){const u=t/d;arc=Math.max(arc,(h+.6-3.02+2.52*fall(u))/Math.max(.45,4*u*(1-u)))}
 return{air:d/v,arc:Math.min(2.6,arc),d,i,o,h}}
/* Which hand your marker is in: 1 is the right. It's the one you picked (hd), but at a run it's the one on the side you're running to (rh), so sprinting
   left puts it in your left hand (Goldy, Dec 30). Swinging back near straight ahead changes nothing. It goes back once you've slowed down for .3 s, so a hard turn doesn't flick it, and it never moves in a dive, a slide, getting up from one, or while loading. */
const handOf=p=>p.rh||p.hd||1;
/* Cross-handed: a held lean slid across, so you're out on the side away from your marker hand (Goldy, Dec 30). Your feet stay put and you twist
   at the waist, so out the left you can shoot from the side up to 10 o'clock, with 12 downfield, and out the right up to 2. Crossing turns you there,
   and sliding back turns you back. On the way the marker goes up and over, pointing at the sky, and can't shoot until it's down (sw is the time left).
   Your joints turn it about 60 degrees around its barrel, top outboard: cr eases from 0 to 1, also when Shoot alone pops you out that side.
   yb is where your body faced when you started, and tw is how far that is from your aim. */
const CROSS={roll:60*DEG,aim:60*DEG,time:.45,sky:80*DEG,twist:.8};
function crossed(p,on,dt){if(p.ai)return;
 if(on!==p.cx){p.cx=on;p.sw=CROSS.time;if(on){if(p.yto==null)p.yb=view.yaw;p.sv=p.yto!=null||adiff(view.yaw,-p.hd*CROSS.aim)*p.hd>0;p.yto=null}else p.yto=p.sv&&S.lt?p.yb:null}
 const part=p.sw>dt?dt/p.sw:1;p.sw=Math.max(0,p.sw-dt);
 if(on){const d=adiff(view.yaw,-p.hd*CROSS.aim)*p.hd;if(d>0)view.yaw-=d*part*p.hd}else if(p.yto!=null){view.yaw+=adiff(p.yto,view.yaw)*part;if(part===1)p.yto=null}
 p.tw=on||p.yto!=null?clamp(adiff(p.yb,p.a),-CROSS.twist,CROSS.twist):Math.abs(p.tw)<.01?0:p.tw*Math.exp(-dt*7);
 const over=on||!p.dir&&(p.ty*Math.cos(p.a)-p.tx*Math.sin(p.a))*p.hd<-.3;p.cr+=((over&&!(p.rl>0)?1:0)-p.cr)*(1-Math.exp(-dt*11))}
// how far up the marker points on its way across, 0 to 1
const skyward=p=>p.sw>0?Math.sin(Math.PI*(1-p.sw/CROSS.time)):0;
function runHand(p,lean,dt){if(p.dive>0||p.slide>0||p.glide>0||p.rise>0||p.rl>0)return;const sp=hyp(p.vx,p.vy),s=p.vy*Math.cos(p.a)-p.vx*Math.sin(p.a);p.rt=sp<10?(p.rt||0)+dt:0;if(lean||p.st||p.rt>.3)p.rh=0;else if(sp>=15&&Math.abs(s)>sp*.5)p.rh=Math.sign(s)}
function step(p,c,dt){ // c: mx,my (0..1), aim, fire, dive, reload
 if(p.out)return;const mag=Math.min(1,hyp(c.mx,c.my)),out=c.fire&&(p.ai||opt.snap)||c.peek;if(mag>.3&&!(p.stay&&!p.ai&&p.stayAt&&hyp(p.x-p.stayAt[0],p.y-p.stayAt[1])<4))p.stay=false;p.cd-=dt;if(p.rise>0)p.rise-=dt;if(!p.ai)gunFor(p,c,mag,dt);const gun=c.fire||!p.ai&&p.gun&&(gunUp()>=1||!!opt.gunrun);
 const sp=hyp(p.vx,p.vy);
 // a slide keeps you up on your knees with your marker ready, and ends in a crouch. A dive goes flat.
 // You stay flat after a dive, or a flick down, until you choose to get up. Moving, shooting, and leaning all happen from there.
 let s0=sp,lead=0;if(p.lead){const l=p.lead;l.t-=dt;c={...c,prone:false,dive:false,slide:null};if(l.t<=0){p.lead=null;s0=l.sp;lead=l.f;c.go=l.a;if(l.k==='dive')c.dive=true;else c.slide=l.a}}
 else if(!p.ai&&!p.prone&&sp<STEP.under&&(c.dive||c.slide!=null)&&!busyNow(p)){const f=1-sp/STEP.under,dive=c.slide==null,a=dive?c.go!=null?c.go:mag>.15?Math.atan2(c.my,c.mx):p.a:c.slide;p.lead={k:dive?'dive':'slide',a,f,sp,t:STEP.t*f,T:STEP.t*f,d:0,v:(dive?diveV(sp):14)*lowGo(p)};p.cut=p.rise=0;p.box=p.auto=false;c={...c,dive:false,slide:null}}
 const busy=busyNow(p),down=()=>{p.t0=topOf(p);p.e0=p.ez;p.cut=p.rise=0};if(c.prone&&!p.prone&&!busy){p.prone=p.low=true;p.auto=p.stay=false;p.st=p.rest=2;p.pop=-1;p.pst=null;if(p.ai&&sp>CRAWL){p.glide=sp;p.gd=sp*sp/2/DIVE.skid;p.dvx=p.vx/sp;p.dvy=p.vy/sp}fx.push({k:'dust',x:p.x,y:p.y,t:.4});sfx('dive',p.x)}
 else if(!p.prone&&c.slide!=null&&!busy){down();p.can=false;p.v0=s0;p.dv=c.span?clamp((c.span-SLIDE.more)/SLIDE.t0,c.soon?8:14,28):slideV(s0)*lowGo(p);p.slide=p.sT=2*(p.dv*SLIDE.t0+SLIDE.more*(1-lead))/p.dv;p.dvx=Math.cos(c.slide);p.dvy=Math.sin(c.slide);p.low=true;p.slid=1;p.auto=false;p.st=p.rest=1;fx.push({k:'dust',x:p.x,y:p.y,t:.5});sfx('dive',p.x)}
 else if(!p.prone&&c.dive&&!busy){down();const a=c.go!=null?c.go:mag>.15?Math.atan2(c.my,c.mx):p.a;p.dv=p.ai&&!c.flat?clamp(sp+DIVE.push,24,32):diveV(s0)*lowGo(p);{const o=p.ai?null:overBeam(p,a,p.dv);p.over=o;p.dive=p.air=o?o.air:DIVE.air+STEP.air*lead;p.arc=o?o.arc:STEP.hop*lead}p.dvx=Math.cos(a);p.dvy=Math.sin(a);p.low=true;p.auto=false;p.st=2;p.prone=!p.ai||!!c.flat;p.rest=p.prone?2:1;p.glide=p.dv;p.gd=p.dv*p.dv/2/(DIVE.skid*Math.min(1,(p.dv/24)**2));p.pst=null;p.held=c.mx||c.my;fx.push({k:'dust',x:p.x,y:p.y,t:.5});sfx('dive',p.x)}
 if(p.lead){const l=p.lead,v=lerp(l.sp,l.v,1-l.t/l.T);p.vx=Math.cos(l.a)*v;p.vy=Math.sin(l.a)*v;l.d+=v*dt;p.st=p.rest=p.low?1:0;p.step+=v*dt}
 else if(p.dive>0||p.glide>0){const on=p.ai&&p.prone&&mag>.1?BOT.crawl:0;if(p.dive>0){p.dive-=dt;if(p.dive<=0&&!p.ai)sfx('step')}else p.glide=Math.max(on,p.glide-p.gd*dt);p.vx=p.dvx*p.glide;p.vy=p.dvy*p.glide;if(p.glide<=on){p.dive=p.glide=0;p.auto=!p.prone}}
 else if(p.slide>0){p.slide-=dt;const cut=!p.ai&&!p.low;if((cut||p.can)&&p.sT-p.slide>=SLIDE.up){p.l0=laid(p);p.slide=0;p.cut=p.rise=SLIDE.rise;p.st=p.rest=p.low?1:0;{const at=(handOf(p)>0?.5:1.5)*Math.PI,k=2*Math.PI;p.step=(Math.ceil((p.step*.62-at)/k)*k+at)/.62}}else{const b=p.dv*Math.max(0,p.slide/p.sT),v=cut?Math.max(b,Math.min(sp,p.v0)):b;p.vx=p.dvx*v;p.vy=p.dvy*v;p.st=1;if(p.slide<=0&&p.ai)p.auto=true}}
 else{
  // However far you push the stick, a crouch stays a crouch (Goldy, Dec 25). Only crouch() gets you up: a tap, a flick up from still, the button, or a fresh push after a slide. The start box is the one exception, below.
  if(mag>.72&&p.low&&p.auto&&p.ai){p.low=false;p.auto=false}
  // a quarter second at rest before you crouch by yourself, so lifting your thumb on the run doesn't leave you down
  p.rested=mag<.12&&sp<4?(p.rested||0)+dt:0;
  if(!p.low&&!p.stay&&c.duck!==false&&p.rested>(p.ai?0:.25)&&!c.fire){const b=bunkerBy(p);if(b&&b.h<5.7&&b.type!=='start'){p.low=true;p.auto=true}}
  // a push on the box takes anyone crouched there straight up into a sprint, so it costs no time. The computer's players come up at the buzzer
  if(p.box&&!onBox(p,1.2))p.box=false;
  if(p.box&&(p.ai||mag>.1||p.prone)){if(p.ai||p.prone)p.box=false;if(!p.prone)p.low=p.auto=false}
  if(p.low){const b=bunkerBy(p);const w=p.prone?2:p.ai&&b?restStance(b)||1:1;p.rest=w;p.st=p.pop>=0&&(out||c.lean||c.pop!=null||p.ai)&&mag<(p.ai?.5:.25)?p.pop:w}else p.st=p.rest=0;
  let v=p.ai?(p.st===0?(c.fire?BOT.run*BOT.gun:BOT.run):p.st===1?BOT.crouch:BOT.crawl)*(p.ai.sp||1):p.st===0?(gun?30*RUNGUN:30):p.st===1?8.5:CRAWL;const back=mag>.1?Math.cos(adiff(Math.atan2(c.my,c.mx),p.a)):1;if(c.fire&&back<-.3)v*=.8;
  if(!(p.cut>0&&popUp(p,c.mx,c.my,mag,dt)))run(p,c.mx,c.my,v,mag,dt,p.st===0&&gun?p.ai?BOT.gun:RUNGUN:1)}
 runHand(p,c.lean,dt);p.x+=p.vx*dt;p.y+=p.vy*dt;p.stats.run+=hyp(p.vx,p.vy)*dt;p.step+=hyp(p.vx,p.vy)*dt;
 for(let n=0;n<2;n++)for(const b of B){if(hyp(p.x-b.x,p.y-b.y)>b.r+RAD+.2||p.over&&p.dive>0&&b.type==='snake')continue;const q=near(b.p,p.x,p.y),i=pip(b.p,p.x,p.y);if(i||q[0]<RAD+.05){let dx=p.x-q[1],dy=p.y-q[2];const l=hyp(dx,dy)||1,s=i?-1:1;p.x=q[1]+s*dx/l*(RAD+.06);p.y=q[2]+s*dy/l*(RAD+.06)}}
 p.x=clamp(p.x,1,149);p.y=clamp(p.y,1,119);
 if(p.ai)turnTo(p,c.aim,sp,dt);else if(c.aim!=null)p.a+=clamp(adiff(c.aim,p.a)*14,-11,11)*dt;
 else if(sp>4&&p.dive<=0)p.a+=clamp(adiff(Math.atan2(p.vy,p.vx),p.a),-9*dt,9*dt);
 const calm=hyp(p.vx,p.vy)<10&&p.dive<=0,side=!p.ai&&c.lean&&calm,pop=!p.ai&&c.pop!=null&&calm;if(!side)p.dir=0;if(!pop)p.popZ=null;sink(p,dt);p.liftTo=pop?popTo(p,c.pop):0;p.lift+=(p.liftTo-p.lift)*(1-Math.exp(-dt*15));if(Math.abs(p.lift-p.liftTo)<.002)p.lift=p.liftTo;
 if(pop){p.tx=p.ty=0;p.pst=null;p.pop=p.prone&&c.pop>=CLEAR?1:-1}else if(side)setSide(p,p.a,c.lean,c.far,c.tip&&!c.fire,c.edge,c.fire);else if(p.ai)snapLean(p,c,out&&(p.rl<=0||c.peek),mag,dt);else if(out&&(p.rl<=0||c.peek))setPeek(p,p.a);else{p.tx=p.ty=0;p.pop=-1;p.pst=null}
 if(!p.ai){const k=low01(p),z=tallAt(p,CE,p.st,p.liftTo)-LAID*laid(p);if(k<1)p.ez=p.e0+(z-p.e0)*k+hop(p);else p.ez+=(z-p.ez)*(1-Math.exp(-dt*15))}const lk=1-Math.exp(-dt*13);let ax=(p.tx-p.lx)*lk,ay=(p.ty-p.ly)*lk;
 // leaning by holding beside the stick, or a computer player's snap, eases in and out instead of popping
 if(c.soft||p.soft||p.ai){const d=hyp(ax,ay);p.lv=Math.min(14,((p.soft||p.ai)&&hyp(p.tx-p.lx,p.ty-p.ly)>.15?p.lv:0)+110*dt);p.soft=!!c.soft||hyp(p.lx,p.ly)>.1;if(d>p.lv*dt){ax*=p.lv*dt/d;ay*=p.lv*dt/d}}
 p.lx+=ax;p.ly+=ay;if(p===P[0])ride(dt);
 {const s=p.ty*Math.cos(p.a)-p.tx*Math.sin(p.a);if(p.ai&&Math.abs(s)>.35)p.hd=Math.sign(s)}crossed(p,!!side&&c.lean*p.hd<0,dt);
 const M=p.m;if(p.rl>0){p.rl-=dt;if(p.rl<=0){p.pods-=M.inf?0:1;p.hop=Math.min(M.hop,p.hop+M.pod)}}
 else if((c.reload||(p.hop<=0&&c.fire))&&p.pods>0&&p.hop<M.hop-10){p.rl=1.7;sfx('pod',p.x)}
 if(c.fire&&!c.dry&&p.cd<=0&&p.sw<=0&&p.rl<=0&&p.dive<=0&&p.hop>0&&!(c.tip&&p.pop>=0&&p.pop<p.st)&&hyp(p.lx-p.tx,p.ly-p.ty)<.45&&(p.ai?Math.abs(adiff(c.aim??p.a,p.a))<.2&&(p.ai.on1||(T*.9+p.i*.37)%1<((p.ai.runOf||p.ai.lane)&&p.ai.runRate||p.ai.rate||1)):Math.abs(p.ez-tallAt(p,CE,p.st,p.liftTo)+LAID*laid(p))<.35))shoot(p,c)}
/* Which way the computer's players turn. On the move it builds up and eases off, and with nobody to aim at for a moment they keep facing the way they were, so they don't twitch
   (Goldy, per AC, Jan 1: "if you can make their running routes a bit smoother and less jerky, that'd be cool too"). At a bunker they turn to shoot as fast as ever, on a small step too: slower there,
   Pro won 54% of one on ones instead of 58%. */
const TURN={top:7,build:60,hang:.4};
function turnTo(p,aim,sp,dt){const go=sp>(p.ai.state==='cover'&&aim!=null?10:4);if(aim!=null)p.hang=TURN.hang;else if(!go||(p.hang=(p.hang||0)-dt)>0||p.dive>0)return;
 const d=adiff(aim??Math.atan2(p.vy,p.vx),p.a);if(!go){p.av=0;p.a+=clamp(d,-16*dt,16*dt);return}
 const v=p.av||0;p.av=v+clamp(clamp(d*9,-TURN.top,TURN.top)-v,-TURN.build*dt,TURN.build*dt);p.a+=Math.abs(p.av*dt)>Math.abs(d)&&p.av*d>0?d:p.av*dt}
function shoot(p,c){const M=p.m;p.cd=Math.max(p.cd,-1/60)+1/(M.bps*(p.ai&&p.ai.on1?p.ai.duel:1));p.hop--;p.stats.shots++;p.lastFire=T;if(!p.ai)pad.due.shift();
 // opponents and teammates allow for drop, and for some of their own running
 if(p.ai){const d=p.aimD,a=p.a-(p.vy*Math.cos(p.a)-p.vx*Math.sin(p.a))/V0*(p.ai.runOf?1:.4);launch(p,a,Math.atan2(p.aimZ-gunZ(p)+drop(d),d),gunZ(p))}
 /* On the line of the picture you see it in: sliding past a bunker's edge, what's under the crosshair can change in one picture, and the one before it is the edge you just left
    (8 ft off at 47 ft, 13 of 2,276 first shots). It starts back by what your run carries it in this tick, so it's right on that line in the picture. */
 else {const x=px(p),y=py(p),a=barrel(x,y,p.ez),[X,Y,z]=under(x,y,p.ez,a.yaw,a.pitch);launch(p,a.yaw,a.pitch+a.lift,z,Y-p.vy/60,X-p.vx/60)}}
// Yours starts on the barrel's line, from where you were at the start of this tick, because that's where the picture has you, and stepBalls moves it on from there.
// Paint leaves along the barrel and carries the shooter's own running speed, like the real thing. Nothing steers it after that.
function launch(p,a,b,z,y=py(p),x=px(p)){const pt=p.side?PAINT[opt.otype]:p.ai?AIPAINT:PAINT[opt.ptype],s=(LANE?0:1)*p.m.spread*DEG*.45*(1+hyp(p.vx,p.vy)*.03)*pt.sp,v=vel(p)*(1+(LANE?0:gauss()*.008));a+=gauss()*s;b+=gauss()*s;const h=Math.cos(b),cx=Math.cos(a)*h,cy=Math.sin(a)*h,cz=Math.sin(b),f=p.ai?1.1:0; // yours starts right under your eye, so a barrel that's through something can't shoot past it
 balls.push({x:x+cx*f,y:y+cy*f,z:z+cz*f,vx:cx*v+p.vx,vy:cy*v+p.vy,vz:cz*v,s:p.side,o:p.i,by:p.bid,lk:logShot(p,x,y,a),bn:pt.bn,ox:x,oy:y,oz:z,b:0,off:p.ai?[-Math.sin(a)*bore(p),Math.cos(a)*bore(p)]:null,tr:[x+cx*f,y+cy*f,z+cz*f]});if(LANE)laneFired(balls[balls.length-1]);if(netOn)netShot(p,balls[balls.length-1]);sfx('shot',x,y,p.i)}
// Paint breaks when it hits hard. Under about 100 ft per second, a long way out, a lot of it bounces.
// Fast paint covers most of a foot between checks, so the whole path in between is checked against bunkers, every couple of inches
function through(x0,y0,z0,x,y,z,skip){const n=Math.ceil(hyp(x-x0,y-y0,z-z0)/.15);for(let i=1;i<=n;i++){const k=i/n,X=x0+(x-x0)*k,Y=y0+(y-y0)*k,Z=z0+(z-z0)*k,b=solid(X,Y,Z);if(b&&!(skip&&skip.includes(b)))return{b,x:X,y:Y,z:Z}}return null}
/* Paint counts on the player you see, and nowhere else: body, shoes, legs, arms, marker, hopper, and pods, in whatever pose they're in. Near misses are misses, for everyone (Goldy, Jan 1:
   "Shot opp, didn't register as a hit", a shoe sticking out from behind a bunker, and then the card "Yes, only what you see"). It goes by the pose on screen, or a new one when they
   haven't been drawn for a tenth of a second, which is how it goes for you in your own view. (ax, ay, az) to b is the bit the ball just flew. */
function touched(e,ax,ay,az,b){const x=px(e),y=py(e);if(!Player||hyp(b.x-x,b.y-y)>BODYFAR)return false;let f=figs[e.bid];
 if(!f||!(T>=f.T&&T-f.T<.1)){const on=!!f&&f.g.visible;f=pose(e,x,y,e.a,f&&T>f.T?Math.min(1,T-f.T):.1,{pi:e.net?e.pi:e.ai?0:view.pitch});f.T=T;f.g.visible=on}
 if(f.skin!==f.T){f.body=bodyOf(f.who.mesh,f.body);f.skin=f.T}
 const k=1/f.g.scale.x,X=x+f.g.position.x-f.x,Y=y+f.g.position.z-f.y,c=Math.cos(f.g.rotation.y)*k,s=-Math.sin(f.g.rotation.y)*k,at=(u,v,z)=>[(u-X)*c+(v-Y)*s,z*k,(v-Y)*c-(u-X)*s];return touches(f.body,at(ax,ay,az),at(b.x,b.y,b.z))}
const BODYFAR=6; // nothing on anyone reaches farther than this from their middle
const bounces=b=>{const v=hyp(b.vx,b.vy,b.vz);return(v>190?.02:v>130?.05:v>100?.12:.4)*b.bn};
function stepBalls(dt){const h=dt/6;for(let i=balls.length-1;i>=0;i--){const b=balls[i],N=b.net,n=N?NET.match.steps(N):6,luck=N?N.rand:Math.random;b.tr=[b.x,b.y,b.z];whizz(b);let dead=n<0;for(let j=0;j<n&&!dead;j++){const v=hyp(b.vx,b.vy,b.vz),k=1-KD*v*h;b.vx*=k;b.vy*=k;b.vz=b.vz*k-G*h;const ax=b.x,ay=b.y,az=b.z;b.x+=b.vx*h;b.y+=b.vy*h;b.z+=b.vz*h;
  const W=through(ax,ay,az,b.x,b.y,b.z);if(W){b.x=W.x;b.y=W.y;b.z=W.z}if(b.fly)laneStep(b,h);
  for(const e of P){if(e.side===b.s||e.out||b.b>1||b.on)continue;if(touched(N&&!e.i?netMe:e,ax,ay,az,b)){if(N){dead=netTouch(e,b);break}if(e.safe>0){dead=true;break}
    if(!LANE&&Math.random()<bounces(b)){b.vx*=-.25;b.vy*=.3;b.b=2;fx.push({k:'txt',x:px(e),y:py(e),t:.9,s:'Bounce!'});sfx('bounce',e.x);break}
    dead=true;if(LANE){laneLand(b,'hit',e);sfx('hit',e.x)}else hit(e,b);break}}
  if(dead)break;const w=W&&W.b;if(w){if(!LANE&&b.b===0&&luck()<.05*b.bn){b.b=2;b.vx*=-.3+.1*luck();b.vy*=-.3+.1*luck();b.x+=b.vx*h*2;b.y+=b.vy*h*2}else{dead=true;if(LANE)laneLand(b,'bunker');bsplat(w,b);P[b.o].stats.bunk++;sfx('splat',b.x,b.y)}}
  else if(b.z<=0){dead=true;if(LANE)laneLand(b,'ground');if(b.b<2)gsplat(b)}
  else if(b.x<-12||b.x>162||b.y<-12||b.y>132){dead=true;if(LANE)laneLand(b,'out')}}
  if(dead)balls.splice(i,1)}}
function hit(e,b){const w=P[b.o];if(mode==='match'&&e.ai&&e.ai.back&&(e.ai.state==='move'||e.ai.state==='lesson'))e.burnt=(e.burnt||0)+1;w.stats.elims++;w.stats.long=Math.max(w.stats.long,hyp(b.x-b.ox,b.y-b.oy));e.out=true;e.outT=T;e.outAt=matchT;sfx('hit',e.x);if(plog)plog.hit(pointT,e.bid,b.by,b.ox,b.oy,{x:px(e),y:py(e)},b.lk);onElim(e,w)}

/* ---------- computer opponent ---------- */
let reach=new Uint8Array(GW*GH);
// where to stand so bunker b is between you and point m, near its left (e=-1) or right (e=1) edge
function coverPos(b,m,e){const d=hyp(b.x-m.x,b.y-m.y)||1,ux=(b.x-m.x)/d,uy=(b.y-m.y)/d,vx=-uy,vy=ux;let lo=1e9,hi=-1e9;for(const q of b.p){const l=(q[0]-b.x)*vx+(q[1]-b.y)*vy;lo=Math.min(lo,l);hi=Math.max(hi,l)}
 // sloped bunkers only hide you behind their peak
 const l=b.top<1?(b.k[0]-b.x)*vx+(b.k[1]-b.y)*vy+e*.3:e<0?Math.min(0,lo+1.15):Math.max(0,hi-1.15);for(let k=b.r+2;k>-b.r;k-=.12){const x=b.x+ux*k+vx*l,y=b.y+uy*k+vy*l;if(near(b.p,x,y)[0]<1.12){if(x<2||x>148||y<2||y>118)return null;for(const q of B)if(q!==b&&hyp(x-q.x,y-q.y)<q.r+1.1&&(pip(q.p,x,y)||near(q.p,x,y)[0]<1.02))return null;
  const c=freeCell(cell(x,y));return reach[c]&&hyp((c%GW+.5)*GS-x,((c/GW|0)+.5)*GS-y)<1.8?{x,y,b,e}:null}}return null}
const roll=A=>{A.oops=Math.random()<A.slip.odds;A.early=Math.random()<.5;return A}; // how the next run goes: see SLIPS
function brain(div,style){const k=Object.keys(STY);return roll({...DIVS[div],late:DIVS[div].slip.late*rnd(1.3,.7),style:style&&style!=='any'?style:k[Math.random()*k.length|0],state:'think',path:null,node:null,peek:0,hide:0,hold:0,lane:null,sup:0,pin:0,go2:0,mem:null,stage:0,e1:0,e2:0,stuck:0,ex:0,rush:null,passive:false,post:null,way:null,spot:null})}
// where the other team is until someone has been seen: a few steps out of their box
const theirEnd=p=>{const[x,y]=boxAt(1-p.side,12);return{x,y}};
function pick(p){const A=p.ai,S=STY[A.style],m=A.mem||theirEnd(p),known=foes(p).map(e=>p.mem[e.i]).filter(k=>k&&k!==A.mem&&T-k.t<6).slice(0,3),want=A.stage===0?S.d0+rnd(-8,8):Math.min(102,S.d0+(S.d1-S.d0)*Math.min(1.4,A.stage*.4)+rnd(-8,10));let best=null,bs=-1e9,L=[];const far=[],M=mates(p).map(has),going=matesAt(p);
 for(const b of B){if(b.type==='start'||(A.node&&b===A.node.b)||taken(p,b,M)||crowded(p.side,b,going))continue;for(const ed of[-1,1]){const n=coverPos(b,m,ed);if(!n||allBy(n).some(b=>taken(p,b,M)))continue;const d=hyp(n.x-p.x,n.y-p.y);if(d<4)continue;const st=restStance(n.b);
  let s=rnd(16)-d*(A.stage?.3:.1)-Math.abs(upField(p.side,n.x)-want)*SCALE*.6-Math.abs(n.y-sideOf(A))*(A.stage>2?.15:.4);
  if(hyp(n.x-m.x,n.y-m.y)<9)s-=30;(A.stage>0&&d>62?far:L).push([s,n,st])}}
 // with none free close by, a farther one will do
 if(!L.length)L=far;
 // sight checks are the slow part, so only the best few spots get them
 L.sort((a,b)=>b[0]-a[0]);for(let[s,n,st]of L.slice(0,22)){
  if(!sees(m.x,m.y,5.2,n.x,n.y,HT[st]*.85))s+=24;if(sees(n.x,n.y+2.2,4.9,m.x,m.y,4)||sees(n.x,n.y-2.2,4.9,m.x,m.y,4))s+=12;
  for(const k of known)if(sees(k.x,k.y,5.2,n.x,n.y,HT[st]*.85))s-=9;if(HAB&&p.side)s+=likes(n,A.stage===0);if(s>bs){bs=s;best=n}}return best}
// who to shoot at: closest one in view, then the last one a teammate called out
function focus(p){const A=p.ai;let best=null,bs=1e9;for(const e of P){if(e.side===p.side||e.out)continue;const v=p.eyes[e.i],m=p.mem[e.i];if(!v&&!m)continue;const d=hyp((v?e.x:m.x)-p.x,(v?e.y:m.y)-p.y)+(v?0:60+(T-m.t)*12)-(A.foc===e?15:0);if(d<bs){bs=d;best=e}}if(best!==A.foc){A.foc=best;p.seenT=A.on=0}return best}
// With no time limit on a point, nobody sits forever: after 75 seconds everyone grows restless, and starts to go for the
// last place they saw an opp, or for the start box
const late=()=>mode==='match'&&!play&&phase==='live'?clamp((pointT-75)/45,0,1):0;
/* The layout's breakouts (lessons.ts), for each team: `lessons` are the breaks, and `lines` is what they do from a bunker after it. */
let TL=[];
const atB=([x,y])=>{let m=7,o=null;for(const b of B)if(b.type!=='start'){const d=pip(b.p,x,y)?0:near(b.p,x,y)[0];if(d<m){m=d;o=b}}return o};
function readTaught(){const t=TAUGHT[layoutKey]||{lessons:[],lines:[]};TL=[t,otherEnd(t)].map(t=>({lessons:t.lessons,lines:t.lines.flatMap(l=>{const at=l.from?atB(l.from):null,b=l.k==='run'?atB(l.to):null;return l.from&&!at||l.k==='run'&&!b?[]:[{...l,at,b}]})}))}
const atBox=(p,s=p.side)=>{const[x,y]=boxAt(s);return hyp(p.x-x,p.y-y)};
// what's drawn from where this player is: the bunker they're at, or the start box
function linesHere(p,k){const L=TL[p.side].lines;if(!L.length)return L;const n=p.ai.node,b=n&&hyp(p.x-n.x,p.y-n.y)<8?n.b:null;return b||atBox(p)<12?L.filter(l=>l.k===k&&l.at===b):[]}
const backOf=(s,b)=>isBack(upField(s,b.x),b.y,b.h);
const mates=p=>P.filter(q=>q!==p&&q.side===p.side&&!q.out);
/* Teammates never go to the same bunker (Goldy, Dec 30). The one exception is home, "off the break. but they usually have one player leave pretty soon."
   Each snake beam counts as its own bunker. Two players put in one bunker by hand, in Plays, Practice, or a breakout, stay as they were put (asPut). */
let asPut=[new Set(),new Set()],homes=[null,null];
// the bunkers your own part of the breakout runs to
const yourRuns=q=>(q.steps||[]).filter(z=>z.k==='run').map(z=>bunkerBy({x:z.to[0],y:z.to[1]})).filter(Boolean);
const offBreak=()=>pointT<8&&!(play&&play.kind!=='break'),atHome=(p,b)=>b===homes[p.side]&&offBreak();
// what a teammate has: where they are, where they're going, and what's still ahead of them in a breakout. For you, that's the bunker you're at, or running at
// Two bunkers can stand so close that a spot behind one is right up against the other: then it counts as both
const allBy=n=>B.filter(b=>b.type!=='start'&&hyp(n.x-b.x,n.y-b.y)<b.r+3&&near(b.p,n.x,n.y)[0]<RAD+1.7),both=n=>n?[n.b,...allBy(n)]:[],has=q=>q.ai?[q.ai.node,q.ai.next,...(q.todo||[]).map(d=>d.n)].flatMap(both).concat(q.ai.rush||[],q.ai.state==='still'?bunkerBy(q):q.ai.state==='script'?q.steps.filter(z=>z.k==='run').map(z=>bunkerBy({x:z.to[0],y:z.to[1]})).concat(bunkerBy(q)):[]):[q.bAt,q.bTo,...(offBreak()?yourRuns(q):[])];
const taken=(p,b,M=mates(p).map(has))=>!!b&&M.filter(L=>L.includes(b)).length>(atHome(p,b)?1:0);
function yours(p,dt){const v=hyp(p.vx,p.vy),b=v<6?bunkerBy(p):null;p.bAtT=b&&b===p.bAt?p.bAtT+dt:0;p.bAt=b&&b.type!=='start'?b:null;
 let to=null,m=45;if(v>10)for(const b of B){const dx=b.x-p.x,dy=b.y-p.y,f=(dx*p.vx+dy*p.vy)/v;if(b.type!=='start'&&f>0&&f<m&&Math.abs(dx*p.vy-dy*p.vx)/v<b.r+1){m=f;to=b}}p.bToT=to&&to===p.bTo?p.bToT+dt:0;p.bTo=to}
/* You got to a teammate's bunker, or you'll beat them there: they go to another one. They wait up to a second and a half for a break in the paint before they leave cover.
   Two at home off the break: one leaves a few seconds later. */
function share(p,dt){const A=p.ai;if(p.out||A.passive||A.post)return;const d=A.state==='lesson'&&p.todo[0],n=d?d.k==='run'?d.n:A.node:A.state==='lane'?A.next:A.state==='move'||A.state==='cover'?A.node:null,b=n&&n.b;if(!b||asPut[p.side].has(b)){A.off=null;return}
 const here=A.state==='cover',you=mates(p).find(q=>!q.ai),home=b===homes[p.side],go=()=>{A.off=A.next=null;p.todo=[];if(A.state==='lane')return;if(!here)A.stage=Math.max(0,A.stage-1);A.back=false;A.gun=A.path=null;A.state='think'};
 if(you&&!here&&!(home&&offBreak())){const D=hyp(b.x-you.x,b.y-you.y);if(you.bAt===b&&you.bAtT>.3||you.bTo===b&&you.bToT>.25&&D<25&&D<hyp(b.x-p.x,b.y-p.y)){go();return}}
 if(!here||!(you&&you.bAt&&both(n).includes(you.bAt)||home&&mates(p).some(q=>q.ai&&(q.ai.post||q.i<p.i)&&q.ai.state==='cover'&&q.ai.node&&q.ai.node.b===b))){A.off=null;return}
 if(A.off==null)A.off=home&&offBreak()?rnd(2.5,1.5):.2;if((A.off-=dt)<=0&&(A.pin<.05||A.off<-1.5)){if(!p.side)call(p,'All yours, I’m moving!');go()}}
// where to stand behind a bunker, as close as it gets to where the run was drawn, with room for a teammate who's there too
function behind(p,b,x,y,used=[]){const m=p.ai.mem||theirEnd(p),far=n=>hyp(n.x-x,n.y-y);return[coverPos(b,m,1),coverPos(b,m,-1)].filter(n=>n&&!used.some(u=>hyp(u.x-n.x,u.y-n.y)<2)).sort((a,b)=>far(a)-far(b))[0]||hideNear(p.side,x,y,b.r+3,used.map(u=>[u.x,u.y]))}
function taughtRun(p){let L=linesHere(p,'run').filter(l=>!taken(p,l.b));
 // from the box, nobody crosses the whole field
 if(L.length&&!L[0].at){const T=[p,...mates(p)],up=(v,V)=>V.filter(q=>q<v).length/Math.max(1,V.length-1),k=up(p.y,T.map(q=>q.y)),Y=L.map(l=>l.b.y);L=L.filter(l=>Math.abs(up(l.b.y,Y)-k)<=.5)}
 const l=choose(L);return l&&behind(p,l.b,...l.to)}
// a spot in a drawn fan that no bunker is in the way of, if there is one
function inFan(p,l){let q;for(let i=0;i<4;i++){q=within([p.x,p.y],l);if(!blockedAt({at:[p.x,p.y],steps:[{k:'shoot',to:q}]},0))break}return{x:q[0],y:q[1],z:3.4,t:rnd(.9,.5)}}
// the first steps off the box: a computer player about to run into a teammate, or you, bends around them without slowing down
const ELBOW=3;
function passBy(p,c){const m=hyp(c.mx,c.my);if(m<.1||p.dive>0)return;const A=p.ai,ux=c.mx/m,uy=c.my/m;let turn=0;
 if(pointT<3)for(const q of mates(p)){const dx=q.x-p.x,dy=q.y-p.y,d=hyp(dx,dy),on=dx*ux+dy*uy,off=dy*ux-dx*uy;if(d<ELBOW&&on>-1)turn-=(off||(p.i<q.i?1:-1))<0?-(1-d/ELBOW):1-d/ELBOW}
 const a=Math.atan2(uy,ux)+clamp(turn*1.6,-1,1);
 // never into a bunker, which held them against it for as long as the teammate stayed, or to where one is in the way of their next spot
 const X=p.x+Math.cos(a)*4,Y=p.y+Math.sin(a)*4,to=A.path&&A.path[0];
 if(turn&&clearTo(p,X,Y)&&(!to||clearTo({x:X,y:Y},...to))){A.bent=true;c.mx=Math.cos(a)*m;c.my=Math.sin(a)*m;pastIt(p);return}
 // past them, and off their own way by now: with a bunker in between, they go around it
 if(A.bent&&!pastIt(p)){const L=A.path;if(L&&L[0]&&!clearTo(p,...L[0]))L.splice(0,1,...findPath(p.x,p.y,...L[0])||[L[0]]);A.bent=false}}
// bent past the next spot on their way, with the one after it clear: on to that one, instead of turning around for it
function pastIt(p){const L=p.ai.path;if(!L||L.length<2||L[0].must)return false;const[a,b]=L,x=p.x-a[0],y=p.y-a[1];if(x*(b[0]-a[0])+y*(b[1]-a[1])<=0&&x*p.vx+y*p.vy<=0||!clearTo(p,...b))return false;L.shift();return true}
/* The break, from the breakouts saved for this layout: each team gets one every point, at random and in turns, and the opps run them from their
   end. Ours is the one you picked, if you picked one. With none saved, everyone does their own thing. */
let draws=[takeTurns(),takeTurns()],DEAL=[null,null];
const ourRun=()=>TL[0].lessons.find(l=>l.id===opt.run[layoutKey]);
function startLessons(){const led=new Set();for(const s of[0,1]){DEAL[s]=!s&&ourRun()||draws[s]((s?stillGood:L=>L)(TL[s].lessons.filter(l=>l.on)));if(DEAL[s])deal(s,led)}return led}
/* Each player gets one part of it, in order across the box. Your place on the box is your position in it, so you get that one. Whoever has nothing to do in it does their own thing. */
function deal(s,led){const l=DEAL[s],q=P.filter(p=>p.side===s&&!p.out&&p.ai).sort((a,b)=>a.y-b.y),me=!s&&!P[0].ai?P[0]:null,k=me?opt[boxKey()]:-1,W=parts(l,q.length,k),used=[],held=[];
  // two players drawn to one bunker stay there, and that counts yours too
  if(me){me.steps=myPart(l.slots[k]||[]);held.push(...yourRuns(me))}
  q.forEach((p,i)=>{if(!W[i].length)return;led.add(p);const A=p.ai,L=W[i].map(d=>({...d})),runs=L.filter(d=>d.k==='run');
   for(const d of runs){const e=d.path[d.path.length-1],b=atB(e);d.n=b&&behind(p,b,...e,used);const g=d.n?d.n.b:b;if(g){if(held.includes(g))asPut[s].add(g);held.push(g)}if(d.n)used.push(d.n)}
   const d=L[0],n=d.n;A.stage=0;p.waits=l.waits;A.back=!!n&&backOf(s,n.b);
   // to a back bunker with no shots drawn, or shot twice on the way there: as they would on their own
   const drawn=d.marks; // how they get there is drawn, so they do that, and shot twice on the way, they only leave out the shooting
   if(A.back&&drawn&&p.burnt>=BURNT)d.shots=[];if(A.back&&!drawn&&(p.burnt>=BURNT||!d.shots.length)){L.shift();A.next=n;plan(p,null)}else{A.state='lesson';A.stage=1;A.stateT=0;A.node=A.path=A.gun=null;A.next=runs.length?runs[runs.length-1].n:null}p.todo=L;if(runs.length&&runs[runs.length-1].n)homeOf(p,runs[runs.length-1].n)})}
// your own part, as the guide shows it: where to run, and where to shoot
const myPart=L=>L.map(d=>{if(d.k==='shoot')return{k:'shoot',to:d.to,t:d.t};const e=d.path[d.path.length-1],n=hideNear(0,...e,6);return{k:'run',to:n?[n.x,n.y]:e,way:d.path.slice(0,-1)}});
// another position, or another breakout, while it counts down: everyone on your team starts over from the box
function redeal(){const led=new Set();asPut[0]=new Set();P[0].steps=null;for(const p of P)if(!p.side&&p.ai){Object.assign(p.ai,{lane:null,led:false,back:false,gun:null,rush:null,off:null,next:null,path:null,node:null,stage:0,stateT:0});p.todo=[]}
 if(DEAL[0])deal(0,led);for(const p of P)if(!p.side&&p.ai&&!led.has(p))plan(p,null);if(!led.size)setLanes(new Set(P.filter(p=>p.side)));lineUp(0,led);standBox(0)}
// the way that was drawn, around any bunker it runs through. A line right down a snake beam has spots on both sides of it: they stay on one side, instead of going all the way around for each
function wayAlong(p,L,n){let a=[p.x,p.y];const out=[],end=n?[n.x,n.y]:L[L.length-1];for(const q of[...L.slice(0,-1),end]){if(q!==end&&(hyp(q[0]-a[0],q[1]-a[1])<2||B.some(b=>hyp(q[0]-b.x,q[1]-b.y)<b.r+RAD&&(pip(b.p,...q)||near(b.p,...q)[0]<RAD))))continue;if(clearTo({x:a[0],y:a[1]},...q))out.push(q);else{const w=findPath(...a,...q)||[];if(q!==end&&wayLeft({x:a[0],y:a[1]},w)>2*hyp(q[0]-a[0],q[1]-a[1])+12)continue;out.push(...w)}a=q}return out}
const wayLeft=(p,L)=>L.reduce((n,q,i)=>n+(i?hyp(q[0]-L[i-1][0],q[1]-L[i-1][1]):hyp(q[0]-p.x,q[1]-p.y)),0);
const canGo=p=>!p.waits||p.ai.stateT>8||!mates(p).some(q=>q.ai&&q.todo&&q.todo.some(d=>d.beat<p.todo[0].beat));
// at a bunker, between two moments or after the last one: they gunfight from there
function rest(p){const A=p.ai,n=A.node&&hyp(p.x-A.node.x,p.y-A.node.y)<8?A.node:hideNear(p.side,p.x,p.y,7);A.path=A.slide=A.gun=A.rush=null;A.in=false;A.stateT=0;if(!n&&!p.todo.length){A.state='think';A.stage=0;return}A.node=n;A.next=null;A.state='cover';A.stage=Math.max(2,A.stage);A.hold=rnd(18,7)/A.nerve;A.hide=rnd(.4,.1);A.peek=0}
/* The moves drawn on a run, as well as each level does them (SLIPS). Each one is kept as how many feet are left when it starts.
   A dive leaves at full speed, lands flat, and the skid turns into a crawl at crawling speed. Someone crawling stays down until a run mark, or the end.
   A slide starts early enough to end where the run does. A dive close to the end does too. */
function leftAt(p,L,q,most){let a=[p.x,p.y],left=wayLeft(p,L),best=0,m=1e9;for(const w of L){const u=w[0]-a[0],v=w[1]-a[1],n=hyp(u,v)||1,t=clamp(((q[0]-a[0])*u+(q[1]-a[1])*v)/n,0,n),e=hyp(a[0]+u*t/n-q[0],a[1]+v*t/n-q[1]);if(e<m-.01){m=e;best=left-t}left-=n;a=w}return Math.min(best,most)}
function aheadOn(p,L,s){let a=[p.x,p.y];for(const w of L){const n=hyp(w[0]-a[0],w[1]-a[1]);if(n>=s)return[a[0]+(w[0]-a[0])*s/n,a[1]+(w[1]-a[1])*s/n];s-=n;a=w}return a}
/* Where to push on a way with bends in it: a few feet ahead on it when that's clear, so a run curves through a bend instead of turning hard at it. And whether a spot on it is behind them by now */
const steer=(p,L)=>{if(L.length<2||p.prone||L[0].must)return L[0];const q=aheadOn(p,L,clamp(hyp(p.vx,p.vy)*.3,2,7));return clearTo(p,...q)?q:L[0]},
 passed=(p,L)=>L.length>1&&!L[0].must&&(p.x-L[0][0])*(L[1][0]-L[0][0])+(p.y-L[0][1])*(L[1][1]-L[0][1])>0&&hyp(p.x-L[0][0],p.y-L[0][1])<7&&clearTo(p,...L[1]);
const FIRST=12, // after a stop with its own time, they keep shooting for this many feet
 getUp=p=>{p.ai.flat=p.prone=false;p.auto=true};
/* What each level makes of the moves drawn: early or late into a dive, a stop on the way down the snake, or the wrong thing altogether. A stop goes only where nobody drew a shot */
const DRAWN=['dive','crawl','run','slide'],STANDS=1.3;
function slipped(p,d,L){const A=p.ai,S=A.slip,o=[];L.forEach((m,i)=>{const end=L[i+1]&&L[i+1].k==='run'?L[i+1].left:0;
  if(m.k==='slide')o.push(A.oops?{k:S.slide,left:S.slide==='past'?7:1.5}:{...m,short:A.early?S.short:0});
  else if(m.k==='run'||A.oops&&typeof S.dive==='string')o.push(m.k==='run'?m:{k:S.dive,left:m.left});
  else{o.push(m.k==='dive'&&S.dive>0?{k:'dive',left:m.left+(A.early?S.dive:-S.dive)}:m);if(S.pop&&A.early&&m.left-20>end+6&&!d.shots.some(q=>q.b>1-m.left/d.far))o.push({k:'pop',left:m.left-20})}});return o}
// up from the snake for a moment to shoot, at someone they see, or else where somebody might be
function popOut(p,d){const A=p.ai;if(A.pin>.3||p.hop<12)return;p.prone=A.flat=false;p.low=true;p.auto=false;d.pop=A.slip.pop;d.at=A.mem&&T-A.mem.t<7?{x:A.mem.x,y:A.mem.y,z:3.4}:fill(p,A)}
// too fast into the bunker: PAST feet past it, or out the side of it, and back. Nothing may cut that corner (must)
const PAST=5;
function runPast(p,L){const z=L[L.length-1],a=Math.atan2(z[1]-p.y,z[0]-p.x);for(const t of[0,.5,-.5,1,-1,1.5,-1.5]){const q=[z[0]+Math.cos(a+t)*PAST,z[1]+Math.sin(a+t)*PAST];if(q[0]>2&&q[0]<148&&q[1]>2&&q[1]<118&&clearTo({x:z[0],y:z[1]},...q)&&clearTo(p,...q)){q.must=true;L.splice(-1,1,q,z);return true}}return false}
function moves(p,c,d,left){const A=p.ai,m=d.moves[0],sp=hyp(p.vx,p.vy),to=q=>Math.atan2(q[1]-p.y,q[0]-p.x);if(!m)return;
 if(!DRAWN.includes(m.k)){if(left>m.left)return;d.moves.shift();d.went=true;
  if(m.k==='pop')popOut(p,d);else if(m.k==='duck'){p.low=true;p.auto=false}else if(m.k==='halt')d.halt=true;else if(m.k==='stand')d.stand=STANDS;else if(runPast(p,A.path))d.near+=12;return}
 if(m.k==='slide'){const e=A.path[A.path.length-1],D=hyp(e[0]-p.x,e[1]-p.y);if(p.prone||D>slideV(sp)*SLIDE.t0+SLIDE.more||left>D+3)return;if(D<7||!clearTo(p,...e)){if(D<7)d.moves=[];return}c.slide=to(e);if(m.short&&D>m.short+6){c.span=D-m.short;c.soon=true;d.low=A.slip.low}else{c.span=D;d.slid=true}}
 else if(m.k==='dive'){const v=diveV(sp),D=v*DIVE.air+DIVE.skid*Math.min(1,(v/24)**2),z=A.path[A.path.length-1],far=q=>hyp(q[0]-p.x,q[1]-p.y),last=left<=D+3&&far(z)<=D,e=last?z:aheadOn(p,A.path,D);
  // it flies straight, so where the line hooks around before they'd land, they only drop to a crawl
  const k=last?1:1-DIVE.skid/D,ok=far(e)>D-2&&clearTo(p,p.x+(e[0]-p.x)*k,p.y+(e[1]-p.y)*k);if(left>Math.max(m.left,6)&&!(last&&ok))return;if(!p.prone){if(ok){c.dive=c.flat=true;c.go=to(e)}else c.prone=true;A.flat=true}}
 else{if(left>m.left)return;if(m.k==='run'){if(A.flat)getUp(p);else p.auto=true}else if(!p.prone)c.prone=A.flat=true}
 d.moves.shift();d.went=true}
// the end of a drawn run, at the safer spot near it once that's known: along the line until it leads away from there
function endSafer(p,d,left){const A=p.ai,L=A.path;if(d.safer||!d.n||left<12||p.todo.length>1||A.back||(d.marks||[]).some(m=>m.k==='slide'))return;const h=homeOf(p,d.n);if(!h)return;
 const far=q=>hyp(q[0]-h.x,q[1]-h.y);let k=L.length-1;while(k>0&&far(L[k-1])<=far(L[k]))k--;const N=L.slice(0,k);N.push(...findPath(...(k?L[k-1]:[p.x,p.y]),h.x,h.y));
 const by=wayLeft(p,N)-left;if(by>HOME.far*1.5)return;d.safer=h;A.path=N;d.near+=by;d.far+=by;for(const m of d.moves)m.left=Math.max(0,m.left+by)}
function follow(p,dt,c){const A=p.ai,d=p.todo[0],on=()=>{p.todo.shift();return follow(p,dt,c)};if(!d||!d.on&&!canGo(p)){rest(p);return null}
 if(!d.on){d.on=true;A.stuck=0;A.stateT=0;if(A.flat)getUp(p);else p.low=false;d.left=d.t;A.gun=null;if(d.k==='run'){const S=A.slip,N=d.path.length;
   if(S.sway&&N>2)d.path=d.path.map((q,i)=>{if(!i||i===N-1)return q;const a=d.path[i-1],b=d.path[i+1],u=b[0]-a[0],v=b[1]-a[1],l=hyp(u,v)||1,k=Math.sin(i/N*Math.PI)*Math.sin(i/N*9+p.i)*S.sway;return[q[0]-v/l*k,q[1]+u/l*k]});
   A.path=wayAlong(p,d.path,d.n);d.near=d.far=wayLeft(p,A.path)||1;let most=d.far;const long=wayLeft(p,d.path);d.moves=slipped(p,d,(d.marks||[]).map(m=>({k:m.k,left:m.k==='slide'?0:most=leftAt(p,A.path,aheadOn(p,d.path,m.at*long),most)})))}
  else{const own=d.t!==STAND_FOR;A.path=null;if(p.todo.length<2){if(A.node)return on();if(!own)d.left=rnd(3,1.8)}else if(own)p.todo[1].first=d;if(own)d.left*=A.slip.odds?A.oops?A.slip.wait[0]:1:A.slip.wait[A.early?0:1]}}
 let s=d;
 // in at the first bunker they get to, and there they stay
 if(d.halt){const n=hideNear(p.side,p.x,p.y,14);p.todo=n&&!taken(p,n.b)?[{k:'run',path:[[n.x,n.y]],shots:[],n}]:[];A.node=null;if(!p.todo.length)rest(p);return null}
 if(d.stand>0){d.stand-=dt;return null}
 if(d.pop>0){if((d.pop-=dt)<=0||A.pin>.05&&Math.random()<A.dodge*.1){d.pop=0;c.prone=A.flat=true}return d.pop?A.gun=d.at:A.gun=null}
 if(d.k==='run'){if(!busyNow(p))endSafer(p,d,wayLeft(p,A.path));const L=A.path,busy=busyNow(p),[x,y]=[p.x,p.y],to=w=>hyp(w[0]-x,w[1]-y);
  // straight on to the next spot, in the same moment: a tick without a push is a tick of braking, and it took them off a sprint at every bend. Out of a dive they can be past one.
  // Someone crawling can't slide off a bunker like a runner, so a spot that's the way around one stays until the way on from it is clear, and if they're stopped anyway, they find a new way
  while(L.length&&(to(L[0])<(L.length>1?1.7:.7)||L.length>1&&d.went&&!L[0].must&&(x-L[0][0])*(L[1][0]-L[0][0])+(y-L[0][1])*(L[1][1]-L[0][1])>0||!p.prone&&passed(p,L))&&(L.length<2||!(d.went||p.prone)||to(L[0])<.4||clearTo(p,...L[1])))L.shift();
  if(d.went&&!busy&&L[0]&&A.stuck>.3&&!d.anew){d.anew=true;L.splice(0,1,...findPath(x,y,...L[0])||[L[0]])}else if(!A.stuck)d.anew=false;
 
  const left=wayLeft(p,L);if(left<d.near-.3||busy){d.near=left;A.stuck=0}else A.stuck+=dt; // no closer for a while: that's as far as they get
  const w=L[0];if(!busy&&(!w||A.stuck>1.2)){A.node=d.n;if(A.back){if(!w)p.burnt=0;A.back=false}const g=on();if(d.safer&&!p.todo.length&&hyp(p.x-d.safer.x,p.y-d.safer.y)<3){A.node=d.n;A.state='cover';A.in=true}if(d.slid&&A.state==='cover')A.hide=.05;return g}
  if(w){const g=steer(p,L),k=to(g)||1,v=L.length<2&&p.todo.length<2&&!p.prone?clamp(k/5,.16,1):1;c.mx=(g[0]-x)/k*v;c.my=(g[1]-y)/k*v;if(d.low&&!busy){p.low=true;p.auto=false}if(!busy)moves(p,c,d,left)}
  const f=1-left/d.far;s=d.shots.find(q=>f>=q.a&&f<=Math.max(q.b,q.a+.15))||d.first&&d.far-left<FIRST&&d.first;if(A.oops&&!A.back&&A.slip.gun==='down')s=null;if(p.slide>0||p.dive>0||p.prone&&s&&!sees(x,y,tallAt(p,MZ),...s.to,3.4))s=null}
 else if((d.left-=dt)<=0)return on();
 if(!s||p.hop<12){A.gun=null;return null}
 if(!A.gun||A.gun.s!==s||(A.gun.t-=dt)<=0)A.gun={...inFan(p,s),s};return A.gun}
/* From the box to anything past God on the snake side, they go behind God, never in front: "i always run behind the god bunker on the way to S1. I've NEVER mapped it in front" (Goldy, Jan 1, about
   Goldy's own runs). God is the back bunker on that side. A line that was drawn is still run as drawn. scripts/e2e/play/bot-levels.cjs */
function behindGod(p,n){const s=p.side,f=x=>s?150-x:x;if(f(p.x)>12||Math.abs(p.y-60)>14||n.y<90||f(n.x)>76)return null;
 const g=B.filter(b=>b.type!=='start'&&f(b.x)<21&&b.y>74&&b.y<86).sort((a,b)=>b.y-a.y)[0];if(!g)return null;const x=f(Math.min(...g.p.map(q=>f(q[0])))-2),a=[x,g.y-2],b=[x,g.y+2];if(f(x)<1.5||solid(...a,1)||solid(...b,1))return null;
 return[...findPath(p.x,p.y,...a),b,...findPath(...b,n.x,n.y)]}
const wayTo=(p,n)=>behindGod(p,n)||findPath(p.x,p.y,n.x,n.y);
/* Team plans (Goldy, Jan 1, 2027). Defensive: "wasting time by playing defensively and holding gaps", moving only "to a more advantageous position, not just simply to advance".
   Aggressive: "tries to score a point as fast as they can, while still valuing their body count. It only takes one player to win at the end". Each team is set to one, or to Auto:
   ahead holds, behind pushes, and tied they play as they always have. In Practice, any one player can have their own.
   Which spots to hold comes from holds.ts. What a spot can shoot is worked out once per layout, a little each tick. They go by the opps their team has seen or heard lately, never by where
   anyone really is. scripts/e2e/play/team-plans.cjs */
const WAY={steps:4,lately:12,hot:14,better:12,ask:[3.5,2.5],hold:[70,50],push:.45,range:50,quiet:.5,watch:.4,fresh:1.5,reach:38,near:28,run:.15};
let HS=[null,null],SET=new Map(),luck=0,LED=new Set(),shut=null,job=null,boxSide=0;
function noPlans(){HS=[null,null];SET=new Map();shut=job=null}
const goalOf=s=>cellAt(...boxAt(s,3)),entry=[17,12].map(x=>Array.from({length:HN/HW},(_,y)=>y*HW+x));
const wayFor=s=>{if(mode!=='match'||play||LANE)return null;const w=opt['way'+s];if(w!=='auto')return w;const d=opt.race?score[s]-score[1-s]:0;return d>0?'hold':d<0?'push':null};
// how long a team that's holding, or opps at their bunkers, wait for you to come, in seconds
const GIVEUP=150;
// somebody has to go in the end: with both teams holding, right when they all would, and otherwise after two and a half minutes
const waits=p=>p.ai.way==='hold'&&pointT<GIVEUP&&![0,1].every(s=>P.some(q=>q.ai&&q.side===s)&&P.every(q=>!q.ai||q.side!==s||q.ai.way==='hold'));
const walls=()=>shut||(shut=Uint8Array.from({length:HN},(_,c)=>{const[x,y]=middle(c);let n=0;for(const a of[-1.6,0,1.6])for(const b of[-1.6,0,1.6])n+=grid[cell(x+a,y+b)];return n>5?1:0}));
// the square someone is on, or the closest open one when a bunker fills most of it
const squareOf=(x,y)=>{const c=cellAt(x,y),w=walls();if(!w[c])return c;let best=c,m=1e9;for(const u of[-1,0,1])for(const v of[-1,0,1]){const k=cellAt(x+u*HC,y+v*HC),[a,b]=middle(k),d=hyp(a-x,b-y);if(!w[k]&&d<m){m=d;best=k}}return best};
// every spot on one half worth holding, what it can shoot, and how many bunkers can shoot it or the safest place next to it
function*lookOver(s){const L=[],[hx,hy]=boxAt(s),m=theirBox(s);for(const b of B){if(b.type==='start'||(s?b.x<72:b.x>78))continue;for(const e of[-1,1]){const c=coverPos(b,m,e);if(!c||L.some(q=>hyp(q.x-c.x,q.y-c.y)<3))continue;
  let risk=hitBy(s,c.x,c.y);yield;for(const[u,v]of[[-5,0],[5,0],[0,-5],[0,5]])if(!grid[cell(c.x+u,c.y+v)]&&clearWalk(c.x,c.y,c.x+u,c.y+v)){risk=Math.min(risk,1+hitBy(s,c.x+u,c.y+v));yield}
  const d=hyp(m.x-c.x,m.y-c.y),nx=-(m.y-c.y)/d,ny=(m.x-c.x)/d,G=[-2.5,0,2.5].map(k=>[c.x+nx*k,c.y+ny*k]).filter(q=>!solid(...q,.3,1)),see=new Float32Array(HN);
  for(let i=0;i<HN;i++){const[x,y]=middle(i),D=hyp(x-c.x,y-c.y);if(s?x<45:x>105)continue;if(D<4||G.some(q=>sees(q[0],q[1],4.8,x,y,3.6)))see[i]=shotAt(D);if(i%90===89)yield}
  // a long run off the box is a risk of its own
  L.push({...c,risk:risk+Math.max(0,hyp(c.x-hx,c.y-hy)-WAY.near)*WAY.run,sees:see})}}return L}
// your usual side of the field counts for more, when they've learned it
const yourWay=s=>s&&HAB?entry[s].concat(HAB.cross.filter(q=>q.s>.4).flatMap(q=>{const c=squareOf(q.x,q.y);return Array(Math.round(q.s*3)).fill(c)})):entry[s];
// a full Pro team never has three on a side, holding too. On your team, you're one of them, on the side your spot on the box faced when the point was set up. Switch after that, and it counts from the next point, so nobody has to move over in the countdown
const wideTeam=()=>opt.size>4&&DIVS[pointLv].far!=null,crowded=(s,b,L)=>wideTeam()&&thirdThere(b,L,homes[s]),yourSide=k=>k===pts?boxSide:Math.sign(opt[boxKey()]-2);
// the bunkers their teammates are at, or on the way to
const matesAt=p=>wideTeam()?mates(p).map(q=>{const A=q.ai,n=A&&(A.node||A.next||!A.stage&&(A.spot||A.open));return n?n.b:bunkerBy(q,3)}).filter(Boolean):[];
const planKey=(s,n,k)=>s+' '+n+' '+k+(wideTeam()?' s'+(s?'':yourSide(k)):''),holders=s=>opt.size-(s?0:1)||1;
const looked=function*(s){return HS[s]||(HS[s]=yield*lookOver(s))};
// a team holding this point first, then the rest, and the next point's while this one is played
function*planning(){for(;;){let did=false;for(const k of[pts,pts+1])for(const s of[0,1].sort((a,b)=>(wayFor(b)==='hold')-(wayFor(a)==='hold'))){const n=holders(s),K=planKey(s,n,k);if(SET.has(K))continue;const you=yourSide(k);SET.set(K,yield*setUp(yield*looked(s),n,k+1+luck,goalOf(s),walls(),yourWay(s),(q,L)=>{const o=L.map(q=>q.b);if(!s){const[x,y]=fit(4,60+30*you);o.push({x,y})}return crowded(s,q.b,o)}));did=true;if(k===pts)late0(s)}if(!did)yield}}
function prepare(){if(phase==='demo'||mode!=='match'&&!placed()||play&&!placed()||LANE||paused)return;if(mode==='match'&&!opt.race&&opt.way0==='auto'&&opt.way1==='auto')return;job||(job=planning());for(let i=phase==='live'?1:WAY.steps;i-->0;)job.next()}
// how far across the field each of them likes to play
const sideOf=A=>fit(0,STY[A.style].y)[1];
// hands this point's spots out, each to whoever plays closest to that side of the field
function handOut(s){const S=SET.get(planKey(s,holders(s),pts));if(!S)return false;const Q=P.filter(p=>p.side===s&&p.ai&&p.ai.way==='hold');for(const n of[...S].sort((a,b)=>Math.abs(b.y-60)-Math.abs(a.y-60))){if(!Q.length)break;Q.sort((a,b)=>Math.abs(sideOf(a.ai)-n.y)-Math.abs(sideOf(b.ai)-n.y));Q.shift().ai.spot=n}return true}
// the first time on a layout the spots are ready a moment after everyone's on the box
function late0(s){if(phase!=='look'&&phase!=='count'||wayFor(s)!=='hold'||!handOut(s))return;for(const p of P)if(p.side===s&&p.ai&&p.ai.spot&&!LED.has(p)&&p.ai.state!=='lane'){p.ai.stage=0;plan(p,null)}lineUp(s,LED)}
// the opps a team knows about: where each was last seen, heard, or called, lately
function knownTo(s){const L=[];for(const e of P){if(e.side===s||e.out)continue;let m=null;for(const q of P)if(q.side===s&&!q.out&&q.ai){const k=q.mem[e.i];if(k&&T-k.t<WAY.lately&&(!m||k.t>m.t))m=k}if(m)L.push(m)}return L}
function spotBy(s,x,y,far=9){let o=null,m=far;for(const q of HS[s]||[]){const d=hyp(q.x-x,q.y-y);if(d<m){m=d;o=q}}return o}
const spotGoing=q=>{const n=q.ai&&(q.ai.node||q.ai.next);return n?spotBy(q.side,n.x,n.y):spotBy(q.side,q.x,q.y)};
const inSight=(L,x,y)=>L.reduce((n,k)=>n+(sees(k.x,k.y,5.2,x,y,2.9)?1:0),0);
/* A better spot to hold, by what the team's spots are worth with this one in place of theirs, and with the opps they know about. Crossing open ground to get there counts against it. */
function better(p,all){const s=p.side,L=HS[s];if(!L)return null;const K=knownTo(s),M=mates(p).map(has),going=matesAt(p),base=mates(p).map(spotGoing).filter(Boolean),from=[...yourWay(s),...K.flatMap(k=>{const c=squareOf(k.x,k.y);return[c,c,c]})],here=spotBy(s,p.x,p.y),shot=new Float32Array(HN);
 const val=n=>{const H=n?[...base,n]:base;return worth(waysIn(goalOf(s),walls(),together(H,shot)),from,H)-(n?WAY.hot*inSight(K,n.x,n.y):0)};
 const open=n=>[.25,.5,.75].reduce((a,t)=>a+Math.min(2,inSight(K,p.x+(n.x-p.x)*t,p.y+(n.y-p.y)*t)),0)*4,far=n=>hyp(n.x-p.x,n.y-p.y);
 let best=null,bs=all?-1e9:val(here)+WAY.better;for(const n of L.filter(n=>n!==here&&far(n)>4&&far(n)<WAY.range+(all?40:0)&&!taken(p,n.b,M)&&!allBy(n).some(b=>taken(p,b,M))&&!crowded(s,n.b,going)).sort((a,b)=>far(a)-far(b)).slice(0,9)){const v=val(n)-far(n)*.25-open(n);if(v>bs){bs=v;best=n}}return best}
function holdPick(p){const A=p.ai,n=A.spot;if(n&&hyp(n.x-p.x,n.y-p.y)>4&&!taken(p,n.b)&&!allBy(n).some(b=>taken(p,b))&&inSight(knownTo(p.side),n.x,n.y)<2&&!crowded(p.side,n.b,matesAt(p)))return n;
 // lower levels don't always see the best one
 return A.spot=Math.random()<Math.max(.3,A.slip.home)?better(p,true):null}
// what the opps they know of can shoot, and the cheapest way to their buzzer
function wayOver(p){const o=1-p.side,K=knownTo(p.side),H=K.map(k=>spotBy(o,k.x,k.y,16)).filter(Boolean),next=new Int32Array(HN).fill(-1),shot=together(H),cost=waysIn(goalOf(o),walls(),shot,next);return{K,shot,cost,next,goal:goalOf(o)}}
const theirBox=s=>{const[x,y]=boxAt(1-s);return{x,y}};
/* Moving up: the bunker that gets them closest to the buzzer for the least open ground. */
function pushPick(p){const A=p.ai;if(!A.stage||!HS[1-p.side])return null;const{K,cost}=wayOver(p),s=p.side,m=A.mem||theirBox(s),M=mates(p).map(has),going=matesAt(p),now=cost[squareOf(p.x,p.y)];let best=null,bs=3;
 for(const b of B){if(b.type==='start'||A.node&&b===A.node.b||hyp(b.x-p.x,b.y-p.y)>WAY.range+b.r||(s?p.x-b.x:b.x-p.x)<-4||taken(p,b,M)||crowded(s,b,going))continue;for(const e of[-1,1]){const n=coverPos(b,m,e);if(!n||allBy(n).some(b=>taken(p,b,M)))continue;const d=hyp(n.x-p.x,n.y-p.y);if(d<4)continue;
  const gain=Math.min(WAY.reach,now-cost[squareOf(n.x,n.y)]);if(gain<4)continue;const v=gain-d*.15-Math.abs(n.y-sideOf(A))*.12-inSight(K,n.x,n.y)*12-[.35,.7].reduce((a,t)=>a+Math.min(2,inSight(K,p.x+(n.x-p.x)*t,p.y+(n.y-p.y)*t)),0)*4+rnd(7);if(v>bs){bs=v;best=n}}}return best}
/* The buzzer: one of them goes as soon as the way is open enough, by what the team knows. Nobody throws themselves at it, and with time running out, or more players left than the other team, they chance more. */
function forBuzzer(p){const A=p.ai;if(mode!=='match'||play||!HS[1-p.side]||mates(p).some(q=>q.ai&&q.ai.box&&q.ai.state==='move'))return false;const W=wayOver(p),c=squareOf(p.x,p.y);if(W.cost[c]>1e8)return false;const L=wayFrom(c,W.goal,W.next),left=alive(1-p.side),open=L.reduce((n,i)=>n+W.shot[i]*HC,0),far=L.length*HC,lost=left-W.K.length;
 const risk=1-Math.exp(-open*.018)+lost*.14*Math.min(1.5,far/60),chance=.34+.08*(alive(p.side)-left)+(opt.race&&!extra&&clock<60&&score[p.side]<score[1-p.side]?.35:0)+late()*.5;if(far>130||risk>chance)return false;
 const way=[];let a=[p.x,p.y];for(let i=0;i<L.length;i+=3){const q=middle(L[i]);if(hyp(q[0]-a[0],q[1]-a[1])<6)continue;const w=findPath(...a,...q);if(!w)break;way.push(...w);a=q}const end=findPath(...a,...boxAt(1-p.side,1.5));if(!end)return false;
 if(cover(p,90)&&!p.side)call(p,'Going for the buzzer!');A.box=true;A.rush=[];A.node=A.slide=A.at=null;A.in=false;A.path=[...way,...end];A.state='move';A.stateT=0;A.hide=0;return true}
// where the other team has to cross, that they can shoot from here
function gapsHere(p){const s=p.side,h=spotBy(s,p.x,p.y);if(!h)return[];const next=new Int32Array(HN).fill(-1),team=[p,...mates(p)].map(spotGoing).filter(Boolean),cost=waysIn(goalOf(s),walls(),together(team),next),L=[];
 for(const[a,b]of[[1,8],[8,16],[16,23]]){let c=-1;for(let y=a;y<b;y++){const i=entry[s][y];if(cost[i]<1e8&&(c<0||cost[i]<cost[c]))c=i}if(c>=0)for(const i of wayFrom(c,goalOf(s),next))if(h.sees[i]>.3){const[x,y]=middle(i);if(hyp(x-p.x,y-p.y)>12)L.push({x,y})}}return L}
/* The first run of each point (opening.ts): who goes to which bunker. In the order they're on the box, so nobody crosses a teammate. Breakouts and lines that were drawn come first, and a team that's holding goes to its own spots. With fewer than five, or on a level with no `far`, everyone picks their own. */
function setOpening(s,led){const far=DIVS[pointLv].far,T=P.filter(p=>p.side===s),Q=T.filter(p=>p.ai&&!p.ai.passive).sort((a,b)=>STY[a.ai.style].y-STY[b.ai.style].y);if(far==null||T.length<5||!Q.length||T.some(p=>led.has(p)||p.ai&&p.ai.way==='hold'))return;
 const L=B.filter(b=>b.type!=='start'&&b.type!=='snake').map(b=>({x:upField(s,b.x),y:across(b.y),b})),home=L.find(o=>o.b===homes[s]),you=T.find(p=>!p.ai),k=you?1-Math.sign(you.spot-2):null,split=splitOf(k,Math.random);
 if(home)opening(L,home,split,far,Math.random).sort((a,b)=>a.at.y-b.at.y).forEach((o,i)=>Q[i]&&(Q[i].ai.open={b:o.at.b,out:o.out}))}
// after 75 seconds with no paint left, they can't shoot anyone out: on every plan, they leave their bunker and run for the buzzer, so a point where everyone ran dry still ends
const ranDry=p=>late()>0&&p.hop<=0&&p.pods<=0&&!p.m.inf;
const openRun=p=>{const o=!p.ai.stage&&p.ai.open;return o&&!taken(p,o.b)?behind(p,o.b,o.b.x,o.b.y+(Math.random()<.5?3:-3)):null};
function plan(p,e){const A=p.ai,adv=(alive(p.side)+1)/(alive(1-p.side)+1);
 let rushy=e&&A.mem&&A.stage>0&&e.rl>.5&&hyp(A.mem.x-p.x,A.mem.y-p.y)<55&&Math.random()<A.nerve*.5||(A.stage>3&&Math.random()<.22*A.nerve*adv)||Math.random()<late()*.6;
 const dry=ranDry(p);if(waits(p))rushy=false;if(dry)rushy=true;const m=rushy&&A.mem&&!dry&&{x:A.mem.x+rnd(-4,4),y:A.mem.y+(p.y>A.mem.y?4:-4)},at=m?[bunkerBy(A.mem,3),bunkerBy(m,3)].filter(Boolean):[];if(at.some(b=>taken(p,b)))rushy=false;
 if(rushy&&(dry||!A.mem&&late())){A.rush=[];A.path=findPath(p.x,p.y,...boxAt(1-p.side,1.5));A.node=null}else if(m&&rushy){A.rush=at;A.path=findPath(p.x,p.y,m.x,m.y);A.node=null}else{A.rush=null;const n=A.next;A.next=null;p.todo=[];const own=A.node;A.node=n||A.way==='hold'&&holdPick(p)||taughtRun(p)||A.way==='push'&&pushPick(p)||openRun(p)||pick(p);
  // no bunker left on the whole field: they stay at their own, and without one they run up the field instead of standing around
  if(!A.node&&!A.passive){if(own&&hyp(p.x-own.x,p.y-own.y)<8&&!taken(p,own.b))A.node=own;else A.rush=[]}
  A.path=A.node?wayTo(p,A.node):A.rush?findPath(p.x,p.y,...boxAt(1-p.side,1.5)):null}
 A.box=false;A.gaps=A.fill=null;A.slide=A.at=null;A.in=false;roll(A);A.state=A.path?'move':'cover';A.stateT=0;A.stage++;A.end=A.node&&A.path&&wayLeft(p,A.path)>20?endOf(p,A.node):null;if(A.node)homeOf(p);A.hold=rnd(opt.size>1?26:14,opt.size>1?10:5)*(teamPlay(A)?A.team:1)/A.nerve/adv/(1+late());if(waits(p))A.hold=rnd(...WAY.hold);else if(A.way==='push')A.hold*=WAY.push;A.hide=rnd(.3,.9);A.peek=0;backRun(p)}
/* The break: one or two on each team (half of them on Pro) stop after a step or two, pick a gap the other team has to run through, and fill it with paint. */
function gaps(s){const L=[];for(const k of['snake','dorito','back','center']){const S=STY[k],x1=s?S.d0:150-S.d0;for(let t=.3;t<.85;t+=.14){const x=(s?4:146)+(x1-(s?4:146))*t,y=60+(S.y-60)*t,[X,Y]=fit(x,y);if(Math.abs(y-60)>6&&!solid(X,Y,3.4))L.push({x:X,y:Y,w:rnd()+Math.abs(y-60)*.012})}}if(s&&HAB)for(const q of HAB.open.slice(0,6))L.push({x:q.x,y:q.y,w:rnd()+q.s*1.2});return L}
// one on one on a 1v1 layout, the boxes are in the open and 77 ft apart, so nobody stands at theirs to shoot: they run
const noLanes=()=>SCALE<1&&!big();
function laneFor(p,step=0){if(noLanes())return null;const s=p.side,sx=boxAt(s,6)[0]+(s?-1:1)*rnd(3),sy=p.y+step+rnd(-2.5,2.5),L=gaps(s).filter(l=>sees(sx,sy,4.9,l.x,l.y,3.4));
 if(!L.length)return null;L.sort((a,b)=>b.w-a.w);return{sx,sy,x:L[0].x,y:L[0].y,z:3.4,t:p.ai.press?rnd(...PRESS.laneT):rnd(1.7,3.1)}}
/* Whoever runs to a back bunker off the break shoots on the way, at a gap the other team has to run through (Goldy, Dec 29: "players going to god/dallas/alpha/home off the break should be shooting while going to those bunkers").
   Shot twice on the way in a match, they sprint and dive in instead, until they make it once (burnt). */
const BURNT=2,RUNAIM=1.6; // RUNAIM: how much looser a lane gets when they run, next to standing still
function backRun(p){const A=p.ai,n=A.node,s=p.side;A.gun=null;A.back=A.stage===1&&!A.passive&&!!A.path&&!!n&&Math.abs(p.x-boxAt(s)[0])<12&&backOf(s,n.b);if(!A.back||p.burnt>=BURNT)return;
 // how much of the run a gap can be seen from
 const shown=l=>[.2,.5,.8].filter(k=>sees(p.x+(n.x-p.x)*k,p.y+(n.y-p.y)*k,4.9,l.x,l.y,3.4)).length,best=L=>L.filter(l=>l.n>0).sort((a,b)=>b.w-a.w)[0];
 const l=best(gaps(s).map(l=>{const n=shown(l);return{...l,n,w:l.w+n*.4}}));
 // home is only a couple of steps away, and the way to some others shows no gap: they fill one from the box first, a step or two to the side if home is in the way, and then tuck in
 if(l&&hyp(n.x-p.x,n.y-p.y)>10)A.gun={x:l.x,y:l.y,z:3.4,t:0,clear:false};else if(!A.led){const e=Math.random()<.5?1:-1;let q=null;for(const k of[0,4,-4,7,-7])if(q=laneFor(p,k*e))break;if(q){A.led=true;A.next=n;A.node=A.path=null;A.back=false;A.lane={...q,t:rnd(1.9,1.1)};A.state='lane';A.stage=0}}}
// a clear way to dive straight at a spot
function clearTo(p,x,y){const d=hyp(x-p.x,y-p.y);for(let t=.5;t<d-.5;t+=.5){const X=p.x+(x-p.x)*t/d,Y=p.y+(y-p.y)*t/d;if(B.some(b=>hyp(X-b.x,Y-b.y)<b.r+RAD&&(pip(b.p,X,Y)||near(b.p,X,Y)[0]<RAD)))return false}return true}
const stays=p=>p.ai.open?p.ai.open.b===homes[p.side]?2:0:p.ai.style==='back'||p.ai.style==='center'?1:0;
function setLanes(led){for(const s of[0,1]){if(P.some(p=>p.side===s&&led.has(p)))continue;const q=P.filter(p=>p.side===s&&p.ai&&!p.ai.passive&&!(p.burnt>=BURNT)&&!(p.ai.open&&p.ai.open.out)).sort((a,b)=>rnd(2)+stays(b)-stays(a)-1),n=opt.size>1&&q.length&&q[0].ai.press?Math.max(1,Math.round(opt.size*(small()?PRESS.lanes3:PRESS.lanes)-.5+Math.random())):opt.size>1||brk?1+(Math.random()<.5):Math.random()<(q.length&&q[0].ai.press?PRESS.lane1:.3)?1:0;for(const p of q.slice(0,n)){const d=choose(linesHere(p,'shoot'),.34),l=laneFor(p);if(d&&l){const g=inFan(p,d);l.x=g.x;l.y=g.y}if(l&&!q.some(o=>o.ai.lane&&hyp(o.ai.lane.x-l.x,o.ai.lane.y-l.y)<14)){p.ai.lane=l;p.ai.state='lane';p.ai.stage=0;p.ai.stateT=0}}}}
/* Opps learn how you play (habits.ts; Goldy, Jan 1, 2027): in a match they've watched your last points on this layout, like a team that scouted you. Run down the snake side over and over,
   and more and more of them fill it with paint off the break. They look at your usual bunkers and the side you lean out of them, and use setups you've beaten less. It's all from your habits, never from where
   you are now, and nobody's aim gets better. On from D3 up, and off for Rookie and Rec, until it's switched at that level. Forget starts them over. SHARP is how well each level picks it up.
   skip: how often they don't play you that way, so it isn't a sure thing. gap: feet between two of their lanes, if there's another place on your way. hold: seconds someone with a drawn part
   shoots before they run it. scripts/e2e/play/habits.cjs */
const LEARN={from:2,sharp:[.6,.65,.8,.9,1],skip:.15,gap:9,hold:[2.6,1.6],look:.5};let HAB=null,eye=null;
const learnsAt=i=>opt.learn[i]??i>=LEARN.from,learning=()=>mode==='match'&&!play&&!LANE&&learnsAt(pointLv);
// where your usual run is open to them: between two bunkers, most of it can't be shot from their box at all. The ones you use the most, and the widest, come first
function openings(h){const[x,mid]=boxAt(1,7.5);if(h)h.open=h.cross.map(q=>{let n=0;if(!solid(q.x,q.y,3.4))for(let y=mid-12;y<=mid+12;y+=1.5)if(sees(x,y,4.9,q.x,q.y,3.4))n++;return{...q,n,v:q.s*(.5+n/17)}}).filter(q=>q.n).sort((a,b)=>b.v-a.v);return h}
// the first of these places they can shoot from the box, from a step or two to the side if need be, and never on top of a teammate who's doing the same
function hotLane(p,L,on=[]){for(const l of L)for(let j=0;j<15;j++){const sx=boxAt(1,6)[0]-rnd(3),sy=p.y+(j%2?1:-1)*((j+1)>>1)*1.5;if(!on.some(o=>hyp(o.sx-sx,o.sy-sy)<3)&&sees(sx,sy,4.9,l.x,l.y,3.4))return{sx,sy,x:l.x,y:l.y,z:3.4,t:p.ai.press?rnd(...PRESS.laneT):rnd(1.7,3.1),hot:true}}return null}
const usualGaps=()=>{const top=Math.max(...HAB.open.map(q=>q.s));return HAB.open.filter(q=>q.s>top*.7)};
function watchRun(led){if(!HAB||!HAB.guns||noLanes()||Math.random()<LEARN.skip)return;const near=usualGaps(),n=Math.min(HAB.guns,Math.ceil(opt.size*.6)),on=[];
 const Q=P.filter(p=>p.side&&p.ai&&!p.ai.passive&&!(p.burnt>=BURNT)&&(led.has(p)?p.ai.state==='lesson'&&p.todo.length:true)).map(p=>({p,r:rnd()+(p.ai.state==='lane'?0:led.has(p)?2:1)})).sort((a,b)=>a.r-b.r);
 for(const{p}of Q){if(on.length>=n)break;const A=p.ai,far=q=>on.some(o=>hyp(o.x-q.x,o.y-q.y)<LEARN.gap)?1:0,l=hotLane(p,near.map(q=>({q,r:far(q)*2+rnd(.5)-q.v})).sort((a,b)=>a.r-b.r).map(o=>o.q),on);if(!l)continue;on.push(l);
  A.lane=l;A.state='lane';A.stateT=0;if(led.has(p))l.t=rnd(...LEARN.hold);else{A.led=true;A.stage=0;A.node=A.path=A.next=A.gun=null;A.back=false}}}
// once everyone has their spot on the box, whoever watches your run finds room there
function makeRoom(){const on=[],hot=P.filter(p=>p.side&&p.ai&&p.ai.lane&&p.ai.lane.hot);for(const p of hot){const l=p.ai.lane,n=hotLane(p,[l,...usualGaps()],on);p.ai.lane=n?{...n,t:l.t}:sees(l.sx,l.sy,4.9,l.x,l.y,3.4)?l:laneFor(p)||l;on.push(p.ai.lane)}}
// a setup you keep beating comes up less, but never goes away
const stillGood=L=>{if(!HAB)return L;const K=L.filter(l=>Math.random()<1+1.1*Math.min(0,HAB.plan(l.id)));return K.length?K:L};
// how much they like a first bunker, from how it went, and any bunker that has a shot at one of yours
function likes(n,first){let v=first?HAB.first(n.x,n.y)*14:0;for(const q of HAB.spots.slice(0,2))if(q.s>.3&&[-2.2,2.2].some(k=>sees(n.x,n.y+k,4.9,q.x-3,q.y,4)||sees(n.x,n.y+k,4.9,q.x+3,q.y,4)))v+=q.s*8;return v}
// your usual places, for someone with nobody in sight: the edge of your bunker on the side you lean out, or where you run later on
function usual(){const L=[];for(const q of HAB.spots)if(q.s>.3){const b=B.find(b=>hyp(b.x-q.x,b.y-q.y)<1.5);if(b){const e=q.lean>.2?1:q.lean<-.2?-1:Math.random()<.5?1:-1;L.push({x:b.x,y:b.y+e*(b.r+.8),s:q.s})}}for(const q of HAB.later)if(q.s>.3)L.push(q);return L}
const learnt=(dt,p=P[0])=>{if(!eye||p.ai||p.out)return;const b=bunkerBy(p);eye.see(dt,p.x,p.y,b&&b.type!=='start'?b:null,p.low||hyp(p.vx,p.vy)<4,p.ly)};
/* The safer spot by a bunker: within HOME.far feet of where they shoot from, the place to crouch that the fewest bunkers on the other half can hit. They hide there, and come back out to shoot
   (Goldy, per AC, on the snake player who got behind the mini wall: "so they're protected from more shooters", "then they can move toward the middle of the field to shoot and stuff").
   Where a run was drawn, they finish it there, and the drawn end stays where they come out to shoot from: endSafer(). With a slide or a shot drawn at the end, they go all the way to the end first.
   Finding one takes too long for one picture, so it's worked out a little each tick while they're still on their way, and kept for as long as the layout is up. */
const HOME={far:8,less:2,each:2};let homeAt=new Map(),homeQ=[],hitAt=[],guns=[];
// every place on the other half someone could shoot from: each side of each bunker, as they stand there, and leaned out either way
function gunsOf(s){const L=[];B.forEach((b,i)=>{if(b.type==='start'||(s?b.x>75:b.x<75))return;const[mx,my]=boxAt(s),m={x:mx,y:my};for(const e of[-1,1]){const c=coverPos(b,m,e);if(!c)continue;const d=hyp(m.x-c.x,m.y-c.y),nx=-(m.y-c.y)/d,ny=(m.x-c.x)/d;for(const l of[-2.5,0,2.5])if(!l||!solid(c.x+nx*l,c.y+ny*l,.3,1))L.push([i,c.x+nx*l,c.y+ny*l])}});return L}
function hitBy(s,x,y){const G=guns[s]||(guns[s]=gunsOf(s));let n=0,was=-1;for(const[i,a,b]of G){if(i===was)continue;const D=hyp(a-x,b-y)||1,u=-(b-y)/D*.7,v=(a-x)/D*.7;if([1.2,3.2].some(z=>sees(a,b,4.8,x+u,y+v,z)||sees(a,b,4.8,x-u,y-v,z))){n++;was=i}}return n}
function homeFor(s,n){const k=s+':'+cell(n.x,n.y),h=homeAt.get(k);if(h===undefined){homeAt.set(k,null);
  const C=[],cx=n.x/GS|0,cy=n.y/GS|0,R=Math.ceil(HOME.far/GS);for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){const x=(cx+i+.5)*GS,y=(cy+j+.5)*GS;if(x>2&&x<148&&y>2&&y<118&&hyp(x-n.x,y-n.y)<=HOME.far&&!grid[cell(x,y)]&&B.some(b=>b.type!=='start'&&hyp(b.x-x,b.y-y)<b.r+4&&near(b.p,x,y)[0]<3))C.push([x,y])}
  homeQ.push({k,s,n:{x:n.x,y:n.y},C,L:[],was:null})}return h||null}
function findHomes(){let left=HOME.each;while(left-->0&&homeQ.length){const q=homeQ[0],{s,n}=q;if(q.was==null){q.was=hitBy(s,n.x,n.y);continue}
  const c=q.C.pop();if(c){const k=s*GW*GH+cell(...c),h=hitAt[k]??(hitAt[k]=hitBy(s,...c));if(h<=q.was-HOME.less)q.L.push([h+hyp(c[0]-n.x,c[1]-n.y)*.1-.25*(Math.abs(c[1]-60)-Math.abs(n.y-60)),...c,h]);continue}
  homeQ.shift();q.L.sort((a,b)=>a[0]-b[0]);const g=q.L.slice(0,4).find(([,x,y])=>wayLeft(n,findPath(n.x,n.y,x,y))<HOME.far*1.5);homeAt.set(q.k,g?{x:g[1],y:g[2],hit:g[3],was:q.was}:null)}}
// right behind the middle of it, where nothing sticks out either side
function middleOf(s,b){const d=s?1:-1;for(let k=b.r+2.5;k>0;k-=.15){const x=b.x+d*k,y=b.y;if(near(b.p,x,y)[0]<1.2||pip(b.p,x,y))return x>2&&x<148&&reach[freeCell(cell(x,y))]&&!B.some(q=>q!==b&&hyp(x-q.x,y-q.y)<q.r+1.1&&near(q.p,x,y)[0]<1.02)?{x,y}:null}return null}
// this player's, if they go for one from here, and no teammate is at that bunker. On the first run of a full team, everyone tucks in first, right behind the middle if there's nothing safer
function homeOf(p,n=p.ai.node){const A=p.ai,o=A.open;if(!n||A.post&&A.way!=='post'||A.passive||alive(0)+alive(1)<3)return null;if(A.homey!==n.b){A.homey=n.b;A.safe=Math.random()<A.slip.home}
 const h=o&&o.b===n.b&&A.stage===1&&pointT<7?homeFor(p.side,n)||('in'in o?o.in:o.in=middleOf(p.side,n.b)):A.safe?homeFor(p.side,n):null;return h&&!allBy(h).some(b=>b!==n.b&&taken(p,b))?h:null}
// there, or back out again, unless it's a long way around: then they stay, or think again
const walkTo=(p,n)=>{const w=findPath(p.x,p.y,n.x,n.y);if(wayLeft(p,w)>HOME.far*2)return false;p.ai.slide=w;p.ai.walkT=0;return true};
const INSIDE=.35; // how often they go back in after a look with no paint coming. With paint coming, they always do, and with few players left, only then
// Bumping up in pairs: somebody keeps the other team's heads down while one goes
function cover(p,far=70){let m=null,bd=far;for(const q of P)if(q!==p&&q.side===p.side&&q.ai&&!q.out&&q.ai.state==='cover'&&!q.ai.passive&&q.ai.mem&&q.rl<=0&&!(q.ai.sup>0)){const d=hyp(q.x-p.x,q.y-p.y);if(d<bd){bd=d;m=q}}if(m){m.ai.sup=rnd(1.8,2.8);m.ai.hide=0;m.ai.peek=m.ai.sup}return m}
// What they know once they've seen you: where your head was, where you stood, how you were moving, and your bunker
const spotOf=e=>({x:px(e),y:py(e),t:T,fx:e.x,fy:e.y,vx:e.vx,vy:e.vy,b:bunkerBy(e,3)});
/* They call it out to their team. It takes a moment to get there, it's only roughly the spot, and it's never said if the caller is hit first.
   They call again every time you move to a new spot, and every few seconds while they still see you. */
function tell(p,e){const A=p.ai,c=p.told&&p.told[e.i];if(c&&(T-c.t<A.tell||T-c.t<3&&hyp(e.x-c.x,e.y-c.y)<6))return;(p.told||(p.told=[]))[e.i]={t:T,x:e.x,y:e.y};
 const dx=gauss()*A.rough*.6,dy=gauss()*A.rough*.6,m=spotOf(e);calling.push({p,e,at:T+A.tell,m:{...m,x:m.x+dx,y:m.y+dy,fx:m.fx+dx,fy:m.fy+dy}})}
// whoever saw you more recently than the call keeps what they saw
function hearCalls(){for(let i=calling.length-1;i>=0;i--){const{p,e,at,m}=calling[i];if(at>T)continue;calling.splice(i,1);if(p.out||e.out)continue;for(const q of mates(p))if(q.ai&&!q.eyes[e.i]&&!(q.mem[e.i]&&q.mem[e.i].t>=m.t))q.mem[e.i]={...m}}}
// You ran out of sight: the closest place to hide ahead of the way you were going when they last saw you. That's all they go by, so it can be wrong
function ranTo(p,m){const v=hyp(m.vx,m.vy);if(v<3)return null;let best=null,bd=32;for(const b of B){if(b.type==='start')continue;const dx=b.x-m.fx,dy=b.y-m.fy,d=hyp(dx,dy);if(d>bd+b.r||d>3&&(dx*m.vx+dy*m.vy)/d/v<.6)continue;for(const s of[-1,1]){const c=coverPos(b,p,s);if(!c)continue;const k=hyp(c.x-m.fx,c.y-m.fy);if(k<bd&&!sees(px(p),py(p),tallAt(p,EYE),c.x,c.y,1.5)){bd=k;best=c}}}return best&&{x:best.x,y:best.y,fx:best.x,fy:best.y,vx:0,vy:0,b:best.b,t:m.t}}
/* Keeping you in: they put paint past both edges of the bunker you're behind, and over it when it's low, mostly on the side you last came
   out of. They go by the bunker, and where they last saw you at it, never by where you are now. */
function around(p,A,dt){const m=A.mem,b=m.b;if(!b||b.type==='start')return m;const d=hyp(m.fx-p.x,m.fy-p.y)||1,ux=(m.fx-p.x)/d,uy=(m.fy-p.y)/d,at=(x,y)=>(y-p.y)*ux-(x-p.x)*uy;
 let lo=0,hi=0;for(const q of b.p){const l=at(q[0],q[1]);lo=Math.min(lo,l);hi=Math.max(hi,l)}
 if((A.arT=(A.arT||0)-dt)<=0){const s=at(m.x,m.y)>=0?1:-1,k=Math.random();A.arT=rnd(1.1,.5);A.ar=k<.55?s:k<.85?-s:0;const q=HAB&&p.side&&A.foc===P[0]&&HAB.spots.find(q=>hyp(q.x-b.x,q.y-b.y)<1.5);if(q&&A.ar&&Math.random()<q.s*Math.abs(q.lean))A.ar=Math.sign(at(m.fx,m.fy+q.lean))||A.ar}
 // a long bunker, like the snake, has no edge near you, and a tall one has no top you can use
 let s=A.ar,l=s>0?hi+.8:lo-.8;if(s&&Math.abs(l)>4.5||!s&&b.h>5.7){s=b.h>5.7?s||1:0;l=s>0?Math.min(4.5,hi+.8):Math.max(-4.5,lo-.8)}
 return s?{x:m.fx-uy*l,y:m.fy+ux*l,z:b.h<4?2.6:3.4}:{x:m.fx,y:m.fy,z:b.h+.5}}
/* A player told to hold a bunker (Practice) gunfights from where you put them. They snap out, lean, tuck back in, look around, and
   turn on you when you get close, but they never go more than a few feet from their spot. */
const POST=4;
// Off the break, someone standing and filling a lane swings onto a runner they've seen near it, once they've had a moment to react.
// A lane drawn in a breakout is for whoever runs through it, so they only swing a little
const LANEARC=22*DEG,DRAWNARC=8*DEG;
function swing(p,l,dt,arc=LANEARC){const A=p.ai,at=Math.atan2(l.y-p.y,l.x-p.x),off=q=>Math.abs(adiff(Math.atan2(q.y-p.y,q.x-p.x),at)),rank=q=>off(q)+(A.press&&A.state==='lane'&&mates(p).some(m=>m.ai&&m.ai.state==='lane'&&m.ai.saw===q)?PRESS.spread:0)-(A.press&&A.state==='lane'&&q===A.saw?.1:0),r=foes(p).filter(q=>p.eyes[q.i]&&breaking(q)&&off(q)<arc).sort((a,b)=>rank(a)-rank(b))[0]||null;
 A.sawT=r&&r===A.saw?A.sawT+dt:0;A.saw=r;return A.sawT>A.react*.5?r:null}
// somewhere worth shooting with nobody in sight: the last place they knew of, a gap the other team runs through, or the edge of a bunker on the other half. Only what they can get paint to, never where anyone really is
function fill(p,A){if(A.way==='hold'&&A.state==='cover'){const L=A.gaps||(A.gaps=gapsHere(p));if(L.length){let q=L[Math.random()*L.length|0];if(A.mem)for(let i=0;i<2;i++){const r=L[Math.random()*L.length|0];if(hyp(r.x-A.mem.x,r.y-A.mem.y)<hyp(q.x-A.mem.x,q.y-A.mem.y))q=r}return{x:q.x,y:q.y,z:3.4,t:rnd(1.4,1.2),quiet:Math.random()<WAY.quiet}}}
 const m=A.mem,s=p.side,L=gaps(s);for(const b of B)if(b.type!=='start'&&(s?b.x<70:b.x>80))for(const k of[-1,1])L.push({x:b.x,y:b.y+k*(b.r+.8)});
 const clear=q=>{const d=hyp(q.x-p.x,q.y-p.y)||1,nx=-(q.y-p.y)/d*3,ny=(q.x-p.x)/d*3;return d>20&&[-1,1].some(k=>sees(p.x+nx*k,p.y+ny*k,4.9,q.x,q.y,3.4))};
 if(m&&Math.random()<.4&&clear(m))return{x:m.x,y:m.y,z:3.4,t:rnd(1.4,1.2)};
 if(s&&HAB&&!P[0].out){const U=usual(),q=U[Math.random()*U.length|0];if(q&&Math.random()<q.s*LEARN.look&&clear(q))return{x:q.x,y:q.y,z:3.4,t:rnd(1.4,1.2)}}
 for(let i=0;i<8&&L.length;i++){const q=L[Math.random()*L.length|0];if(clear(q))return{x:q.x,y:q.y,z:3.4,t:rnd(1.4,1.2)}}return null}
// tucked in, the better ones turn to check a side for a moment, so getting around them takes some timing
function glance(A,dt){if((A.lookT=(A.lookT??1)-dt)<=0){const on=!A.turn&&Math.random()<A.look;A.turn=on?(Math.random()<.5?-1:1)*rnd(1.3,.8):0;A.lookT=on?rnd(.6,.35):rnd(2,.8)}return A.turn||0}
function think(p,dt){const A=p.ai,c={mx:0,my:0,aim:null,fire:false,dive:false,reload:false,duck:true};if(p.out)return c;
 if(phase==='live'&&pointT<A.late&&Math.abs(fromBox(p.side,p.x)-4)<3.5)return c; // slow off the buzzer
 let e=focus(p);const tm=p.mem,see=!!e&&!!p.eyes[e.i];if(see){A.saw1=T;p.seenT+=dt;if(p.seenT>A.react*.6){tm[e.i]=spotOf(e);tell(p,e)}}else p.seenT=Math.max(0,p.seenT-dt*4);
 const one=alive(0)+alive(1)<3;
 for(const q of P)if(q.side!==p.side&&!q.out&&!p.eyes[q.i]&&T-q.lastFire<.1&&Math.random()<.2){const m=tm[q.i];if((A.fight||one)&&m&&hyp(m.x-q.x,m.y-q.y)<5)m.t=T;else tm[q.i]={x:q.x+gauss()*4,y:q.y+gauss()*4,t:T}} // a pro who hears you still there keeps the gun on your edge
 A.mem=e?tm[e.i]||A.mem:null;
 A.stateT=(A.stateT||0)+dt;
 // D: a duel, and they know where you are. Once they can see the place you stood, and you aren't there, they go by the bunker you were running for, or forget
 if(one&&A.mem&&A.mem.fx!=null&&!see&&T-A.mem.t>.5&&(tk+p.i)%15===0&&sees(px(p),py(p),tallAt(p,EYE),A.mem.fx,A.mem.fy,1.5))A.mem=tm[e.i]=ranTo(p,A.mem);
 const D=A.on1=one&&!A.passive&&!!A.mem&&T-A.mem.t<60&&(A.state==='cover'||A.state==='move')&&(p.m.inf||p.pods>0);
 // incoming paint close by. In a gunfight, only a ball that would just about hit moves them. Once they're down to a pod, they pick their shots to save paint, and with none left they lean out to look, and shoot only at someone they can see
 const F=!!A.fight&&A.state==='cover'&&!!A.mem&&T-A.mem.t<(one?60:A.press?PRESS.keep:7)&&(p.m.inf||p.pods>0),rich=p.m.inf||p.pods>1,last=!!A.fight&&!p.m.inf&&p.pods<1,team=teamPlay(A),near=F?1.5:1.9;let danger=false;for(const b of balls)if(b.s!==p.side&&!b.b){const dx=px(p)-b.x,dy=py(p)-b.y,v=hyp(b.vx,b.vy),al=(dx*b.vx+dy*b.vy)/v;if(al>0&&al<34&&Math.abs(dx*b.vy-dy*b.vx)/v<near){danger=true;break}}
 A.pin=clamp(A.pin+(danger?dt*5:-dt*.8),0,1.6);A.sup-=dt;let target=null;
 // Hold bunker, for opps in a match (Goldy, Jan 2: "make sure that the opponent plan also does include the hold bunker option"): once they're at the bunker they ran to, they stay, for two and a half minutes, as a defensive team does (Goldy, Jan 2), or until they're out of paint late in a point. Otherwise a point never ended if you stood still out of sight. Two at one bunker: one of them still moves on first
 if(A.state==='cover'&&ranDry(p)&&!A.passive){A.post=null;A.state='think';p.todo=[]}
 if(A.way==='post'&&A.post&&pointT>=GIVEUP){A.post=null;A.hold=rnd(8)}
 if(A.way==='post'&&!A.post&&pointT<GIVEUP&&A.state==='cover'&&A.node&&!(p.todo&&p.todo.length)&&hyp(A.node.x-p.x,A.node.y-p.y)<HOME.far+1&&!mates(p).some(q=>q.ai&&(q.ai.post||q.i<p.i)&&q.ai.state==='cover'&&q.ai.node&&q.ai.node.b===A.node.b))A.post={x:A.node.x,y:A.node.y,a:p.side?Math.PI:0};
 const H=A.post;if(H){A.hold=99;if(A.state!=='cover'){A.state='cover';A.path=null}}
 if(A.state==='script'){target=script(p,c,dt);if(target&&target.live)e=target.e;if(target)A.lane=target;else if(A.lane)A.lane=null}
 if(A.state==='cover'&&p.todo&&p.todo.length){A.hold=9;if(canGo(p))A.state='lesson'}
 if(A.state==='lesson'){target=follow(p,dt,c);const r=target&&!A.path&&swing(p,target,dt,DRAWNARC);if(r){e=r;target={x:px(r),y:py(r),live:true}}}
 if(A.flat&&A.state!=='lesson')getUp(p);
 if(A.state==='lane'){const l=A.lane,dx=l.sx-p.x,dy=l.sy-p.y,d=hyp(dx,dy);if(d>1){c.mx=dx/d*.6;c.my=dy/d*.6}target=l;const r=swing(p,l,dt,A.press?PRESS.arc:LANEARC);if(r){e=r;target={x:px(r),y:py(r),live:true}}if(A.stateT>l.t+(target.live?1.5:0)||p.hop<12){A.lane=null;target=null;/* then the part that was drawn for them */if(l.hot&&p.todo&&p.todo.length){A.state='lesson';A.stateT=0}else{A.state='think';A.stage=0}}}
 if(A.state==='think'&&planT!==tk){planT=tk;plan(p,e)}
 if(A.state==='move'){while(passed(p,A.path))A.path.shift();
  // the safer spot is known by now: straight there, if there's still some way to go
  if(!A.in&&!A.back&&!A.rush&&A.path.length&&wayLeft(p,A.path)>20){const h=homeOf(p);if(h&&clearTo({x:A.node.x,y:A.node.y},h.x,h.y)){const L=A.path.slice(0,-1);A.in=true;A.path=[...L,...findPath(...(L.length?L[L.length-1]:[p.x,p.y]),h.x,h.y)]}}
  const w=A.path[0];if(!w){if(A.back){p.burnt=0;A.back=false;A.gun=null}A.state=A.rush?'think':'cover';A.stateT=0;A.end=null}else{const dx=w[0]-p.x,dy=w[1]-p.y,d=hyp(dx,dy);if(d<(A.path.length>1?1.7:.6)){A.path.shift()}else{const g=steer(p,A.path),l=hyp(g[0]-p.x,g[1]-p.y)||1,k=A.path.length>1?1:clamp(d/5,.16,1);c.mx=(g[0]-p.x)/l*k;c.my=(g[1]-p.y)/l*k;if(A.end)arrive(p,c,d,dt)}
   A.stuck=hyp(p.vx,p.vy)<2?A.stuck+dt:0;if(A.stuck>.7||A.stateT>12){A.state='think';A.stuck=0}
   if(A.path.length===1&&d<16&&d>10&&danger&&p.dive<=0&&p.slide<=0&&!(p.glide>0)&&Math.random()<A.dodge*.12){if(d>13&&Math.random()<.6)c.dive=true;else c.slide=Math.atan2(p.vy,p.vx)}
   else if(A.back&&p.burnt>=BURNT&&p.dive<=0&&!(p.glide>0)){const n=A.node,D=hyp(n.x-p.x,n.y-p.y),far=clamp(hyp(p.vx,p.vy)+DIVE.push,24,32)*DIVE.air+DIVE.skid;if(D<far&&D>far-4&&clearTo(p,n.x,n.y)){c.dive=true;c.go=Math.atan2(n.y-p.y,n.x-p.x)}}
   const g=A.gun;if(g){if((g.t-=dt)<=0){g.t=.1;g.clear=sees(p.x,p.y,4.9,g.x,g.y,3.4)}if(g.clear&&p.hop>12)target=g}}}
 if(A.state==='cover'){const sm=small(),free=A.press&&(team||one&&sm)&&!last&&A.pin<.05,few=sm&&alive(0)+alive(1)<=PRESS.few,h=D?null:homeOf(p);A.hold-=dt;
  // someone they know about can see them where they're tucked in: don't wait to look for a better spot
  if(A.way==='hold'&&!A.seen&&(tk+p.i)%20===0&&A.peek<=0&&inSight(knownTo(p.side),p.x,p.y)){A.seen=true;A.ask=Math.min(A.ask??1,.25)}
  if(A.way&&!H&&!A.passive&&!(p.todo&&p.todo.length)&&(A.ask=(A.ask??rnd(2,.5))-dt)<=0&&planT!==tk){planT=tk;A.ask=A.way==='push'?rnd(.9,.6):rnd(...WAY.ask);if(A.way==='push'){if(pointT>8&&p.rl<=0&&A.pin<.3&&forBuzzer(p))return c}else if(waits(p)){const n=better(p);A.seen=null;if(n){A.spot=n;A.hold=Math.min(A.hold,0)}}}
  // at the safer spot they stay while paint is landing, and then work their way back out to shoot
  if(A.in&&(!h||A.sup>0)){A.in=false;if(A.node&&!walkTo(p,A.node))A.state='think'}
  p.low=!!A.node&&(A.node.b.h<5.7||!!A.tuck||A.in);p.auto=true;
  const goIn=()=>{if(h&&!A.in&&!(A.sup>0))A.in=walkTo(p,h)},first=A.open&&A.stage===1&&!A.open.got;if(first){A.open.got=true;goIn();A.hide=Math.max(A.hide,rnd(1.4,.8))}const walking=!!A.slide&&A.walkT!=null;if(walking&&((A.walkT+=dt)>3||!A.slide.length))A.slide=null;if(!A.slide)A.walkT=null;
  // keep the bunker between you as the opponent moves. Where other bunkers block the way, like along the snake, the other side can be a long walk past teammates: then they stay, and leave if they're in the open
  if(A.node&&A.mem&&(A.wrap=(A.wrap||0)-dt)<=0){A.wrap=.3+.25/A.nerve;const n=[1,-1].map(k=>coverPos(A.node.b,A.mem,k*A.node.e)).find(n=>n&&!allBy(n).some(b=>b!==A.node.b&&taken(p,b))&&!(team&&foes(p).some(q=>{const k=tm[q.i];return q!==e&&k&&T-k.t<5&&sees(k.x,k.y,5.2,n.x,n.y,tallAt(p,HT)*.85)})));if(n&&hyp(n.x-p.x,n.y-p.y)>(F?.7:1.3)){const w=findPath(p.x,p.y,n.x,n.y);if(wayLeft(p,w)<A.node.b.r*2.5+6&&(!H||hyp(n.x-H.x,n.y-H.y)<POST&&w.every(q=>hyp(q[0]-H.x,q[1]-H.y)<POST+1))){A.node=n;if(!A.in&&!walking)A.slide=w}}}
  // slower while they're leaned out, so a step around the bunker doesn't pull them back in
  if(A.slide){const w=A.slide[0];if(!w)A.slide=null;else{const dx=w[0]-p.x,dy=w[1]-p.y,d=hyp(dx,dy);if(d<.5)A.slide.shift();else{const k=clamp(d/2,p.snap&&!p.st?.25:.35,!p.snap?.7:p.st?.45:.3);c.mx=dx/d*k;c.my=dy/d*k}}}
  const exposed=see&&p.lx*p.lx+p.ly*p.ly<.1&&A.peek<=0;A.ex=exposed?A.ex+dt:0;
  // and a pro doesn't leave a bunker through paint: they wait for a break in it, up to 8 seconds
  if(walking)A.ex=Math.min(A.ex,1);if(A.ex>1.1){A.ex=0;if(H)A.peek=rnd(.5,1.1);else A.state='think'}
  else if(A.hold<=0&&p.rl<=0&&!(A.sup>0)&&!(F&&A.pin>.05&&A.hold>-8)){if(A.go2<=0){A.go2=cover(p)?.45:.02;if(A.go2>.1&&!p.side)call(p,'Bumping up, cover me!')}else if((A.go2-=dt)<=0){A.go2=0;A.state='think'}}
  if(p.hop<p.m.hop*.18&&p.pods>0)c.reload=true;
  if(walking){A.peek=0;A.hide=Math.max(A.hide,.05);if(!A.in&&danger&&Math.random()<A.dodge*.05)goIn()}
  else if(A.in){if((A.hide-=dt*(A.pin>.05?.2:1))<=0){A.in=false;A.hide=.05;if(!walkTo(p,A.node))A.state='think'}}
  else if(A.hide>0){A.hide-=dt*(A.pin>.6&&!F&&!D?.35:1);if(A.hide<=0){
   // mostly short snaps from a new side or height, sometimes a long look to hold a lane
   A.peek=A.sup>0?A.sup:D?rnd(5,2.5):free?rnd(...(few?PRESS.peekF:PRESS.peek)):F?team?rnd(...TEAMPLAY.peek):rich?rnd(3.2,1.6):rnd(1,.5):Math.random()<(A.style==='back'?.45:.18)?rnd(.9,1.8):rnd(.32,.62);if(A.pour&&!D&&!F&&!(A.sup>0))A.peek*=A.pour;if(A.way==='hold')A.watch=!D&&Math.random()<WAY.watch;if(Math.random()<.55)p.pref*=-1;if(A.node&&A.node.b.h>=5.7)A.tuck=Math.random()<.4;
   // a fan drawn from this bunker: that's where they look and shoot, unless they just saw or heard someone, or they're keeping you in
   const L=H||D||A.sup>0||last?[]:linesHere(p,'shoot'),l=L.length&&Math.random()>(A.mem&&T-A.mem.t<2.5?.35:.1)?choose(L,0):null;A.at=l&&{...inFan(p,l),l,drawn:true};if(l)A.peek=Math.max(A.peek,rnd(1.9,1))}}
  // a pro in a gunfight holds out through more paint, and shoots tighter than on the move. It makes up for the time a snap takes to come out and back
  else{A.peek-=dt;if(danger&&!(A.sup>0)&&Math.random()<(F?team?TEAMPLAY.duck:.12:D?.03+A.dodge*.06:A.dodge*.09+(A.pin>.6?.06:0)))A.peek=-1;if(A.peek<=0&&(A.peek<=-1||!few&&Math.random()<INSIDE))goIn();if(A.peek<=0)A.hide=D?rnd(.4,.15)/A.nerve:free?rnd(...(few?PRESS.hideF:PRESS.hide)):F?team?rnd(...(A.press&&few&&rich?PRESS.low:TEAMPLAY[rich?'hide':'low'])):rich?rnd(.4,.15):rnd(1.3,.6):rnd(.35,1.3)/Math.sqrt(A.nerve)}
  if(A.peek>0&&A.at&&!last&&!D&&!(A.sup>0)){if((A.at.t-=dt)<=0)A.at={...inFan(p,A.at.l),l:A.at.l,drawn:true};target=A.at}else if(A.watch&&A.peek>0&&!see&&!last&&!D&&!(A.sup>0)&&p.hop>0&&p.rl<=0&&T-(A.saw1??-9)>WAY.fresh){ // holding gaps: with nobody in sight, a good part of the time they watch a place the other team has to cross, and not where somebody was
   if(!A.fill||(A.fill.t-=dt)<=0)A.fill=fill(p,A);target=A.fill}
  else if(A.peek>0&&A.mem&&!last&&(D||T-A.mem.t<(A.press?PRESS.keep:7)||A.style==='back'))target=(D||A.press)&&!see?around(p,A,dt):A.mem;
  else if((A.pour||A.press||A.way==='hold')&&A.peek>0&&!A.passive&&p.hop>0&&p.rl<=0){if(!A.fill||(A.fill.t-=dt)<=0)A.fill=fill(p,A);target=A.fill}}
 // with few players, a pro shoots on every run off the break, at whatever they can get paint to
 if(A.press&&!target&&A.state==='move'&&breaking(p)&&small()&&p.hop>12){if(!A.fill||(A.fill.t-=dt)<=0)A.fill=fill(p,A);target=A.fill}
 // on the move they keep it on you too, whenever the way is clear
 if(D&&!target&&A.state==='move'&&A.mem&&sees(px(p),py(p),tallAt(p,MZ),A.mem.x,A.mem.y,3.4))target=around(p,A,dt);
 if(see&&A.state!=='script'&&(p.seenT>A.react)&&!(target&&target===A.gun&&hyp(e.x-p.x,e.y-p.y)>45)&&(A.state==='move'||A.peek>0||A.ex>0||A.state==='lesson'&&p.todo[0]&&p.todo[0].pop>0||hyp(e.x-p.x,e.y-p.y)<25))target={x:px(e),y:py(e),live:true};
 // how long the gun has been on them. A pro's stays lined up on your edge while you're tucked in, so you snap out into it
 A.on=F&&target&&!target.drawn?Math.min(4,(A.on||0)+dt):Math.max(0,(A.on||0)-dt*2);const lined=F?Math.max(p.seenT,A.on):p.seenT;
 const gun=!!target&&target===A.gun,go=A.state==='move'||A.state==='lesson'&&!!A.path;if(target){{const k=Math.min(1,dt*2.6);A.e1+=(gauss()*A.err*(F?.4:1)*(A.lane||gun&&!go?.9:1)*Math.sqrt((2-k)/k)-A.e1)*k} // keeps the spread at err
  const run=!!target.live&&breaking(e),lag=run&&A.lag&&T-e.lastFire>=.4?A.lag:1;let d=hyp(target.x-px(p),target.y-py(p)),fl=flight(d);if(run)for(let i=0;i<2;i++){d=hyp(target.x+e.vx*fl-px(p),target.y+e.vy*fl-py(p));fl=flight(d)}const ld=run?lag:target.live?clamp(A.nerve*.75,.3,1):0;if(!run)A.runOf=null;else if(A.runOf!==e){A.runOf=e;A.miss=gauss()}
  const tx=target.x+(target.live?e.vx*fl*ld:0),ty=target.y+(target.live?e.vy*fl*ld:0);
  c.aim=Math.atan2(ty-py(p),tx-px(p))+(run?(A.miss*.8+A.e1/A.err*.6)*(A.run+(T-e.lastFire<.4&&!(A.press&&e.ai&&!e.ai.back)?0:A.press?PRESS.sprint:SPRINTAIM))*DEG:A.e1*Math.PI/180*(.45+.9*Math.exp(-lined*.9))*(d<18?.6:1)*(opt.size>1?(A.stage<2&&go&&!gun?2:1.25)*(pointT<6?1.9:1):1)*(gun&&go?RUNAIM:1+hyp(p.vx,p.vy)*.09+(target.live?hyp(e.vx,e.vy)*.07*(1.5-A.nerve):0)));
  // just past the side of you that's farther from your bunker, and what they'd miss by anyway only takes it farther out.
  // less of that up close, one on one, and the longer they've had you in sight, so you can't stand in the open
  if(A.wide&&!run){if((A.wideT=(A.wideT||0)-dt)<=0){A.wideT=rnd(1.2,.5);A.wideX=rnd(...A.wide);A.wideS=Math.random()<.5?-1:1}
   const b=target.live?e:{x:target.fx??target.x,y:target.fy??target.y},o=((tx-px(p))*(target.y-b.y)-(ty-py(p))*(target.x-b.x))/d,at=Math.atan2(ty-py(p),tx-px(p)),off=c.aim-at,k=clamp((d-12)/50,0,1)*Math.exp(-p.seenT*.25)*(alive(0)+alive(1)>2?1:.3);c.aim=at+off*(1-k)+k*(Math.abs(o)>.3?Math.sign(o):A.wideS)*(A.wideX/Math.max(8,d)+Math.abs(off)*.5)}
  p.aimD=Math.max(8,d);p.aimZ=target.live?tallAt(e,HT)*(e.st===2?.42:.68):target.z||3.4;
  A.gate=(A.gate||0)-dt;if(A.gate<=0){A.gate=.45;A.go=Math.random()<(A.press&&breaking(p)&&(opt.size>1||small())?PRESS.go:opt.size>1?.22:.35)}
  c.fire=!A.passive&&!target.quiet&&(A.state==='script'?target.live||!target.still&&A.stateT>.25:A.state==='lane'?A.stateT>.25:!go||gun||d<65||A.go&&(opt.size===1||A.stage>1||A.stateT>1));if(A.press&&small()&&!see&&!A.lane&&p.pods<2&&!p.m.inf&&(T*.5+p.i*.37)%1>PRESS.save)c.fire=false;if(A.passive)c.aim=null
  if(go&&A.oops&&!A.passive){if(A.slip.gun==='down'){if(!A.back){c.fire=false;c.aim=null}}else if(c.fire&&!p.low){c.mx*=.6;c.my*=.6}}}
 else if(H){ // nobody to shoot at right now: look out around the bunker, and sweep from side to side
  const old=!A.mem||T-A.mem.t>4;c.peek=A.peek>0&&p.rl<=0;c.aim=(A.mem&&!(T-A.mem.t>12)?Math.atan2(A.mem.y-p.y,A.mem.x-p.x):H.a)+(old?Math.sin(T*.9+p.i*2)*.5:0)}
 else if(A.state==='cover'&&A.mem){c.peek=last&&A.peek>0&&p.rl<=0;c.aim=Math.atan2(A.mem.y-p.y,A.mem.x-p.x)+(D||c.peek?0:glance(A,dt))}
 return c}

/* How they get into a bunker when nobody drew it (A.end, from plan): a slide, a dive at a snake beam, or a mistake. d: feet to go on the last straight */
function arrive(p,c,d,dt){const A=p.ai,S=A.slip,z=A.path[0],sp=hyp(p.vx,p.vy),go=()=>{A.end=null;return Math.atan2(z[1]-p.y,z[0]-p.x)};if(A.path.length>1||busyNow(p))return;
 if(A.end==='low'){p.low=true;p.auto=false}
 else if(A.end==='stand'){if(d<1.5){A.stood=(A.stood||0)+dt;A.stuck=c.mx=c.my=0;if(A.stood>STANDS){A.stood=0;A.end=null}}}
 else if(A.end==='past'){if(d<7){go();runPast(p,A.path)}}
 else if(sp<15||d<8)A.end=null;
 else if(A.end==='slide'){if(d<=slideV(sp)*SLIDE.t0+SLIDE.more&&clearTo(p,...z)){c.slide=go();const n=A.early?S.short:0;c.soon=true;c.span=d-(d>n+6?n:0);if(n&&S.low)A.end='low'}}
 else{const far=diveV(sp)*DIVE.air+DIVE.skid;if(d<far&&d>far-5&&clearTo(p,...z)){c.dive=true;c.go=go()}}}
const endOf=(p,n)=>{const A=p.ai,S=A.slip,low=restStance(n.b);if(S.odds)return A.oops?S.slide:null;return!low||Math.random()>(A.stage<2?.8:.4)?null:low===2?'dive':'slide'};
// Hit players put a hand up and jog to the sideline
function walkOff(p,dt){let w=p.wk;if(!w){const y=p.y<60?1.4:118.6;w=p.wk={x:p.x,y:p.y,a:p.a,vx:0,vy:0,step:p.step,path:findPath(p.x,p.y,clamp(p.x+(p.side?9:-9),4,146),y)}}
 const q=w.path[0];if(!q){w.vx=w.vy=0;w.a+=clamp(adiff(w.y<60?HPI:-HPI,w.a),-4*dt,4*dt);return}const dx=q[0]-w.x,dy=q[1]-w.y,d=hyp(dx,dy);if(d<1){w.path.shift();return}const k=1-Math.exp(-dt*5);w.vx+=(dx/d*11-w.vx)*k;w.vy+=(dy/d*11-w.vy)*k;w.x+=w.vx*dt;w.y+=w.vy*dt;w.step+=hyp(w.vx,w.vy)*dt;w.a+=clamp(adiff(Math.atan2(w.vy,w.vx),w.a),-7*dt,7*dt)}
const HPI=Math.PI/2;let spotT=0,spotted={};
// teammates tell you where opps are when you can't see them yourself
function spot(){const me=P[0];if(me.out||phase!=='live')return;for(const p of P){if(p.side||!p.ai||p.out)continue;const L=foes(p).filter(e=>p.eyes[e.i]&&!me.eyes[e.i]);if(!L.length)continue;const w=e=>e.y>80?'on the snake side':e.y<40?'on the dorito side':'in the middle',k=w(L[0]),n=L.filter(e=>w(e)===k).length;if(T-(spotted[k]??-99)<9)continue;const far=L[0].x<72;if(call(p,(n>1?'Two ':'One ')+k+(far?', on our half!':''))){spotted[k]=T;return}}}

/* ---------- match ---------- */
/* A match is a race to 6 (or whatever you pick, 1 to 11) on a 15 minute game clock, or unlimited points with no clock. The clock runs only while a point
   is live. If the score is tied when it runs out, the point carries on and the next point wins. */
const GAME=900;let extra=false;
let mode='demo',phase='demo',phT=0,score=[0,0],clock=0,rec=[],rep=null,paused=false,msgEnd=0,pts=0,lastOut='',matchT=0;
function kit(p,m){p.m={...m};p.hop=m.hop;p.pods=m.pods}
const TEAM=['center','snake','dorito','back','snake'];
// Everyone starts standing on the start box, the outside spots too (Goldy, Dec 31: "stand them back up").
// You can crouch or stand there yourself, from any spot, before the buzzer too: see crouch().
const onBox=(p,more=0)=>Math.abs(fromBox(p.side,p.x)-3.5)<2.6+more&&Math.abs(p.y-boxAt(p.side)[1])<6+more;
function standBox(side){for(const p of P)if((side==null||p.side===side)&&!p.gone&&onBox(p)){p.box=true;p.low=false;p.st=p.rest=0;p.spot=spotHere(p.side,p.x,p.y);if(p.ai){p.ez=tallAt(p,CE);if(p.spot!=null)p.hd=(p.side?4-p.spot:p.spot)<3?1:-1}else if(side==null)p.ez=tallAt(p,CE)}}
/* You pick which of the five spots on the box you start from, while it counts down. It's kept for each team size, and a teammate who had it takes yours. */
const boxKey=()=>'spot'+(drill?'D':opt.size),canSpot=()=>(phase==='look'||phase==='count')&&!play&&!watch&&!!P[0]&&P[0].box&&!P[0].ai;
function pickSpot(k){if(!canSpot()||paused||opt[boxKey()]===k)return;const me=P[0],q=P.find(p=>p!==me&&!p.side&&p.spot===k);
 if(q)putSpot(q,me.spot);putSpot(me,k);opt[boxKey()]=k;save();if(DEAL[0])redeal();else{lineUp(0,new Set());standBox(0)}if(brk)brkStart();spotRow()}
function putSpot(p,k){const[x,y]=spotAt(p.side,k),A=p.ai,l=A&&A.lane;p.x=p.x0=x;if(l)l.sy+=y-p.y;p.y=p.y0=y;p.spot=k}
/* Off the break, the outside spots get the widest runs, so nobody runs through a teammate (Goldy, Jan 1: "my players seem to be glitching into each other"). Whoever stays to fill a
   lane stands in the middle. Anyone with a part in a drawn breakout (led) keeps the spot it was drawn from, and you keep yours. */
function lineUp(s,led){const q=P.filter(p=>p.side===s&&p.ai&&!p.out&&p.spot!=null&&!led.has(p)),at=p=>p.ai.node||p.ai.next;
 for(const[p,k]of inOrder(q,q.map(p=>p.spot),p=>{const n=at(p);return n?Math.atan2(n.y-boxAt(s)[1],fromBox(s,n.x)):0})){const A=p.ai,l=A.lane;putSpot(p,k);if(A.node&&A.path)A.path=wayTo(p,A.node);
  if(l&&!l.hot&&!sees(l.sx,l.sy,4.9,l.x,l.y,3.4)){const n=laneFor(p);if(n)A.lane=n}}}
let spotK='';
function spotRow(){const on=canSpot(),k=on?[0,1,2,3,4].map(j=>opt[boxKey()]===j?2:P.some(p=>p.i&&!p.side&&p.spot===j)?1:0).join(''):'';if(k===spotK)return;spotK=k;const e=$('spots');e.hidden=!on;if(on)e.innerHTML='<b>Your spot</b>'+[...k].map((v,j)=>`<button data-spot="${j}" aria-label="Spot ${j+1}" aria-pressed="${v==='2'}" class="${v==='1'?'mate':''}">${j+1}</button>`).join('')}
function spawn(demo){if(paint)clearPaint();pointLv=level();boxSide=Math.sign(opt[boxKey()]-2);HAB=!demo&&learning()?openings(learn(habitsOn(layoutKey),LEARN.sharp[pointLv],boxAt(0))):null;faceField();balls=[];rec=[];calling=[];asPut=[new Set(),new Set()];const old=demo?[]:P,n=demo||!drill?opt.size:brk?opt.bopp?duel()?2:5:0:4,m=MARK[demo?'electro':opt.marker],any=opt.style==='any',k=Object.keys(STY);P=[];const row=spotsFor(n)||[],yours=opt[boxKey()]??2,rest=row.includes(yours)?row.filter(k=>k!==yours):row.slice(1);
 for(const side of[0,1])for(let j=0;j<(drill&&!demo&&!side?1:n);j++){const you=!demo&&!side&&!j,flip=Math.random()<.5&&j===4,sty=n===1?(side&&!demo&&!any?opt.style:k[Math.random()*k.length|0]):!demo&&side&&!any&&j<3?opt.style:flip?'dorito':TEAM[j];
  const p=mk(side,you?null:brain(demo?2:level(),sty),P.length);putSpot(p,you?yours:side||demo?row[j]:rest[j-1]);if(you)p.tall=opt.tall/72;if(old[p.i]){p.stats=old[p.i].stats;p.burnt=old[p.i].burnt}kit(p,m);if(mode==='practice'){if(side)p.ai.passive=!brk;else p.m.inf=true}P.push(p)}
 if(!demo)for(const s of[0,1]){const w=wayFor(s);for(const p of P)if(p.side===s&&p.ai)p.ai.way=w;if(w==='hold')handOut(s)}
 readTaught();DEAL=[null,null];const led=LED=mode==='match'||demo?startLessons():new Set();for(const s of[0,1])setOpening(s,led);for(const p of P)if(p.ai&&!led.has(p))plan(p,null);if(!demo){setLanes(led);watchRun(led)}for(const s of[0,1])lineUp(s,led);if(!demo){makeRoom();standBox()}}
function startMatch(sc,ck){from=null;wonT=0;glog=null;faced=[];drill=opt.mode==='drill';brk=drill&&opt.dk==='break';mode=drill?'practice':opt.mode;dress();score=sc||[0,0];pts=score[0]+score[1];clock=opt.race?ck??GAME:ck||0;extra=clock<=0&&!!opt.race;matchT=0;P=[];luck=Date.now()%9973;SET=new Map();job=null;draws=[takeTurns(),takeTurns()];clearPaint();opt.seen++;save();$('menu').hidden=true;$('hud').hidden=false;$('hud').classList.remove('rep');$('card').hidden=true;if(opt.tilt&&!tilt.on)startTilt().then(ok=>{if(!ok)tiltNote()});resize();newPoint()}
function newPoint(){const again=brk&&phase==='done';pointT=0;spawn(false);if(brk)brkStart();recapAt=null;recapSeen=false;plog=mode==='match'?new PointLog():null;eye=learning()?new Watch():null;logAt=0;calls=[];spotted={};still=0;phase='look';phT=0;if(mode==='practice')clock=0;if(again){phase='count';phT=COUNT-3;cnt=4}else say(brk?'Breakout drill':drill?'60-second drill':mode==='practice'?'Practice':'Point '+(pts+1),mode==='match'&&extra?'Next point wins':brk?'The clock starts when you run':drill?'Hit as many as you can':opt.seen<5?byMouse?keyNames('w','a','s','d')+' to run. Aim with the mouse. Click to shoot.':'Left thumb runs. Right thumb looks. Shoot only shoots.':DEAL[0]?DEAL[0].name:layoutName);hudTick(true);if(ptScale<TOP)sharpen()}
function onElim(e,w){for(const q of mates(e))if(q.ai&&q.ai.way==='hold')q.ai.ask=Math.min(q.ai.ask??9,rnd(1.2,.4)); // one down: whoever's left covers the gap
 const mine=e===P[0]&&phase!=='demo'&&!watch;lastKill=[w.i,e.i];if(phase!=='demo'){note({w:nm(w),s:'got '+nm(e),t:3.2,c:w.side});if(!w.side)cheer(w===P[0]?1.5:.8,w===P[0]?.7:.3)}
 let yell='Got one!';if(w===P[0]&&phase!=='demo'){S.mark=1;combo=T-comboT<5?combo+1:1;comboT=T;const d=hyp(px(e)-px(w),py(e)-py(w));yell=combo===2?'Two in a row!':combo===3?'Three in a row!':combo>3?combo+' in a row!':d<13?'Bunkered!':d>85?'Long ball!':yell}fx.push({k:'txt',x:px(e),y:py(e),z:tallAt(e,HT)+1.4,t:1.1,me:w===P[0],s:w===P[0]&&phase!=='demo'?yell:'Out!'});if(phase==='demo'){e.resp=1.6;return}
 if(brk){e.resp=0;if(mine)brkEnd(null);return}
 if(mine){if(opt.recap&&phase==='live')recapAt={v:e.bid,s:w.bid,n:nm(w),d:hyp(px(e)-px(w),py(e)-py(w))};if(mode!=='practice')e=takeOver(e);if(eye)eye.swap();if(!P[0].out){if(plog)plog.you(pointT,P[0].bid);say('You’re out','Now you’re this teammate',1.5)}}
 if(mode==='practice'&&!drill&&opt.stayOut&&e.side){e.resp=0;if(!alive(1)&&!(wonT>0)){wonT=2.2;const s=Math.max(1,Math.round(clock));sfx('horn');say('You won the point','It took '+s+(s===1?' second':' seconds'),2.1)}return}
 if(mode==='practice'){e.resp=drill?.7:1.4;if(e===P[0]){S.lens=1;S.peek=S.zoom=false;S.hold=null;say('You’re out','Going back to your spot',1.4)}return}
 if(!alive(e.side))endPoint(w.side,'hit')}
/* Practice, with hit opps staying out: once the last one is out you've won the point, and everyone goes back to where they started. */
let wonT=0;
function resetDrill(){wonT=0;const keep=P[0].stats;if(play)spawnPlay();else{spawn(false);recapAt=null;recapSeen=false;pointT=0}P[0].stats=keep;clock=0;fx.length=0;spotted={};still=0;phase='count';phT=COUNT-3;cnt=4;hudTick(true)}
function endPoint(side,how){if(phase!=='live')return;if(play&&play.goal==='hold'&&how==='time')side=play.you[0]; /* the plan's own team is the one holding */ phase='over';phT=0;pts++;if(side>=0)score[side]++;if(plog)logPoint(side);lastOut=how;sfx('horn');
 say(play&&watch?(side<0?'Time':side?'Opps win it':'Your team wins it'):play&&how==='time'&&side>=0?(side?'They held':'You held!'):side<0?'Time':side===0?(how==='box'?'You hit the box!':opt.size>1?'Got them all!':'Got them!'):(how==='box'?'They hit your box':opt.size>1?'Team’s out':'You’re out'),side<0?play?'No point':'That’s the match':'');hudTick(true)}
function keep(win){const s=P[0].stats;if(mode==='match'&&opt.race){RC.m++;if(win)RC.w++}RC.pts+=mode==='match'?score[0]:0;RC.hits+=s.elims;RC.shots+=s.shots;RC.run+=s.run;RC.long=Math.max(RC.long,s.long);saveAll()}
function endDrill(){const s=P[0].stats,old=RC.drill;keep();RC.drill=Math.max(old,s.elims);saveAll();card(`<h2>${s.elims} hits in 60 seconds</h2><p>${s.elims>old?'New best!':'Your best is '+old+'.'}</p><dl><div><dt>Shots</dt><dd>${s.shots}</dd></div><div><dt>Shots per hit</dt><dd>${s.elims?Math.round(s.shots/s.elims):'None'}</dd></div><div><dt>Longest hit</dt><dd>${s.long?Math.round(s.long)+' ft':'None'}</dd></div></dl><div class="acts"><button class="go" data-a="again">Go again</button></div>`,'drop game end')}
/* The breakout drill: from the start box to tucked in at a bunker. The clock starts when you leave the box, and stops once you're
   low, or stopped, beside a bunker. The older Play timed it the same way, so its saved times still count. Get hit, and that run isn't saved. */
let brk=false,BK={sel:null};
function brkStart(){const p=P[0];BK={sel:null,x:p.x,y:p.y,on:false,at:0,route:[],best:bestOf(loadTimes(layoutKey))}}
const r1at=p=>[Math.round(p.x*10)/10,Math.round(p.y*10)/10];
function brkTick(dt){const p=P[0],d=hyp(p.x-BK.x,p.y-BK.y);if(!BK.on){clock=0;if(d<=1)return;BK.on=true;BK.route=[...r1at({x:BK.x,y:BK.y})]}
 if((BK.at+=dt)>=.2){BK.at=0;BK.route.push(...r1at(p))}
 if(d>10&&(p.low||hyp(p.vx,p.vy)<3)){const b=bunkerBy(p);if(b&&b.type!=='start')brkEnd(b)}}
function brkEnd(b){const secs=Math.round(clock*100)/100,was=BK.best;phase='done';say('');clearInput();keep();sfx('horn');BK.secs=secs;BK.out=!b;
 if(b){const r={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),at:Date.now(),secs,to:b.label,route:[...BK.route,...r1at(P[0])]};BK.reps=saveTimes(layoutKey,[...loadTimes(layoutKey),r]);BK.sel=r.id;BK.first=!was||secs<was.secs}
 hudTick(true);timesCard()}
// The result of a run, and every saved time on this field. Tap one to see the way you ran.
function timesCard(){const L=loadTimes(layoutKey),best=bestOf(L),done=phase==='done',on=L.find(r=>r.id===BK.sel)||(done&&BK.out?null:best),t=r=>r.secs.toFixed(2)+' s';BK.sel=on?on.id:null;
 card(`${done?'':back('data-a="back"')}<h2>${done?BK.out?BK.on?'Hit after '+BK.secs.toFixed(1)+' s':'Hit in the box':on?t(on)+' to '+esc(on.to):'Breakout drill':'Your breakout times'}</h2><p>${done&&BK.out?'That run isn’t saved. ':''}${!L.length?'No times yet on '+esc(layoutName)+'.':done&&!BK.out&&BK.first?'New best!':'Your best is '+t(best)+'.'}</p>`+
  (L.length||done?`<div class="bk"><canvas id="bkm" aria-label="The way you ran"></canvas><div class="bkl">${[...L].reverse().map(r=>`<button class="prow" data-r="${esc(r.id)}" aria-pressed="${r===on}"><b>${t(r)}</b><span>${r===best?'Best, ':''}${esc(r.to)}</span></button>`).join('')}</div></div>`:'')+
  `<div class="acts"><button class="go" data-a="again">${done?'Go again':'Start'}</button>${on?'<button class="plain del" data-a="bdel">Delete this time</button>':''}</div>`,done?'drop game end wide':'drop wide');
 if($('bkm'))fieldPic($('bkm'),x=>{const r=on?on.route:done?BK.route:[];if(r.length>3)trail(x,r,'#fff')})}
$('card').addEventListener('click',e=>{const b=e.target.closest('[data-r].prow');if(!b)return;const at=$('cardIn').querySelector('.bkl').scrollTop;BK.sel=b.dataset.r;BK.out=false;BK.first=false;timesCard();$('cardIn').querySelector('.bkl').scrollTop=at});
const drillMenu=()=>{if(opt.mode!=='drill')return'';return seg('dk','Drill',[['hits','60 seconds'],['break','Breakout']])+(opt.dk==='break'?'<p class="nt">Run from the start box and tuck in at any bunker. The clock starts when you run, and stops when you’re in.</p>'+togBtn(['bopp','Opps shoot at you']):'<p class="nt">Hit as many opps as you can in 60 seconds.</p>')};
function endMatch(){phase='done';say('');if(drill)return endDrill();keep(score[0]>score[1]);matchCard()}
function matchCard(){const win=score[0]>score[1],s=P[0].stats,sum=(d,k)=>P.reduce((n,p)=>n+(p.side===d?p.stats[k]:0),0),big=opt.size>1,a=score,mm=t=>(t/60|0)+':'+String(t%60|0).padStart(2,'0');
 card(`<h2>${a[0]===a[1]?'Tied':big?win?'Your team wins':'Your team loses':win?'You win':'You lose'} ${a[0]} to ${a[1]}</h2><p>${esc(layoutName)}, ${opt.size}v${opt.size} against ${glog?glog.level:DIVS[opt.div].n}</p><dl>`+[['Shots',s.shots],['Hits',s.elims],['Shots per hit',s.elims?Math.round(s.shots/s.elims):'None'],['Longest hit',s.long?Math.round(s.long)+' ft':'None'],['Distance run',Math.round(s.run)+' ft'],['Match time',mm(matchT)],...(big?[['Team hits',sum(0,'elims')]]:[]),['Opp hits',sum(1,'elims')],['Opp shots',sum(1,'shots')],...(big?[]:[['Bunker hits',s.bunk]])].map(q=>`<div><dt>${q[0]}</dt><dd>${q[1]}</dd></div>`).join('')+'</dl>'+statsLine()+'<div class="acts"><button class="go" data-a="again">Play again</button></div>','drop game end wide')}
/* Game stats: what everyone did in a match, written down five times a second while a point is live, and saved only if you ask. The
   counting, the names, and where it's kept are in matchlog.ts. It's all from the game, so every title and picture says so. */
let plog=null,logAt=0,glog=null,SV=null;
const bunkerNo=p=>{const b=bunkerBy(p);return b&&b.type!=='start'?B.indexOf(b):-1};
function logSee(){plog.see(pointT,P.map(p=>({id:p.bid,side:p.side,x:p.x,y:p.y,bunker:p.out?-1:bunkerNo(p),settled:p.low||hyp(p.vx,p.vy)<4,out:p.out})))}
function logShot(p,x,y,a){if(!plog||phase!=='live')return;const e=aimedAt(x,y,a,foes(p));return e?plog.shot(p.bid,x,y,{id:e.bid,x:px(e),y:py(e)}):undefined}
function logPoint(won){if(!glog)glog={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),at:Date.now(),layout:layoutName,size:opt.size,level:'',points:[],...(play&&{play:play.name,names:P.map(p=>({i:p.bid,n:p===P[0]&&!watch?'You':(p.side?'Opp ':'Teammate ')+p.nick.slice(1)})).sort((a,b)=>a.i-b.i).map(q=>q.n)}),bunkers:B.filter(b=>b.type!=='start').map(b=>({n:b.label,x:r1(b.x),y:r1(b.y),c:b.col[0],p:b.p.map(q=>q.map(r1))}))};
 const n=DIVS[pointLv].n;if(!faced.includes(n))faced.push(n);glog.level=new Intl.ListFormat('en').format(faced);const pt=plog.end(pointT,won);glog.points.push({...pt,level:n});if(eye&&!P[0].ai&&won>=0)remember(layoutKey,eye.end(won?0:1,pt.players.filter(q=>q.side&&q.stays[0]).flatMap(q=>{const b=B[q.stays[0].b];return[Math.round(b.x),Math.round(b.y)]}),DEAL[1]?.id));eye=null;if(glog.points.length>MAX_POINTS)glog.points.shift();glog.score=[...score];plog=null}
const isSaved=g=>loadGames().some(q=>q.id===g.id),many=(n,w)=>n+' '+w+(n===1?'':'s'),wonBy=g=>(g.score[0]===g.score[1]?'Tied ':g.score[0]>g.score[1]?'Won ':'Lost ')+g.score.join(' to ');
function statsLine(){if(!glog)return'';const s=sumUp(glog.points,0);return`<div class="two gs1"><button class="prow" data-g="open"><b>Game stats</b><span>${many(s.stays.length,'bunker')}, ${s.bumps?many(s.bumps,'bump'):'no bumps'} ›</span></button><button class="plain" data-g="save"${isSaved(glog)?' disabled>Saved':'>Save'}</button></div>`}
function openStats(g){SV={g,pt:-1,who:0,see:'moves',from:phase==='done'?'end':'list'};statsCard()}
// One player at a time, over one point or all of them. The numbers in the picture are the numbers in the list beside it.
function statsCard(){const{g,pt,who,see}=SV,all=pt<0,L=all?g.points:[g.points[pt]],s=sumUp(L,who),nm=i=>g.names?g.names[i]:playerName(i,g.size),bn=i=>i<0?'on the run':g.bunkers[i].n,sec=t=>t.toFixed(1)+' s',me=L[0].players[who],moves=see==='moves',shots=s.shots.slice(0,12);
 const step=(k,t,off)=>`<div class="step"><button data-g="${k}-" aria-label="Before">‹</button><span>${t}</span><button data-g="${k}+" aria-label="Next">›</button></div>`;
 const said=[];if(moves){if(s.breaks.length)said.push(all?'First stops: '+s.breaks.slice(0,3).map(b=>esc(bn(b.b))+(b.n>1?', '+b.n+' times':'')+', in '+sec(b.t)).join('; ')+'.':'First stop in '+sec(s.breaks[0].t)+'.');said.push(s.bumps?many(s.bumps,'bump')+'.':'No bumps.')}
 else if(s.shots.length)said.push(many(s.shots.reduce((n,q)=>n+q.n,0),'shot')+' at '+(who?'them':'you')+', from '+many(s.shots.length,'spot')+'.');
 if(all)said.push(s.outs?'Hit in '+s.outs+' of '+many(L.length,'point')+'.':'Never hit.');else if(me){if(me.you)said.push('You carried on as this player at '+sec(me.you)+'.');said.push(me.out?'Hit at '+sec(me.out.t)+' by '+nm(me.out.by)+'.':'Not hit.')}
 const rows=moves?s.stays.map((q,i)=>[bn(q.b),(all?q.n>1?q.n+' times, ':'':'At '+sec(q.t)+', for ')+sec(q.s)+(all?' in all':'')]):shots.map(q=>[nm(q.by)+', '+bn(q.from),many(q.n,'shot')+(q.hit?', and a hit':'')]);
 card(back('data-g="back"')+`<h2>Game stats</h2><p>From the game, not scouting. ${esc(g.layout)}, ${g.play?esc(g.play):g.size+'v'+g.size}, against ${esc(!all&&g.points[pt].level||g.level)}. ${wonBy(g)}.</p><div class="gsc">${step('w',nm(who))}${step('p',all?'All '+many(g.points.length,'point'):'Point '+(pt+1)+', '+(g.points[pt].won<0?'time':g.points[pt].won?'lost':'won'))}<div class="seg"><button data-g="moves" aria-pressed="${moves}">Moves</button><button data-g="shots" aria-pressed="${!moves}">Shots at ${who?'them':'you'}</button></div></div><div class="bk gsb"><canvas id="gsm" aria-label="Where they went"></canvas><ol class="bkl gsl">${rows.map((q,i)=>`<li><i>${i+1}</i><b>${esc(q[0])}</b><span>${q[1]}</span></li>`).join('')||'<li><b>'+(moves?'No stops at a bunker.':'Nobody shot at '+(who?'them.':'you.'))+'</b></li>'}</ol></div><p class="gsd">${said.join(' ')}</p>`+
  `<div class="acts">${isSaved(g)?'<button class="plain del" data-g="del">Delete these stats</button>':'<button class="go" data-g="save">Save these stats</button>'}</div>`,SV.from==='end'?'drop game end wide':'drop wide');
 fieldPic($('gsm'),x=>{const at=b=>[g.bunkers[b].x,g.bunkers[b].y],col=i=>COL[i>=g.size?1:0],dots=[];
  if(moves){for(const q of L){if(!all)q.players.forEach((r,i)=>{if(i!==who&&r.path.length>2){x.globalAlpha=.55;x.strokeStyle=col(i);x.lineWidth=.7;path2(x,r.path);x.stroke();x.globalAlpha=1}});const r=q.players[who];if(r&&r.path.length>2){trail(x,r.path,col(who),all?.7:1);if(!all&&r.out){const k=r.path.length;x.strokeStyle='#d3202a';x.lineWidth=1.6;const X=r.path[k-2],Y=r.path[k-1];x.beginPath();x.moveTo(X-2.6,Y-2.6);x.lineTo(X+2.6,Y+2.6);x.moveTo(X+2.6,Y-2.6);x.lineTo(X-2.6,Y+2.6);x.stroke()}}}
   s.stays.forEach((q,i)=>dots.push([...at(q.b),i+1]))}
  else shots.forEach((q,i)=>{for(const[w,c]of[[1.8,INK],[.9,q.hit?'#ff5a4d':col(q.by)]]){x.strokeStyle=c;x.lineWidth=w;path2(x,[q.x,q.y,q.tx,q.ty]);x.stroke()}x.fillStyle=col(who);x.strokeStyle=INK;x.lineWidth=.6;x.beginPath();x.arc(q.tx,q.ty,1.8,0,TAU);x.fill();x.stroke();dots.push([q.x,q.y,i+1])});
  x.font='800 5.4px '+FF;x.textAlign='center';x.textBaseline='middle';for(const[X,Y,n]of dots.reverse()){x.fillStyle=INK;x.beginPath();x.arc(X,Y,4.3,0,TAU);x.fill();x.fillStyle='#fff';x.beginPath();x.arc(X,Y,3.7,0,TAU);x.fill();x.fillStyle=INK;x.fillText(n,X,Y+.3)}},g.bunkers.map(b=>({p:b.p,col:[b.c]})))}
function savedStats(note=''){const L=loadGames();SV=null;card(back('data-g="shut"')+`<h2>Saved game stats</h2><p>${note||'From the game, not scouting.'}</p><div class="gsv">${[...L].reverse().map(g=>`<button class="prow" data-g="see" data-id="${esc(g.id)}"><b>Game, ${new Date(g.at).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</b><span>${esc(g.layout)}, ${g.play?esc(g.play):g.size+'v'+g.size}, ${wonBy(g).toLowerCase()}</span></button>`).join('')||'<p>Nothing saved yet. You can save them after a match.</p>'}</div>`,phase==='done'?'drop game end wide':'drop wide')}
$('card').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b||b.disabled)return;const a=b.dataset.g,L=loadGames(),turn=(v,d,lo,hi)=>v+d<lo?hi:v+d>hi?lo:v+d,shut=()=>{SV=null;if(phase==='done'&&mode==='match')play?endCard():matchCard();else{$('card').hidden=true;menu()}};
 if(a==='open')return openStats(glog);if(a==='see')return openStats(L.find(g=>g.id===b.dataset.id));if(a==='shut')return shut();
 if(a==='save'){const g=SV?SV.g:glog;if(saveGames([...L,g]))return SV?statsCard():shut();return savedStats(L.length>=MAX_GAMES?'That’s '+MAX_GAMES+' saved, which is the most. Delete one, then save this one.':'There’s no room left on this device. Delete one, then save this one.')}
 if(a==='back')return SV.from==='end'?shut():savedStats();
 if(a==='del'){saveGames(L.filter(g=>g.id!==SV.g.id));return SV.from==='end'?shut():savedStats()}
 if(a==='moves'||a==='shots')SV.see=a;else if(a[0]==='w'){do SV.who=turn(SV.who,+(a[1]+1),0,SV.g.size*2-1);while(SV.who&&!SV.g.points.some(q=>q.players[SV.who]?.path.length))}else SV.pt=turn(SV.pt,+(a[1]+1),-1,SV.g.points.length-1);statsCard()});
/* Three kinds of card. 'drop' comes down from the logo like the app's own menu: 'game' puts Quit, Settings, and View beside the logo, and
   'end' is a game that's over, so only Quit. 'sheet' is View, along the bottom. 'pop' is a question over the planner. */
function card(h,look,on=''){$('card').className=look;$('cardIn').innerHTML=h;$('card').hidden=false;for(const b of $('nav').querySelectorAll('[data-a]'))b.classList.toggle('on',b.dataset.a===on)}
const back=at=>`<div class="back"><button ${at}>Back</button></div>`;
function ask(t,body){$('plan').hidden?card(back('data-a="stay"')+`<h2>${t}</h2>`+body,phase==='done'?'drop game end':'drop game'):card(`<div class="ptop"><h2>${t}</h2><button data-a="stay" aria-label="Close">${ic('close')}</button></div>`+body,'pop')}
function toMenu(){plog=eye=null;if(play){opt.size=wasSize;fitSize();save();play=null;watch=false}else if(mode==='match'&&!opt.race&&phase!=='done')keep();drill=brk=false;dress();menu();$('hud').classList.remove('rep');mode='demo';phase='demo';paused=false;$('card').hidden=true;$('hud').hidden=true;$('menu').hidden=false;spawn(true)}
function say(t,s,d=.9){msgEnd=T+d;const m=$('msg');m.textContent=t||'';if(s){const e=document.createElement('small');e.textContent=s;m.append(e)}}
function setPause(v){if(LANE){clearInput();return}if(NET)return netPause(v);if(v===paused)return;if(phase==='demo'||phase==='done')return;paused=v;clearInput();if(v)pauseCard();else{$('card').hidden=true;for(const a of downs)S.keys[a]=true}}
// Pause and its Settings drop down from the logo, like the app's own menu. The logo closes them.
const scoreLine=()=>[$('sy'),$('so'),$('sc')].filter(e=>!e.parentNode.hidden).map(e=>e.textContent).join(' · ');
const levelRow=()=>brk&&!opt.bopp?'':seg('div','Opponent',DIVS.map((d,i)=>[i,d.n]))+'<p class="nt">A new pick starts '+(brk?'on your next run':mode==='practice'?'as each player comes back in':play?'when you start it over':'on the next point')+'.</p>';
function pauseCard(){if(NET)return netCard();card('<div class="ptop"><h2>Paused</h2><span>'+scoreLine()+'</span></div><button class="go" data-a="resume">Keep playing</button>'+levelRow()+(play?line('again','Start it over','data-a="rerun"')+line('place',placed()?'Move the players':play.teach?'Change the breakouts':'Change the play',play.teach?'data-a="teach"':'data-a="edit"'):mode==='practice'&&!drill?line('place','Place the players','data-a="place"'):brk?line('again','Start over','data-a="again"'):mode==='match'?(onTeach?line('runs','Breakouts: '+runName(),'data-a="teach"'):'')+(!opt.race&&pts?line('finish','Finish the match','data-a="finish"'):''):'')+mapTogs()+(mode==='match'&&!play?waySegs()+learnSeg():'')+(brk&&!opt.bopp?'':oppSeg())+line('keys','Controller','data-a="pad"'),'drop game')} // the opps' paint and the controller are last, so on an iPhone held sideways only they're below the edge
function setCard(){card(back('data-a="viewok"')+'<h2>Settings</h2>'+gunSegs()+setSegs()+togBtn(['tilt','Turn to aim, tip to lean'])+'<p id="tn2" hidden>'+$('tn').textContent+'</p>'+setTogs()+'<p>'+$('by').innerHTML+'</p>','drop game','settings');$('cardIn').scrollTop=0}
/* Every layout, from a tap on its name in Plays: the one you were on, your other fields, then the built-in ones. */
function layoutCard(){card(`<div class="ptop"><h2>Layouts</h2><button data-l="" aria-label="Close">${ic('close')}</button></div><div class="gsv">${LAYOUTS.map((l,i)=>`<button class="prow" data-l="${i}" aria-pressed="${i===opt.layout}"><b>${esc(l.name)}</b></button>`).join('')}</div>`,'pop');const c=$('cardIn'),on=c.querySelector('[aria-pressed=true]');c.scrollTop=on?on.getBoundingClientRect().top-c.getBoundingClientRect().top-c.clientHeight/2:0}
$('card').addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(!b)return;$('card').hidden=true;if(b.dataset.l!=='')goLayout(+b.dataset.l)});
function goLayout(i){loadLayout(i);if($('plan').hidden)fitSize(true);save();if($('plan').hidden)spawn(true);else{planBg=null;planUI()}}
// View: v4.72's four sliders (Goldy, Jan 1: "Clearer on what can be done"), along the bottom, clear of the crosshair, and along the top in first person, clear of your marker too. A finger on the field still drags and pinches
function viewCard(){camF.clear();camG=null;clearTimeout(whyT);card('<div class="cv">'+viewSeg().replaceAll(' person','')+'<div class="done"><button class="rs" data-a="viewreset">Reset</button><button data-a="viewok">Done</button></div></div>'+shownSets().map(([k,n,a,b,f])=>`<label class="sl"><b>${n}</b><input type="range" data-r="${k}" min="${a}" max="${b}" step="${/^vw/.test(k)?1:b===1?.05:.1}"><output></output></label>`).join('')+'<output class="why" hidden>Lower the camera to get closer</output>','sheet game cam'+(opt.view3?'':' own'),'view');showSet();still3=0}
function snap(){return{p:P.filter(p=>!p.gone).map(p=>{const w=p.out&&p.wk||p,k=w!==p;return{i:p.i,bid:p.bid,side:p.side,lead:p.lead&&{...p.lead},x:w.x,y:w.y,lx:k?0:p.lx,ly:k?0:p.ly,a:w.a,pi:p.ai?0:barrel(px(p),py(p),p.ez).pitch,st:k?0:p.st,tall:p.tall,sunk:p.sunk,lift:p.lift,out:p.out,step:w.step,dive:p.dive,slide:p.slide,glide:p.glide,sT:p.sT,rise:p.rise,l0:p.l0,air:p.air,arc:p.arc,over:p.over,rl:p.rl,hd:handOf(p),cr:p.cr,tw:p.tw,sky:skyward(p),tk:k?0:p.tk||0,hk:p.hk,shot:T-p.lastFire,gun:p.gun,full:p.full,up:gunUp(),vx:w.vx,vy:w.vy}}),b:balls.map(b=>({o:b.o,x:b.x,y:b.y,z:b.z,s:b.s,tr:b.tr,off:b.off,ox:b.ox,oy:b.oy,oz:b.oz}))}}
let lastKill=[0,0],still=0;
// short calls from teammates, shown under the score
const NAME=[['You','Juno','Mako','Pepper','Dash'],['Blitz','Onyx','Rook','Viper','Zed']];let calls=[];
const nm=p=>p===P[0]&&!watch?'You':p.nick?(p.side?'Opp ':'')+p.nick:opt.size>1?NAME[p.side][p.i%opt.size]:p.side?'Opp':'You';
function call(p,s){if(phase!=='live'||calls.some(c=>c.say&&c.t>1.2))return false;note({w:nm(p)+':',s,t:2.8,c:p.side,say:1});return true}
function note(c){calls.unshift(c);calls.length=Math.min(calls.length,3)}
let pointT=0,combo=0,comboT=-9;
/* Off the break: everyone's marker starts down on the start box. It takes half a second to come up and line up, and nobody,
   you or the computer, can shoot until it has. Running isn't slowed. Situations start mid-point, so they skip it.
   0 is on the box, 1 is up and lined up. */
const GUNUP=.5,gunUp=()=>phase==='demo'||play&&play.kind!=='break'?1:phase==='look'||phase==='count'?0:phase==='live'?Math.min(1,pointT/GUNUP):1,
 // your own view: the marker comes up at the start of the countdown, so you see which hand it's in (Goldy, Dec 29). Shooting still waits for gunUp
 viewUp=()=>phase==='count'?Math.max(gunUp(),Math.min(1,phT/GUNUP)):phase==='live'?1:gunUp();
function tick(dt){toEye();if(netOn){netTick(dt);return}
 if(recapAt&&phase!=='recap'){startRecap();return}
 findHomes();prepare();phT+=dt;for(let i=calls.length-1;i>=0;i--)if((calls[i].t-=dt)<=0)calls.splice(i,1);for(let i=fx.length-1;i>=0;i--)if((fx[i].t-=dt)<=0)fx.splice(i,1);
 if((phase==='look'||phase==='count')&&!P[0].ai)P[0].hd=S.hd; // on the start box, holding beside the stick only switches your hand. Still holding at Go leans you out
 if((phase==='look'||phase==='count')&&P[0].box&&!P[0].ai)P[0].a=view.yaw,P[0].ez+=(tallAt(P[0],CE)-P[0].ez)*(1-Math.exp(-dt*15));
 if(phase==='look'){if(phT>2.2){phase='count';phT=0;cnt=4}return}
 if(phase==='count'){const n=countAt(phT);if(n!==cnt){cnt=n;if(n>0){say(''+n);sfx('beep')}else{phase='live';phT=0;say('Go!');sfx('buzzer')}}return}
 if(phase==='over'){if(phT>1.1){if(lastOut==='hit'&&rec.length>40&&!recapSeen){rep={f:Math.max(0,rec.length-165)};phase='replay';phT=0;say('Replay','Tap to skip');$('hud').classList.add('rep')}else after()}if(phT<.5){stepBalls(dt)}return}
 if(phase==='recap'){recapTick(dt);return}
 if(phase==='replay'){rep.f+=.5;if(rep.f>=rec.length-1)after();return}
 if(phase==='done')return;
 if(wonT>0&&phase==='live'&&(wonT-=dt)<=0){resetDrill();return}
 T+=dt;
 if(phase==='live'){matchT+=dt;pointT+=dt;guide(dt);if($('msg').firstChild&&T>msgEnd)say('')}
 for(const p of P){if(p.safe>0)p.safe-=dt;if(p.out&&p.resp>0&&(p.resp-=dt)<=0){const st=p.stats,ai=p.ai,m=p.m;if(ai&&phase!=='demo')for(const d of DIVS)for(const k in d)ai[k]=DIVS[level()][k]; /* practice has no next point, so a new level starts here */const q=mk(p.side,ai,p.i);Object.assign(p,q,{stats:st,m,bid:p.bid,tall:p.tall,safe:1.2});if(p===P[0])faceField();kit(p,m);if(p.home)goHome(p);else if(ai){ai.state='think';ai.stage=0;ai.mem=null;ai.path=null}}}
 {const me=P[0],sp=hyp(me.vx,me.vy);if(opt.size>1&&!me.out&&phase==='live'){if(sp<4)still+=dt;else if(sp>14&&still>.8){still=0;const m=cover(me,90);if(m)call(m,'Covering you, go!')}}}
 for(const p of P)if(p.out&&!p.gone&&!(p.resp>0)&&T-p.outT>.7)walkOff(p,dt);if(big()&&(spotT-=dt)<=0){spotT=1;spot()}
 for(const p of P){p.x0=px(p);p.y0=py(p)}ride(0);
 tk++;for(const p of P)if(!p.out&&(tk+p.i)%2===0)for(const e of P)if(e.side!==p.side)p.eyes[e.i]=canSee(p,e);hearCalls();
 for(const p of P)if(!p.ai)yours(p,dt);for(const p of P)if(p.ai)share(p,dt);const cs=P.map(p=>p.ai?LANE?null:think(p,dt):human(p));if(gunUp()<1)for(const c of cs)if(c){c.want=c.fire;c.fire=false}if(offBreak())P.forEach((p,i)=>{if(p.ai&&cs[i]&&!p.out)passBy(p,cs[i])});P.forEach((p,i)=>cs[i]&&step(p,cs[i],dt));for(const p of P)if(!p.out)tuck(p,dt);stepBalls(dt);
 for(const e of P)if(e.side){if(P.some(p=>!p.side&&!p.out&&p.eyes[e.i])&&!e.out){e.visT=.45;e.last={x:px(e),y:py(e),t:T}}else e.visT-=dt}
 if(recapAt){startRecap();return}
 if(phase!=='live')return;
 rec.push(snap());if(rec.length>RCP.len)rec.shift();if(plog&&pointT>=logAt){logAt+=.2;logSee();learnt(.2)}
 if(mode==='match'){clock-=dt;for(const p of P)if(!p.out&&hitsBox(p)){endPoint(p.side,'box');return}if(play){if(clock<=0)endPoint(-1,'time')}else if(!opt.race)clock+=2*dt;else if(clock<=0&&!extra){clock=0;if(score[0]!==score[1])endPoint(-1,'time');else{extra=true;sfx('beep');say('Time is up','Next point wins',1.8);hudTick(true)}}}
 else{clock+=dt;if(brk)brkTick(dt);else if(drill&&clock>=60){sfx('horn');endMatch()}}}
let cnt=4;const hitsBox=p=>{const[x,y]=boxAt(1-p.side,1.35);return hyp(p.x-x,p.y-y)<5.8};
/* When you get hit: the point holds still, the view pulls back over a dark field, and the last 3 seconds play
   back fast. The last moment, with the shot that got you, runs slow. Then the point carries on from right where it stopped, so
   you miss nothing. A tap skips it. */
const RCP={len:180,fast:3.1,slow:.3,last:54,zoom:.9,hold:1};let recapAt=null,recap=null,recapSeen=false;
function startRecap(){const R=recapAt,m=$('msg');recapAt=null;rec.push(snap());if(rec.length>RCP.len)rec.shift();recapSeen=true;clearInput(true);S.lens=.45;fx.length=0;
 // by the last picture you are already the next teammate, so the hit body is still marked as you
 const h=rec.slice(),z=h.length-1;h[z]={...h[z],p:h[z].p.map(p=>({...p,i:p.bid===R.v?0:p.i||-1}))};
 recap={...R,h,f:0,t:0,hold:0,back:phase,was:phT,msg:m.innerHTML,left:msgEnd-T,from:third()?{x:cam.position.x,y:cam.position.z,z:cam.position.y,yaw:Math.atan2(cam.f[1],cam.f[0]),pitch:cam.rotation.x}:S.from&&!P[0].out?S.from:{x:px(P[0]),y:py(P[0]),z:P[0].ez,yaw:view.yaw,pitch:view.pitch}};
 phase='recap';say('','');$('hud').classList.add('rep')}
const recapSlow=()=>recap.f>=recap.h.length-1-RCP.last;
function recapTick(dt){const r=recap,end=r.h.length-1;r.t+=dt;if(r.t<RCP.zoom)return;if(r.f<end){r.f=Math.min(end,r.f+(recapSlow()?RCP.slow:Math.min(RCP.fast,Math.max(RCP.slow,end-RCP.last-r.f))));if(r.f>=end)sfx('hit')}else if((r.hold+=dt)>RCP.hold)endRecap()}
function endRecap(){const r=recap;recap=null;for(const a of downs)S.keys[a]=true;phase=r.back;phT=r.was;$('hud').classList.remove('rep');$('msg').innerHTML=r.msg;msgEnd=T+Math.max(1.2,r.left);S.lens=0;still3=0;hudTick(true)}
// everyone and all the paint at one moment, in between recorded pictures so slow motion stays smooth
function recapNow(){const r=recap,i=Math.min(r.h.length-1,r.f|0),k=r.f-i,a=r.h[i],b=r.h[i+1]||a;return{k:b===a?1:k,b:b.b,p:b.p.map(q=>{const o=a.p.find(p=>p.bid===q.bid);if(!o||hyp(o.x-q.x,o.y-q.y)>4)return q;const m=(u,v)=>u+(v-u)*k;return{...q,x:m(o.x,q.x),y:m(o.y,q.y),tk:m(o.tk||0,q.tk||0),lx:m(o.lx,q.lx),ly:m(o.ly,q.ly),a:o.a+adiff(q.a,o.a)*k,step:m(o.step,q.step),dive:o.dive>0&&q.dive>0?m(o.dive,q.dive):q.dive,slide:o.slide>0&&q.slide>0?m(o.slide,q.slide):q.slide}})}}
function after(){rep=null;$('hud').classList.remove('rep');say('');if(play)endPlay();else if(opt.race&&(Math.max(...score)>=opt.race||clock<=0&&score[0]!==score[1]))endMatch();else newPoint()}

/* ---------- looking, aiming, and running ---------- */
const view={yaw:0,pitch:0},S={m:null,looks:new Map(),fire:new Set(),dive:false,rel:false,peek:false,zoom:false,keys:{},hold:null,lookT:9,aimT:9,held:0,slow:1,fly:0,from:null,lens:0,post:null,hd:1,mark:0,moved:0,lt:null};
const ZOOM=2.3;
/* The crosshair is the exact middle of the screen in your own view, and CROSSY down it in third person (crossY), always. That spot is "the middle" below. It checks nothing, and nothing but you turns your aim (Goldy, Dec 31: "it STAYS IN THE FUCKING MIDDLE", and "The
   game does not guess."), but for the cross-handed turn. Your paint comes straight out of your barrel, along it, and falls from there like real paint ("because physics is a fucking
   thing"), so you aim up for long shots yourself. The barrel you see is on that same line, in both views, and it points at a spot in the middle of the screen. Your eye is OVER it,
   like looking down the top of a real marker. In your own view that spot is MEET ft straight out.
   In third person the camera is wherever you set it ("My eyeball doesn't have to align with it... as long as the gun shoots at the target"). Your barrel points at whatever is in the
   middle of the picture (barrel, which Goldy picked after playing both), with nothing added for drop, leading, or opponents. What the camera itself looks at (aimAt) comes only from your
   settings, your eye's height, and how far up or down you look, so nothing on the field ever moves the crosshair or turns your view. */
const MEET=80,OVER=.14,OVER3=.04,FAR3=95,/* how far down the screen the crosshair is in third person, at every setting and pose: where v4.72 had it at Goldy's own view (they picked it over the exact middle, Jan 1) */CROSSY=.34,SPOT=3.1,OUT3=28,soft=x=>x>30?x:Math.log1p(Math.exp(x));
/* Where the barrel's line starts: about 1.7 inches under your eye, and half an inch in third person, where you aren't looking over the marker. It used to be 2, and leaned out at a bunker
   you could just see over, the top of it stopped your paint with the crosshair in the clear (6 of 38 tries in your own view, 11 in third person; none now). Lined up in your
   own view, your eye is right over the barrel, with the hopper tipped INWARD out of the way, zoomed or not (Goldy picked Tip-E over the side of the marker, Jan 1). */
const own=()=>!third()||eyeOn,bore0=()=>own()?OVER:OVER3,under=(x,y,z,yaw,pitch)=>{const o=bore0(),h=Math.sin(pitch)*o;return[x+h*Math.cos(yaw),y+h*Math.sin(yaw),z-Math.cos(pitch)*o]};
// how much the barrel tips up to meet the crosshair's line
const tipUp=()=>Math.atan(bore0()/MEET);
// how far behind you the camera sits, and how high, before anything lifts it
const back3=(pitch,d=far3())=>d*Math.cos(pitch*.6),high3=(z,pitch,d=far3())=>Math.max(1.3,z+(5.35-Math.min(5.35,z))*.5+opt.vh-Math.sin(pitch)*d*.45);
/* Set high and close, the camera used to tip down to keep you in the picture (v4.97). The middle is the crosshair now, so it backs up instead, only as far as it takes to have your head
   7/10 of the way down the lower half when you stand and look level. That comes from your settings alone, never from the field. */
let far3K='',far3D=0;function far3(){const k=[opt.vd,opt.vh,opt.vw,tall].join();if(k===far3K)return far3D;far3K=k;const ez=EYE[0],top=Math.tan((fovs()+opt.vw)*DEG/2),lim=top*.7,tip=Math.atan((1-2*CROSSY)*top),ok=d=>{const y=high3(ez,0,d),a=aimAt3(ez,0,d);return Math.tan(Math.atan((y-6)/d)-Math.atan((y-a.z)/(a.s+d))-tip)<=lim};
 let a=opt.vd,b=30;if(!ok(a)){for(let i=0;i<16;i++){const c=(a+b)/2;ok(c)?b=c:a=c}a=b}return far3D=a}
/* Where the third-person camera looks, from your eye: s ft out, and z high, about the middle of a standing player (SPOT). The camera's middle line runs to FAR3 ft out
   along your look. The spot is lower for a low camera, when you're down, and close in, so paint aimed at the turf doesn't sail over it. Looking level or up, it stays within 140 ft. */
const aimAt=(ez,pitch)=>own()?{pitch,lift:tipUp()}:aimAt3(ez,pitch);
function aimAt3(ez,pitch,d){const D=back3(pitch,d),y=high3(ez,pitch,d),m=(y-ez-Math.sin(pitch)*FAR3)/(Math.cos(pitch)*FAR3+D),at=t=>{const r=140/(1+.2*soft((m/(y-t)*140-1)/.2));return[1.2*soft((r-D)/1.2)+.3,y-m*r]};
 const t=SPOT*1.15*ez/(ez+.8)/(1+(3.4/y)**3),[n]=at(t),k=n*n/(n*n+900),[s,z]=at(t*(k+(1-k)*.8*ez/(ez+1.2)));
 return{pitch:Math.atan2(z-ez,s),lift:Math.atan(OVER3/hyp(s,z-ez)),s,z}}
/* Zoomed in from third person, it's your own view, all of it (Goldy, Dec 31: "When I zoom in from third person, it should switch to first person"). view.pitch is which way your own eye
   looks then, so your thumb and your paint work just like in your own view. Going in, your eye turns to the spot that was in the middle, and coming back out the camera is set to have
   the spot you're looking at in the middle, so nothing under the crosshair jumps. spot is how far out it is. out is where that spot is from the camera's own look, kept in the middle
   until the camera is all the way back. was is how you looked as you went in: if you didn't move or look around, that's just how you come back. */
let eyeOn=false,eyeIn={pitch:0,yaw:0,spot:MEET,was:null,out:null};
function toEye(){const on=third()&&S.zoom&&phase==='live'&&!P[0].out&&S.fly<=0;if(on===eyeOn)return;const{x0:x,y0:y,ez:z}=P[0];
 if(on){const a=barrel(x,y,z);eyeIn={pitch:view.pitch,yaw:view.yaw,spot:0,was:null,out:null};
  eyeIn.spot=Math.max(.5,a.s||MEET);view.yaw=a.yaw;view.pitch=a.pitch;eyeIn.was=[view.yaw%TAU,view.pitch,x,y,z,a.yaw,a.pitch];eyeOn=true;return}
 let e=view.pitch,w=view.yaw;const o=eyeIn.was;eyeOn=false;if(!third())return;let d=eyeIn.spot;
 if(o&&Math.abs(adiff(w,o[0]))+Math.abs(e-o[1])<1e-6&&hyp(x-o[2],y-o[3],z-o[4])<.1){view.yaw=eyeIn.yaw;view.pitch=eyeIn.pitch;w=o[5];e=o[6]}
 else{const q=spotOn([x,y,z],[Math.cos(w)*Math.cos(e),Math.sin(w)*Math.cos(e),Math.sin(e)],x,y);d=Math.max(1,hyp(q[0]-x,q[1]-y));w=Math.atan2(q[1]-y,q[0]-x);e=Math.atan2(q[2]-z,d);const X=x+Math.cos(w)*d,Y=y+Math.sin(w)*d,Z=z+Math.tan(e)*d;
  // the look that puts that spot in the middle of the camera, and the nearest one to how you looked before if there are two
  const miss=v=>{const c=camAt(x,y,z,w,v,1,true);return c[2]+Math.tan(c[4])*hyp(X-c[0],Y-c[1])-Z};let best=eyeIn.pitch,m=1e9;
  for(let v=-1.15,l=miss(v);v<1.1;v+=.01){const n=miss(v+.01);let a=v,b=v+.01;if(l*n<=0)for(let i=0;i<20;i++){const c=(a+b)/2;miss(c)*l>0?a=c:b=c}const k=Math.abs(miss(b)),r=k<.02?Math.abs(b-eyeIn.pitch)*1e-3:k;if(r<m){m=r;best=b}l=n}
  view.pitch=best;for(let i=0;i<4;i++){const c=camAt(x,y,z,view.yaw,best,1,true);view.yaw+=adiff(Math.atan2(Y-c[1],X-c[0]),c[3])}}
 eyeIn.out={s:d,yaw:adiff(w,view.yaw),pitch:e-aimAt(z,view.pitch).pitch}}
function faceField(){eyeOn=false;eyeIn.out=null;view.yaw=view.pitch=0;S.hold=null;S.peek=S.zoom=false;S.fly=0}
// keep: a thumb that's still down keeps running or leaning, so one held through the replay works the moment the next point starts
function clearInput(keep){const m=S.m,l=S.lt;S.lift=-1e9;S.m=S.move=null;S.looks.clear();S.fire.clear();S.dive=S.rel=false;S.lt=null;S.keys={};if(keep===true){S.m=m;S.lt=l}}
const firing=()=>S.fire.size>0||!!S.keys.f;
/* Aiming: your thumb is down on the view for more than a tap, or your mouse moves, until half a second after. Turning the device doesn't count, or your hands' own shake would keep it on. */
function aiming(dt){S.held=S.looks.size?S.held+dt:0;S.aimT=S.held>.12?0:S.aimT+dt;return S.aimT<.5}
// The mouse turns you the same amount for the same distance, however fast it goes, so your hand can learn it
function mouseLook(dx,dy){const k=.0022*opt.ms*S.slow/(S.zoom?ZOOM*.85:1);turn(sign('lookX')*dx*k,-sign('lookY')*dy*k);S.lookT=S.aimT=0}
// turning: a slow drag is precise, a quick flick turns you around
function look(dx,dy,ms){const v=hyp(dx,dy)/Math.max(4,ms),k=.0046*[.62,1,1.55][opt.look]*(1+clamp((v-.5)*.9,0,1.1))*S.slow/(S.zoom?ZOOM*.85:1);turn(sign('lookX')*dx*k,-sign('lookY')*dy*k*.75);if(hyp(dx,dy)>.4)S.lookT=0}
function turn(a,b){view.yaw=(view.yaw+a)%TAU;view.pitch=clamp(view.pitch+b,-1.15,1.1)}
const eyeSees=(p,e)=>sees(px(p),py(p),p.ez,px(e),py(e),topOf(e)*.86)||sees(px(p),py(p),p.ez,px(e),py(e),topOf(e)*.5);
// where the barrel has to point to land a shot: up for drop, ahead of a runner, and back against your own running. Only aim help uses it
function lay(p,e){const x=px(p),y=py(p),z=p.ez-bore0();let tx=px(e),ty=py(e),d=hyp(tx-x,ty-y);for(let i=0;i<3;i++){const t=flight(d,vel(p));tx=px(e)+(e.sx||0)*t;ty=py(e)+(e.sy||0)*t;d=Math.max(2,hyp(tx-x,ty-y))}const a=Math.atan2(ty-y,tx-x);return{ay:a-((p.sy||0)*Math.cos(a)-(p.sx||0)*Math.sin(a))/vel(p),ap:Math.atan2(topOf(e)*.62-z+drop(d,vel(p)),d)}}
function toOpp(p,e){const dx=px(e)-px(p),dy=py(e)-py(p),d=Math.max(2,hyp(dx,dy));return{d,yaw:Math.atan2(dy,dx),pitch:Math.atan2(topOf(e)*.64-p.ez+bore0(),d),w:Math.atan(1.1/d),...lay(p,e)}}
/* Aim help: Off, Some, or Lots, as it was in v4.97 (Goldy, Dec 31: "The old one was just fine", and "I just wanted it to turn everything off when I turned everything off"). It starts on Off,
   and Off leaves here on the first line, so none of it runs. It never picks anyone: it only starts once your own thumb (or tilt) puts the crosshair on an opponent, it follows only that
   one, and it lets go when they hide, get out, or you look away. It never shoots, and the crosshair stays in the middle: it turns you, as your thumb would. */
function aimHelp(p,dt){S.lookT+=dt;S.slow=1;const h=opt.help;if(!h||p.out){S.hold=null;return}
 for(const q of P){const k=Math.min(1,dt*8);q.sx=(q.sx||0)+(q.vx-(q.sx||0))*k;q.sy=(q.sy||0)+(q.vy-(q.sy||0))*k} // steadied speeds
 // which way the barrel points, and how far it turns for a turn of yours: in third person the camera looks down on it, so they aren't the same
 const up=v=>{const a=aimAt(p.ez,v);return a.pitch+a.lift},now=()=>{const a=barrel(px(p),py(p),p.ez);at=a.pitch+a.lift};let at;now();const per=Math.max(.3,(up(view.pitch+.002)-up(view.pitch-.002))/.004),nudge=(a,b)=>{turn(a,b/per);now()};
 const cone=[0,1.5,2.6][h]*DEG,aim=o=>hyp(adiff(o.ay,view.yaw),(o.ap-at)*.7),off=o=>Math.min(aim(o),hyp(adiff(o.yaw,view.yaw),(o.pitch-at)*.7));
 if(S.hold){const H=S.hold,e=P[H.i],o=toOpp(p,e);H.lost=!e.out&&eyeSees(p,e)?0:H.lost+dt;
  if(e.out||H.lost>.35||off(o)>o.w+cone*2.2)S.hold=null;
  else if(!H.lost){const k=[0,.6,.94][h];nudge(adiff(o.ay,H.yaw)*k,(o.ap-H.pitch)*k*.8);
   if(!S.looks.size||firing()){const r=Math.min(1,dt*[0,1.4,3.4][h]);nudge(adiff(o.ay,view.yaw)*r,(o.ap-at)*r)}
   S.slow=off(o)<o.w+cone?[1,.6,.42][h]:.8;H.d=o.d}
  H.yaw=o.ay;H.pitch=o.ap}
 if(!S.hold&&S.lookT<.12){let b=null,bo=1e9;for(const e of P)if(e.side&&!e.out){const o=toOpp(p,e),f=off(o);if(f<o.w+cone&&f<bo&&eyeSees(p,e)){b={i:e.i,yaw:o.ay,pitch:o.ap,d:o.d,lost:0};bo=f}}S.hold=b}}
const LEANGO=.6;
// how far a thumb can go that way before the screen ends. A touch near the side of the circle has less room than a full push takes, so there, all of it is a full push
const toEdge=(o,x,y)=>Math.min(x<0?(o.ox-8)/-x:x>0?(W-8-o.ox)/x:1e9,y<0?(o.oy-8)/-y:y>0?(H-8-o.oy)/y:1e9);
function human(p){S.moved=hyp(p.vx,p.vy)>4?S.moved+1/60:0;const up=p.slide>0&&(!p.low||p.can);const mv=up?null:S.move;if(!up)S.move=null;if(mv&&mv.k==='rise')crouch();const run15=hyp(p.vx,p.vy)>=15;const c={mx:0,my:0,aim:null,fire:false,dive:!!mv&&mv.k==='dive',slide:mv&&mv.k==='slide'?mv.a:null,go:mv?mv.a:null,prone:!!mv&&mv.k==='prone',reload:S.rel,duck:opt.duck,peek:false,lean:0,pop:null,far:1,soft:false,tip:false},tapped=S.dive;S.dive=S.rel=false;
 if(S.fly>0){S.fly-=1/60;c.aim=p.a;c.dive=c.reload=c.peek=false;c.slide=null;S.post=null;c.on=!!S.m||keyWay().some(k=>k);return c}
 let r=0,f=0;const R=stickR;if(S.m&&S.m.rest&&hyp(S.m.x-S.m.rest[0],S.m.y-S.m.rest[1])>R*.3)S.m.rest=null;if(S.m&&!(S.m.rest&&(p.prone&&!S.m.slow||p.slid))){const dx=S.m.x-S.m.ox,dy=S.m.y-S.m.oy,d=hyp(dx,dy);if(d>R*.14){const k=Math.min(S.m.rest?.6:1,d/Math.min(R*.85,Math.max(R*.3,toEdge(S.m,dx/d,dy/d))));r=dx/d*k;f=-dy/d*k}}
 // Leaned out, your feet stay put (Goldy, Dec 30: "if i’m leaning, i shouldn’t move around either"), until you push the stick past LEANGO. That's a run, and it ends the lean.
 // Shooting leans you out too, but there a push you'd already begun keeps you moving.
 if(!r&&!f)S.steer=false;else if(hyp(r,f)<=LEANGO&&(p.tx||p.ty||p.liftTo)&&(tilt.lean||S.post||!S.steer))r=f=0;else S.steer=true;
 const K=S.keys,[kx,ky]=keyWay();if(kx||ky){const l=hyp(kx,ky)*(K.shift?2:1);r=kx/l;f=ky/l}
 // After a slide you're down on a knee. Keep pushing and you move in a crouch. Let the stick go back to the middle, and the next full push gets you up to sprint.
 // After a slide cancel, the lift that made the tap doesn't count (slid 3): the first push is a crouch. During the slide only a second tap or the button stands you up: a push could be the start of a flick, and a flick is always a slide or a dive that way (Goldy, Dec 30).
 if(p.slid){const push=kx||ky||S.m&&hyp(S.m.x-S.m.ox,S.m.y-S.m.oy)>R*.14;if(!p.low||p.prone)p.slid=0;else if(p.slid===3){if(push)p.slid=1}else if(!push)p.slid=2;else if(p.slid===2&&p.slide<=0&&hyp(r,f)>.72)crouch()}
 // The Dive button, or Space: at a sprint, or with the stick pushed, you dive that way (from a crouch, at least halfway, because a resting thumb is never quite centered). Standing still, you dive where you're looking. Crouched, leaning, or right up against something, you lie down where you are.
 if(tapped){const a=view.yaw;if(run15||hyp(r,f)>(p.low?.49:.15)||!p.low&&!S.lt&&!keyLean()&&clearTo(p,p.x+Math.cos(a)*5,p.y+Math.sin(a)*5))c.dive=true;else c.prone=true}
 /* Post Up (S.peek) only holds a lean. While it's on, you stay out where you were left, by your thumb, a tip, or Shoot, until you
    run, slide, or dive. While it's off, letting go brings you back in. The side you lean out picks your hand, and it stays (Goldy, Dec 29).
    A controller's bumper is the exception: let go and you come in, Post Up or not (padOut), and a shot still going then doesn't keep you out.
    Moving ends a tip's lean right away, and however you hold the device by then is the new center. */
 {if(hyp(r,f)>.5||p.dive>0||p.slide>0)center();const kl=hyp(r,f)<=.5?keyLean():0,L=S.lt?S.lt.up?{up:true,k:S.lt.k}:{s:S.lt.s,k:S.lt.k,h:S.lt.h,edge:true}:kl?{s:kl,k:1}:tilt.on&&tilt.lean?{s:tilt.lean,k:1,tip:true}:null,hold=S.peek&&hyp(r,f)<=.5&&!c.dive&&c.slide==null;if(L&&!L.up)S.hd=L.h||L.s;p.hd=S.hd;
  const held=!!S.lt&&S.lt.id==='pad',was=S.padOut;S.padOut=held||was&&firing();S.post=!hold||was?null:!L?S.post:L.k>(L.edge?1.02:.1)&&!held?L:null;const l=L||S.post;if(l&&l.up)c.pop=l.k;else if(l){c.lean=l.s;c.far=l.k;c.tip=!!l.tip;c.edge=!!l.edge;c.soft=!!(S.lt||kl||S.post)}c.peek=hold&&!was&&p.pst!=null&&!!(p.tx||p.ty||p.pop>=0)}
 if(f<0)f*=.8;
 if(tilt.y||tilt.p){turn(tilt.y,tilt.p);tilt.y=tilt.p=0}
 aimHelp(p,1/60);const a=p.a=view.yaw,cs=Math.cos(a),sn=Math.sin(a);c.mx=cs*f-sn*r;c.my=sn*f+cs*r;c.aim=a;c.fire=firing();c.dry=padDry();return c}
// You got hit: you carry on as the closest teammate, and they take your place on the sideline
function takeOver(e){let m=null,bd=1e9;for(const p of P)if(!p.side&&!p.out){const d=hyp(p.x-e.x,p.y-e.y);if(d<bd){bd=d;m=p}}S.lens=1;S.peek=S.zoom=false;S.lt=null;S.hold=null;if(!m)return e;
 S.from={x:px(e),y:py(e),z:e.ez,yaw:view.yaw,pitch:view.pitch};
 for(const k of new Set([...Object.keys(e),...Object.keys(m)]))if(!['i','ai','stats','side','gun','full','idle'].includes(k))[e[k],m[k]]=[m[k],e[k]];
 e.safe=2.2;S.fly=1.25;e.ez=tallAt(e,CE);e.pst=null;view.yaw=view.pitch=0;return m}

/* Tilt: turning the device turns your aim by the same amount, on top of your thumb.
   Tipping it sideways, like a steering wheel, leans you out that side, at a bunker or in the open. Tipping back brings you in.
   You're tucked in unless you tip on purpose (Goldy, Dec 29), so there's no fixed level. tilt.tip is how far you've tipped from the
   center, and the center drifts to however you hold it, unless you're leaned out. Moving, or a tap on the stick, centers it at once.
   Only a real tip counts: gravity has to swing across the screen and the screen has to spin by the same amount. Turning to aim while
   you lean back does just one of those.
   Browsers only share motion after a tap and a yes. */
const tilt={y:0,p:0,q:null,r:null,w:null,dw:0,dz:0,t0:0,tip:0,top:0,low:0,last:0,lean:0,on:false,seen:false,at:null};
const TILT={out:10,in:6,drift:1.5}; // degrees to lean out, degrees to come back in, and seconds for the center to follow your hold
function center(){tilt.tip=tilt.dw=tilt.dz=tilt.top=tilt.low=tilt.last=tilt.lean=0}
// w: which way is down on the screen, and z: how far the screen spun, both in degrees clockwise, added up over a twentieth of a second
function tipBy(w,z,t){const k=tilt;if(k.w!=null){let d=w-k.w;d-=360*Math.round(d/360);k.dw+=d;k.dz+=z}k.w=w;const ms=t-k.t0;if(ms<50)return;k.t0=t;
 const d=k.dw*k.dz>0?Math.sign(k.dw)*Math.min(Math.abs(k.dw),Math.abs(k.dz)):0;k.dw=k.dz=0;k.tip+=d;
 // back in at half of your farthest tip, so you don't have to find level again
 if(k.lean){const a=k.tip*k.lean;k.top=Math.max(k.top,a);if(a<Math.max(TILT.in,k.top/2)){k.last=k.lean;k.low=Math.max(0,a);k.lean=0}return}
 k.tip*=Math.exp(-Math.min(ms,250)/1000/TILT.drift);const s=Math.sign(k.tip),a=Math.abs(k.tip);if(s===k.last)k.low=Math.min(k.low,a);else k.low=0;
 if(a>TILT.out&&a>k.low+TILT.out*.8){k.lean=s;k.top=a}}
function onTilt(e){if(e.beta==null||e.gamma==null)return;tilt.seen=true;const h=DEG/2,a=(e.alpha||0)*h,b=e.beta*h,g=e.gamma*h,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g);
 const A=((screen.orientation&&screen.orientation.angle)??window.orientation??0)*DEG,ux=-Math.cos(A)*Math.cos(2*b)*Math.sin(2*g)-Math.sin(A)*Math.sin(2*b),r=Math.asin(clamp(-ux,-1,1))/DEG,dr=tilt.r==null?0:r-tilt.r;tilt.r=r;
 const q=[ca*cb*cg-sa*sb*sg,ca*sb*cg-sa*cb*sg,ca*cb*sg+sa*sb*cg,ca*sb*sg+sa*cb*cg],o=tilt.q,t=e.timeStamp;tilt.q=q;q.t=t;
 const live=phase==='live'&&!paused&&S.fly<=0;if(!live)center();if(!o)return;
 // small rotation since the last reading, in the device's own axes
 const s=Math.sign(o[0]*q[0]+o[1]*q[1]+o[2]*q[2]+o[3]*q[3])||1,rx=2*s*(o[0]*q[1]-o[1]*q[0]-o[2]*q[3]+o[3]*q[2]),ry=2*s*(o[0]*q[2]+o[1]*q[3]-o[2]*q[0]-o[3]*q[1]),rz=2*s*(o[0]*q[3]-o[1]*q[2]+o[2]*q[1]-o[3]*q[0]);
 {const vx=ux,vy=Math.cos(A)*Math.sin(2*b)-Math.sin(A)*Math.cos(2*b)*Math.sin(2*g);tipBy(Math.atan2(-vx,hyp(vy,.2))/DEG,-rz/DEG,t)}
 if(!live)return;const dt=Math.max(.004,(t-o.t)/1000),n=hyp(rx,ry);if(n>.4||n/dt<.9*DEG)return; // hand shake is ignored
 const k=1.5*S.slow/(S.zoom?ZOOM*.7:1)*(Math.abs(dr)*DEG>1.2*n?.2:1); // a sideways tip barely moves the aim
 tilt.y-=(rx*Math.sin(A)+ry*Math.cos(A))*k;tilt.p+=(rx*Math.cos(A)-ry*Math.sin(A))*k;if(n/dt>4*DEG)S.lookT=0}
async function startTilt(){if(tilt.on)return true;try{
  const D=window.DeviceOrientationEvent,M=window.DeviceMotionEvent;let ask=null;
  const f=D&&D.requestPermission?D:M&&M.requestPermission?M:null;if(f)ask=await f.requestPermission();if(ask&&ask!=='granted')throw 0;
  // Some browsers share motion only with the page around this one
  for(const w of new Set([window,parent])){(tilt.at=w).addEventListener('deviceorientation',onTilt);await new Promise(f=>setTimeout(f,1000));if(tilt.seen)break;w.removeEventListener('deviceorientation',onTilt)}if(!tilt.seen)throw 0;return tilt.on=true}
 catch(e){stopTilt();return false}}
function stopTilt(){if(tilt.at)tilt.at.removeEventListener('deviceorientation',onTilt);tilt.on=tilt.seen=false;tilt.q=tilt.r=tilt.w=null;tilt.t0=0;center();tilt.y=tilt.p=0}

/* Where a thumb lands decides what it does until it lifts, everywhere, on the start box too (Goldy, Dec 31: "if my thumb hits in the circle, it's running!",
   "if it touches outside initially, it's snapping!"). Running never turns into a lean, or a lean into running, wherever the thumb slides.
   The circle wins over anything else touching, like a palm, and a second touch near the stick does nothing. It never turns your view. */
function pdown(e){audio();const skip=phase==='replay'||phase==='recap';if(phase==='replay')after();else if(phase==='recap'&&!paused&&recap.t>.5)endRecap();
 const x=e.clientX,y=e.clientY,on=onStick(x,y);if(skip&&!on||$('hud').hidden||paused||e.pointerType==='mouse'&&canLock())return;e.preventDefault();
 const h=stickHome(),busy=S.m||S.lt,top=onTop(x,y),left=top||nearBar(x,y)||(x<W*(tall?.45:.42))===h[0]<W/2;
 if(on?!S.m||S.m.far<10:left&&!busy){if(!on&&top){S.lt={id:e.pointerId,up:true,k:1,on:0,edge:1e9};popMove(S.lt,x,y);return}
  if(!on&&opt.sideLean){const s=x<h[0]?-1:1;S.hd=s;S.lt={id:e.pointerId,s,h:s,k:1,F:btnSpot('bF')};leanTo(S.lt,x);return}
  S.lt=null;S.m={id:e.pointerId,ox:x,oy:y,x,y,t:e.timeStamp,far:0,on:on&&!skip,tr:[[x,y,e.timeStamp]]}}else if(!on&&!(left&&hyp(x-h[0],y-h[1])<stickR*2.6))grab(e)}
const grab=e=>S.looks.set(e.pointerId,{x:e.clientX,y:e.clientY,t:e.timeStamp});
/* Hold outside the Run stick's circle, anywhere on the field, to bring your marker up on that side, and let go to put it away. Slide the thumb away from the stick to come out, as far
   as you slide, or toward it to ease back in. Where you touch down doesn't matter: only the slide from there counts, after the first STILL px, so a tap never moves you, and it's the same slide for the same lean.
   Only sideways counts, so how high you hold your thumb doesn't matter.
   Keep holding and slide across the stick to lean out the other side with your marker still in the same hand, for a quick shot
   that way (Goldy, Dec 30). h is that hand, and s the side you're out on. Let go, and your next lean picks the hand again.
   SWEEP is how far your thumb goes, in px, from tucked in to all the way out, .025 ft for each (AC's numbers), or as much of it as the screen has room for, but never under 30 px, so a touch by the edge can't throw you out.
   Toward Shoot, the room ends where your two thumbs would meet (an upright iPhone). F is where Shoot was when you touched down. */
const STILL=5,SWEEP=128;
// the iPhone's edges beside the picture count as room, because a finger can keep going there
const beside=()=>PHONE?clamp(((W>H?Math.max:Math.min)(screen.width,screen.height)-W)/2,0,80):0;
function leanMove(e){const o=S.lt;if(o.up)return popMove(o,e.clientX,e.clientY);const u=(e.clientX-stickHome()[0])*o.h;o.s=u<0?-o.h:o.h;leanTo(o,e.clientX)}
// how far out a touch is, measured where the bar, r from the middle, bends past it, and above or below the bar, from the middle
const LINE=12,nearBar=(x,y)=>{const b=barAt(x<stickHome()[0]?-1:1);return opt.sideLean&&barOut(x,y,b)<b+LINE+8};
function leanTo(o,x){const q=Math.abs(x-stickHome()[0]),own=o.s===o.h,from=own?o.from??=q:stickR,F=o.F,meet=F&&Math.abs(F.y-stickHome()[1])<F.h/2+40?(F.x-stickHome()[0])*o.s-46:0,room=Math.min(meet>0?meet:1e9,(o.s<0?stickHome()[0]:W-stickHome()[0])+beside()-6)-from;
 const span=clamp(room,30,SWEEP+STILL),still=Math.min(STILL,span/3);o.k=1+clamp((q-from-still)/(span-still),0,1)}
// The short line on top is the same touch, turned to go up. A thumb that lands between it and the lines beside it goes to the nearest one, and it does that until it lifts.
function popMove(o,x,y){const[X,Y]=stickHome(),b=topBar();slid(o,y<Y?barOut(X+Y-y,Y+x-X,b):0,b,Y-4)}
const topBar=()=>Math.min(barAt(-1),barAt(1)),onTop=(x,y)=>{const[X,Y]=stickHome(),u=Y-y;return opt.sideLean&&u>0&&Math.abs(Math.atan2(x-X,u))<(HP-SIDEW+TOPW)/2&&hyp(x-X,u)<topBar()+stickR};
// On the line you're just clear (LINE is how wide that touch is), and past it you go farther. A touch that starts past it is only just clear too
function slid(o,q,b,room){const R=stickR,line=b+Math.min(LINE,(room-b)*.5);
 if(q>=b)o.on=1;else if(q<b-3)o.on=0;o.edge=Math.max(line,Math.min(o.edge,q));
 o.k=!o.on?clamp((q-R*.5)/(R*.5),0,1):q<=o.edge?CLEAR:Math.min(2,CLEAR+(2-CLEAR)*(q-o.edge)/clamp(room-o.edge,6,R*.7))}
function barOut(x,y,r){const h=stickHome(),a=Math.abs(x-h[0]),b=Math.abs(y-h[1]),d=Math.min(b,r*.8),q=a+r-Math.sqrt(r*r-d*d);return b>d?Math.max(q,hyp(a,b)):q}
function pmove(e){if(S.lt&&S.lt.id===e.pointerId){leanMove(e);return}const o=S.m;if(o&&o.id===e.pointerId){o.x=e.clientX;o.y=e.clientY;const d=hyp(o.x-o.ox,o.y-o.oy);o.far=Math.max(o.far,d);{const L=e.getCoalescedEvents?e.getCoalescedEvents():[];for(const q of L.length?L:[e]){o.x=q.clientX;o.y=q.clientY;if(flick(o,q.timeStamp||e.timeStamp))break}o.x=e.clientX;o.y=e.clientY;if(o.rest&&e.timeStamp<(o.wait||0))o.rest=[o.x,o.y];}return}
 const l=S.looks.get(e.pointerId);if(l){if(S.fly<=0&&phase!=='look')look(e.clientX-l.x,e.clientY-l.y,e.timeStamp-l.t);l.x=e.clientX;l.y=e.clientY;l.t=e.timeStamp}}
/* Flick the Run stick and let go to dive or slide (Goldy, Dec 31). Up, or up at an angle, dives. To the side, or a bit down, slides. Thumb still on, it's a push, and you run,
   so a full push always sprints right away, however quick it is.
   With the stick held out (HOLD), you go the way you were holding it: hold right and flick up to dive right. Held out less, you go the way you flick, pulled toward where you were
   already going. You never dive or slide back against where you're going: a snap back is only a turn, or your thumb letting go.
   Crouched right by a bunker, or leaned out by a tip, a quick jab never slides you out of cover: push that way first, and then flick.
   Straight down, when you aren't at a run, lies you down. You stay flat until you tap the stick or Stand.
   From flat, or from a crouch when you aren't pushing the stick, a flick up raises you one step instead. It has to be a quick snap of the thumb, because steering, even hard, is slower than that.
   The stick itself stays put. After a slide you're on a knee, and the next full push stands you up (human). */
const UPMS=220;function flickUp(o,t){const quick=o.up&&t-o.up[0]<UPMS;o.up=null;if(!quick)return;S.move={k:'rise'};o.tr=[];o.wait=t+350;o.rest=P[0].prone?[o.x,o.y]:null;o.slow=P[0].prone}
const HOLD=.6,flickOk=p=>phase==='live'&&!p.out&&S.fly<=0&&!p.lead&&!(p.dive>0)&&!(p.slide>0&&p.low&&!p.can)&&!(p.glide>0);
function flickOff(o,t){const p=P[0],f=o.off;if(!f||t-f.t>=UPMS||S.move||!flickOk(p)||p.prone||f.still&&f.k!=='prone'&&(p.low&&bunkerBy(p)||tilt.on&&tilt.lean))return;S.move={k:f.k,a:f.a}}
function flick(o,t){const p=P[0];if(o.up){if(t-o.up[0]>=UPMS)o.up=null;else{o.up[1]=Math.min(o.up[1],o.y-o.oy);if(o.y-o.oy-o.up[1]>stickR*.45)flickUp(o,t);return false}}const L=o.tr||(o.tr=[]);const z=L[L.length-1];
 // a resting thumb sends nothing, so it was still there until just now (unless the picture itself hung)
 if(z&&t-z[2]>40&&t-lt<45)L.push([z[0],z[1],t-16]);L.push([o.x,o.y,t]);while(L.length>2&&t-L[0][2]>95)L.shift();
 if(!flickOk(p))return false;if(t<(o.wait||0)){if(o.rest)o.rest=[o.x,o.y];return false}const sp=hyp(p.vx,p.vy),still=(sp<4||S.moved<.12)&&!(p.cut>0);if(L.length<2)return false;
 // the fastest stretch ending now
 const hx=o.x-o.ox,hy=o.y-o.oy;if(hyp(hx,hy)>stickR*.4){const F=o.from,late=!F||t-F[2]>=170,k=late?1:hx*F[0]+hy*F[1];if(k>=0)o.from=[hx,hy,t,Math.max(hyp(hx,hy),late?0:F[3])]} // the side the thumb was last held out on, and how far
 let x=0,y=0,hu=0,hv=0,ok=false;for(const q of L){let X=o.x-q[0],Y=o.y-q[1];{const u=q[0]-o.ox,v=q[1]-o.oy,g=hyp(u,v),m=stickR*1.25;if(g>m&&X*u+Y*v<0){const e=Math.min(1,m/(hyp(hx,hy)||1));X=hx*e-u*m/g;Y=hy*e-v*m/g}} // coming back from far past the ring counts from the ring
  const d=hyp(X,Y),F=o.from,across=F&&t-F[2]<170&&(X*F[0]+Y*F[1])/(d*hyp(F[0],F[1])||1)<-.7&&!(Y>Math.abs(X)&&sp>=15);if(d>stickR*(across?1.2:.72)&&d/Math.max(8,t-q[2])>stickR*(across?.02:.0125)||farther(X,Y,q[0]-o.ox,q[1]-o.oy,t-q[2],p)){x=X;y=Y;hu=q[0]-o.ox;hv=q[1]-o.oy;ok=true;break}}if(!ok)return false;
 const a=Math.atan2(p.vy,p.vx),steep=Math.abs(x)*1.1,z0=o.off;if(z0&&t-z0.t<100){hu=z0.hu;hv=z0.hv} // still the same flick, so it's from where that one began
 const g=hyp(hu,hv),going=g>stickR*.4&&S.moved>=.12;
 // up, from a still crouch or from flat, is one step higher, once the thumb comes off or springs back. Held out, it was a push to move,
 // and you stay down. From flat it has to be a full, quick snap.
 if(-y>steep&&(p.prone||p.low&&!going)){if(p.prone&&hyp(x,y)<stickR*.9)return false;o.up=[t,hy];o.off=null;o.far=99;o.tr=[];return true}
 if(p.prone)return false;
 // A snap across the stick is a juke, and the thumb coming off after it changes nothing
 if(o.from&&t-o.from[2]<170&&o.from[3]>stickR*HOLD&&(x*o.from[0]+y*o.from[1])/(hyp(x,y)*hyp(o.from[0],o.from[1]))<-.35&&!(p.low&&y>steep))return false;
 // Flat only once the thumb ends up below the middle. Coming back to it is only letting go
 if(y>steep&&sp<15){if(hy>stickR*.3)o.off={t,k:'prone',hu,hv};return false}
 const back=g>stickR*.4?(hu*x+hv*y)/(g*hyp(x,y))<-.35:hx*x+hy*y<=0,way=g>stickR*HOLD?view.yaw+Math.atan2(hu,-hv):slideTo(view.yaw+Math.atan2(x,-y),a,sp);
 if(back||still&&hyp(hx,hy)<=stickR*.6||sp>4&&Math.cos(adiff(g>stickR*HOLD?way:view.yaw+Math.atan2(x,-y),a))<-.5)return false;
 o.off={t,k:-y>Math.abs(x)*.45?'dive':'slide',a:way,still,hu,hv};return false}
// From a thumb that's already out, a flick can be a bit slower, because steering bends back in and this doesn't. Farther the same way, it can be a short one, and softer still when you're crouched and moving
function farther(X,Y,u,v,ms,p){const g=hyp(u,v),d=hyp(X,Y),c=(X*u+Y*v)/(g*d||1);return g>stickR*.4&&(d>stickR*(c>.5?.4:.72)&&c>-.35&&d/Math.max(8,ms)>stickR*.009||p.low&&!p.prone&&S.moved>=.2&&d>stickR*.5&&c>.7&&-Y<=Math.abs(X)*1.1)}
function slideTo(g,a,sp){const k=.47*Math.min(1,sp/30);return Math.atan2(Math.sin(g)+Math.sin(a)*k,Math.cos(g)+Math.cos(a)*k)}
/* Down low, a thumb brushing the stick could stand you up into paint (Goldy, Dec 30: "stands up on mis-taps when my thumb hovers"). So a tap that would raise you has to
   be a clean one: not a graze, a rest, or a drift, on the stick itself, and not a thumb bouncing as it lifts off a run. Ducking, and a tap in or just after a slide, take any tap. */
function meant(o,t){const p=P[0];if(!p.low||p.slide>0||p.rise>0||phase!=='live')return true;const h=stickHome(),ms=t-o.t;return ms>=40&&ms<=250&&o.far<7&&hyp(o.ox-h[0],o.oy-h[1])<=stickR&&!(o.t-S.lift<80)}
function pup(e){if(S.lt&&S.lt.id===e.pointerId)S.lt=null;S.fire.delete(e.pointerId);S.looks.delete(e.pointerId);const o=S.m;if(o&&o.id===e.pointerId){if(e.type==='pointerup'){flickUp(o,e.timeStamp);flickOff(o,e.timeStamp)}S.m=null;if(e.type==='pointerup'&&o.far<10&&e.timeStamp-o.t<300){if(o.on){if(tilt.lean&&P[0].low){center();S.post=null}else if(meant(o,e.timeStamp))crouch()}}else if(o.far>=10)S.lift=e.timeStamp}}
// While a tip has you leaned out low, a tap on the Run stick only tucks you in, and that's the new center. Otherwise
// a quick tap on the Run stick, or the Crouch button: flat goes to a crouch, a crouch stands up, and standing crouches.
// Only that, a flick up, or a fresh push after a slide ever gets you up. In the middle of a slide, the first one ends it in a crouch (a slide cancel), and the second stands you up out of it still moving.
// A new touch can flick again right away, after a slide or a tap in one (then it goes the moment you're up).
function crouch(){const p=P[0];if(p&&p.box&&!p.ai&&!paused&&(phase==='look'||phase==='count')){p.low=!p.low;p.st=p.rest=p.low?1:0;return}if(phase!=='live'||p.out||S.fly>0)return;if(p.prone)p.prone=false;else if(p.slide>0&&p.low&&!p.can){p.can=true;p.slid=3}else p.low=!p.low;center();p.auto=false;p.stay=!p.low;p.stayAt=[p.x,p.y]}

/* ---------- the 3D field ---------- */
// field x, y, height -> 3D x, z, y
const COL=['#ffd21a','#ff3d9a'],INK='#0e2818',V3=(x,y,z)=>new THREE.Vector3(x,z,y);
const canvas=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c};
const tex=(c,rx,ry)=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;if(rx){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry||rx)}return t};
let seed=7;const R=()=>(seed=seed*16807%2147483647)/2147483647;

/* Bunkers: Dodgy's own models, in your own sizes (kit.ts).
   One shape does it all: looks, paint, sight, and peeking. */
const SHAPE={};
function shapeOf(type){if(SHAPE[type])return SHAPE[type];
 const K=kind(type),o=K.o,tall=K.shape,band=tall==='giantwedge'||tall==='wall',g=K.geometry();g.computeBoundingBox();const bb=g.boundingBox;
 const H=bb.max.y-bb.min.y,cap=K.plain||tall==='triangle'||tall==='beam'?0:band&&o!=='onEnd'?3:tall==='box'&&o==='lying'?2:4,end=o!=='onEnd'&&(tall==='wall'||tall==='box'&&K.length>=8)?K.length/2-Math.min(1.4,K.length*.15):1e6;
 // corners that share a spot and a direction become one again. Here the order is x, y, height.
 const P=g.attributes.position,N=g.attributes.normal,pos=[],nor=[],idx=[],at=new Map();for(let i=0;i<P.count;i++){const v=[P.getX(i),P.getZ(i),P.getY(i)],n=[N.getX(i),N.getZ(i),N.getY(i)],k=v.concat(n).map(e=>Math.round(e*500)).join();let j=at.get(k);if(j===undefined){at.set(k,j=pos.length/3);pos.push(...v);nor.push(...n)}idx.push(j)}
 for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]]; // y and height swapped places, so the triangles turn the other way
 const A=i=>[pos[i*3],pos[i*3+1],pos[i*3+2]],xs=pos.filter((_,i)=>i%3===0),ys=pos.filter((_,i)=>i%3===1),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 // the top and the underside of the shape at every spot it covers. Some lean out over the ground, like a giant wedge lying down.
 const d=.15,mx0=x0-.45,my0=y0-.45,w=Math.ceil((x1-x0+.9)/d),h=Math.ceil((y1-y0+.9)/d),z=new Float32Array(w*h),lo=new Float32Array(w*h).fill(99);for(let i=0;i<idx.length;i+=3){const a=A(idx[i]),b=A(idx[i+1]),e=A(idx[i+2]),D=(b[1]-e[1])*(a[0]-e[0])+(e[0]-b[0])*(a[1]-e[1]);if(Math.abs(D)<1e-7)continue;
  const i0=Math.max(0,Math.floor((Math.min(a[0],b[0],e[0])-mx0)/d)),i1=Math.min(w-1,Math.ceil((Math.max(a[0],b[0],e[0])-mx0)/d)),j0=Math.max(0,Math.floor((Math.min(a[1],b[1],e[1])-my0)/d)),j1=Math.min(h-1,Math.ceil((Math.max(a[1],b[1],e[1])-my0)/d));
  for(let q=j0;q<=j1;q++)for(let r=i0;r<=i1;r++){const X=mx0+r*d,Y=my0+q*d,u=((b[1]-e[1])*(X-e[0])+(e[0]-b[0])*(Y-e[1]))/D,v=((e[1]-a[1])*(X-e[0])+(a[0]-e[0])*(Y-e[1]))/D;if(u<-.02||v<-.02||u+v>1.02)continue;const Z=u*a[2]+v*b[2]+(1-u-v)*e[2];if(Z>z[q*w+r])z[q*w+r]=Z;if(Z<lo[q*w+r])lo[q*w+r]=Z}}
 return SHAPE[type]={pos,idx,nor,look:[cap,H,end],map:{x0:mx0,y0:my0,d,w,h,z,lo:lo.map(v=>v<.4?0:v)}}}
function buildBunkers(list,mat){const P3=[],N3=[],K=[],I=[],C1=[],C2=[],WA=[],WD=[];for(const b of list){const s=shapeOf(b.type),w=s.wear??=wrapWear(s.pos,s.nor,s.idx),u1=new THREE.Color(b.col[0]),pu=new THREE.Color(b.col[1]),o=P3.length/3,f=b.flip?-1:1,from=wearFrom(b.x,b.y);
 w.at.forEach((q,j)=>{const i=q*3,u=s.pos[i],v=s.pos[i+1]*f,z=s.pos[i+2],nu=s.nor[i],nv=s.nor[i+1]*f,nz=s.nor[i+2],x=b.x+u*b.c-v*b.s,y=b.y+u*b.s+v*b.c,[k,...dirt]=wearAt(x,z,y,Math.max(0,nz)),fade=kitNow()?k:0;
  P3.push(x,z,y);N3.push(nu*b.c-nv*b.s,nz,nu*b.s+nv*b.c);K.push(...topsAt(s.look,nu,nz,s.nor[i+1],z/s.look[1],u));WA.push(w.uv[j*2]+from,w.uv[j*2+1]);WD.push(...dirt);C1.push(...faded(u1.r,u1.g,u1.b,fade));C2.push(...faded(pu.r,pu.g,pu.b,fade))});
  // field axes are mirrored in 3D, so triangles turn the other way unless the bunker is mirrored too
  for(let i=0;i<w.idx.length;i+=3)f<0?I.push(o+w.idx[i],o+w.idx[i+1],o+w.idx[i+2]):I.push(o+w.idx[i],o+w.idx[i+2],o+w.idx[i+1])}
 const g=new THREE.BufferGeometry(),F=(n,a,k)=>g.setAttribute(n,new THREE.Float32BufferAttribute(a,k));F('position',P3,3);F('normal',N3,3);F('aTops',K,4);F('aBody',C1,3);F('aCap',C2,3);F('aWear',WA,2);F('aDirt',WD,3);g.setIndex(I);return new THREE.Mesh(g,mat)}

// Field Day's vinyl: body color on the sides, tops color on top and on the long bunkers' ends (patchBunkerMaterial in Dodgy)
// Where the tops color goes is worked out at each corner (topsAt): either the first two numbers or the last two have to be above 0. Each seam blends from 0 to 1.
const topsAt=([cap,,end],nx,ny,nz,h,x)=>[cap===3?(.65-Math.abs(nz))*10:cap===2?(nz-.5)*10:cap?(ny-.5)*10:-9,cap===4?(h-.78)/.06:cap===3?(ny+.9)*20:9,(Math.abs(nx)-.55)*10,end>99?-9:(Math.abs(x)-end)*20];
const vinyl=()=>{const m=new THREE.MeshStandardMaterial({roughness:LOOK.roughness,metalness:0,envMapIntensity:LOOK.envMap});m.onBeforeCompile=s=>{
 s.vertexShader='attribute vec3 aBody,aCap;attribute vec4 aTops;varying vec3 vBody,vCap;varying vec4 vTops;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTops=aTops;vBody=aBody;vCap=aCap;');
 s.fragmentShader='varying vec3 vBody,vCap;varying vec4 vTops;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
{vec4 t=smoothstep(0.,1.,vTops);diffuseColor.rgb=mix(vBody,vCap,max(t.x*t.y,t.z*t.w));}`)};return m};

/* The worn kit (src/lib/wear.ts). Bunkers cover a lot of the screen, so a dot only looks at the wear picture once, and buildBunkers works out the rest ahead:
   the fade is in the colors, and aDirt is how dusty, dirty, and scuffed each corner can get. The shine is duller all over, not spot by spot: that alone took
   as long as the rest. */
const playedOn=m=>{const was=m.onBeforeCompile;m.roughness+=.2;m.onBeforeCompile=s=>{was(s);s.uniforms.tWear={value:wearMap(()=>{still3=0})};
 s.vertexShader='attribute vec2 aWear;attribute vec3 aDirt;varying vec2 vWearAt;varying vec3 vWear;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWearAt=aWear;vWear=aDirt;');
 s.fragmentShader='uniform sampler2D tWear;varying vec2 vWearAt;varying vec3 vWear;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+WEAR_GLSL('vWearAt','vWear'))};m.customProgramCacheKey=()=>'played on';return m};

/* The field moves a little: a bunker that takes paint wobbles around that spot. */
const WB=Array.from({length:8},()=>new THREE.Vector4(0,0,0,9)),uW={value:WB};let wbN=0;
const wobbly=m=>{const was=m.onBeforeCompile;m.onBeforeCompile=s=>{was(s);s.uniforms.uW=uW;s.vertexShader='uniform vec4 uW[8];\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfor(int i=0;i<8;i++){float a=uW[i].w;if(a<1.2){float d=distance(position,uW[i].xyz);transformed+=normal*(sin(a*34.-d*1.6)*exp(-a*5.)*exp(-d*d*.09)*.3*min(1.,position.y));}}')};return m};
function wobble(b){WB[wbN++%8].set(b.x,b.z,b.y,0)}
function cheer(len){if(typeof sfx==='function')sfx('cheer',null,null,len)}
function alive3(dt){for(const w of WB)w.w+=dt}
const scene=new THREE.Scene(),PAD=10,SUN=new THREE.Vector3().setFromSphericalCoords(1,(90-LOOK.sunElevation)*Math.PI/180,LOOK.sunAzimuth*Math.PI/180);let layoutG=null,MATS=null,ground=null;
function shadowMap(){const s=8,M=PAD,c=canvas((FW+2*M)*s,(FH+2*M)*s,(x)=>{x.setTransform(s,0,0,s,M*s,M*s);x.fillStyle='#fff';x.fillRect(-M,-M,FW+2*M,FH+2*M);
  const sh=canvas(x.canvas.width,x.canvas.height,y=>{y.setTransform(s,0,0,s,M*s,M*s);y.fillStyle=y.strokeStyle='#000';y.lineWidth=.12;for(const b of B){const{pos,idx}=shapeOf(b.type),f=b.flip?-1:1,X=[],Y=[];
   for(let i=0;i<pos.length;i+=3){const u=pos[i],v=pos[i+1]*f,h=pos[i+2];X.push(b.x+u*b.c-v*b.s-h*SUN.x/SUN.y);Y.push(b.y+u*b.s+v*b.c-h*SUN.z/SUN.y)}
   // only the sides that face away from the sun: they cover the same ground, and they're all wound one way, so overlaps don't cancel
   y.beginPath();for(let i=0;i<idx.length;i+=3){const[p,q,r]=[idx[i],idx[i+1],idx[i+2]];if(((X[q]-X[p])*(Y[r]-Y[p])-(X[r]-X[p])*(Y[q]-Y[p]))*f<0){y.moveTo(X[p],Y[p]);y.lineTo(X[q],Y[q]);y.lineTo(X[r],Y[r]);y.closePath()}}y.fill();y.stroke()}});
  // soft contact shade, then the sun shadow
  x.save();x.setTransform(1,0,0,1,0,0);x.filter='none';x.globalAlpha=.42;x.drawImage(sh,0,0);x.restore();
  x.strokeStyle='rgba(0,0,0,.10)';for(const b of B)for(const w of[1.6,1,.5]){x.lineWidth=w;x.beginPath();b.p.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.closePath();x.stroke()}});return c}
// Turf, grid, and numbers, painted the way Field Day paints them (fieldTexture and grassDetail in Dodgy)
function blades(x,W,H,k){let s=11;const r=()=>(s=s*16807%2147483647)/2147483647;for(let i=0,n=Math.round(W*H/(k*k*40));i<n;i++){const X=r()*W,Y=r()*H,q=(2+r()*5)*k,g=x.createRadialGradient(X,Y,0,X,Y,q);g.addColorStop(0,r()<.5?'rgba(220,235,170,0.07)':'rgba(10,40,10,0.08)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(X-q,Y-q,q*2,q*2)}
 const n=Math.round(W*H/70),l=Math.max(2,k*.35);x.lineWidth=Math.max(1,k*.06);x.lineCap='round';for(const c of['rgba(255,255,220,0.10)','rgba(0,30,0,0.12)','rgba(180,220,120,0.08)']){x.strokeStyle=c;x.beginPath();for(let i=0;i<n/3;i++){const X=r()*W,Y=r()*H,a=-Math.PI/2+(r()-.5)*1.2,q=l*(.5+r());x.moveTo(X,Y);x.lineTo(X+Math.cos(a)*q,Y+Math.sin(a)*q)}x.stroke()}}
function grain(x,W,H,r,b){const m=x.getImageData(0,0,W,H),d=m.data;for(let i=0;i<d.length;i+=4){const n=(Math.random()-.5)*LOOK.grain;d[i]+=n*r;d[i+1]+=n;d[i+2]+=n*b}x.putImageData(m,0,0)}
function turf(){const k=16,cut=canvas((FW/2+PAD)*k,(FH/2+PAD)*k,(x,W,H)=>{x.fillStyle=LOOK.turf;x.fillRect(0,0,W,H);x.fillStyle=`rgba(255,255,255,${LOOK.stripe})`;for(let i=0;i<FW/2;i+=20)x.fillRect((i+PAD)*k,0,10*k,H);grain(x,W,H,.5,.35);blades(x,W,H,k)});
 return canvas((FW+PAD*2)*k,(FH+PAD*2)*k,(x,W,H)=>{const X=v=>(v+PAD)*k,line=(...a)=>{x.beginPath();for(const[p,q,r,s]of a){x.moveTo(X(p),X(q));x.lineTo(X(r),X(s))}x.stroke()};
  // the grass itself is painted once, for a quarter of the field, and flipped over for the rest
  for(const a of[1,-1])for(const b of[1,-1]){x.setTransform(a,0,0,b,a<0?W:0,b<0?H:0);x.drawImage(cut,0,0)}x.setTransform(1,0,0,1,0,0);
  x.globalAlpha=.5;x.strokeStyle=LOOK.lineColor;x.lineWidth=.12*k;const L=[];for(let i=10;i<FW;i+=10)L.push([i,0,i,FH]);for(let i=10;i<FH;i+=10)L.push([0,i,FW,i]);line(...L);
  x.globalAlpha=.72;x.strokeStyle='#f2f2ec';x.lineWidth=.26*k;x.strokeRect(X(0),X(0),FW*k,FH*k);x.setLineDash([.01,1.1*k]);x.lineCap='round';x.lineWidth=.4*k;line([FW/2,0,FW/2,FH],[0,FH/2,FW,FH/2]);x.setLineDash([]);x.globalAlpha=1;
  x.fillStyle='rgba(255,255,255,0.8)';x.textAlign='center';x.textBaseline='middle';const num=(t,a,b,flip,s)=>{x.save();x.translate(X(a),X(b));if(flip)x.rotate(Math.PI);x.font=LOOK.numberFont.replace('{s}',s*k).replace('{f}',FF);x.fillText(t,0,0);x.restore()};
  for(let i=10;i<FW;i+=10){num(i,i,FH-5,false,3.2);num(FW-i,i,5,true,3.2)}num('75',75,FH-5,false,4.2);num('75',75,5,true,4.2)})}
/* The field around the bunkers, from Field Day (buildFieldScene in Dodgy), in the look it starts with. The sky is
   drawn once and kept, instead of on every frame. Bunker shadows are painted on the turf, so they cost nothing. */
function setup(){gl.toneMapping=THREE.NeutralToneMapping;gl.toneMappingExposure=LOOK.exposure;
 const air=new THREE.Scene(),sky=new Sky(),u=sky.material.uniforms;sky.scale.setScalar(4000);u.turbidity.value=LOOK.turbidity;u.rayleigh.value=LOOK.rayleigh;u.mieCoefficient.value=LOOK.mie;u.mieDirectionalG.value=.8;u.sunPosition.value.copy(SUN);air.add(sky);
 const box=new THREE.WebGLCubeRenderTarget(768,{type:THREE.HalfFloatType}),tSky={value:null},bake=()=>{const pm=new THREE.PMREMGenerator(gl);scene.environment=handS.environment=tSky.value=pm.fromScene(air).texture;pm.dispose();
  new THREE.CubeCamera(1,9000,box).update(gl,air);sky.geometry.dispose();sky.material.dispose()};bake();scene.background=box.texture;scene.environmentIntensity=handS.environmentIntensity=LOOK.envIntensity;
 // A phone or tablet can take the 3D away while you're in another app. Once it's back, three.js fills in everything but these two, and a paused game has to be drawn again.
 $('c').addEventListener('webglcontextrestored',()=>{if(gl){bake();still3=0}});
 scene.fog=new THREE.Fog(LOOK.fog,LOOK.fogNear,LOOK.fogFar);const hemi=new THREE.HemisphereLight(LOOK.hemiSky,LOOK.hemiGround,LOOK.hemiIntensity);scene.add(hemi);const sun=new THREE.DirectionalLight(LOOK.sunColor,LOOK.sunIntensity);sun.position.copy(SUN);scene.add(sun);
 // the same light on your own marker and gloves, with the sun over your shoulder
 const sun2=sun.clone();sun2.position.set(-1,2,1);handS.add(hemi.clone(),sun2);handS.fog=scene.fog; // no fog shows this close, but with it, this shares the players' shader
 MATS=[wobbly(vinyl()),playedOn(wobbly(vinyl()))];
 const LIT={tSky,uSky:{value:LOOK.envIntensity},uDir:{value:SUN},uSun:{value:sun.color.clone().multiplyScalar(LOOK.sunIntensity/Math.PI)},uUp:{value:hemi.color.clone().multiplyScalar(LOOK.hemiIntensity/Math.PI)},uDown:{value:hemi.groundColor.clone().multiplyScalar(LOOK.hemiIntensity/Math.PI)}};
 // The grass, walls, boards, poles, and banners are flat, so the sun and the sky light every spot of one the same. Only its corners work that out. A dot adds its
 // own color, and the glare that grows as you look along it. The glare's numbers are fitted to what MeshStandardMaterial draws, which works all of it out for
 // every dot. They all share this one shader, with a picture or without. Each new one adds a tenth of a second the first time a phone opens Play.
 const white=new THREE.DataTexture(new Uint8Array(4).fill(255),1,1);white.needsUpdate=true;
 const even=(o,shadow={value:white})=>{const m=new THREE.MeshBasicMaterial(o);m.customProgramCacheKey=()=>'even';m.onBeforeCompile=s=>{Object.assign(s.uniforms,LIT,{tSh:shadow});
  s.vertexShader='uniform samplerCube tSky;uniform float uSky;uniform vec3 uDir,uSun,uUp,uDown;varying vec3 vLit,vGlare,vFace,vEye;\n'+s.vertexShader.replace('#include <fog_vertex>',`#include <fog_vertex>
vEye=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;vFace=mat3(modelMatrix)*normal;vFace*=-sign(dot(vFace,vEye));vec3 sun=uSun*max(0.,dot(vFace,uDir));vGlare=textureLod(tSky,vFace,20.).rgb*uSky;vLit=vGlare+sun+mix(uDown,uUp,.5*vFace.y+.5);vGlare+=.6*sun;`);
  s.fragmentShader='uniform sampler2D tSh;varying vec3 vLit,vGlare,vFace,vEye;\n'+s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n#ifdef USE_MAP\ndiffuseColor.rgb*=texture2D(tSh,vMapUv).rgb;\n#endif').replace('#include <opaque_fragment>','{float g=1.-abs(dot(normalize(vEye),vFace));outgoingLight=mix(outgoingLight*vLit,vGlare,.016+.063*g*g*g);}\n#include <opaque_fragment>')};return m};
 const flat=(w,h,m,x,y,z,r)=>{const q=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);q.position.set(x,y,z);q.rotation.y=r;scene.add(q);return q};
 const gm=even({map:tex(turf())},ground={value:null});
 const gr=new THREE.Mesh(new THREE.PlaneGeometry(FW+PAD*2,FH+PAD*2),gm);gr.rotation.x=-Math.PI/2;gr.position.set(75,0,60);scene.add(gr);
 // plainer grass around it, with a hole where the field goes
 const S=600,out=new THREE.Shape([[-S,-S],[S,-S],[S,S],[-S,S]].map(q=>new THREE.Vector2(...q))),hx=FW/2+PAD,hy=FH/2+PAD;out.holes.push(new THREE.Path([[-hx,-hy],[hx,-hy],[hx,hy],[-hx,hy]].map(q=>new THREE.Vector2(...q))));const og=new THREE.ShapeGeometry(out),uv=og.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/S/2+.5,uv.getY(i)/S/2+.5);
 const far=new THREE.Mesh(og,even({map:tex(canvas(512,512,(x,w)=>{x.fillStyle=LOOK.turf;x.fillRect(0,0,w,w);grain(x,w,w,.6,.4);blades(x,w,w,6)}),60),color:LOOK.outerTurf}));far.rotation.x=-Math.PI/2;far.position.set(75,0,60);scene.add(far);
 // safety net on poles, 10 ft out
 const net=canvas(64,64,x=>{x.strokeStyle='rgba(20,20,20,0.85)';x.lineWidth=3;x.strokeRect(0,0,64,64)}),D=(a,b)=>[[75,60-b,a,0],[75,60+b,a,0],[75-a/2,60,b*2,Math.PI/2],[75+a/2,60,b*2,Math.PI/2]];
 const pole=new THREE.CylinderGeometry(.2,.2,18,8,1,true).toNonIndexed(),steel=even({color:new THREE.Color(LOOK.poleColor).multiplyScalar(.8),side:2});pole.computeVertexNormals();
 for(const[x,z,w,r]of D(FW+20,FH/2+10)){flat(w,18,new THREE.MeshBasicMaterial({map:tex(net,w/1.5,12),transparent:true,side:2,forceSinglePass:true,depthWrite:false,color:LOOK.netColor}),x,9,z,r).renderOrder=3;EDGE.push([scene.children[scene.children.length-1],x,z,r]);const poles=[];for(let s=-w/2;s<=w/2+.01;s+=20)poles.push(r?[x,9,z+s]:[x+s,9,z]);
  scene.add(new THREE.Mesh(mergeGeometries(poles.map(q=>pole.clone().translate(...q))),steel));EDGE.push([scene.children[scene.children.length-1],x,z,r])}
 // curtain walls, low boards, and the banners on them
 const wall=even({color:LOOK.walls,side:2}),board=even({color:LOOK.boards,side:2});for(const[x,z,w,r]of D(FW+60,FH/2+30))flat(w,26,wall,x,13,z,r);
 for(const[x,z,w,r]of D(FW+14,FH/2+7)){const q=new THREE.Mesh(new THREE.BoxGeometry(w,3,.3),board);q.position.set(x,1.5,z);q.rotation.y=r;scene.add(q);EDGE.push([q,x,z,r])}
 const bg=bannerGeometry();
 const im=new Image();im.onload=()=>{const t=new THREE.Texture(im);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;t.needsUpdate=true;const m=new THREE.Mesh(bg,even({map:t}));m.position.set(75,0,60);scene.add(m)};im.src='./banners.webp'}
/* Logos painted on the bunkers, one mesh for them all (src/lib/logoPaint.ts). It loads only for a field that wears some. They are a little dusty and dull too, like the vinyl. */
const logoOf=b=>kitNow()===2?b.dbsLogo:b.logo;
let logoG=null,logoM=null;async function dressBunkers(){if(!logoG&&!B.some(logoOf))return;const{logoLayer}=await import('../lib/logoPaint');logoM=logoM||wobbly(new THREE.MeshStandardMaterial({envMapIntensity:LOOK.envMap}));
 logoM.color.set(kitNow()?WORN_LOGO.color:'#fff');logoM.roughness=LOOK.roughness+(kitNow()?WORN_LOGO.dull:0);logoG=logoG||logoLayer(scene,logoM,()=>{still3=0});
 return logoG.set(B.filter(logoOf).map(b=>{const{t,o,over}=poseOf(b.type);return{t,o,over,logo:logoOf(b),at:new THREE.Matrix4().makeRotationY(-b.rot).scale(new THREE.Vector3(1,1,b.flip?-1:1)).setPosition(b.x,0,b.y)}}),LOGOS)}
function buildField(){if(!MATS)setup();if(layoutG){scene.remove(layoutG);layoutG.traverse(o=>o.geometry&&o.geometry.dispose())}layoutG=new THREE.Group();const k=[[],[]];for(const b of B)k[b.x>75.5?1:0].push(b);k.forEach(l=>layoutG.add(buildBunkers(l,MATS[kitNow()?1:0])));scene.add(layoutG);dressBunkers();
 if(ground.value)ground.value.dispose();ground.value=tex(shadowMap());ground.value.colorSpace=THREE.NoColorSpace;clearPaint();if(typeof mapDirty==='function')mapDirty()}

/* ---------- paint ---------- */
/* Marks ride the same wobble as the bunker they're on, or the vinyl swells over them while you shoot it up close.
   Each mark remembers when it landed. Set to fade, it shows for 4 seconds, and is gone by 5. Set to stay, it lasts until the next point. */
const MAXP=900,FADE=[4,5],now={value:0};let paint=null,paintN=0;
function clearPaint(){if(!paint){const m=new THREE.MeshLambertMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6,map:tex(canvas(256,256,(x)=>{for(let k=0;k<4;k++){x.save();x.translate(k%2*128+64,(k>>1)*128+(k===3?46:64));x.fillStyle=x.strokeStyle='#eee';x.lineCap='round';x.beginPath();for(let i=0;i<=22;i++){const a=i/22*TAU,r=25+R()*7;x.lineTo(Math.cos(a)*r,Math.sin(a)*r)}x.fill();
   for(let i=0;i<9+k*2;i++){const a=R()*TAU,d=24+R()*(k===3?14:28),r=2+R()*5;x.lineWidth=r*.9;x.beginPath();x.moveTo(0,0);x.lineTo(Math.cos(a)*d*.85,Math.sin(a)*d*.85);x.stroke();x.beginPath();x.arc(Math.cos(a)*d,Math.sin(a)*d,r,0,TAU);x.fill()}
   if(k===3)for(const[X,l,r]of[[-9,38,6],[5,58,7],[15,28,5]]){x.lineWidth=r;x.beginPath();x.moveTo(X,8);x.lineTo(X,8+l);x.stroke();x.beginPath();x.arc(X,8+l,r*.75,0,TAU);x.fill()}
   x.fillStyle='#fff';x.beginPath();x.ellipse(-7,-8,7,4,-.6,0,TAU);x.fill();x.restore()}}))});
 m.onBeforeCompile=s=>{s.uniforms.uT=now;s.uniforms.uW=uW;s.vertexShader='uniform vec4 uW[8];attribute vec2 aV;attribute float aT;uniform float uT;varying float vF;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv=vMapUv*.5+aV;vF=uT<0.?1.:1.-smoothstep('+FADE[0]+'.,'+FADE[1]+'.,uT-aT);').replace('#include <begin_vertex>','#include <begin_vertex>\nif(vF<=0.)transformed*=0.;else{vec3 wp=(instanceMatrix*vec4(position,1.)).xyz;for(int i=0;i<8;i++){float a=uW[i].w;if(a<1.2){float d=distance(wp,uW[i].xyz);transformed.z+=sin(a*34.-d*1.6)*exp(-a*5.)*exp(-d*d*.09)*.3*min(1.,wp.y);}}}');s.fragmentShader='varying float vF;\n'+s.fragmentShader.replace('#include <map_fragment>','vec4 pt=texture2D(map,vMapUv);diffuseColor.rgb*=min(vec3(1.05),pt.rgb/max(pt.a,.02));diffuseColor.a*=smoothstep(.3,.6,pt.a)*vF;')};const pg=new THREE.PlaneGeometry(1,1);pg.setAttribute('aV',new THREE.InstancedBufferAttribute(new Float32Array(MAXP*2),2));pg.setAttribute('aT',new THREE.InstancedBufferAttribute(new Float32Array(MAXP),1));paint=new THREE.InstancedMesh(pg,m,MAXP);paint.frustumCulled=false;paint.renderOrder=1;paint.setColorAt(0,new THREE.Color('#fff'));scene.add(paint)}paintN=0;paint.count=0}
const pd=new THREE.Object3D(),pc=new THREE.Color(),pv=new THREE.Vector3();
function daub(x,y,z,nx,ny,nz,r,s){const i=paintN++%MAXP,B=paint.geometry.attributes.aT;B.setX(i,T);B.needsUpdate=true;pd.position.set(x+nx*.03,z+nz*.03,y+ny*.03);pd.lookAt(pv.set(x+nx*5,z+nz*5,y+ny*5));const run=nz<.45&&Math.random()<.6,k=run?3:Math.random()*3|0,v=paint.geometry.attributes.aV;if(!run)pd.rotateZ(rnd(TAU));v.setXY(i,k%2*.5,k>>1?0:.5);v.needsUpdate=true;r*=run?1.35:1;pd.scale.set(r,r,1);pd.updateMatrix();paint.setMatrixAt(i,pd.matrix);paint.setColorAt(i,pc.set(COL[s]));paint.count=Math.min(MAXP,paintN);paint.instanceMatrix.needsUpdate=paint.instanceColor.needsUpdate=true}
function gsplat(b){daub(b.x,b.y,.02,0,0,1,rnd(.48,.32),b.s);if(phase!=='demo')fx.push({k:'burst',x:b.x,y:b.y,z:.1,s:b.s,t:.18})}
// Where a ball flying along its path meets the bunker's skin: the spot, and which way the skin faces
function onSkin(w,b){const q=shapeOf(w.type),f=w.flip?-1:1,v=hyp(b.vx,b.vy,b.vz)||1,L=(x,y)=>[x*w.c+y*w.s,(y*w.c-x*w.s)*f],D=[...L(b.vx/v,b.vy/v),b.vz/v],O=[...L(b.x-w.x,b.y-w.y),b.z].map((o,i)=>o-D[i]*4);let best=null,bt=6;
 for(let i=0;i<q.idx.length;i+=3){const A=q.idx[i]*3,B=q.idx[i+1]*3,C=q.idx[i+2]*3,p=q.pos,ax=p[A],ay=p[A+1],az=p[A+2],ex=p[B]-ax,ey=p[B+1]-ay,ez=p[B+2]-az,gx=p[C]-ax,gy=p[C+1]-ay,gz=p[C+2]-az,hx=D[1]*gz-D[2]*gy,hy=D[2]*gx-D[0]*gz,hz=D[0]*gy-D[1]*gx,d=ex*hx+ey*hy+ez*hz;if(Math.abs(d)<1e-9)continue;
  const tx=O[0]-ax,ty=O[1]-ay,tz=O[2]-az,u=(tx*hx+ty*hy+tz*hz)/d;if(u<0||u>1)continue;const kx=ty*ez-tz*ey,ky=tz*ex-tx*ez,kz=tx*ey-ty*ex,m=(D[0]*kx+D[1]*ky+D[2]*kz)/d;if(m<0||u+m>1)continue;const t=(gx*kx+gy*ky+gz*kz)/d;if(t>0&&t<bt){bt=t;best=[A,B,C,1-u-m,u,m]}}
 if(!best)return null;const[A,B,C,i,j,k]=best,n=[0,1,2].map(e=>q.nor[A+e]*i+q.nor[B+e]*j+q.nor[C+e]*k),l=hyp(...n)||1,back=v=>[v[0]*w.c-v[1]*f*w.s,v[0]*w.s+v[1]*f*w.c],P=O.map((o,e)=>o+D[e]*bt),W=back(P),N=back(n);return[[w.x+W[0],w.y+W[1],P[2]],[N[0]/l,N[1]/l,n[2]/l]]}
// Hit your own bunker, right in front of you, and a few specks come back at you, with a couple of small marks around the big one (Goldy, Dec 30: "slight splatter"). Only looks, and never more than a few at once.
const OWNHIT=6,spit=(b,a,n)=>{const d=hyp(b.ox-a[0],b.oy-a[1],P[0].ez-a[2])||1,to=[(b.ox-a[0])/d,(b.oy-a[1])/d,(P[0].ez-a[2])/d];for(let i=0;i<2;i++){const u=rnd(TAU),r=rnd(.5,.3);daub(a[0]-n[1]*r*Math.cos(u),a[1]+n[0]*r*Math.cos(u),a[2]+r*Math.sin(u)*hyp(n[0],n[1]),...n,rnd(.16,.1),b.s)}
 if(!calm&&fx.reduce((k,f)=>k+(f.k==='spit'),0)<4)fx.push({k:'spit',x:a[0],y:a[1],z:a[2],s:b.s,t:.4,v:Array.from({length:5},()=>{const q=4+R()*5;return[to[0]*q+rnd(2.5,-2.5),to[1]*q+rnd(2.5,-2.5),to[2]*q+rnd(4),rnd(.035,.01)]})})};
function bsplat(w,b){if(!calm)wobble(b);const h=onSkin(w,b);let a=[b.x,b.y,b.z];if(h){a=h[0];const n=h[1];daub(...a,...n,rnd(.62,.42),b.s);if(phase!=='demo'&&!P[b.o].ai&&hyp(a[0]-b.ox,a[1]-b.oy)<OWNHIT)spit(b,a,n)}
 if(phase!=='demo')fx.push({k:'burst',x:a[0],y:a[1],z:a[2],s:b.s,t:.18})}

/* ---------- players ---------- */
/* The people themselves, and what they wear, are in players.ts. Here each one is stood up, bent, and turned to match the move being made. */
const HP=Math.PI/2,KIT=[{},{}];
// The players, and then your own arms and marker, come in once the menu is up (people(), by boot()), so it opens sooner. Until they're all here, frame() holds everyone at the start.
let JT,Player,hold,holdPod,makePod,putHand,handAt,PART,SHO,HIPS,FOOT,L1,L2=.926,L3,L4;
const figs=[];
/* team colors: yours from Settings, theirs is pink, but never the same as yours */
let worn='';function dress(){const a=opt.color;let b=1;if(b===a)b=a===1?2:1;const k=a+','+b;if(k===worn)return;worn=k;COL[0]=TC[a];COL[1]=TC[b];KIT[0]={j:COL[0],hit:COL[1]};KIT[1]={j:COL[1],hit:COL[0]};for(const q of figs)if(q){scene.remove(q.g);q.who.dispose()}figs.length=0;document.documentElement.style.setProperty('--us',COL[0]);document.documentElement.style.setProperty('--them',COL[1]);if(hand)buildHand()}
const SHADE=[new THREE.CircleGeometry(1.3,20),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.32,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4})];
/* Looks go with the body (bid), not the seat: when you carry on as a teammate, you wear that teammate's jersey. */
const looks=p=>p?p.bid%opt.size%5:0;
// your number is on your jersey and hopper. A player can carry their own: p.print={name,number,jersey}, where jersey is 'A' or 'B'
const printOf=p=>p.print||{number:p.bid?'':NUMBER};
function fig(p){const i=p.bid,n=looks(p),print=printOf(p),key=[n,p.side,JSON.stringify(print)].join();let f=figs[i];if(f&&f.key===key)return f;if(f){scene.remove(f.g);f.who.dispose()}f=figs[i]={key,who:new Player(KIT[p.side]||KIT[0],n,p.side,print),g:new THREE.Group(),h:3,t:.1,b:0,p:0,yw:0,ld:9,mt:9,ft:[],df:[]};f.g.rotation.order='YXZ';f.g.add(f.who.mesh);
 f.sh=new THREE.Mesh(...SHADE);f.sh.rotation.x=-HP;f.sh.position.y=.03;f.sh.renderOrder=1;f.g.add(f.sh);scene.add(f.g);return f}
/* With `lo`, a joint that would drop below that height swings up around the limb, just far enough. */
function joint(a,b,l1,l2,px,py,pz,lo){const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],d=Math.min(hyp(dx,dy,dz),(l1+l2)*.995)||.01,s=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-s*s)),u=[dx/d,dy/d,dz/d],k=px*u[0]+py*u[1]+pz*u[2];let q=[px-u[0]*k,py-u[1]*k,pz-u[2]*k];const n=hyp(...q)||1;q=q.map(v=>v/n);
 const m=lo===undefined?-9:(lo-a[1]-u[1]*s)/(h||1);if(q[1]<m){const R=hyp(u[0],u[2])||1,c=Math.min(1,m/R),e=Math.sqrt(1-c*c)*(q[2]*u[0]<q[0]*u[2]?-1:1);q=[(-u[0]*u[1]*c-u[2]*e)/R,R*c,(-u[2]*u[1]*c+u[0]*e)/R]}
 return[a[0]+u[0]*s+q[0]*h,a[1]+u[1]*s+q[1]*h,a[2]+u[2]*s+q[2]*h]}
/* Tucking the marker in (Goldy, Dec 30: it poked through the bunker you hide behind). When there's no room for it in front of you, it comes in to your
   chest one of three ways: barrel up, barrel down, or across. It goes by the room in front, never a bunker's name, and only changes how you're drawn: shots, hits,
   and what anyone sees are the same. bestHold() picks the one that shows the least to the far side, up when they tie, and you keep it until you move, turn,
   change stance, or switch hands. Loading takes across, which keeps the hopper upright, and so does lying down, with the marker flat on the grass.
   at is where the grip goes from your collar, r how it's turned, and own is the same move for your own view: right, up, closer, turned in, and tipped. */
const HOLDS=[{at:[.42,-.72,.4],r:[.12,1.38],own:[-.02,-.2,.35,0,.95]},{at:[.22,-.95,.42],r:[-.1,-1.38],own:[-.02,-.12,.3,.15,-.75]},{at:[.5,-1,.55],r:[1.25,.62],own:[.1,-.12,.1,.95,.3]},{at:[.35,-.2,.5],r:[1.6,.05],own:[.1,-.1,.1,.95,.05]}];
const HOLDM=HOLDS.map(h=>[1,-1].map(q=>new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0,h.r[0]*q,h.r[1],'YZX')).setPosition(h.at[0],h.at[1],h.at[2]*q)));
// places on the marker: the tip and middle of the barrel, the hopper, the grip, and the tank
const GUNPTS=[[1.83,.05],[.9,.05],[.2,.55],[0,0],[-1,-.5]].map(v=>new THREE.Vector3(v[0],v[1],0)),HELD=HOLDM.map(m=>m.map(h=>GUNPTS.map(v=>v.clone().applyMatrix4(h).toArray()))),COLLAR=[[.07,5],[.2,3.3]];
const REACH=[3.3,3.7,3.9]; // from your middle to the tip of the barrel, held out
// is anything in the way of the marker, held out at your shoulder and pointed up or down by pi? Cross-handed it's rolled, so its hopper sticks out one side and its tank the other. more is extra room to want, ahead and all around
function tight(p,x,y,pi,more){const c=Math.cos(p.a),s=Math.sin(p.a),z=gunZ(p),t=Math.tan(pi),R=REACH[p.st]+more*2,h=handOf(p),row=(w,d,R)=>{const o=lerp(BORE,SIDE,p.cr||0)*h+w,X=x-s*o,Y=y+c*o;for(;d<R;d+=.15)if(solid(X+c*d,Y+s*d,z+t*d+.1-more)||solid(X+c*d,Y+s*d,z+t*d-.25-more))return true;return false};
 return row(0,.5,R)||more&&(row(-more,.5,R)||row(more,.5,R))||p.cr>.5&&(row(.6*h,.9,2.1+more)||row(-.45*h,.1,.8+more))}
function shows(p,k){const c=Math.cos(p.a),s=Math.sin(p.a),[n,h]=COLLAR[p.st];let q=0;for(const v of HELD[k][handOf(p)>0?0:1]){const f=n+v[0],x=px(p)+c*f-s*v[2],y=py(p)+s*f+c*v[2],z=h+v[1];if(solid(x,y,z)){q+=7;continue}for(let i=-3;i<4;i++){const a=p.a+i*.35;if(sees(x,y,z,x+Math.cos(a)*50,y+Math.sin(a)*50,4.5))q++}}return q}
function bestHold(p){let k=0,m=1e9;for(let i=0;i<3;i++){const q=shows(p,i);if(q<m){m=q;k=i}}return k}
/* Holding a lean button (or Q or E) brings your marker up, and it's up until you let go (Goldy, Jan 1: "When i touch the slide buttons, the character should raise the marker to shoot it. Only
   drop the marker when we let go."). The touch alone does it, with no slide of the thumb. */
const held=()=>phase==='live'&&!!(S.lt||keyLean());
/* Held like that with a bunker right ahead, your player has the marker up at the shoulder, level, and already pointing where you're aiming, still behind cover (Goldy, Jan 1: "hold that gun up
   like they are shooting, but still behind cover", and "it shouldn't separate the marker from the player"). To make room you're drawn up to HELDUP feet back from where you stand, and where
   that isn't enough, the barrel goes into the bunker a little ("I'm okay with the barrel poking into the bunker a little bit in these cases"), never the rest of the marker. Only how you're
   drawn: where you are, and your shots, don't change. HULL is the outside of the marker, from the barrel's tip back to the tank. */
const HELDUP=1.4;
const HULL=[[1.87,.06,.05],[1.6,.06,.05],[1.4,.06,.05],[1.2,.06,.05],[1,.1,.06],[.95,.41,.08],[.95,.02,.08],[.6,.59,.21],[.6,-.35,.21],[.3,.59,.22],[.3,-.35,.22],[0,.57,.21],[0,-.46,.21],[-.3,.42,.08],[-.3,-.6,.2],[-.6,-.23,.2],[-.6,-.64,.2],[-.9,-.23,.2],[-.9,-.64,.2],[-1.28,-.27,.18],[-1.28,-.61,.18]].flatMap(([x,y,z])=>[z,0,-z].map(q=>[x-1.87,y-.0625,q]));
// that step back, for someone drawn at x and y, with e the line the barrel takes: with all of the marker clear, or else all but half of the barrel, or else all but the barrel
function heldBack(p,x,y,e){const c=Math.cos(e.yaw),n=Math.sin(e.yaw),K=p.tall,o=under(0,0,e.ez/K,e.yaw,e.pitch),l=e.pitch+e.lift,d=[c*Math.cos(l),n*Math.cos(l),Math.sin(l)],
 m=mH.makeRotationFromEuler(eu.set(0,-e.yaw,l,'YZX')).multiply(hM.makeRotationX(-INWARD*handOf(p))),hull=HULL.map(h=>{vA.set(...h).applyMatrix4(m);return[x+(o[0]+d[0]*TIP3+vA.x)*K,y+(o[1]+d[1]*TIP3+vA.z)*K,(o[2]+d[2]*TIP3+vA.y)*K]});
 for(const from of[0,6,12])for(let b=0;b<=HELDUP+.01;b+=.1)if(!hull.some((h,i)=>i>=from&&solid(h[0]-c*b,h[1]-n*b,h[2])))return b;return HELDUP}
// Lined up in your own view, the barrel is right by your eye, not at your shoulder: would it be inside a bunker there?
function inBunker(p){const x=p.x+p.tx,y=p.y+p.ty,a=barrel(x,y,p.ez),O=under(x,y,p.ez,a.yaw,a.pitch),h=Math.cos(a.pitch)*TIP,c=Math.cos(a.yaw),n=Math.sin(a.yaw);return[0,.08,-.08].some(w=>through(O[0]-n*w,O[1]+c*w,O[2],O[0]-n*w+c*h,O[1]+c*w+n*h,O[2]+Math.sin(a.pitch+a.lift)*TIP))}
// p.tk is how far in the marker is, 0 to 1, and p.hk is which way. Going out, it's led by where you're leaning to, so it's level by your first shot.
function tuck(p,dt){const fire=T-p.lastFire<.3||!p.ai&&firing()&&p.rl<=0&&hyp(p.tx-p.lx,p.ty-p.ly)<.8&&p.hop>0;let to=0;
 if(!fire&&!(p===P[0]&&held()&&own())&&p.dive<=0&&p.slide<=0&&!p.lead&&!(p.glide>0)&&gunUp()>=1)to=p.liftTo>0?+!gunClear(p.x,p.y,p.ez-OVER,p.a):tight(p,p.x+p.tx,p.y+p.ty,p.ai?0:clamp(view.pitch,-.6,.6),p.tin&&!p.tx&&!p.ty&&p.pop<0?.22:0)||p===P[0]&&lined>0&&own()&&inBunker(p)?1:0; // once in, it takes a bit more room to come back out, so a small tremble can't bob it
 p.rdy=p===P[0]&&held()&&p.st<2&&p.rl<=0;p.tin=to;const was=p.tk||0;p.tk=was+(to-was)*(1-Math.exp(-dt*(to<was?fire?110:26:12)));if(p.tk<.004)p.tk=0;
 if(p.st===2)p.hk=3;else if(p.rl>0)p.hk=2;else if(to){const h=p.hat;if(!h||h.st!==p.st||h.hd!==handOf(p)||hyp(h.x-p.x,h.y-p.y)>1.5||Math.abs(adiff(h.a,p.a))>.7){p.hk=bestHold(p);p.hat={x:p.x,y:p.y,a:p.a,st:p.st,hd:handOf(p)}}}
 if(p.st===2||p.rl>0||!p.tk&&!to)p.hat=null}
/* An arm or a leg: from its top joint to its end, bent toward (px, py, pz). */
function limb(w,up,low,a,b,l1,l2,px,py,pz,lo){const e=joint(a,b,l1,l2,px,py,pz,lo),f=[0,1,2].map(i=>e[i]-(a[i]+b[i])/2);w.set(up,a,[0,1,2].map(i=>e[i]-a[i]),f);w.set(low,e,[0,1,2].map(i=>b[i]-e[i]),f)}
// the back end of the tank on the marker, and the pocket of the shoulder from its joint: ahead, up, and in toward the neck
const TANK=new THREE.Vector3(-1.05,-.42,0),POCKET=[.25,0,.08];
// Goldy, Dec 30: "we put the nose of our masks like 1" away from the back of the marker". The nose on the mask, where it goes behind the
// marker's body (which ends .1 ft behind the grip), and how far the neck will reach for it
const NOSE=[.54,.12,0],CHEEK=[-.1-1/12,.04,0],CRANE=.36,vA=new THREE.Vector3(),vB=new THREE.Vector3();
const hM=new THREE.Matrix4(),mG=new THREE.Matrix4(),mH=new THREE.Matrix4(),eu=new THREE.Euler();
// part of the way from one place to another, turning too
const apart=m=>{const o=[new THREE.Vector3(),new THREE.Quaternion(),new THREE.Vector3()];m.decompose(...o);return o},between=(a,b,k)=>{const[p,q,z]=apart(a),[P,Q]=apart(b);return new THREE.Matrix4().compose(p.lerp(P,k),q.slerp(Q,k),z)};
// the free hand, off the marker: reaching for the ground (j of the way), pumping (k), or on its way from one to the other
const freeHand=(w,s,ground,j,run,k)=>putHand(w,s,!run?ground:!ground?run:between(ground,run,k/(k+j*(1-k)||1)),mG,1-(1-j)*(1-(run?k:0)));
/* Both are baseball slides (Goldy, Dec 29: "head first for dives, sideways for slides").
   A dive: push off, chest first, falling the whole way with both arms stretched out ahead, then the legs kick up as you land and skid.
   A slide: down on one hip, leaned back, with the top leg straight out and the other bent under it. As it slows, you pop up over that front foot into a crouch.
   A slide cancel is the same pop-up, sooner: the front foot plants, the other leg drives you over it into a crouch, or on up to a run, and the marker stays up (rising). */
function pose(p,x,y,face,dt,o={}){const f=fig(p),w=f.who,st=p.st,pr=st===2,air=p.dive>0&&!p.out,sl=p.slide>0&&!p.out,ready=o.line&&p.rdy&&p.tk>.01&&!p.out&&!air&&!sl;f.g.visible=true;
 // f.rd is how far the marker is up, ready behind a bunker, and f.rb is how far back you're drawn for it
 {const k=f.mode===undefined?1:1-Math.exp(-dt*18);f.rd=lerp(f.rd||0,+!!ready,k);f.rb=lerp(f.rb||0,ready?heldBack(p,x,y,o.line):0,k);if(f.rd<.01&&!ready)f.rd=f.rb=0}
 const rw=o.line?o.line.yaw:face,rx=-Math.cos(rw)*f.rb,ry=-Math.sin(rw)*f.rb;f.g.position.set(x+rx,0,y+ry);f.g.scale.setScalar(p.tall);f.x=x;f.y=y;
 {const d=hyp(x-cam.position.x,y-cam.position.z)/lerp(1,ZOOM,zoomK);w.far(d>50?2:d>20?1:0)}w.out(p.out);
 const sp=hyp(p.vx,p.vy),way=sp>1?Math.atan2(p.vy,p.vx):face,u=air?airU(p):1;
 // where the body was when the move began
 const mode=air?1:sl?2:pr?3:st?4:0,fresh=f.mode===undefined,turn=mode!==f.mode&&!fresh;if(fresh||turn&&(air||sl))f.o={h:f.h,t:f.t,b:f.b,yw:f.yw};f.ld=air?0:f.ld+dt;f.mt=turn||fresh?0:f.mt+dt;f.mode=mode;
 // a dive points your whole body where you're going. After it, you turn back to where you're aiming
 if(air)f.yw=lerp(f.o.yw,adiff(way,face),ease(u*1.35));else{const tw=p.out?0:p.tw||0;f.yw=tw+(f.yw-tw)*Math.exp(-dt*(tw?30:p.glide>0&&!p.out?2:7))}
 const a=face+f.yw,md=adiff(way,a),lean=(p.lx*-Math.sin(a)+p.ly*Math.cos(a))||0,run=st===0&&!p.out?Math.min(1,sp/28)*Math.cos(md):0;f.g.rotation.y=-a;
 const w0=f.out||0,wt=sl?laid(p):p.out||air?0:rising(p)*p.l0||0,out=f.out=fresh?wt:w0+clamp(wt-w0,-(air?14:7)*dt,7*dt),mo=f.mo=fresh||w0<.02?md:f.mo+adiff(md,f.mo)*(1-Math.exp(-dt*12)), // eased, for a new move that begins on the way up
 hs1=f.hd??1; // you lie on the hip away from your marker hand
 if(air){const e=ease(u);f.h=lerp(f.o.h,.5,fall(u))+hop(p);f.t=lerp(f.o.t,1.36,Math.sin(Math.min(1,u*1.3)*HP))+.12*Math.sin(u*Math.PI);f.b=lerp(f.o.b,-1.3,e);f.p=e}
 else if(sl){if(turn&&w0){f.o.h+=.84*w0;f.o.t+=w0*(.42+.68*Math.cos(md));f.o.b+=.5*w0}const e=ease((p.sT-p.slide)/SLIDE.drop);f.h=lerp(f.o.h,1.32,e)-.84*out;f.t=lerp(f.o.t,.42,e)-out*(.42+.68*Math.cos(md));f.b=lerp(f.o.b,0,e)-.5*out;f.p*=1-e}
 else{const h=[3.02-.1*run,1.32+(p.lead?.62:.4)*Math.min(1,sp*.25),.5][st],K=(1-Math.exp(-dt*(h>f.h+.1?9:13)))*Math.min(1,.2+f.mt*8);f.h+=(h-f.h)*K;f.t+=([.13+.2*run,.42+.13*Math.min(1,sp*.25),1.36][st]-f.t)*K;f.b+=((pr?-1.3:0)-f.b)*K;f.p+=((pr?1:0)-f.p)*K}
 const tk=p.out?0:(p.tk||0)*(1-(p.sky??skyward(p)))*(1-f.rd),wasT=f.t,wasB=f.b,wasH=f.h,low1=st===1&&!air&&!sl,sunk=low1?p.sunk/p.tall:0,rose=low1?p.lift:0;if(pr)f.b-=.8*tk;else f.t*=1-.75*tk*(1-Math.min(1,sunk*4));
 // Farther down behind a low bunker: you sit back on your heels, and your back tips over, with your hips behind you so your head stays where it was
 if(sunk){const c0=Math.cos(f.t),s0=Math.sin(f.t),h=Math.min(.45,sunk*.5);f.h-=h;f.t=Math.acos(clamp(c0-(sunk-h)/2,.3,1));f.b-=2*(Math.sin(f.t)-s0)+.6*tk}
 if(rose){f.h=lerp(f.h,3.02,rose);f.t=lerp(f.t,.13*(1-.75*tk),rose);f.b=lerp(f.b,wasB,rose)} // no room ahead: your back comes up straight too, or you scoot back if you're lying down, or your head would go in
 const fp=f.p;{const th=.675,q=lerp(.62+.3*(f.h/3),.4,fp);f.sh.scale.set(lerp(1.75*q+.2,1.7,fp),lerp(.72,.8,fp),1);f.sh.rotation.z=(1-fp)*adiff(a,th);f.sh.position.x=(1-fp)*Math.cos(th-a)*1.25*q;f.shz=(1-fp)*Math.sin(th-a)*1.25*q}
 // On your feet, the hips, legs, and collar are recorded steps (gait.ts), and `on` is how much of them shows. A new move eases out of them, and they rise and fall with it (dy).
 const S1=f.run??=stride(),up=st===0&&!air&&!sl,cut=p.rise>0&&!f.rose,gone=cut?0:p.step-S1.last;S1.last=p.step;f.rose=p.rise>0;if(up||fresh){f.gv=sp;f.gw=way;f.gr=run}if(cut)plant(S1,handOf(p)>0,sp);
 const on0=up?ease(sp/2.5)*(1-out)*(1-Math.min(1,Math.abs(lean)*1.25)):0;S1.on=fresh?on0:S1.on+clamp(on0-S1.on,-dt/.24,dt/.14);const on=ease(S1.on),R=on>0?take(S1,f.gv,adiff(f.gw,a),gone>0&&gone<6?gone:0,dt):null,dy=f.h-3.02+.1*f.gr,mix=(v,q,k=on)=>[0,1,2].map(i=>lerp(v[i],q[i],k));
 // At a full sprint both arms pump, with the marker in one hand: yours from your first steps (Goldy, Jan 1). It comes back up to shoot or load, and to look anywhere but where you're running (Goldy, Dec 30)
 const pump0=up&&!p.out&&!p.gun&&!(p.rl>0)&&(p.shot??T-p.lastFire)>.6&&Math.abs(md)<.9?clamp(p.full?(sp-5)/6:(sp-20)/5,0,1):0;S1.pump=fresh||p.gun&&!o.line&&(p.shot??T-p.lastFire)<.05/* in a replay your marker is up for the first ball, as it is while you play (onLine) */?pump0:S1.pump+(pump0-S1.pump)*(1-Math.exp(-dt*(up&&pump0<S1.pump?16:8)));
 const ph=p.step*.62,am=sl||air?0:Math.min(1.25,sp*.075),go=Math.min(1,am),sn=Math.sin(f.t),cs=Math.cos(f.t),bob=pr?0:Math.abs(Math.cos(ph))*am*.12;
 f.hd=(f.hd??1)+(handOf(p)-(f.hd??1))*(1-Math.exp(-dt*13));
 // hips turn part of the way toward where they're running, and the chest a little away from the marker
 let hip,nk;const L=Math.abs(lean)*(1-fp),G=Math.sign(lean),ts=tipped(L),tc=Math.sqrt(1-ts*ts/4),tl=Math.asin(ts/2)*G,rl=clamp(tl*.45,-.35,.35),w1=ts/TIPS,hh=f.h+1.2*(1-tc)*cs,back=-lean*(1-fp),side=-out*(Math.sin(mo)*1.1+Math.cos(mo)*hs1*.45),hy=((clamp(mo,-1.1,1.1)*.8-hs1*.6)*out+(Math.abs(md)>HP?md-Math.sign(md)*Math.PI:md)*go*.4*(1-out))*(1-fp),pt=f.t*lerp(sl?.7:.45+.25*out,1,fp),tw=p.out?0:p.tw||0,sky=p.out?0:p.sky??skyward(p),cy=p.out?0:(.3*f.hd-.7*tw)*(1-fp);f.sh.position.z=-G*ts*1.4+f.shz;
 hip=[f.b,hh+bob,-G*ts];nk=[f.b+sn*2*tc,hh+bob+cs*2*tc,side];let pu=[Math.sin(pt),Math.cos(pt),side*.4+Math.tan(tl*.47)],pa=[Math.cos(hy)*Math.cos(pt),-Math.sin(pt)*Math.cos(hy),Math.sin(hy)],ca=[cs*Math.cos(cy),-sn*Math.cos(cy),Math.sin(cy)];const pw=R?ease(S1.pump)*on*ease(Math.abs(f.hd)*1.4-.3):0;
 if(R){hip=mix(hip,[R.hip[0],R.hip[1]+dy,R.hip[2]+hip[2]]);nk=mix(nk,[R.neck[0],R.neck[1]+dy,R.neck[2]+nk[2]]);pu=mix(pu,R.up);pa=mix(pa,R.ahead);ca=mix(ca,R.chest,pw)}
 w.set(JT.pelvis,hip,pu,pa);w.set(JT.chest,hip,[nk[0]-hip[0],nk[1]-hip[1],nk[2]-hip[2]],ca,1-.22*clamp(f.t*2-1.72,0,1)); // the ground flattens the jersey under someone lying down
 const R1=f.hd>0?1:0,pi=o.pi??0,dn=p.out?0:(1-rise(p.up??gunUp()))*(1-fp),rel=p.rl>0?.5+Math.sin(p.rl*8)*.12:0,aim=p.out||dn>.5?0:1,yw=clamp(f.yw,-.8,.8);
 // reaching out in the air, and settling back onto the marker after landing
 const reach=air?ease(u*1.8):1-ease((f.ld-.12)/.35),brace=rel||p.out?0:air?ease((u-.1)/.5):1-ease((f.ld-.22)/.35);
 const sd=f.sd=fresh?+!rel:f.sd+(+!rel-f.sd)*(1-Math.exp(-dt*14)),in1=p.out?0:sd*clamp(1-dn,0,1)*(1-sky)*clamp(1-reach,0,1); // in1 is how much the marker is shouldered
 mH.makeRotationFromEuler(eu.set(rl+(.2+.18*in1)*f.hd*aim,yw,(o.pi||0)-lerp(.04,.14,in1)*(1-fp),'XYZ')).setPosition(nk[0]+lerp(.24,.42,fp)+.04*in1,nk[1]+lerp(.19,.16,fp)-.12*in1*(1-fp),nk[2]+(rl*.25)+(.14+.14*in1)*f.hd*aim);hM.copy(mH);w.place(JT.head,hM);
 const g=[nk[0]+lerp(1.02,1.15,fp)-dn*1.15+.5*reach,nk[1]-lerp(.1,-.02,fp)-dn*(p.out?.75:.45+.38*f.h)-(p.out?1.1:0),nk[2]+lerp(SIDE,.82,dn)*f.hd];if(tw){const c=Math.cos(tw),s=Math.sin(tw),X=g[0]-nk[0],Z=g[2]-nk[2];g[0]=nk[0]+X*c+Z*s;g[2]=nk[2]+Z*c-X*s}g[0]-=.35*sky;g[1]-=.25*sky;mG.makeRotationFromEuler(eu.set(rel,yw,lerp(pi*(1-reach),CROSS.sky,sky)-(p.out?1.1:rel*.6)-.18*reach*(air?1-u:0)-dn*2.75,'XYZ')).multiply(mH.makeRotationX(lerp(-INWARD*in1,CROSS.roll,p.cr||0)*f.hd));
 // the back of the tank goes in the pocket of the shoulder, and the pocket turns and leans with the chest
 if(in1>0){const C=w.mesh.skeleton.bones[JT.chest].matrix.elements,[l,m]=[0,1].map(s=>{const j=w.carry(JT.chest,SHO[s]),q=s?1:-1;return j.map((v,i)=>v+C[i]/hyp(C[0],C[1],C[2])*POCKET[0]+C[4+i]*POCKET[1]-C[8+i]*POCKET[2]*q)}),b=TANK.clone().applyMatrix4(mG).toArray(),t=mix(l,m,(f.hd+1)/2);for(let i=0;i<3;i++)g[i]=lerp(g[i],t[i]-b[i],in1)}
 mG.setPosition(...g);
 // Your own marker sits on the line your paint really takes, with its tip TIP3 out, and your head and arms go with it. The first shot brings it straight there from wherever it was
 const own=o.line&&!p.out&&!rel&&!air&&!sl,hot=own&&T-p.lastFire<.5,onLine=k=>{if(k<=0)return;const e=o.line,c=Math.cos(e.pitch+e.lift),v=Math.sin(e.pitch+e.lift),yw=adiff(e.yaw,a),d=[c*Math.cos(yw),v,c*Math.sin(yw)],u=under(0,0,e.ez/p.tall,yw,e.pitch),h=hot?1/p.tall:0;u[0]-=(rx*Math.cos(a)+ry*Math.sin(a))*h;u[1]-=(ry*Math.cos(a)-rx*Math.sin(a))*h; // shooting, it's on its line wherever you're drawn
  mH.extractRotation(mG);const r=new THREE.Matrix4().makeRotationFromEuler(eu.set(0,-yw,e.pitch+e.lift,'YZX')).multiply(mH.makeRotationX(lerp(-INWARD,CROSS.roll,p.cr||0)*f.hd));vA.set(1.87,.0625,0).applyMatrix4(r);
  r.setPosition(u[0]+d[0]*TIP3-vA.x,u[2]+d[1]*TIP3-vA.y,u[1]+d[2]*TIP3-vA.z);mG.copy(between(mG,r,k))};if(own)onLine(hot?1:in1);
 {const k=in1*(1-(p.cr||0))*(1-tk)*(1-pw);if(k>0){vA.set(...CHEEK).applyMatrix4(mG).sub(vB.set(...NOSE).applyMatrix4(hM));const e=hM.elements;vA.multiplyScalar(k*Math.min(1,lerp(CRANE,.65,fp)/(vA.length()||1)));for(let i=0;i<3;i++)e[12+i]+=vA.getComponent(i);w.place(JT.head,hM)}}
 // the pumping arms, from the same recorded run: where each hand and elbow is, and the marker pointing along that forearm
 let arm=null;if(pw>.001){const at=(v,s)=>[nk[0]+v[0]*(v[0]>0?1.25:1.05)+.12,nk[1]+v[1]+.12,nk[2]+v[2]+(s===R1?.12*(s?1:-1):0)];arm=[0,1].map(s=>[at(R.elbow[s],s),at(R.hand[s],s)]);
  const[e,h]=arm[R1],q=new THREE.Quaternion().setFromEuler(eu.set(0,.1*f.hd,clamp(Math.atan2(h[1]-e[1],Math.max(.12,h[0]-e[0]))*.8+.12,-1.05,.4),'XYZ')),l=new THREE.Vector3(...hold(w,!!R1,'grip',mH.identity())).applyQuaternion(q);
  mG.copy(between(mG,new THREE.Matrix4().makeRotationFromQuaternion(q).setPosition(new THREE.Vector3(...h).sub(l)),pw))}
 {const H=HOLDM[p.hk||0][handOf(p)>0?0:1];if(!tk||!f.hm)f.hm=H.clone();else f.hm=between(f.hm,H,1-Math.exp(-dt*13));if(tk)mG.copy(between(mG,mH.copy(f.hm).setPosition(nk[0]+f.hm.elements[12],Math.max(.25,nk[1]+f.hm.elements[13]),nk[2]+f.hm.elements[14]),tk));f.t=wasT}
 if(hot)onLine(1);w.place(JT.gun,mG);
 for(const s of[0,1]){const z=s?.5:-.5,q=s?1:-1,free=p.out&&s!==R1;
  const up1=free?[nk[0]+.25,nk[1]+1.15,nk[2]+z*1.7]:null;
  // On the start box one hand holds the marker back, and the other is ready to run.
  const h=s===R1?hold(w,!!s,'grip',mG):free?putHand(w,!!s,handAt(up1,[0,1,0],[1,0,0])):dn>0?putHand(w,!!s,handAt([nk[0]+.62,nk[1]-1.35,nk[2]+z*1.35],[.75,-.5,-.25*q],[-.3,-.35,-q]),mG,Math.min(1,dn*1.4)):rel?putHand(w,!!s,new THREE.Matrix4().multiplyMatrices(mG,handAt([.12,.62,-.22*f.hd],[.35,.9,.1*f.hd],[.5,-.2,.8*f.hd]))):arm||brace>0?freeHand(w,!!s,brace>0&&handAt([nk[0]+1.75,Math.max(.2,nk[1]-.5),nk[2]+z*1.7],[1,.15,.3*q],[.1,-1,0]),brace,arm&&(([e,h])=>handAt(h,[h[0]-e[0],h[1]-e[1],h[2]-e[2]],[0,-.15,-q]))(arm[s]),Math.min(1,pw*1.3)):hold(w,!!s,'fore',mG);
  const sh=w.carry(JT.chest,SHO[s]);let bend=[-.12,lerp(-1,-.45,fp),q*(free?1.4:.62)];if(arm)bend=mix(bend,[0,1,2].map(i=>arm[s][0][i]-(sh[i]+h[i])/2),pw);limb(w,s?JT.armR:JT.armL,s?JT.foreR:JT.foreL,sh,h,L1,L2,...bend);
  // Down on the back knee when crouched and still, or sliding. Up on both feet to move.
  const lead=q*f.hd>0,kn=st===1?(sl?1:(1-Math.min(1,sp*.25))*(1-Math.min(1,L*.6))*(1-Math.min(1,rose*3)))*Math.max(0,-q*f.hd):0,wk=ph+(s?0:Math.PI),sw=Math.sin(wk)*am,l=Math.max(0,Math.cos(wk))*am*.55,stand=(st?.75:sp>1&&!sl?0:.62)*q*f.hd;
  let to; // each foot: ahead, up, to the side, and how far its toe tips
  if(air){const k=lead?ease(u*1.15):ease(u*1.7),tl=lerp(lead?-.3:.7,lead?1.5:1.62,k),L=lead?lerp(1.9,2.7,k):2.8;to=[hip[0]-Math.sin(tl)*L,hip[1]-Math.cos(tl)*L-.7,z*1.2,lerp(-.7,-1.45,k)]}
  else if(pr){const k=Math.sin(clamp(f.ld/(lead?.5:.42),0,1)*Math.PI);to=[f.b-2.5+k*.55+Math.sin(wk)*.5*Math.min(1,sp*.2)*(p.glide>0?0:1),k*(lead?.6:.85),z*1.5,-1.35]}
  else{ // leaning: the near foot steps out under the hips, and the far one stays put, up on its toes, for as long as that leg reaches
   const fx=stand*(1-go),z0=(back+z*lerp(1.25,.55,go))*G,far=Math.min(2,.3+Math.sqrt(Math.max(.04,((L3+L4)*.98)**2-(hh-.33-.14*w1)**2-fx*fx))),fz=L>.01?G*Math.max(z0,hip[2]*G+(q===G?.5:-far)):z*lerp(1.25,.55,go);
   to=[f.b+Math.cos(md)*sw+fx,l,fz+Math.sin(md)*sw,-l*.7-(q===-G?.55*w1:0)-kn*1.05-Math.max(0,-sw)*.35];
   // the step into a slide, from a crouch: the foot on that side reaches out and plants, and the other one stays put and pushes (Goldy, Dec 30)
   if(p.lead&&st===1){const D=p.lead.d,k=1-p.lead.t/p.lead.T,c=Math.cos(md),n=Math.sin(md),near=Math.abs(n)>.3?q*n>0:q>0,g=ease(k/.6),far=2.5*p.lead.f,x=near?lerp(.2,far+.2,g)-D:Math.max(-2,-.2-D),e=[c*x,near?.4*Math.sin(Math.PI*Math.min(1,k/.6)):.25*ease((D-1.6)/.8),z*.9+n*x,near?0:-.9*ease(D/1.6)],m=ease(k*6);to=to.map((v,i)=>lerp(v,e[i],m))}
   if(out){const F=lead?2.75:.75,Z=z*(lead?.5:-.2),c=Math.cos(md),n=Math.sin(md),e=[hip[0]+F*c-Z*n,0,back+F*n+Z*c,lead?.95:-.5];to=to.map((v,i)=>lerp(v,e[i],out))}}
  // a new move starts from where the foot was, so nothing jumps
  // going over a snake beam, feet and knees tuck up out of its way
  let lift=0;if(air&&p.over){const O=p.over,at=O.d*u+to[0]+.7;lift=O.h*ease((at-O.i+1.5)/1.5)*(1-ease((at-O.o)/1.5));to[1]=Math.max(to[1],lift)}
  const was=f.ft[s];if(turn&&was)f.df[s]=was.map((v,i)=>v-to[i]);const D=f.df[s];if(D){const k=f.mt*(air?16:12),m=(1+k)*Math.exp(-k);for(let i=0;i<4;i++)to[i]+=D[i]*m;if(m<.01)f.df[s]=null}f.ft[s]=to;
  const tip=to[3],floor=FOOT+(tip<0?-Math.sin(tip)*.58:Math.sin(tip)*.3);let ft=[to[0],Math.max(0,to[1])+floor,to[2]]; // a tipped foot rests on its toe or heel
  const ky=hy*1.4,kx=lerp(1,.75,kn);let knee=[kx*Math.cos(ky),lerp(lerp(.25,-.05,kn),air?-1:.25,fp),lerp(z*.4+kx*Math.sin(ky)+(lead?0:q*1.5*out),z*3,fp)];
  mH.makeRotationFromEuler(eu.set(0,-(hy*2.2)*(sl?.5:1-.5*out)-.14*q*(1-fp),tip,'YXZ'));
  if(R){const X=new THREE.Vector3(...R.toe[s]).normalize(),Y=new THREE.Vector3(...R.sole[s]);Y.addScaledVector(X,-Y.dot(X)).normalize();const Z=new THREE.Vector3().crossVectors(X,Y),t=R.foot[s];
   ft=mix(ft,[t[0],Math.max(t[1],FOOT*Y.y+Math.max(-.58*X.y,.25*X.y)+.15*Math.abs(Z.y)),t[2]-G*ts]);knee=mix(knee,[0,1,2].map(i=>R.knee[s][i]+.15*R.ahead[i]));mH.makeRotationFromQuaternion(new THREE.Quaternion().setFromRotationMatrix(mH).slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,Y,Z)),on))}
  limb(w,s?JT.thighR:JT.thighL,s?JT.shinR:JT.shinL,w.carry(JT.pelvis,HIPS[s]),ft,L3,L4,...knee,.22+lift);w.place(s?JT.footR:JT.footL,mH.setPosition(...ft))}
 f.b=wasB;f.h=wasH;const k=offBox(p);if(k<1)poseStart(p,f,x,y,face,o.pi||0,k);return f}
/* On the start box (start.ts): everyone stands at their spot with the tip of the marker on the box, turned the way that spot runs, and looks downfield. In the count they settle onto
   their legs, and at the buzzer they blend into their run. Only how they're drawn: which way they face, see, and run is the same as ever. */
const offBox=p=>p.spot==null||p.out||mode==='demo'||play&&play.kind!=='break'?1:phase==='look'||phase==='count'?0:phase==='live'?ease(pointT/INTO):1,sM=new THREE.Matrix4(),sW=new THREE.Matrix4();
const gunAt=STANCES.map(s=>s.gun.map(m=>new THREE.Matrix4().set(m[0],m[3],m[6],m[9],m[1],m[4],m[7],m[10],m[2],m[5],m[8],m[11],0,0,0,1)));
function poseStart(p,f,x,y,face,pi,k){const j=p.side?4-p.spot:p.spot,c=STANCES[j],yaw=c.turn+(p.side?Math.PI:0),w=f.who,bs=w.mesh.skeleton.bones,now=k?bs.map(b=>b.matrix.clone()):null,t=phase==='look'?0:phase==='count'?phT:COUNT+pointT,load=ease((t-1.2)/1.6),
 br=calm?0:Math.sin(t*2.3+p.i*1.3),low=f.cr=(f.cr||0)+((p.st?1:0)-(f.cr||0))*.2,hand=handOf(p)>0?1:0,nat=c.turn>0?0:1,H=c.hip-load*.07+br*.015-low*1,ln=c.lean+load*.08+br*.012+low*.25,sl=Math.sin(ln),cl=Math.cos(ln),hip=[0,H,0],nk=[sl*2,H+cl*2,0],q0=nat?1:-1;
 const mg=sM.copy(f.hd>.98?gunAt[j][1]:f.hd<-.98?gunAt[j][0]:between(gunAt[j][0],gunAt[j][1],(f.hd+1)/2));
 w.set(JT.pelvis,hip,[Math.sin(ln*.6),Math.cos(ln*.6),0],[Math.cos(ln*.6),-Math.sin(ln*.6),q0*c.hips]);w.set(JT.chest,hip,[nk[0],nk[1]-H,0],[cl*Math.cos(c.chest),-sl*Math.cos(c.chest),f.hd*Math.sin(c.chest)]);
 const lk=clamp(adiff(face,yaw),-1.4,1.4)*.96;w.place(JT.head,mH.makeRotationFromEuler(eu.set(0,-lk,clamp(pi,-.5,.5)*.6-.05,'YZX')).setPosition(nk[0]+.1+.14*Math.cos(lk),nk[1]+.19,.14*Math.sin(lk)));w.place(JT.gun,mg);
 for(const s of[0,1]){const q=s?1:-1,mine=s===hand,h=mine?hold(w,!!s,'grip',mg):putHand(w,!!s,handAt([nk[0]+c.free[0],nk[1]+c.free[1],q*c.free[2]],[.75,-.1,-.35*q],[-.2,-.25,-q])),sh=w.carry(JT.chest,SHO[s]);
  limb(w,s?JT.armR:JT.armL,s?JT.foreR:JT.foreL,sh,h,L1,L2,...(mine?[-1,-.35,.6*q]:[-.6,-.9,.7*q]));
  const b=s===nat,to=b?c.back:c.front,tp=b?c.toe:0,ft=[to[0],FOOT-Math.sin(tp)*.58,q*to[1]];
  limb(w,s?JT.thighR:JT.thighL,s?JT.shinR:JT.shinL,w.carry(JT.pelvis,HIPS[s]),ft,L3,L4,1,.1,q*.3,.22);w.place(s?JT.footR:JT.footL,mH.makeRotationFromEuler(eu.set(0,-q*.15,tp,'YXZ')).setPosition(...ft))}
 // their feet, as the game draws them now: turned to their run or your view. Someone taller or shorter than 6 ft stands a bit off the spot, so the tip still meets the box
 const g=f.g,T=p.tall,tip=vA.set(1.832,.0625,0).applyMatrix4(gunAt[j][hand]),c0=Math.cos(yaw),s0=Math.sin(yaw),X=(1-T)*(tip.x*c0-tip.z*s0),Y=(1-T)*(tip.x*s0+tip.z*c0);g.updateMatrix();
 sW.makeRotationY(-yaw).scale(vB.setScalar(T)).setPosition(x+X,0,y+Y).premultiply(mH.copy(g.matrix).invert());
 bs.forEach((b,i)=>{b.matrix.premultiply(sW);if(k)b.matrix.copy(between(b.matrix,now[i],k))})}

/* ---------- screen, camera, and your marker ---------- */
let W=1,H=1,tall=false,stickR=54,gl=null,cam=null,handS=null,handC=null,hand=null,balls3=null,ptScale=0,edge=0,kick=0;
const ov=$('o'),g2=ov.getContext('2d'),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
/* Sharpness is dots on the screen for each dot of the page. At 2, an iPad draws three times as many as an iPhone, so it gets 1.5 (Goldy's pick, Dec 28).
   If a device can't keep up, frame() draws softer, and remembers what worked. Each new point then tries a step sharper (sharpen), unless that was too much twice. */
const TOP=Math.min(PHONE?2:1.5,devicePixelRatio||1),tooMuch={},soften=v=>{opt.sharp=ptScale=v;slow=0;save();resize()};
// Times three pictures a step sharper, while the camera is still flying in. Reading one dot back makes the graphics chip finish each one.
function sharpen(){const was=ptScale,to=Math.min(TOP,was+.25);if(tooMuch[to]>1)return;const c=gl.getContext(),dot=new Uint8Array(4),one=()=>{draw(0,1);c.readPixels(0,0,1,1,c.RGBA,c.UNSIGNED_BYTE,dot)};soften(to);one();const t=performance.now();for(let i=0;i<3;i++)one();if(performance.now()-t>3e3*pace*.7)soften(was)}
function init3(){gl=new THREE.WebGLRenderer({canvas:$('c'),antialias:true,powerPreference:'high-performance'});gl.autoClear=false;cam=new THREE.PerspectiveCamera(60,1,.12,1400);cam.rotation.order='YXZ';ptScale=clamp(opt.sharp||TOP,1,TOP);
 handS=new THREE.Scene();handC=new THREE.PerspectiveCamera(52,1,.05,20);dress();
 balls3=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshBasicMaterial({toneMapped:false}),260);balls3.frustumCulled=false;balls3.setColorAt(0,new THREE.Color());scene.add(balls3);}
/* Your own marker, gloves, and sleeves: the same ones everyone sees on you. The pod only shows while you reload. */
function buildHand(){if(hand){handS.remove(hand);hand.who.dispose()}hand=new THREE.Group();const w=hand.who=new Player(KIT[0],hand.looks=looks(P[0]),0,printOf(P[0]||{bid:0}),true);hand.pod=makePod();w.place(JT.gun,mG.identity());hand.add(w.mesh,hand.pod,hand.tube=tube(w.mesh));hand.rotation.order='YXZ';handS.add(hand)}
/* Lined up, the marker's body hides its own barrel, and you aim by that. So the barrel is drawn once more, in the same look, only where something hides it.
   It's the marker's own barrel: every triangle ahead of the body, close around the bore. */
function tube(m){const g=m.geometry,at=g.getAttribute('position'),j=g.getAttribute('skinIndex'),ix=g.index,B=m.skeleton.boneInverses[JT.gun],v=new THREE.Vector3(),on=i=>{if(j.getX(i)!==JT.gun)return false;v.fromBufferAttribute(at,i).applyMatrix4(B);return v.x>.6&&v.x<2&&hyp(v.y-.0625,v.z)<.065},keep=[];
 for(let i=0;i<ix.count;i+=3){const t=[0,1,2].map(k=>ix.getX(i+k));if(t.every(on))keep.push(...t)}
 const G=new THREE.BufferGeometry();Object.assign(G.attributes,g.attributes);G.setIndex(keep);const M=m.material.clone();M.onBeforeCompile=m.material.onBeforeCompile;M.customProgramCacheKey=m.material.customProgramCacheKey;M.transparent=true;M.blending=THREE.NormalBlending;M.depthWrite=false;M.depthFunc=THREE.GreaterDepth;
 const q=new THREE.SkinnedMesh(G,M);q.bind(m.skeleton,new THREE.Matrix4());q.frustumCulled=false;q.renderOrder=1;q.visible=false;return q}
const PODM=new THREE.Matrix4(),OWNG=new THREE.Matrix4(); // OWNG turns your marker, and both hands on it, but not your shoulders
function holdOwn(r){const w=hand.who,q=hs<0?-1:1,R=q>0,A=[[JT.armL,JT.foreL],[JT.armR,JT.foreR]],load=r>.15;w.place(JT.gun,OWNG);limb(w,...A[+R],[-1.5,-1.15-.5*lined,.35*q],hold(w,R,'grip',OWNG),L1,L2,-.2,-1,.6*q);
 // loading: the free hand tips a pod into the hopper, lid end down, with the elbow bent and out to the side
 hand.pod.visible=load;if(load){hand.pod.position.set(.3,1.12-r*.22,0);hand.pod.rotation.set(0,-1.5*q,-.3,'ZYX');hand.pod.updateMatrix();PODM.copy(hand.pod.matrix)}const SH=load?[-.75,-.2,-.9]:[-.75,-1.5+r*.9,-.95-r*.2];
 limb(w,...A[+!R],[SH[0],SH[1],SH[2]*q],load?holdPod(w,!R,PODM):hold(w,!R,'fore',OWNG),L1,L2,...(load?[.2,.8,-q]:[-.2,-1,-.8*q]))
 // that sleeve ends at the shoulder, and a bent arm would show its open end on an upright phone, so it runs on out of sight
 if(load)w.mesh.skeleton.bones[A[+!R][0]].matrix.multiply(mG.makeScale(1,2,1).setPosition(0,-L1,0))}
function resize(){if(!gl)return;W=innerWidth;H=innerHeight;tall=H>W;stickR=Math.min(W,H)>600?66:52;gl.setPixelRatio(ptScale);gl.setSize(W,H,false);const d=Math.min(2,devicePixelRatio||1);ov.width=W*d;ov.height=H*d;g2.dpr=d;still3=due=0;cam.aspect=handC.aspect=W/H;handC.fov=tall?66:52;handC.updateProjectionMatrix();mapDirty();placeBtns();if(ctl)ctlUI()}
/* Width is saved apart for each view, so a narrow third person leaves your own view alone. Zoomed in from third person, it's your own view's. */const fovs=()=>tall?80:58,third=()=>!!opt.view3&&!watch,crossY=()=>third()?lerp(CROSSY,.5,ease(zoomK)):.5,widen=()=>third()?lerp(opt.vw,opt.vw1,ease(zoomK)):opt.vw1;let zoomK=0,hs=1,rush=0,lined=0,upK=0,bare=0,ownT=1;
const lerp=(a,b,k)=>a+(b-a)*k;
const EDGE=[];function edges(){const c=cam.position;for(const[o,x,z,r]of EDGE)o.visible=tpK<=0||(r?(c.x-x)*(75-x)>0:(c.z-z)*(60-z)>0)}
function setCam(dt,al){const me=P[0],m=mode!=='demo'&&phase!=='demo';let fov=fovs();const over=!m||phase==='done'||phase==='replay'||phase==='recap'||watch;if(!over)fov+=widen();cam.clearViewOffset&&cam.clearViewOffset();let x,y,z,yaw,pitch;
 if(m)rideAt(al);toEye();zoomK+=((S.zoom&&phase==='live'?1:0)-zoomK)*(1-Math.exp(-dt*16));
 if(!m||phase==='done'){const t=performance.now()/1000*(calm?0:.045)-1.1;x=75+Math.cos(t)*88;y=60+Math.sin(t)*76;z=30;yaw=Math.atan2(60-y,75-x);pitch=-.33;fov=tall?74:52;const r=$('menu').getBoundingClientRect();if(!$('menu').hidden)cam.setViewOffset(W,H,-r.right/2,0,W,H)}
 else if(phase==='replay'){const f=rec[Math.min(rec.length-1,rep.f|0)],s=f.p.find(p=>p.i===lastKill[0]),v=f.p.find(p=>p.i===lastKill[1]);const a=Math.atan2(v.y-s.y,v.x-s.x);x=s.x-Math.cos(a)*7-Math.sin(a)*2.5;y=s.y-Math.sin(a)*7+Math.cos(a)*2.5;z=10;x=clamp(x,-3,153);y=clamp(y,-3,123);yaw=Math.atan2(v.y-y,v.x-x);pitch=Math.atan2(2.5-z,hyp(v.x-x,v.y-y));fov*=.72}
 else if(phase==='recap'){recapCam();return}
 else if(watch){const q=Math.tan(fov*DEG/2),v=tall;x=75-(v?10:0);y=60+(v?0:9);z=(v?Math.max(84/q,68/(q*W/H)):Math.max(72/q,84/(q*W/H)));yaw=v?0:-HP;pitch=-1.45}
 else{x=lerp(me.x0,px(me),al);y=lerp(me.y0,py(me),al);z=me.ez;yaw=view.yaw;pitch=view.pitch;const sp=hyp(me.vx,me.vy);if(!calm&&(!third()||eyeOn)&&me.dive<=0&&me.slide<=0){z+=Math.sin(me.step*1.24)*Math.min(.13,sp*.0075)*(1-lined)}
  
  if(phase==='look'){const k=clamp(phT/2,0,1),e=k*k*(3-2*k),u=1-e;x=lerp(-14,x,e);z=lerp(46,z,e);y=lerp(60,y,e);pitch=lerp(-.56,pitch,e)}
  else if(S.fly>0&&S.from){const k=clamp((1.25-S.fly-.25)/.95,0,1),e=k*k*(3-2*k),o=S.from;x=lerp(o.x,x,e);y=lerp(o.y,y,e);z=lerp(o.z,z,e)+Math.sin(e*Math.PI)*13;pitch=lerp(o.pitch,pitch,e)-Math.sin(e*Math.PI)*.4;yaw=o.yaw+adiff(yaw,o.yaw)*e}
  rush+=((calm||third()&&!eyeOn||phase!=='live'?0:clamp((sp-16)/14,0,1))-rush)*(1-Math.exp(-dt*4));fov=2*Math.atan(Math.tan((fov+rush*6)*DEG/2)/lerp(1,ZOOM,zoomK))/DEG}
 if(!over&&third())[x,y,z,yaw,pitch]=boom(x,y,z,yaw,pitch,dt,(phase==='look'?ease(phT/2):1)*(1-ease(zoomK)));else tpK=0;
 if(!over)pitch+=Math.atan((1-2*crossY())*-Math.tan(fov*DEG/2));cam.fov=fov;cam.position.set(x,z,y);cam.rotation.set(pitch,-yaw-HP,0);cam.updateProjectionMatrix();cam.updateMatrixWorld();cam.f=[Math.cos(yaw),Math.sin(yaw)]}
/* Third person. The camera rides behind the shoulder you shoot from, swinging across when you
   switch hands (opt.vs is how wide: .2 ft each way to start with, Goldy, Dec 29), and well above your head, so it looks over bunkers and down the field.
   However it moves, it keeps looking at the same spot (aimAt), so it never turns your aim. Anything solid between you and the camera lifts it over first, and
   only then pulls it in. Zoom brings it down to your own eyes. It can back up as far as the walls (OUT3), and whichever net and boards it goes behind are left out of the picture. */
let tpK=0,tpIn=1,tpUp=0,tpS=null,tpH=1;
/* Leaning moves the camera gently, not with a jerk, and it swings across when you switch hands. That goes with the game's own steps, not the pictures, so a shot knows right where the
   camera is. ride(0) is where a step starts. between steps, rideAt puts it in between. tpO is how far it's moved with your lean, and tpL is the lean itself */
let tpS0=[0,0],tpL0=[0,0],tpO=[0,0],tpL=[0,0],eased=false; // eased: a step already cleared the camera's way, so the next picture doesn't
function rideAt(k){const me=P[0],m=(a,b)=>[lerp(a[0],b[0],k),lerp(a[1],b[1],k)];tpL=m(tpL0,[me.lx,me.ly]);if(tpS)tpO=m(tpS0,tpS)}
function ride(dt){const me=P[0],K=1-Math.exp(-dt*9);if(!dt){tpL0=[me.lx,me.ly];tpS0=tpS||tpL0}else{if(tpS)tpS=[tpS[0]+(me.lx-tpS[0])*K,tpS[1]+(me.ly-tpS[1])*K];tpH+=((me.hd||1)-tpH)*(1-Math.exp(-dt*7))}rideAt(1);if(dt&&tpS&&third()&&phase==='live'){clearBoom(px(me),py(me),me.ez,view.yaw,eyeOn?eyeIn.pitch:view.pitch,dt);eased=true}}
function boomAt(x,y,z,yaw,pitch,up){const D=back3(pitch),c=Math.cos(yaw),s=Math.sin(yaw);return[x-c*D-s*opt.vs*tpH,y-s*D+c*opt.vs*tpH,Math.max(1.3,high3(z,pitch)+up)]}
// how much of the way from your head to the camera is open, with room around it
function boomFree(a,b){const n=Math.ceil(hyp(b[0]-a[0],b[1]-a[1],b[2]-a[2])/.4);for(let i=1;i<=n;i++){const k=i/n,x=lerp(a[0],b[0],k),y=lerp(a[1],b[1],k),z=lerp(a[2],b[2],k),r=.25+.35*k;for(const[u,v,w]of[[0,0,-r],[r,0,0],[-r,0,0],[0,r,0],[0,-r,0]])if(solid(x+u,y+v,z+w))return Math.max(0,(i-1)/n)}return 1}
// up over anything solid between you and the camera, and in if that isn't enough
function clearBoom(x,y,z,yaw,at,dt){const ax=x-tpL[0]+tpO[0],ay=y-tpL[1]+tpO[1],head=[ax,ay,Math.max(z,2.2)+.7];
 let up=0,f=0,b=null;for(const u of[0,1.5,3,5,7]){const c=boomAt(ax,ay,z,yaw,at,u);c[0]=clamp(c[0],-OUT3,FW+OUT3);c[1]=clamp(c[1],-OUT3,FH+OUT3);const g=boomFree(head,c);if(g>f+.02){f=g;up=u;b=c}if(g===1)break}
 tpUp+=(up-tpUp)*(dt?1-Math.exp(-dt*7):1);b=boomAt(ax,ay,z,yaw,at,tpUp);b[0]=clamp(b[0],-OUT3,FW+OUT3);b[1]=clamp(b[1],-OUT3,FH+OUT3);const g=boomFree(head,b);tpIn=g<tpIn||!dt?g:tpIn+(g-tpIn)*(1-Math.exp(-dt*5));}
function boom(x,y,z,yaw,pitch,dt,k){const me=P[0],at=eyeOn?eyeIn.pitch:pitch;if(!tpS||!dt||hyp(tpS[0]-me.lx,tpS[1]-me.ly)>4){tpS=tpS0=[me.lx,me.ly];tpL0=tpS;tpH=me.hd||1;rideAt(1)}
 if(!eased||!dt)clearBoom(x,y,z,yaw,at,dt);eased=false;
 tpK=k*tpIn;return camAt(x,y,z,yaw,pitch,k)}
// where that puts the camera for an eye at x, y, and z, and the way it looks
function camAt(x,y,z,yaw,pitch,k,plain){const at=eyeOn?eyeIn.pitch:pitch,q=tpIn,ax=x-tpL[0]+tpO[0],ay=y-tpL[1]+tpO[1],hz=Math.max(z,2.2)+.7,b=boomAt(ax,ay,z,yaw,at,tpUp);b[0]=clamp(b[0],-OUT3,FW+OUT3);b[1]=clamp(b[1],-OUT3,FH+OUT3);
 const c=[lerp(x,lerp(ax,b[0],q),k),lerp(y,lerp(ay,b[1],q),k),lerp(z,lerp(hz,b[2],q),k)],to=(a,s,h)=>{const X=x+Math.cos(a)*s-c[0],Y=y+Math.sin(a)*s-c[1];return[Math.atan2(Y,X),Math.atan2(h-c[2],hyp(X,Y))]};
 if(eyeOn&&!plain){const s=eyeIn.spot;return[...c,...to(yaw,s,z+Math.tan(pitch)*s)]}
 const A=aimAt(z,pitch),l=[to(yaw,Math.cos(at)*FAR3,0)[0],to(yaw,A.s,A.z)[1]],/* sideways it looks far down your line, so a wide Swing leaves you where you are in the picture however you look */o=eyeIn.out;if(plain||!o||!zoomK)return[...c,...l];
 const n=to(yaw+o.yaw,o.s,z+Math.tan(A.pitch+o.pitch)*o.s),f=ease(Math.min(1,zoomK*3));return[...c,l[0]+adiff(n[0],l[0])*f,lerp(l[1],n[1],f)]}
/* Where your barrel points, from an eye at x, y, and z. In your own view, straight ahead. In third person, at the first thing under the crosshair: a bunker, an opp in plain view, or the
   turf, looking past any bunker right by you. So your paint meets the crosshair there, and it's always under the crosshair's line on the way, never over it. It follows whatever you put
   the crosshair on, and that's all it does: the crosshair stays in the middle, and nothing turns you, leads, or allows for drop. Ahead of a runner there's only turf or netting, and
   it counts turf as GRASS high, so the paint isn't as low where they're going. */
// The marker you see eases over when what's under the crosshair changes, in a few pictures. A shot never waits for it: it's straight on the line from the first one
let tip3=0,turn3=0;function shown(a,hot,dt){const t=adiff(a.yaw,view.yaw),k=!dt||hot||Math.abs(a.pitch-tip3)>.7?1:1-Math.exp(-dt*18);tip3+=(a.pitch-tip3)*k;turn3+=(t-turn3)*k;return{...a,yaw:view.yaw+turn3,pitch:tip3}}
const GRASS=.9,BYYOU=3;
// the first thing along a line of sight from c, once it's past you at x and y
function spotOn(c,u,x,y){const h2=u[0]*u[0]+u[1]*u[1],by=B.filter(b=>hyp(b.x-x,b.y-y)<b.r+BYYOU+1&&(pip(b.p,x,y)||near(b.p,x,y)[0]<BYYOU)),opp=P.filter(q=>q.side&&!q.out&&!q.gone&&(!opt.lit||P[0].eyes[q.i])),t0=((x-c[0])*u[0]+(y-c[1])*u[1])/h2;
 let t=t0+1,a=c.map((q,i)=>q+u[i]*t);for(;t<t0+140;t+=.45){const q=c.map((q,i)=>q+u[i]*t),W=through(...a,...q,by);if(W)return[W.x,W.y,W.z];a=q;if(q[2]<8&&opp.some(e=>{const k=bend(e,q[2]);return q[2]<topOf(e)&&hyp(q[0]-e.x-e.lx*k,q[1]-e.y-e.ly*k)<wide(e)})||q[2]<GRASS||q[0]<0||q[1]<0||q[0]>FW||q[1]>FH)break}return a}
function barrel(x,y,z){const yaw=view.yaw;if(own()||!tpS||S.fly>0){const a=aimAt(z,view.pitch);return{yaw,pitch:a.pitch,lift:a.lift,s:own()?0:a.s}}
 const[X,Y,Z,w,e]=camAt(x,y,z,yaw,view.pitch,1-ease(zoomK)),h=Math.cos(e),u=[Math.cos(w)*h,Math.sin(w)*h,Math.sin(e)];
 const a=spotOn([X,Y,Z],u,x,y);
 const dx=a[0]-x,dy=a[1]-y,s=Math.max(1,hyp(dx,dy)),g=Math.atan2(a[2]-z,s);return{yaw:yaw+adiff(Math.atan2(dy,dx),yaw),pitch:g,lift:Math.atan(OVER3/hyp(s,a[2]-z)),s}}
const o3=new THREE.Object3D(),c3=new THREE.Color(),q3=new THREE.Vector3();
function toScreen(x,y,z){q3.set(x,z,y).project(cam);return q3.z>1?null:[(q3.x+1)*W/2,(1-q3.y)*H/2]}
function draw(dt,al){now.value=opt.stain?-1:T;alive3(dt);const m=phase!=='demo',rc=phase==='recap',rp=phase==='replay'||rc,st=rc?recapNow():rp?rec[Math.min(rec.length-1,rep.f|0)]:null,me=P[0];setCam(dt,al);edges();if(opt.lit)litOn(m&&!rp&&phase!=='done',!dt);else if(litM)litOff();
 for(const f of figs)if(f)f.g.visible=false;let meF=null;
 const L=!Player?[]:st?st.p:P;for(const p of L){const wk=!st&&p.out&&p.wk;if(!rc&&P[p.i].gone)continue;const mine=m&&!rp&&!p.i&&third()&&phase!=='done',self=m&&!(mine&&tpK>.3)&&!watch&&!p.i&&!rp&&phase!=='done'&&S.fly<=0&&!(phase==='look'&&phT<1.7);if(self)continue;  if(wk){if(hyp(wk.x-cam.position.x,wk.y-cam.position.z)>2.6)pose({...p,st:0,lx:0,ly:0,vx:wk.vx,vy:wk.vy,step:wk.step,rl:0,dive:0,slide:0,glide:0,lead:null},wk.x,wk.y,wk.a,dt).g.scale.setScalar(1);continue}
  const x=st?p.x+p.lx:lerp(p.x0,px(p),al),y=st?p.y+p.ly:lerp(p.y0,py(p),al);if(m&&!rp&&hyp(x-cam.position.x,y-cam.position.z,tallAt(p,HT)*.8-cam.position.y)<(mine?2.2:p.side?2.6:own()&&offBox(P[0])<1?4.3:3.8)&&(!p.i||p.out||!p.side))continue; // don't look out from inside a body
  const mine3=mine&&!p.out,A3=mine3&&shown(barrel(x,y,p.ez),T-p.lastFire<.5,dt),F=pose(p,x,y,mine3?view.yaw:p.a,p.net?0:rc?dt*(recapSlow()?RCP.slow:RCP.fast):dt,{pi:p.out?0:st||p.net?p.pi:p.ai&&p.lastFire>T-1?clamp(Math.atan2(p.aimZ-gunZ(p),p.aimD),-.4,.4):mine3?A3.pitch:0,line:mine3?{yaw:A3.yaw,pitch:A3.pitch,lift:A3.lift,ez:p.ez}:null});if(mine3)meF=F;if(rc)F.g.scale.multiplyScalar(recap.big);F.T=rp?-9:T}
 // paint in the air, stretched along its path so you can follow it
 let n=0;for(const b of st?st.b:balls){if(n>=260)break;const t=drawn(b,...b.tr),w=drawn(b,b.x,b.y,b.z),dx=w[0]-t[0],dy=w[1]-t[1],dz=w[2]-t[2],l=hyp(dx,dy,dz)||1,k=rc?st.k:rp?1:al,far=rc?clamp(hyp(b.x-cam.position.x,b.y-cam.position.z,cam.position.y)/22,1.5,5):clamp(hyp(b.x-cam.position.x,b.y-cam.position.z)/32,1,3),W=rc?.06:b.o||me.ai?.056:.04; // yours is about real size, and everyone else's is 40% bigger, so you can watch it come in (Goldy, Dec 30). Both get bigger far away. Only the look: hits don't use it
  const room=hyp(t[0]+dx*k-b.ox,t[1]+dy*k-b.oy,t[2]+dz*k-b.oz)-(b.o||me.ai||rp||third()&&tpK>.3?TIP3:TIP*lerp(1,ZOOM,zoomK));if(room<=0)continue; // not seen until it's out of the barrel (Goldy, Dec 31). Zoom doesn't make your marker any bigger, so it's farther out then
  o3.position.set(t[0]+dx*k,t[2]+dz*k,t[1]+dy*k);o3.lookAt(q3.set(o3.position.x+dx,o3.position.y+dz,o3.position.z+dy));o3.scale.set(W*far,W*far,Math.min(rc?1.3:.8,.15+l*.11,Math.max(W*far,room)));o3.updateMatrix();balls3.setMatrixAt(n,o3.matrix);balls3.setColorAt(n++,c3.set(COL[b.s]))}balls3.count=n;balls3.instanceMatrix.needsUpdate=balls3.instanceColor.needsUpdate=true;
 gl.clear();const thin=!rc&&meF&&Math.min(opt.mk3,opt.pl3)<1;if(thin)meF.who.mesh.visible=false;if(rc)drawDark();else gl.render(scene,cam);if(thin){meF.who.mesh.visible=true;drawMe(meF)}
 const live=m&&!watch&&!rp&&phase!=='done'&&phase!=='look'&&!me.out&&S.fly<=0;if(live&&hand){drawHand(me,dt);if(!third()||tpK<=.3)drawOwn()}
 overlay(dt,live);if(rc)recapMarks(st)}
/* ---------- the replay when you get hit ---------- */
// pulls back from your eyes to the whole field, then moves in on you and whoever shot you for the slow part
function recapCam(){const r=recap,fov=fovs(),q=Math.tan(fov*DEG/2),v=tall,A=W/H,yaw=v?0:-HP,L=r.h[r.h.length-1].p,a=L.find(p=>p.bid===r.v),b=L.find(p=>p.bid===r.s)||a,far=v?Math.max(86/q,70/(q*A)):Math.max(78/q,84/(q*A)),
 e=ease((r.f-(r.h.length-1-RCP.last-40))/60),push=v?.09*e:.09,dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y),up=(v?dx:dy)/2+(v?20:26),ac=(v?dy:dx)/2+13,d=lerp(far,Math.min(far,Math.max(up/q,ac/(q*A),30)),e),X=lerp(75,(a.x+b.x)/2,e)-(v?push*d:0),Y=lerp(60,(a.y+b.y)/2,e)+(v?0:push*d),p=lerp(-1.32,-1.08,e),h=Math.cos(p)*d;
 let x=X-Math.cos(yaw)*h,y=Y-Math.sin(yaw)*h,z=-Math.sin(p)*d,w=yaw,t=p;const u=ease(r.t/RCP.zoom),o=r.from;if(u<1){x=lerp(o.x,x,u);y=lerp(o.y,y,u);z=lerp(o.z,z,u);w=o.yaw+adiff(yaw,o.yaw)*u;t=lerp(o.pitch,p,Math.min(1,u*1.5))}
 r.big=lerp(1,lerp(2,1.5,e),u);cam.fov=fov;cam.position.set(x,z,y);cam.rotation.set(t,-w-HP,0);cam.updateProjectionMatrix();cam.updateMatrixWorld();cam.f=[Math.cos(w),Math.sin(w)]}
// the field first, then a dark sheet over it, then the players and paint on top at full brightness
let darkS=null,darkC=null;function drawDark(){if(!darkS){darkS=new THREE.Scene();darkC=new THREE.OrthographicCamera(-1,1,1,-1,0,1);darkS.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({color:'#03100a',transparent:true,depthTest:false,depthWrite:false})),...scene.children.filter(o=>o.isLight).map(o=>o.clone()));darkS.fog=scene.fog}
 const men=new Set([balls3]);for(const f of figs)if(f)men.add(f.g);const was=scene.children.map(o=>o.visible),bg=scene.background,show=t=>scene.children.forEach((o,i)=>o.visible=was[i]&&(o.isLight||men.has(o)===t));
 show(false);gl.render(scene,cam);darkS.children[0].material.opacity=.74*ease(recap.t/RCP.zoom);gl.render(darkS,darkC);gl.clearDepth();scene.background=null;show(true);gl.render(scene,cam);scene.background=bg;scene.children.forEach((o,i)=>o.visible=was[i])}
function recapMarks(st){const c=g2,r=recap,on=ease(r.t/RCP.zoom*1.4-.4),big=Math.min(W,H)>600?1.35:1,done=r.f>=r.h.length-1;if(on<=0)return;c.globalAlpha=on;c.lineCap='round';
 for(const b of st.b){const x=lerp(b.tr[0],b.x,st.k),y=lerp(b.tr[1],b.y,st.k),z=lerp(b.tr[2],b.z,st.k),v=hyp(b.x-b.tr[0],b.y-b.tr[1])||1,l=Math.min(9,hyp(x-b.ox,y-b.oy)),p=toScreen(x,y,z),q=toScreen(x-(b.x-b.tr[0])/v*l,y-(b.y-b.tr[1])/v*l,z);if(!p||!q)continue;c.strokeStyle=COL[b.s];for(const[w,o]of[[6,.25],[2.4,.95]]){c.globalAlpha=on*o;c.lineWidth=w*big;c.beginPath();c.moveTo(...q);c.lineTo(...p);c.stroke()}}
 const tag=[];for(const p of st.p){const you=p.i===0,by=p.bid===r.s,q=toScreen(p.x+p.lx,p.y+p.ly,HT[p.st]*.5);if(!q)continue;if(!p.out||p.bid===r.v){const R=(you||by?17:13)*big;c.globalAlpha=on*.28;c.fillStyle=COL[p.side];c.beginPath();c.arc(...q,R*1.35,0,TAU);c.fill();c.globalAlpha=on;c.lineWidth=(you||by?3.4:2.2)*big;c.strokeStyle=you?'#fff':COL[p.side];c.beginPath();c.arc(...q,R,0,TAU);c.stroke()}if(you||by&&recapSlow())tag.push([you?'You':r.n,q,you?'#fff':COL[1],R0(you||by)*big])}
 function R0(x){return x?17:13}
 c.globalAlpha=on;if(done){const p=st.p.find(p=>p.bid===r.v),q=p&&toScreen(p.x+p.lx,p.y+p.ly,3.5);if(q){const k=Math.min(1,r.hold/.25);c.fillStyle=COL[1];for(let i=0;i<9;i++){const a=i*.7+.3,d=(16+i%3*8)*k*big;c.beginPath();c.arc(q[0]+Math.cos(a)*d,q[1]+Math.sin(a)*d,(5-i%3)*big,0,TAU);c.fill()}}}
 // names sit above, or below when they would run into each other
 tag.sort((a,b)=>a[1][1]-b[1][1]);tag.forEach((t,i)=>{const o=tag[1-i],near=o&&Math.abs(o[1][0]-t[1][0])<70&&Math.abs(o[1][1]-t[1][1])<70;badge(c,t[0],clamp(t[1][0],30,W-30),clamp(t[1][1]+(near&&i?1:-1)*(t[3]+18),20,H-20),t[2])});
 const s=Math.max(0,(r.h.length-1-r.f)/60),end=done||recapSlow();c.textAlign='center';c.lineJoin='round';const say2=(t,y,z)=>{c.font='800 '+z*big+'px '+FF;c.lineWidth=5;c.strokeStyle=INK;c.strokeText(t,W/2,y);c.fillStyle='#fff';c.fillText(t,W/2,y)};
 say2(done?r.n+' got you from '+Math.round(r.d)+' ft':end?'Slow motion':Math.ceil(s)+' seconds before the hit',H-(tall?64:34)*big,20);if(r.t>.5)say2('Tap to skip',H-(tall?42:14)*big,13);c.globalAlpha=1}
// 0 to 1 becomes a swing: up off the box, a touch past the line, then settled on it
const rise=u=>{if(u>=1)return 1;const k=Math.min(1,u/.68),e=1-(1-k)*(1-k);return e*1.05-(u>.68?.05*(u-.68)/.32:0)};
function drawHand(p,dt){if(hand.looks!==looks(p))buildHand();kick=Math.max(0,kick-dt*9);if(T-p.lastFire<.02)kick=Math.min(1,kick+.7);const sp=hyp(p.vx,p.vy),b=calm?0:Math.min(1,sp/18),s=p.step*.62,r=p.rl>0?Math.sin(clamp((1.7-p.rl)/1.7,0,1)*Math.PI):0,z=zoomK;
 hs+=(handOf(p)-hs)*(1-Math.exp(-dt*16));const mid=1-Math.abs(hs),low=!tall&&H<460,side=(tall?.4:low?.42:.62)*hs;hand.position.set(lerp(side,.02,z)+Math.sin(s)*.05*b,lerp(low?-.8:-.74,low?-1:-.92,z)+Math.abs(Math.cos(s))*.05*b-r*.22-mid*.3,lerp(-1.75,-1.5,z)+kick*.06);{const k=tall?.56:.72;hand.scale.setScalar(k)}hand.rotation.set(r*.35*(hs<0?-1:1),HP+Math.atan(hand.position.x/40),Math.atan(-hand.position.y/40)+kick*.012+r*.35);{const u=skyward(p);ownT+=((p.rl>0?0:1)-ownT)*(1-Math.exp(-dt*14));OWNG.makeRotationFromEuler(eu.set(lerp(-INWARD*ownT*(1-u)*(1-(p.tk||0)),CROSS.roll,p.cr)*hs,0,CROSS.sky*u,'ZXY')).setPosition(-.1*u,-.15*u,0)}
 {const d=1-rise(viewUp()),e=Math.max(0,d);if(d){hand.position.x+=e*.1;hand.position.y-=e*.5;hand.position.z-=e*.15;hand.rotation.z-=d*.95;hand.rotation.y+=d*.3}} // down on the start box, and coming up
 {const H=p.rl>0?[0,0,0,0,0]:HOLDS[p.hk||0].own,k=(p.tk||0)*(1-skyward(p)),e=k&&hand.own?1-Math.exp(-dt*13):1;hand.own=H.map((v,i)=>lerp(hand.own?hand.own[i]:v,v,e));if(k){const[x,y,c,a,b]=hand.own;hand.position.x+=x*k*hs;hand.position.y+=y*k;hand.position.z+=c*k;hand.rotation.y+=a*k*hs;hand.rotation.z+=b*k}} // tucked in behind a bunker. Loading already brings it in close
 /* Leaning out, aiming, and shooting bring your eye down beside the marker, along the barrel, and turn the marker see-through (Goldy, Dec 30, and Jan 1: "If I'm in first person mode and
   holding the lean, i should see the marker see-through. Zoom button just zooms further in", "And like, aiming"). Shooting, it's there by the time the
   first ball leaves, because paint only comes out of the barrel. It eases back to the open view half a second after, so running keeps it. */
 {const aim=aiming(dt),up=held()&&own(),on=p.rl<=0&&p.dive<=0&&p.slide<=0&&!p.sw&&viewUp()>=1&&(T-p.lastFire<.5||firing()&&p.hop>0||S.zoom||!third()&&(aim||up||!!(p.tx||p.ty||p.pop>=0)&&!!(S.post||tilt.on&&tilt.lean)));const hot=on&&T-p.lastFire<.5;if(hot)lined=1;else lined+=(+on-lined)*(1-Math.exp(-dt*(up?20:on?11.4:7)));if(lined<.002)lined=0;upK+=(+up-upK)*(1-Math.exp(-dt*(up?20:7)));if(upK<.002)upK=0;
  const open=(1-skyward(p))*(1-(p.tk||0)*(1-upK));
  const k=ease(lined)*(hot?1:open);handC.fov=lerp(tall?66:52,cam.fov,k);handC.updateProjectionMatrix();
  if(k){const q=hand.scale.x,v=LEVEL.set(0,.0625,0).applyMatrix4(OWNG),h=hand.position,R=hand.rotation;h.set(lerp(h.x,-v.z*q,k),lerp(h.y,(-OVER-v.y)*q,k),lerp(h.z,-BEHIND*q+kick*.03,k));R.set(R.x*(1-k),lerp(R.y,HP,k),R.z*(1-k)+barrel(p.x0,p.y0,p.ez).lift*k)}
  /* With no room for it ahead it stays tucked in, or it would be inside the bunker, but it still goes see-through. Holding a lean button brings it up anyway, as shooting does */const e=Math.max(k,ease(lined)),a=lerp(1,SEEN,e);bare=k;hand.see=[Math.min(a,opt.mk1),Math.min(a,opt.pl1)];hand.tube.visible=e>0;hand.tube.material.opacity=Math.min(SEEN,opt.mk1)*e}
 holdOwn(r);
 // Lined up, your own arms are right against your face: they shrink away, so there's less to draw, and more of the field to see
 if(bare){const e=Math.max(1e-4,1-bare);mH.makeScale(e,e,e);for(const j of[JT.armL,JT.foreL,JT.handL,JT.armR,JT.foreR,JT.handR])hand.who.mesh.skeleton.bones[j].matrix.multiply(mH)}}
// your eye when the marker's lined up, in feet: OVER the barrel, and BEHIND the grip (the mask's nose is 1 inch off the back of the marker, and your eye is 3 inches behind that). SEEN is how solid all of it looks then (Goldy, Dec 31: "40% for all").
const BEHIND=.44,SEEN=.4,LEVEL=new THREE.Vector3(),TIP=1.87+BEHIND,TIP3=3.3; // TIP is how far out the end of the barrel is from your eye, and TIP3 is that in third person, and on everyone else
// See-through, only the nearest side of the marker is drawn, or you'd see its insides: its depth goes in first, with no color. The same drawing style does both, so there's no new one to get ready (opacity under 0 tells it to skip the light)
function drawOwn(){gl.clearDepth();const t=hand.tube.visible;clear(hand.who.mesh,...hand.see,on=>{hand.tube.visible=t&&!on&&PART.value!==2;const m=hand.who.mesh.material,q=hand.pod.material;/* the pod you load is as solid as the marker */for(const k of['opacity','transparent','blending','colorWrite','polygonOffset','polygonOffsetUnits'])q[k]=m[k];gl.render(handS,handC)});hand.tube.visible=t}
/* The depth pass sits a hair (1 unit) farther back, so the same spot drawn again still counts as nearest. More than that, and thin things like your pods show what's under them (see-through.cjs). */
// The marker and the rest can be see-through by different amounts. Then each is drawn on its own, the more solid one first, so you see it through the other
function clear(mesh,marker,body,render){const m=mesh.material;for(const[part,a]of marker===body?[[0,body]]:marker>body?[[1,marker],[2,body]]:[[2,body],[1,marker]]){
  PART.value=part;const thin=a<1,only=on=>{m.opacity=on?-1:a;m.colorWrite=!on;m.polygonOffset=on;m.polygonOffsetUnits=+on;render(on)};m.transparent=thin;m.blending=thin?THREE.NormalBlending:THREE.NoBlending;if(thin)only(true);only(false)}
 PART.value=0;m.opacity=1;m.transparent=false;m.blending=THREE.NoBlending}
/* You, see-through, in third person: drawn after everything else, over the finished field, with only you and the lights on layer 1. */
function drawMe(g){const mesh=g.who.mesh,bg=scene.background;scene.background=null;cam.layers.set(1);mesh.layers.enable(1);for(const o of scene.children)if(o.isLight)o.layers.enable(1);g.g.visible=true;
 clear(mesh,opt.mk3,opt.pl3,()=>gl.render(scene,cam));cam.layers.set(0);mesh.layers.disable(1);scene.background=bg}

// everyone else's paint is drawn leaving their barrel, joining its real path by 30 ft. Yours is on its real path all the way
const drawn=(b,x,y,z)=>{const f=b.off?Math.max(0,1-hyp(x-b.ox,y-b.oy)/30):0;return f?[x+b.off[0]*f,y+b.off[1]*f,z+(b.off[2]||0)*f]:[x,y,z]};

/* ---------- on top of the picture ---------- */
const badge=(c,t,x,y,col,ink='#0b1a11')=>{c.font='800 14px '+FF;c.textAlign='center';const w=c.measureText(t).width+16;c.fillStyle=INK;c.beginPath();c.roundRect(x-w/2-2,y-14,w+4,28,9);c.fill();c.fillStyle=col;c.beginPath();c.roundRect(x-w/2,y-12,w,24,7);c.fill();c.fillStyle=ink;c.fillText(t,x,y+5)};
/* "Out!", "Long ball!", and the like float over whoever they're about. They keep clear of your crosshair, the score, the big
   message, and each other. Your own hits get the spot first, and a word with no room is left out. */
function words(c){const L=fx.filter(f=>f.k==='txt');if(!L.length)return[];const Y=H*crossY(),used=[[W/2-50,Y-50,W/2+50,Y+50],[W/2-115,0,W/2+115,50]],m=$('msg'),out=[];
 if(m.firstChild){const r=document.createRange();r.selectNodeContents(m);const b=r.getBoundingClientRect();if(b.width)used.push([b.left-6,b.top-4,b.right+6,b.bottom+4])}
 c.textAlign='center';c.font='800 19px '+FF;c.lineWidth=5;
 for(const f of L.sort((a,b)=>!!b.me-!!a.me)){const q=toScreen(f.x,f.y,f.z||6);if(!q||q[0]<0||q[0]>W)continue;const w=c.measureText(f.s).width/2+5,x=clamp(q[0],w,W-w),y0=q[1]-14+f.t*16;
  const free=o=>{const y=y0+o;return y>20&&y<H-8&&!used.some(u=>x+w>u[0]&&x-w<u[2]&&y+6>u[1]&&y-18<u[3])};let o=f.o||0;
  if(!free(o)){o=null;for(let d=4;d<140&&o==null;d+=4)o=free(-d)?-d:free(d)?d:null;if(o==null)continue;f.o=o}
  const y=y0+o;used.push([x-w,y-18,x+w,y+6]);out.push([f.s,x-w,y-18,x+w,y+6]);c.strokeStyle=INK;c.strokeText(f.s,x,y);c.fillStyle='#fff';c.fillText(f.s,x,y)}
 return out}
function overlay(dt,live){const c=g2,me=P[0];c.setTransform(c.dpr,0,0,c.dpr,0,0);c.clearRect(0,0,W,H);if($('hud').hidden)return;c.lineJoin='round';c.lineCap='round';
 for(const f of fx){if(f.k==='burst'){const q=toScreen(f.x,f.y,f.z);if(q){const d=hyp(f.x-cam.position.x,f.y-cam.position.z);if(d<70){c.fillStyle=COL[f.s];c.globalAlpha=f.t/.18*.8;const r=(1-f.t/.18)*90/d+1.5;for(let i=0;i<6;i++){c.beginPath();c.arc(q[0]+Math.cos(i*1.05)*r,q[1]+Math.sin(i*1.05)*r-r*.4,Math.max(.8,15/d),0,TAU);c.fill()}c.globalAlpha=1}}}}
 for(const f of fx)if(f.k==='spit'){const u=.4-f.t,g=Math.tan(cam.fov*DEG/2);c.fillStyle=COL[f.s];c.globalAlpha=Math.min(1,f.t/.15);for(const v of f.v){const x=f.x+v[0]*u,y=f.y+v[1]*u,z=f.z+v[2]*u-16*u*u,q=toScreen(x,y,z),d=hyp(x-cam.position.x,y-cam.position.z,z-cam.position.y);if(!q||d<.6)continue;c.beginPath();c.arc(q[0],q[1],clamp(v[3]*H/2/g/d,.7,4.5),0,TAU);c.fill()}c.globalAlpha=1}
 if(watch&&phase!=='replay'&&phase!=='done')for(const p of P){if(p.gone||p.out)continue;const q=toScreen(p.x,p.y,tallAt(p,HT)+3);if(q)badge(c,p.nick,q[0],q[1]-10,COL[p.side])}
 else if(phase==='live'||phase==='count')for(const e of P){if(e===me||e.out||me.out||S.fly>0)continue;if(e.side?!(opt.marks&&me.eyes[e.i]):opt.size<2)continue;const q=toScreen(px(e),py(e),tallAt(e,HT)+1.1);if(!q||q[0]<0||q[0]>W)continue;c.globalAlpha=e.side?1:.75;c.fillStyle=COL[e.side];c.strokeStyle=INK;c.lineWidth=2.5;c.beginPath();c.moveTo(q[0]-6,q[1]-9);c.lineTo(q[0]+6,q[1]-9);c.lineTo(q[0],q[1]-1);c.closePath();c.stroke();c.fill();c.globalAlpha=1}
 if(live&&phase==='live'){
  // The crosshair is the middle of the screen. It never moves, and checks nothing. Its lines open up as you run and shoot, and it's faint until your marker's up. You pick its shape in Settings, or turn it off.
  const X=W/2,Y=H*crossY(),sp=6+hyp(me.vx,me.vy)*.45+kick*5,xh=opt.xh;c.globalAlpha=gunUp()<1?.4:1;if(xh<3)for(const[w,col]of[[xh?3.2:1.5,INK],[xh?1.4:.7,'#fff']]){c.lineWidth=w;c.strokeStyle=c.fillStyle=col;c.beginPath();if(xh)c.arc(X,Y,xh===1?1.8+w/2:sp+4,0,TAU);else for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){c.moveTo(X+a*sp,Y+b*sp);c.lineTo(X+a*(sp+9),Y+b*(sp+9))}xh===1?c.fill():c.stroke()}c.globalAlpha=1;
  if(S.mark>0){S.mark-=dt*1.8;c.globalAlpha=clamp(S.mark*2,0,1);c.lineWidth=5;c.strokeStyle='#ffd83a';c.beginPath();for(const[a,b]of[[1,1],[-1,1],[1,-1],[-1,-1]]){c.moveTo(X+a*13,Y+b*13);c.lineTo(X+a*25,Y+b*25)}c.stroke();c.globalAlpha=1}
  // where shots are coming from when they are off screen
  for(const e of P){if(!e.side||e.out||T-e.lastFire>.5)continue;const a=adiff(Math.atan2(e.y-me.y,e.x-me.x),view.yaw);if(Math.abs(a)<.55)continue;const r=Math.min(W,H)*.3,x=X+Math.sin(a)*r,y=Y-Math.cos(a)*r;c.save();c.translate(x,y);c.rotate(a);c.globalAlpha=1-(T-e.lastFire)*1.6;c.fillStyle=COL[1];c.strokeStyle=INK;c.lineWidth=3;c.beginPath();c.moveTo(0,-13);c.lineTo(17,5);c.quadraticCurveTo(0,-3,-17,5);c.closePath();c.stroke();c.fill();c.restore()}}
 words(c);
 // the steps you planned for yourself
 if(!watch&&(phase==='live'||phase==='count')&&!me.ai&&me.steps&&me.steps[0]&&!me.out){const z=me.steps[0],q=z.to&&toScreen(z.to[0],z.to[1],z.k==='run'?.5:3.4),n=z.k==='run'?'Run here, '+Math.round(hyp(z.to[0]-me.x,z.to[1]-me.y))+' ft':z.k==='shoot'?'Shoot here':'Wait';if(q&&q[0]>0&&q[0]<W)badge(c,n,q[0],q[1]-(z.k==='run'?0:34),'#fff');else if(!q||z.to)badge(c,n+(z.to?adiff(Math.atan2(z.to[1]-me.y,z.to[0]-me.x),view.yaw)>0?' →':' ←':''),W/2,H*.3,'#fff')}
 if(phase==='look'&&phT<1.7){const q=toScreen(...boxAt(1,3),9);if(q)badge(c,'Opps start here',q[0],q[1],COL[1])}
 if(S.lens>0){S.lens-=dt*.62;c.globalAlpha=clamp(S.lens*1.8,0,1);const m=lens();c.drawImage(m,0,(1-S.lens)*H*.05,W,H*1.06)}
 // who got who, and what teammates are calling out
 if(opt.chat&&phase!=='replay'&&phase!=='recap'&&phase!=='done'){c.font='600 14px '+FF;c.textAlign='left';let y=tall?(Math.min(W,H)>600?86:136):84;for(const n of calls){c.globalAlpha=clamp(n.t*2,0,1);const w=c.measureText(n.w+' ').width,z=c.measureText(n.s).width;c.fillStyle='rgba(14,40,24,.78)';c.beginPath();c.roundRect(10,y-17,w+z+20,25,8);c.fill();c.fillStyle=COL[n.c];c.fillText(n.w,20,y);c.fillStyle='#fff';c.fillText(n.s,20+w,y);y+=30}c.globalAlpha=1}
 if(phase!=='replay'&&phase!=='recap'&&phase!=='done'&&!watch&&!ctl&&!locked())stick(c);if(byMouse&&canLock()&&!locked()&&playing())badge(c,'Click to aim with the mouse',W/2,H*.62,'#fff');map2(dt);if(LANE)laneOver(c)}
let lensC=null;function lens(){const key=W+'x'+H+COL[1];if(lensC&&lensC.key===key)return lensC;const k=Math.min(W,H)/390;lensC=canvas(W,H,x=>{const D=[[.46,.4,74],[.55,.52,52],[.36,.5,34],[.6,.3,28],[.42,.66,24],[.68,.6,18],[.28,.34,15],[.5,.16,13],[.74,.4,10],[.33,.76,11]],at=q=>[q[0]*W+(q[0]-.5)*60,q[1]*H,q[2]*k];x.fillStyle=COL[1];x.lineCap='round';x.strokeStyle=COL[1];
 for(const q of D){const[X,Y,r]=at(q);x.beginPath();for(let i=0;i<=40;i++){const a=i/40*TAU,z=r*(1+.09*Math.sin(a*3+X)+.06*Math.sin(a*7+Y));x.lineTo(X+Math.cos(a)*z,Y+Math.sin(a)*z)}x.fill();if(q[2]>16){x.lineWidth=r*.24;for(const[o,l]of[[-.35,1.5],[.25,2.1]]){x.beginPath();x.moveTo(X+o*r,Y+r*.5);x.lineTo(X+o*r,Y+r*l);x.stroke();x.beginPath();x.arc(X+o*r,Y+r*l,r*.17,0,TAU);x.fill()}}}
 x.fillStyle='rgba(255,255,255,.5)';for(const q of D){const[X,Y,r]=at(q);x.beginPath();x.ellipse(X-r*.32,Y-r*.42,r*.3,r*.13,-.5,0,TAU);x.fill()}});lensC.key=key;return lensC}
// where the Run stick rests, with room on both sides for the lean bars, and the two spots beside it that lean you out
// far enough in from the screen's edge for your thumb to slide out past the lean line on that side too (Goldy picked "Move it in", Jan 1).
// An upright phone with Crouch or Post Up showing has less to spare, and a sideways one needs it only where it has no room beside the picture
const stickSide=()=>stickR+(Math.min(W,H)>600?100:!tall?62+Math.max(0,45-beside()):W<350?22:btnsGone().filter(id=>id==='bL'||id==='bP').length>1?80:clamp(W-335,36,80));
function stickHome(){if(runAt)return runAt;const l=stickSide();return[opt.swap?W-l:l,H-stickR-(Math.min(W,H)>600?60:18)]}
function onStick(x,y){const h=stickHome();return hyp(x-h[0],y-h[1])<stickR*1.15}
function stick(c){const o=S.m&&(S.m.on||S.m.far>=10)?S.m:null,R=stickR,h=stickHome(),X=o?o.ox:h[0],Y=o?o.oy:h[1];let kx=0,ky=0;if(o){kx=o.x-o.ox;ky=o.y-o.oy;const d=hyp(kx,ky);if(d>R){kx*=R/d;ky*=R/d}}
 c.lineWidth=3;c.globalAlpha=o?.85:.55;c.fillStyle='rgba(14,40,24,.35)';c.strokeStyle='#fff';c.beginPath();c.arc(X,Y,R,0,TAU);c.fill();c.stroke();c.fillStyle='#fff';c.beginPath();c.arc(X+kx,Y+ky,R*.42,0,TAU);c.fill();if(!o){c.fillStyle=INK;c.textAlign='center';c.font='600 13px '+FF;c.globalAlpha=1;c.fillText('Run',X,Y+4.5)}
 if(opt.sideLean&&(phase==='live'||phase==='count')&&!P[0].out)leanBars(c)}
/* One thin bar on each side of the stick (Goldy, Dec 30): touch it and your marker comes up, with you still hidden.
   Slide out from there to come out. It lights on the side you're on. On the start box, the lit one is your marker hand. It sits closer where the screen ends first. */
const BAR=1.65,SIDEW=.66,TOPW=.38; // and half of how much of the circle each line covers
function barAt(s){const x=stickHome()[0];return Math.min(stickR*(!tall||W>600?BAR:W<350?1.26:1.42),Math.max(stickR*1.33,(s<0?x:W-x)-stickR*.45))}
function leanBars(c){const[X,Y]=stickHome(),U=phase==='live'&&(S.lt||S.post);c.lineCap='round';
 for(const s of[-1,1,0]){const lit=U?(U.up?0:U.s)===s&&U.k>=.1:phase==='count'&&!!s&&s===S.hd,m=s>0?0:s?Math.PI:-HP,w=s?SIDEW:TOPW;c.globalAlpha=lit?1:U||S.m?.35:.9;c.beginPath();c.arc(X,Y,s?barAt(s):topBar(),m-w,m+w);c.lineWidth=7;c.strokeStyle='rgba(14,40,24,.75)';c.stroke();c.lineWidth=3.5;c.strokeStyle=lit?'#ffd21a':'#fff';c.stroke()}c.lineCap='butt';c.globalAlpha=1}
// just inside the bar, where you set up, or d past it
function leanSpot(s,d=-5){const h=stickHome();return[h[0]+s*(barAt(s)+d),h[1]]}
// small layout, their start box at the top
// a picture of the field, your box on the left, marked as the game's so it's never taken for real scouting
function fieldPic(cv,more,bs=B){const d=Math.min(2,devicePixelRatio||1),w=cv.clientWidth,s=w*d/FW;cv.width=w*d;cv.height=FH*s;const x=cv.getContext('2d');x.scale(s,s);x.lineJoin=x.lineCap='round';x.fillStyle='#358743';x.fillRect(0,0,FW,FH);
 x.strokeStyle='rgba(255,255,255,.18)';x.lineWidth=.4;x.beginPath();for(let i=10;i<FW;i+=10){x.moveTo(i,0);x.lineTo(i,FH)}for(let i=10;i<FH;i+=10){x.moveTo(0,i);x.lineTo(FW,i)}x.stroke();x.strokeStyle='rgba(255,255,255,.7)';x.lineWidth=.8;x.beginPath();x.moveTo(75,0);x.lineTo(75,FH);x.stroke();
 for(const b of bs){x.fillStyle=b.col[0];x.beginPath();poly(x,b.p);x.fill()}more(x);x.font='700 6px '+FF;x.textAlign='center';x.textBaseline='middle';x.fillStyle=INK;x.beginPath();x.roundRect(FW-22,FH-11,20,9,2);x.fill();x.fillStyle='#fff';x.fillText('Game',FW-12,FH-6.2)}
// the way someone ran (x, y, x, y): a thin line with a dot where it ends
const path2=(x,r)=>{x.beginPath();x.moveTo(r[0],r[1]);for(let i=2;i<r.length;i+=2)x.lineTo(r[i],r[i+1])};
function trail(x,r,col,k=1){for(const[w,c]of[[2.6*k,INK],[1.4*k,col]]){x.strokeStyle=c;x.lineWidth=w;path2(x,r);x.stroke()}const n=r.length;x.fillStyle=INK;x.beginPath();x.arc(r[n-2],r[n-1],3.4,0,TAU);x.fill();x.fillStyle=col;x.beginPath();x.arc(r[n-2],r[n-1],2.4,0,TAU);x.fill()}
let miniBg=null,mapT=0;const poly=(c,p)=>{c.moveTo(p[0][0],p[0][1]);for(let i=1;i<p.length;i++)c.lineTo(p[i][0],p[i][1]);c.closePath()};
// a bunker on the minimap, with a light edge so no color fades into the grass
function onMap(c,b){c.beginPath();poly(c,b.p);c.strokeStyle='rgba(255,255,255,.8)';c.lineWidth=1.3;c.lineJoin='round';c.stroke();c.fillStyle=b.col[0];c.fill()}
function mapDirty(){miniBg=null;mapT=0;tall2=null;lit=[];litO=[]}
/* Dead zones: each opp still in is a light, and bunkers throw shadows. Dark is where none of them can get a line to you, even
   standing up. The lighter shade is safe only while you crouch. An opp counts as standing where they are or leaning out either
   side, so the shade doesn't jump every time someone ducks. Real bunker heights. One opp is worked out per map update. */
let litO=[],tall2=null,lit=[],litN=0,deadC=null,deadI=null;
function heights(){tall2=new Float32Array(300*240);for(const b of B)for(let j=Math.max(0,(b.y-b.r)*2|0);j<Math.min(240,(b.y+b.r)*2+1);j++)for(let i=Math.max(0,(b.x-b.r)*2|0);i<Math.min(300,(b.x+b.r)*2+1);i++){const x=(i+.5)/2,y=(j+.5)/2;if(pip(b.p,x,y))tall2[j*300+i]=Math.max(tall2[j*300+i],hAt(b,x,y))}}
const lamps=e=>{const n=[-Math.sin(e.a)*1.8,Math.cos(e.a)*1.8];return[[e.x,e.y],[e.x+n[0],e.y+n[1]],[e.x-n[0],e.y-n[1]]].filter((q,i)=>!i||!solid(q[0],q[1],3,1))};
function shine(e,o){o.fill(0);const Z=5.2;for(const[X,Y]of lamps(e))for(let k=0;k<600;k++){const a=k/600*TAU,c=Math.cos(a),s=Math.sin(a);let m=-9;for(let d=.7;d<190;d+=.7){const x=X+c*d,y=Y+s*d;if(x<0||y<0||x>=FW||y>=FH)break;const i=(y/GS|0)*GW+(x/GS|0),h=tall2[(y*2|0)*300+(x*2|0)],v=(3.3-Z)/d>=m?2:(5.2-Z)/d>=m?1:0;if(!v)break;if(v>o[i])o[i]=v;if(h>0)m=Math.max(m,(h-Z)/d)}}}
function deadZones(c){if(!tall2)heights();const L=P.filter(e=>e.side&&!e.out);if(L.length){const all=phase!=='live'||lit.length<P.length,q=all?L:[L[litN++%L.length]];for(const e of q)shine(e,lit[e.i]||(lit[e.i]=new Uint8Array(GW*GH)));lit.length=P.length}
 if(!deadC){deadC=canvas(GW,GH,()=>{});deadI=deadC.getContext('2d').createImageData(GW,GH)}const D=deadI.data;for(let i=0;i<GW*GH;i++){let v=0;for(const e of L){const o=lit[e.i];if(o&&o[i]>v){v=o[i];if(v>1)break}}D[i*4]=4;D[i*4+1]=12;D[i*4+2]=26;D[i*4+3]=v>1?0:v?95:178}
 deadC.getContext('2d').putImageData(deadI,0,0);c.imageSmoothingEnabled=true;c.drawImage(deadC,0,0,FW,FH)}
/* Lit safe ground, on the field itself (Goldy, Dec 29: "default off, but optional"). It follows the same rule as the dead zones, on squares a
   third as wide: bright where no opp could see you, and dim where you'd be hidden if you crouched. Play had a black fog too, until Goldy threw it out; Walk still has it.
   Each picture works out one place one opp looks from (sweep), only for opps who moved, and the ground changes 4 times a second at most. For
   the first 2 seconds of the break it works out three, to keep up with everyone running. With it off, none of this is made or run.
   The wall (Goldy, Dec 30) stands where the lit ground ends, and is worked out again only when its picture changes. It's off until picked too. */
const XW=FW*2,XH=FH*2;let litM=null,litT=0,litNew=false,litSum=null,litLow=false,wall3=null;
function sweep(X,Y,o){const Z=5.2,ox=X*2,oy=Y*2;for(let k=0;k<2*(XW+XH);k++){const ex=k<XW?k+.5:k<2*XW?k-XW+.5:k<2*XW+XH?0:XW,ey=k<XW?0:k<2*XW?XH:(k-2*XW)%XH+.5,dx=ex-ox,dy=ey-oy,n=Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))),sx=dx/n,sy=dy/n,st=hyp(sx,sy)/2;
 let m=-9;for(let i=0,x=ox,y=oy,d=0;i<n;i++,x+=sx,y+=sy,d+=st){const c=(y|0)*XW+(x|0);if(d<.7){o[c]=2;continue}const v=(3.3-Z)/d>=m?2:m<=0?1:0;if(!v)break;if(v>o[c])o[c]=v;const h=tall2[c];if(h>0&&(h-Z)/d>m)m=(h-Z)/d}}}
function litMake(){if(litM)return;const t=new THREE.DataTexture(new Uint8Array(XW*XH*4),XW,XH);t.magFilter=t.minFilter=THREE.LinearFilter;t.needsUpdate=true;const m=zoneMaterial();m.uniforms.lit.value=1;m.uniforms.map.value=t;m.uniforms.dim.value=.26;m.uniforms.rim.value=.32;
 litM=new THREE.Mesh(fogSheets(),m);litM.geometry.setDrawRange(0,6);litM.position.set(75,.05,60);litM.renderOrder=2;litM.visible=false;scene.add(litM);litSum=new Int32Array(XW*XH)}
function wallOff(){if(wall3){scene.remove(wall3.group);wall3.dispose();wall3=null}}
function wallMake(){if(!wall3){wall3=new EdgeWall();scene.add(wall3.group);wallBuild()}wall3.show(opt.wall,T)}
function wallBuild(){const D=litM.material.uniforms.map.value.image.data;wall3.build(XW,XH,(i,j)=>D[((XH-1-j)*XW+i)*4+1]-127.5,.5,P[0])}
function litOff(){wallOff();scene.remove(litM);litM.geometry.dispose();litM.material.uniforms.map.value.dispose();litM.material.dispose();litM=litSum=null;litO=[]}
function litPaint(L){const s=litSum,t=litM.material.uniforms.map.value,D=t.image.data;s.fill(0);for(const e of L){const o=litO[e.i].now;for(let i=0;i<s.length;i++)if(o[i]>s[i])s[i]=o[i]}
 // seen crouched counts in the thousands and seen standing in ones, so one sum of 25 squares rounds off the edge of both. Halfway stays where it was.
 for(let i=0;i<s.length;i++)s[i]=s[i]>1?1001:litLow?0:s[i];
 const col=new Int32Array(XW),row=j=>clamp(j,0,XH-1)*XW;for(let j=-2;j<2;j++)for(let i=0,r=row(j);i<XW;i++)col[i]+=s[r+i];
 for(let j=0;j<XH;j++){const r=row(j+2),u=row(j-2),q=(XH-1-j)*XW;for(let i=0;i<XW;i++)col[i]+=s[r+i];let v=col[0]*3+col[1];for(let i=0;i<XW;i++){v+=col[Math.min(XW-1,i+2)];const p=(q+i)*4;D[p]=(v/1000|0)*255/25;D[p+1]=v%1000*255/25;v-=col[Math.max(0,i-2)]}for(let i=0;i<XW;i++)col[i]-=s[u+i]}
 t.needsUpdate=true}
function litOn(show,all){litMake();const L=P.filter(e=>e.side&&!e.out);litM.visible=false;if(wall3)wall3.group.visible=false;if(!show||!L.length)return;if(!tall2)heights();
 for(let n=all?99:phase==='live'&&phT<2?3:1;n--;){let e=L.find(e=>litO[e.i]&&litO[e.i].todo.length);
  if(!e){let far=.3;for(const f of L){const o=litO[f.i],d=o?hyp(f.x-o.x,f.y-o.y)+2*Math.abs(adiff(f.a,o.a)):1e9;if(d>far){far=d;e=f}}if(!e)break;const o=litO[e.i]||(litO[e.i]={now:null,next:new Uint8Array(XW*XH)});o.x=e.x;o.y=e.y;o.a=e.a;o.next.fill(0);o.todo=lamps(e)}
  const o=litO[e.i];sweep(...o.todo.pop(),o.next);if(!o.todo.length){const was=o.now||new Uint8Array(XW*XH);o.now=o.next;o.next=was;litNew=true}}
 if(!L.every(e=>litO[e.i]&&litO[e.i].now))return;const me=P[0],low=!me.out&&(me.low||me.st>0),who=L.map(e=>e.i).join();if(low!==litLow||who!==litM.name||(litNew&&(all||T-litT>=.25||T<litT))){litM.name=who;litLow=low;litT=T;litNew=false;litPaint(L);if(wall3)wallBuild()}
 litM.visible=true;if(opt.wall){wallMake();wall3.group.visible=true}else wallOff()}
function map2(dt){$('mini').classList.toggle('off',!opt.map);if(!opt.map)return;mapT-=dt;if(mapT>0)return;mapT=.05;const m=$('mini'),r=m.clientWidth;if(!r)return;if(!miniBg){m.width=r*2;m.height=m.clientHeight*2}const c=m.getContext('2d'),w=m.width,h=m.height,s=w/FH,tr=x=>x.setTransform(0,-s,s,0,0,h);
 if(!miniBg)miniBg=canvas(w,h,x=>{tr(x);x.fillStyle='#358743';x.fillRect(0,0,FW,FH);x.strokeStyle='rgba(255,255,255,.7)';x.lineWidth=.8;x.beginPath();x.moveTo(75,0);x.lineTo(75,FH);x.stroke();for(const b of B)onMap(x,b)});
 c.setTransform(1,0,0,1,0,0);c.drawImage(miniBg,0,0);tr(c);if(opt.mapDead){deadZones(c);for(const b of B)onMap(c,b)}
 const me=P[0];if(!me.out){const a=view.yaw,k=(tall?.42:.75)/(S.zoom?ZOOM:1),X=px(me),Y=py(me);c.fillStyle='rgba(255,255,255,.4)';c.beginPath();c.moveTo(X,Y);c.arc(X,Y,34,a-k,a+k);c.closePath();c.fill()}
 if(!me.ai&&me.steps&&!me.out){c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.moveTo(me.x,me.y);for(const z of me.steps)if(z.k==='run')for(const q of[...z.way||[],z.to])c.lineTo(...q);c.stroke()}
 const dot=(x,y,col,q=4)=>{c.fillStyle='#0b1a11';c.beginPath();c.arc(x,y,q+1.4,0,TAU);c.fill();c.fillStyle=col;c.beginPath();c.arc(x,y,q,0,TAU);c.fill()};for(const p of P){if(p.out)continue;if(!p.i||(p.side?opt.mapOpp:opt.mapUs))dot(p.x,p.y,p.i?COL[p.side]:'#fff',p.i?3.6:4.6)}}
let hk='';
function hudTick(f){spotRow();const p=P[0],t=brk?clock:Math.max(0,drill?Math.ceil(60-clock):mode==='practice'||!play&&!opt.race?clock:Math.ceil(clock)),k=[mode==='practice'?[p.stats.elims,'']:score,brk?t*10|0:t|0,alive(0),alive(1),p.hop,p.pods,p.rl>0,p.low,firing(),S.peek,S.zoom].join();if(k===hk&&!f)return;hk=k;
 const a=score;$('sy').textContent=brk?BK.best?'Best '+BK.best.secs.toFixed(2)+' s':'No time yet':mode==='practice'?'Hits '+p.stats.elims:(opt.size>1?'Us ':'You ')+a[0];$('so').parentNode.hidden=mode==='practice';$('so').textContent='Opp '+a[1];$('sc').textContent=NET?'To '+NET.to:brk?t.toFixed(1)+' s':mode==='match'&&!play&&extra?'Last':(t/60|0)+':'+String(t%60|0).padStart(2,'0');
 for(const d of[0,1]){const n=alive(d);$('al'+d).innerHTML=opt.size>1&&mode==='match'?Array.from({length:opt.size},(_,i)=>`<i class="${i<n?'':'x'}"></i>`).join(''):''}
 $('hop').textContent=p.rl>0?'...':p.hop;$('pods').textContent=p.rl>0?'Loading':p.pods+(p.pods===1?' pod':' pods');$('bR').classList.toggle('warn',p.hop<p.m.hop*.2&&p.rl<=0);
 $('bL').classList.toggle('on',p.low);$('bL').textContent=p.low&&!p.prone?'Stand':'Crouch';$('bP').classList.toggle('on',S.peek);$('bZ').classList.toggle('on',S.zoom);for(const i of['bF','bG'])$(i).classList.toggle('on',firing())}

/* ---------- sound ---------- */
/* iPhones and iPads can leave the sound dead once another app was in front: stuck on "interrupted", or "running" and silent, whatever you
   ask of it (bugs.webkit.org 276016 and 276687). So it's put away when you leave, and any tap makes a new one (or a key): only a tap may, not a
   finger going down. A tap also trades in one that isn't running. */
let ac=null,nb=null,lastShot=0;
document.addEventListener('click',()=>{if(ac&&ac.state!=='running')hush()},true);document.addEventListener('click',()=>{if(gl)audio()});
function audio(){if(!opt.sound)return;try{if(!ac){ac=new(window.AudioContext||window.webkitAudioContext)();lastShot=0;nb=ac.createBuffer(1,ac.sampleRate*.4,ac.sampleRate);const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}if(ac.state!=='running')ac.resume().catch(()=>{})}catch(e){}}
function hush(){if(ac)ac.close().catch(()=>{});ac=null}
function noise(f,q,v,len,pan,type='bandpass',rise=0){const s=ac.createBufferSource(),b=ac.createBiquadFilter(),a=ac.createGain(),p=ac.createStereoPanner?ac.createStereoPanner():null,t=ac.currentTime;s.buffer=nb;s.loop=true;b.type=type;b.frequency.value=f;b.Q.value=q;a.gain.setValueAtTime(rise?.001:v,t);if(rise)a.gain.linearRampToValueAtTime(v,t+rise);a.gain.exponentialRampToValueAtTime(.001,t+len);s.connect(b).connect(a);if(p){p.pan.value=pan;a.connect(p).connect(ac.destination)}else a.connect(ac.destination);s.start(t,Math.random()*.2,len)}
function tone(f,v,len,type='square'){const o=ac.createOscillator(),a=ac.createGain(),t=ac.currentTime;o.type=type;o.frequency.value=f;a.gain.setValueAtTime(v,t);a.gain.exponentialRampToValueAtTime(.001,t+len);o.connect(a).connect(ac.destination);o.start(t);o.stop(t+len)}
// the start buzzer: low, harsh, and about two seconds long, like the one at an event
function buzzer(){const t=ac.currentTime,b=ac.createBiquadFilter(),a=ac.createGain();b.type='peaking';b.frequency.value=420;b.gain.value=9;a.gain.setValueAtTime(.001,t);a.gain.linearRampToValueAtTime(.075,t+.03);a.gain.setValueAtTime(.075,t+1.5);a.gain.exponentialRampToValueAtTime(.001,t+1.95);for(const f of[180,181,270]){const o=ac.createOscillator();o.type='sawtooth';o.frequency.value=f;o.connect(b);o.start(t);o.stop(t+1.96)}b.connect(a).connect(ac.destination)}
// what you hear is placed around the way you are facing
function sfx(k,x,y,s=0){if(k==='cheer'){if(ac&&opt.sound&&ac.state==='running'&&phase!=='demo'&&s>=.8){noise(820,.6,.1*Math.min(2,s),s,-.4,'bandpass',.18);noise(1500,.9,.05*Math.min(2,s),s*.8,.4,'bandpass',.25)}return}
 if(!ac||!opt.sound||phase==='demo'||ac.state!=='running')return;const m=P[0];if(x==null){x=m.x;y=m.y}if(y==null)y=m.y;const d=hyp(x-m.x,y-m.y),pan=d<1.5?0:clamp(Math.sin(adiff(Math.atan2(y-m.y,x-m.x),view.yaw))*.9,-1,1),q=1/(1+d*.02);
 if(k==='shot'){s=s?P[s].side+1:0;if(s){if(ac.currentTime-lastShot<.03)return;lastShot=ac.currentTime}const g=s?.34*q:.6,o=s===2?.82:1;noise(2200*o,.6,g*.12,.01,pan,'highpass');noise(300*o,1,g*1.9,.05,pan);noise(560*o,1.1,g*1.1,.035,pan);noise(1200*o,.8,g*.35,.016,pan);if(!s)noise(110,.7,.54,.06,0,'lowpass')}else if(k==='splat')noise(600,.8,.34*q,.06,pan);else if(k==='whizz')noise(3200,2.5,.3,.09,pan);else if(k==='step')noise(210,.8,.16,.06,0,'lowpass');else if(k==='hit'){noise(500,.7,.7,.18,pan);tone(180,.2,.16,'triangle')}else if(k==='bounce')tone(700,.15,.07,'triangle');else if(k==='dive')noise(350,.6,.3*q,.32,pan,'lowpass');else if(k==='pod'){noise(2400,3,.25*q,.05,pan);noise(1700,3,.2*q,.3,pan)}else if(k==='beep')tone(880,.09,.12);else if(k==='buzzer')buzzer();else if(k==='horn'){tone(392,.09,.55,'sawtooth');tone(494,.08,.55,'sawtooth')}}
function whizz(b){const m=P[0];if(b.wz||b.s===m.side||m.out)return;if(hyp(b.x-px(m),b.y-py(m),b.z-m.ez)<6){b.wz=1;sfx('whizz',b.x,b.y)}}

/* ---------- menu ---------- */
const seg=(k,l,o,w)=>`<div class="row"><b>${l}</b><div class="seg${w?w==='one'||w==='four'?' '+w:' wr':''}">${o.map(([v,n])=>`<button data-k="${k}" data-v="${v}" aria-pressed="${String(opt[k])===String(v)}">${n}</button>`).join('')}</div></div>`;
// Settings, the same in the menu and on Pause
/* Each team's plan. Auto goes by the score, so with no race there's nothing to hold for */
const WAYS=[['auto','Auto'],['hold','Defensive'],['push','Aggressive']],learnSeg=()=>{const on=learnsAt(opt.div),L=habitsOn(layoutKey),first=L.map(p=>p.at[0]).filter(Boolean),c={};for(const a of first){const k=a[0]+','+a[1];c[k]=(c[k]||0)+1}const[k,n]=Object.entries(c).sort((a,b)=>b[1]-a[1])[0]||[],b=k&&B.find(b=>Math.round(b.x)+','+Math.round(b.y)===k);
 return`<div class="learn"><button class="tog" data-learn aria-pressed="${on}">Opps learn how you play</button><p class="nt">${on?L.length?'They know your last '+many(L.length,'point')+' here.'+(b&&n>1?' You broke to '+esc(b.label)+' the most.':''):'They haven’t watched you on this layout yet.':'Off for '+DIVS[opt.div].n+'.'} A change starts on the next point.</p>${anyHabits()?'<button class="plain" data-forget>Forget how I play</button>':''}</div>`},waySegs=()=>seg('way1','Opponent plan',[...WAYS,['post','Hold bunker']],'four')+(opt.size>1?seg('way0','Your team’s plan',WAYS):'')+'<p class="nt">'+(opt.race?'Auto: ahead plays defensive, behind plays aggressive, and tied plays even.':'Auto plays even, because Unlimited has no clock to run out.')+' Hold bunker: each opp runs to a bunker, and stays there for up to 2 and a half minutes. A new pick starts on the next point.</p>';
const paintSeg=(k,l)=>seg(k,l,PAINT.map((q,i)=>[i,q.n]).reverse(),'one')+'<p class="nt" data-n="'+k+'">'+PAINT[opt[k]].t+'</p>',oppSeg=()=>paintSeg('otype','Opponent paint');
const gunSegs=()=>seg('fps','Your velocity (fps)',[300,290,280,270].map(v=>[v,v]))+paintSeg('ptype','Your paint');
/* The buttons, where you put them. Until you move one, play.css places them all. After that, each is shifted from its own spot there, the
   Run stick and Shoot first, so whatever else needs room moves around those. */
const BTN={run:'Run',bF:'Shoot',bZ:'Zoom',bL:'Crouch',bP:'Post Up',bD:'Dive',bG:'Shoot 2',vb:'View',bR:'Reload',mini:'Map'},THUMBS=['run','bF','bZ','bL','bP','bD','bG'];
let BT=loadButtons(opt.swap),runAt=null,ctl=null;
// Post Up starts removed on an iPhone only while Shoot and holding beside the stick both do its job
const btnsGone=()=>Object.keys(BTN).filter(id=>id==='mini'?!opt.map:id==='bG'?!opt.left:id!=='run'&&id!=='bF'&&(BT.gone[id]??(!opt.all&&(['vb','bL','bD'].includes(id)||id==='bP'&&opt.snap&&opt.sideLean))));
const btnRoom=(id,s)=>id==='run'?[stickSide(),stickR+(tall?94:64),W-stickSide(),H-stickR-8]:roomFor(s,W,H);
// where one is right now, or null when it isn't on the screen
function btnSpot(id){if(id==='run'){const h=stickHome();return{x:h[0],y:h[1],w:stickR*2,h:stickR*2,round:true}}const e=$(id),q=e.getBoundingClientRect();return q.width?{x:q.x+q.width/2,y:q.y+q.height/2,w:e.offsetWidth,h:e.offsetHeight,round:id[0]==='b'&&id!=='bR'}:null}
// what's never moved: the logo and the score. And the lean bars, which go with the stick.
function btnFixed(){const s=btnSpot('score'),big=Math.min(W,H)>600;return[{x:big?50:36,y:big?50:36,w:big?78:56,h:big?78:56,round:true},...(s?[{...s,round:false}]:[])]}
const leanSpots=()=>opt.sideLean?[-1,1].map(s=>{const x=stickHome()[0],a=stickR*1.05,b=Math.min(barAt(s)+4,s<0?x:W-x);return{x:x+s*(a+b)/2,y:stickHome()[1],w:b-a,h:stickR*1.9,round:false}}).concat({x:stickHome()[0],y:stickHome()[1]-(stickR*1.05+topBar()+4)/2,w:topBar()*.8,h:topBar()+4-stickR*1.05,round:false}):[];
// the Run stick keeps its lean bars clear of the logo, and the one on top clear of the score
const runClear=(id,taken)=>id==='run'&&opt.sideLean?taken.map((t,i)=>i?i===1&&t.h<60?{...t,h:t.h+(topBar()+6-stickR)*2}:t:{...t,w:t.w+stickR*2,h:t.h+stickR*2}):taken;
function placeBtns(){if(BT.swap!==opt.swap){BT={...BT,up:mirrored(BT.up,THUMBS),side:mirrored(BT.side,THUMBS),swap:opt.swap};saveButtons(BT)}
 const gone=btnsGone();for(const id in BTN)if(id!=='run'){$(id).classList.toggle('gone',gone.includes(id));$(id).style.translate=''}$('bG').hidden=!opt.left;document.body.classList.toggle('noview',gone.includes('vb'));
 runAt=null;const at=BT[tall?'up':'side'];if(!Object.keys(at).length||$('hud').hidden)return;const taken=btnFixed();
 for(const id in BTN){const s=btnSpot(id);if(!s)continue;const room=btnRoom(id,s),[x,y]=at[id]?fromPlace(at[id],room):[s.x,s.y],q=findRoom({...s,x,y},runClear(id,taken),room);
  if(id==='run'){runAt=q;taken.push({...s,x:q[0],y:q[1]},...leanSpots())}else{shift(id,q[0]-s.x,q[1]-s.y);taken.push({...s,x:q[0],y:q[1]})}}}
const shift=(id,x,y)=>{$(id).style.translate=x||y?x+'px '+y+'px':''};
/* The Controls card: the game's own screen, with every button ready to drag, and a small card with the removed ones. It covers the
   screen, so nothing under it hears a touch, and the point stays paused. */
function openCtl(){if(ctl)return;const c=$('hud').classList;ctl={menu:!$('menu').hidden,rep:c.contains('rep'),drag:null,at:null};S.zoom=S.peek=false;$('menu').hidden=$('card').hidden=true;$('hud').hidden=false;c.remove('rep');c.add('edit');$('ctl').hidden=false;hudTick(true);placeBtns();mapT=0;map2(0);still3=0;ctlUI()}
function closeCtl(){const c=ctl;if(!c)return;ctl=null;$('ctl').hidden=true;$('hud').classList.remove('edit');$('hud').classList.toggle('rep',c.rep);still3=0;if(c.menu){$('hud').hidden=true;$('menu').hidden=false;menu()}else setCard()}
function ctlUI(){const gone=btnsGone(),on=[];let h='';for(const id in BTN){const s=btnSpot(id);if(!s)continue;on.push(s);const k=s.round?.146:0;
  h+=`<div class="ring${s.round?' rnd':''}" data-b="${id}" style="left:${s.x-s.w/2-6}px;top:${s.y-s.h/2-6}px;width:${s.w+12}px;height:${s.h+12}px">${id==='run'?'<b>Run</b>':''}</div>`;
  if(id!=='run'&&id!=='bF')h+=`<button class="rm" data-rm="${id}" aria-label="Remove ${BTN[id]}" style="left:${clamp(s.x+s.w*(.5-k)-12,2,W-28)}px;top:${clamp(s.y-s.h*(.5-k)-13,2,H-28)}px"></button>`}
 $('rings').innerHTML=h;$('tray').innerHTML=gone.length?'<h4>Removed. Tap to put back.</h4><div>'+Object.keys(BTN).filter(id=>gone.includes(id)).map(id=>`<button data-put="${id}" aria-label="Put back ${BTN[id]}">${BTN[id]}</button>`).join('')+'</div>':'';
 // out of the way of the buttons, until you drag it somewhere yourself
 const c=$('cc'),s={x:W/2,y:H*.45,w:c.offsetWidth,h:c.offsetHeight,round:false},room=roomFor(s,W,H),q=ctl.at?inRoom(...ctl.at,room):findRoom(s,[...btnFixed(),...on],room);ctl.at&&(ctl.at=q);c.style.left=q[0]-s.w/2+'px';c.style.top=q[1]-s.h/2+'px'}
function ctlDid(){saveButtons(BT);save();placeBtns();mapT=0;map2(0);still3=0;ctlUI()}
$('ctl').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!ctl)return;const id=b.dataset.rm||b.dataset.put,off=!!b.dataset.rm;
 if(id==='mini')opt.map=!off;else if(id==='bG')opt.left=!off;else if(id)BT={...BT,gone:{...BT.gone,[id]:off}};
 else if(b.dataset.c==='reset'){BT=noChanges(opt.swap);opt.all=DEF.all;opt.map=DEF.map;opt.left=DEF.left;ctl.at=null}else return closeCtl();ctlDid()});
$('ctl').addEventListener('pointerdown',e=>{audio();if(!ctl||ctl.drag||e.target.closest('button'))return;const r=e.target.closest('.ring'),c=e.target.closest('#cc');if(!r&&!c)return;e.preventDefault();
 if(r){const id=r.dataset.b,s=btnSpot(id);ctl.drag={p:e.pointerId,id,r,s,x:s.x,y:s.y,ox:e.clientX,oy:e.clientY,room:btnRoom(id,s),t:($(id)?.style.translate||'0 0').split(' ').map(q=>parseFloat(q)||0)};$('ctl').classList.add('drag');$(id)?.classList.add('held')}
 else{const q=c.getBoundingClientRect(),s={w:q.width,h:q.height};ctl.drag={p:e.pointerId,c,s:{...s,x:q.x+q.width/2,y:q.y+q.height/2},ox:e.clientX,oy:e.clientY,room:roomFor(s,W,H)}}$('ctl').setPointerCapture(e.pointerId)});
$('ctl').addEventListener('pointermove',e=>{const D=ctl&&ctl.drag;if(!D||D.p!==e.pointerId)return;const s=D.s,[x,y]=inRoom(s.x+e.clientX-D.ox,s.y+e.clientY-D.oy,D.room);D.far=Math.max(D.far||0,hyp(e.clientX-D.ox,e.clientY-D.oy));
 if(D.c){ctl.at=[x,y];D.c.style.left=x-s.w/2+'px';D.c.style.top=y-s.h/2+'px';return}D.x=x;D.y=y;D.r.style.left=x-s.w/2-6+'px';D.r.style.top=y-s.h/2-6+'px';if(D.id!=='run')shift(D.id,D.t[0]+x-s.x,D.t[1]+y-s.y)});
function letGo(e){const D=ctl&&ctl.drag;if(!D||D.p!==e.pointerId)return;ctl.drag=null;if(D.c)return;$('ctl').classList.remove('drag');$(D.id)?.classList.remove('held');
 if(e.type==='pointerup'&&D.far>5){const taken=btnFixed();for(const id in BTN){const s=id!==D.id&&(D.id!=='run'||id==='bF')&&btnSpot(id);if(s)taken.push(s,...(id==='run'?leanSpots():[]))}
  const q=findRoom({...D.s,x:D.x,y:D.y},runClear(D.id,taken),D.room),k=tall?'up':'side';BT={...BT,[k]:{...BT[k],[D.id]:toPlace(...q,D.room)}}}ctlDid()}
for(const t of['pointerup','pointercancel'])$('ctl').addEventListener(t,letGo);
const KN=Object.values(KITS),kitSeg=()=>{const k=LAYOUTS[opt.layout].kit;return seg('kit','Bunkers',[1,2,0].map(i=>[i,KN[i]]))+(k==null?'':'<p class="nt">This field is set to '+KN[k]+' in Build.</p>')};
const setSegs=()=>kitSeg()+seg('help','Aim help',[[0,'Off'],[1,'Some'],[2,'Lots']])+seg('look','Look speed',[[0,'Slow'],[1,'Medium'],[2,'Fast']])+seg('gunrun','Start running with',[[0,'Gun down'],[1,'Gun up']])+seg('xh','Crosshair',[[0,'Cross'],[1,'Dot'],[2,'Circle'],[3,'Off']])+seg('stain','Paint marks',[[0,'Fade after 5 seconds'],[1,'Stay all point']])+seg('lit','Where opps can’t see you',[[0,'Off'],[1,'Lit']])+`<div data-wall${opt.lit?'':' hidden'}>${seg('wall','Wall where danger starts',[[0,'Off'],[1,'Light'],[2,'Stripes']])}</div>`,setTogs=()=>line('buttons','Move or remove buttons','data-a="buttons"')+(hasMouse()?line('keys','Mouse and keyboard','data-a="keys"'):'')+[['duck','Crouch behind bunkers by itself'],['snap','Shoot also leans out'],['sideLean','Hold beside the stick to lean'],['marks','Arrows over opps you can see'],['recap','Replay when you get hit'],['chat','Chat, and who got who'],['left','Second Shoot button on the left'],['sound','Sound'],['swap','Swap thumbs'],['lookY','Invert look up and down'],['lookX','Invert look left and right']].map(togBtn).join('')+seg('tall','Your height',TALLS.map(n=>[n,feet(n)]));
// Race to goes up by one with each tap, and after 11 starts again at 1 (Goldy, Jan 1). Coming back from Unlimited, the first tap keeps your number.
const raceSeg=()=>{const n=opt.raceTo;return`<div class="row"><b>Length</b><div class="seg"><button data-k="race" data-v="${opt.race?n%11+1:n}" aria-pressed="${!!opt.race}">Race to ${n}</button><button data-k="race" data-v="0" aria-pressed="${!opt.race}">Unlimited</button></div></div>`};
function menu(){dress();$('cols').innerHTML=TC.map((c,i)=>`<button data-k="color" data-v="${i}" aria-label="${TCN[i]}" aria-pressed="${opt.color===i}" style="background:${c}"></button>`).join('');
 $('rec').innerHTML='<dl>'+[['Matches won',RC.w+' of '+RC.m],['Points won',RC.pts],['Hits',RC.hits],['Shots per hit',RC.hits?Math.round(RC.shots/RC.hits):'None'],['Longest hit',RC.long?Math.round(RC.long)+' ft':'None'],['Most hits in 60 s',RC.drill||'None'],['Distance run',(RC.run/5280).toFixed(1)+' mi']].map(q=>`<div><dt>${q[0]}</dt><dd>${q[1]}</dd></div>`).join('')+'</dl>';const n=loadGames().length,t=loadTimes(layoutKey).length;
 $('acts').innerHTML=tile('plans','Plays','id="plans"')+(onTeach&&opt.mode==='match'?tile('runs','Breakouts','id="runs"'):'')+tile('tilt','Tilt to aim','id="tilt" aria-pressed="'+opt.tilt+'"')+(opt.mode==='match'&&n?tile('stats','Game stats ('+n+')','id="statsb"'):'');$('segs').innerHTML=seg('mode','Game',[['match','Match'],['drill','Drills'],['practice','Practice']],1)+(opt.mode==='practice'?line('place','Place players','id="placeb"'):opt.mode==='drill'&&opt.dk==='break'?line('times','Your times'+(t?' ('+t+')':''),'id="timesb"'):'')+(opt.mode==='drill'?'':seg('size','Players',sizes().map(n=>[n,n+'v'+n])))+(opt.mode==='match'?raceSeg()+'<p class="nt">'+(opt.race?'First to '+opt.race+' point'+(opt.race>1?'s':'')+', on a 15 minute game clock. If it’s tied when time runs out, the next point wins.':'Keeps playing points, and keeps score, until you stop.')+'</p>':opt.mode==='practice'?'<p class="nt">Put anyone anywhere, on both teams, and start from there. Or press Play for the usual start.</p>'+togBtn(['stayOut','Hit opps stay out until you win']):drillMenu())+seg('div','Opponent',DIVS.map((d,i)=>[i,d.n]))+(opt.mode==='match'?waySegs()+learnSeg():'')+oppSeg();
 $('segs2').innerHTML=seg('marker','Marker',Object.entries(MARK).map(([k,v])=>[k,v.n]))+gunSegs()+seg('style','Opponent plays',[['any','Any'],...Object.entries(STY).map(([k,v])=>[k,v.n])]);
 $('segs3').innerHTML=setSegs();
 $('togs').innerHTML=setTogs();$('maps').innerHTML=mapTogs();$('views').innerHTML=viewCtl();$('hud').classList.toggle('tp',!!opt.view3);document.body.classList.toggle('swap',opt.swap);placeBtns()}
// The menus' icons, in the app's line style
const IC={close:'<path d="M6 6l12 12M18 6L6 18"/>',runs:'<path d="M4 12h4c4 0 4-7 9-7h3M8 12c4 0 4 7 9 7h3M17 2l3 3-3 3M17 16l3 3-3 3"/>',plans:'<path d="M9 4h6v3H9zM9 5.5H6V20h12V5.5h-3M9 12h6M9 16h4"/>',stats:'<path d="M5 20V11M12 20V4M19 20v-6"/>',place:'<circle cx="12" cy="7" r="3"/><path d="M6 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/>',times:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2h5"/>',
 settings:'<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',view:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',quit:'<path d="M14 4h5v16h-5M4 12h10M8 8l-4 4 4 4"/>',again:'<path d="M20 11a8 8 0 1 0-1 5M20 5v6h-6"/>',finish:'<path d="M6 21V4h12l-3 4 3 4H6"/>',
 map:'<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M12 5v14M7 10v4M17 10v4"/>',mapUs:'<circle cx="9" cy="8" r="3"/><path d="M3 19v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1M16 5.5a3 3 0 0 1 0 5M18 14a4 4 0 0 1 3 4v1"/>',mapOpp:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',mapDead:'<path d="M4 4h16v16H4zM4 12l8-8M4 20L20 4M12 20l8-8"/>',
 keys:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>',
 buttons:'<circle cx="8" cy="8" r="4"/><circle cx="17" cy="15" r="4"/><path d="M4 18h5M6.5 15.5v5"/>',
 tilt:'<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 9v6M21 9v6"/>'};
const ic=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+IC[k]+'</svg>',tile=(k,n,at)=>`<button class="tile" ${at}>${ic(k)}${n}</button>`,line=(k,n,at)=>`<button class="li" ${at}>${ic(k)}${n}</button>`;
const togBtn=([k,n])=>`<button class="tog" data-t="${k}" aria-pressed="${opt[k]}">${n}</button>`,MAPS=[['map','Minimap'],['mapUs','Team'],['mapOpp','Opps'],['mapDead','Dead zones']];
function mapTogs(){return'<div class="mtog">'+MAPS.map(([k,n])=>tile(k,n,`data-t="${k}" aria-pressed="${opt[k]}"`)).join('')+'</div>'}
const ftIn=v=>Math.round(v*10)/10+' ft',SL=[['vd','Distance',3,30,ftIn],['vh','Height',-3,25,ftIn],['vs','Swing',0,12,v=>v<.05?'Middle':ftIn(v)],['vw','Width',-20,40,v=>(v=Math.round(v))?(v>0?'+':'')+v:'Normal']];
// First person has a Width of its own, and how solid your marker and the rest of you look is apart for each view too (Goldy, Jan 1: "pretty much invisible")
const SOLID=v=>v>.99?'Solid':Math.round(v*100)+'%',SEE=[1,3].flatMap(v=>[['mk'+v,'Marker',.05,1,SOLID],['pl'+v,'Player',.05,1,SOLID]]),OWN1=[['vw1',...SL[3].slice(1)],...SEE.slice(0,2)],OWN3=[...SL,...SEE.slice(2)],SETS=[...OWN3,...OWN1],shownSets=()=>opt.view3?OWN3:OWN1;
const viewSeg=()=>seg('view3','View',[[0,'First person'],[1,'Third person']]).replace('<b>View</b>',''),viewCtl=()=>viewSeg()+(SETS.some(q=>opt[q[0]]!==DEF[q[0]])?'<button class="plain" data-a="viewreset">Back to normal</button>':'');
/* Setting the camera with your fingers, on the paused game. In third person one finger moves it: up and down for height, sideways for swing,
   whichever way the finger set off. Two fingers pinch: together backs it up in third person, and sees wider in first. The sliders follow. A mouse wheel does what a pinch does. It's #card that hears them, so nothing in the game does. */
let camF=new Map(),camG=null,whyT=0;
const pinchKey=()=>opt.view3?'vd':'vw1',/* Distance says how far back the camera really is (far3) */setAt=k=>k==='vd'?far3():opt[k],setView=(k,v)=>{const q=SETS.find(q=>q[0]===k);opt[k]=clamp(Math.round(v*100/(q[3]===1?5:10))/(q[3]===1?20:10),q[2],q[3]);still3=0;showSet();
 // high up, the camera stops short to keep you in the picture (far3), so asking for closer says what would let it
 const why=$('cardIn').querySelector('.why');why.hidden=!(k==='vd'&&far3()>opt.vd+.05);clearTimeout(whyT);whyT=setTimeout(()=>why.hidden=true,2000)};
function showSet(){for(const r of $('cardIn').querySelectorAll('[data-r]')){const k=r.dataset.r,v=setAt(k);r.value=v;r.style.setProperty('--at',(v-r.min)/(r.max-r.min));const t=SETS.find(q=>q[0]===k)[4](v);r.nextSibling.textContent=t;r.setAttribute('aria-valuetext',t)}}
// k is how much farther apart the fingers are than when they started, from the value then
function pinchTo(from,k){if(pinchKey()==='vd')return setView('vd',from/k);const f=fovs();setView('vw1',2*Math.atan(Math.tan((f+from)*DEG/2)/k)/DEG-f)}
const spread=()=>{const[a,b]=[...camF.values()];return Math.max(20,hyp(a[0]-b[0],a[1]-b[1]))};
$('card').addEventListener('pointerdown',e=>{if(e.target!==$('card')||!e.target.classList.contains('cam')||camF.size>1)return;e.preventDefault();camF.set(e.pointerId,[e.clientX,e.clientY]);try{$('card').setPointerCapture(e.pointerId)}catch(x){}
 camG=camF.size>1?{d:spread(),from:setAt(pinchKey())}:{x:e.clientX,y:e.clientY,vh:opt.vh,vs:opt.vs}});
$('card').addEventListener('pointermove',e=>{if(!camF.has(e.pointerId))return;camF.set(e.pointerId,[e.clientX,e.clientY]);const g=camG;if(!g)return;if(g.d)return pinchTo(g.from,spread()/g.d);if(!opt.view3)return;
 const x=e.clientX-g.x,y=e.clientY-g.y;if(!g.k){if(hyp(x,y)<8)return;g.k=Math.abs(y)>Math.abs(x)?'vh':'vs';g.x=e.clientX;g.y=e.clientY;return}
 g.k==='vh'?setView('vh',g.vh-y*28/(H*.75)):setView('vs',g.vs+x*(P[0].hd||1)*12/(Math.min(W,H)*.75))});
// the finger that's left after a pinch does nothing, so letting go can't nudge the camera
for(const t of['pointerup','pointercancel'])$('card').addEventListener(t,e=>{/* a slider that ends up back where it was says nothing, though the setting moved */if(camF.delete(e.pointerId)||e.target.dataset.r){camG=null;save()}});
$('card').addEventListener('wheel',e=>{if(e.target!==$('card')||!e.target.classList.contains('cam'))return;e.preventDefault();pinchTo(setAt(pinchKey()),Math.exp(-clamp(e.deltaY,-60,60)*(e.ctrlKey?.01:.003)));save()},{passive:false});
$('card').addEventListener('input',e=>{const k=e.target.dataset.r;if(k)setView(k,+e.target.value)});
$('card').addEventListener('change',e=>{if(e.target.dataset.r)save()});
$('vb').onclick=()=>{if(!paused)setPause(true);if(paused||NET)viewCard()};
function viewShow(){$('hud').classList.toggle('tp',!!opt.view3);if($('card').classList.contains('sheet')&&!$('card').hidden)viewCard();if(!$('menu').hidden)$('views').innerHTML=viewCtl();still3=0}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button');if(!b)return;if(b.dataset.a==='viewreset'){for(const q of SETS)opt[q[0]]=DEF[q[0]];save();viewShow()}else if(b.dataset.a==='view')b.classList.contains('on')?pauseCard():viewCard();else if(b.dataset.a==='viewok')pauseCard();else if(b.dataset.a==='buttons')openCtl();else if(b.dataset.a==='keys'){waiting='';keysCard(!$('menu').hidden);$('cardIn').scrollTop=0}else if(b.dataset.k==='view3'&&b.closest('#card')){opt.view3=+b.dataset.v;save();viewShow()}});
function tiltNote(){opt.tilt=false;save();menu();$('tn').hidden=false;$('tn').scrollIntoView({block:'nearest'})}
$('menu').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='tilt'){opt.tilt=!opt.tilt;save();menu();$('tn').hidden=true;if(opt.tilt)startTilt().then(ok=>{if(!ok)tiltNote()});else stopTilt();return}
 if(b.dataset.k){const v=b.dataset.v;opt[b.dataset.k]=isNaN(v)?v:+v;if(b.dataset.k==='race'&&opt.race)opt.raceTo=opt.race;if(b.dataset.k==='kit'){buildField();still3=0}if(b.dataset.k==='stain')clearPaint();if(b.dataset.k==='size'||b.dataset.k==='color'){dress();spawn(true)}}else if(b.dataset.t){opt[b.dataset.t]=!opt[b.dataset.t];}else if(b.id==='lb'){switching($('lays').hidden);return}else if(b.dataset.lay){switching(false);goLayout(+b.dataset.lay);menu();return}else if(b.id==='placeb'){wasSize=opt.size;openPlace();return}else if(b.id==='timesb'){BK={sel:null};timesCard();return}else if(b.id==='statsb'){savedStats();return}else if(b.id==='runs')return openRuns();else if(b.id==='plans'){wasSize=opt.size;openPlans();return}else if(b.id==='play'){startMatch();return}save();menu()});
const quit=()=>play&&dirty()?askKeep('menu'):toMenu();
/* The bar along the top. The logo closes whatever is down: Pause goes back to the game, and the planner's opens Play's menu, which goes back
   to the planner. After a game, or with nothing behind the menu, there's nothing to go back to. */
let from=null;
$('nav').querySelector('.game').innerHTML=[['menu','quit','Quit'],['settings','settings','Settings'],['view','view','View']].map(([a,k,n])=>`<button class="bub" data-a="${a}">${ic(k)}<small>${n}</small></button>`).join('');
$('nav').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a;if(a){then='';if(a==='menu')quit();else if(a==='settings')b.classList.contains('on')?pauseCard():setCard()}
 else if(b.id!=='leave')leave(b.dataset.go);else if(!$('card').hidden&&$('card').classList.contains('game'))paused||NET?setPause(false):quit();
 else if(!$('plan').hidden){if(dirty())return askKeep('menu');if(placed())keepSpots();const f=placed()?openPlace:openPlans;closePlans();from=()=>{wasSize=opt.size;f()}}
 else if(from)from();else if(!$('nav').querySelector('.app').hidden)leave()});
// A fold that opens low in the menu comes up into view.
$('menu').addEventListener('click',e=>{const s=e.target.closest('summary');if(s)setTimeout(()=>s.parentNode.open&&s.parentNode.scrollIntoView({block:'nearest'}))});
/* Switch: every layout, dropped open under the name, as in the app's own menu. */
function switching(on){$('lays').hidden=!on;$('sw').textContent=on?'Close':'Switch layout';$('lb').setAttribute('aria-expanded',on);if(!on)return;$('lays').innerHTML=LAYOUTS.map((l,i)=>`<button class="li" data-lay="${i}" aria-pressed="${i===opt.layout}">${esc(l.name)}</button>`).join('');const c=$('lays').querySelector('[aria-pressed=true]');$('lays').scrollTop=c.offsetTop-$('lays').offsetTop-60}
$('card').addEventListener('click',e=>{const g=e.target.closest('[data-t]'),q=e.target.closest('.seg button');if(q&&q.dataset.k&&q.dataset.k!=='view3'){{const v=q.dataset.v;opt[q.dataset.k]=isNaN(v)?v:+v}if(q.dataset.k==='tall'&&P[0]&&!P[0].ai)P[0].tall=opt.tall/72;if(q.dataset.k==='kit'){buildField();still3=0}if(q.dataset.k==='stain')clearPaint();if(q.dataset.k==='lit'||q.dataset.k==='wall')still3=0;for(const w of $('cardIn').querySelectorAll('[data-wall]'))w.hidden=!opt.lit;{const n=$('cardIn').querySelector('[data-n='+q.dataset.k+']');if(n)n.textContent=PAINT[opt[q.dataset.k]].t}save();menu();for(const b of q.parentNode.children)b.setAttribute('aria-pressed',b===q);if(q.dataset.k==='div')learnShow();return}
 if(g){const k=g.dataset.t;opt[k]=!opt[k];save();if(k==='tilt'){$('tn2').hidden=true;if(opt.tilt)startTilt().then(ok=>{if(!ok){tiltNote();const t=$('cardIn').querySelector('[data-t=tilt]');if(t){t.setAttribute('aria-pressed',false);$('tn2').hidden=false}}});else stopTilt()}menu();g.setAttribute('aria-pressed',opt[k]);mapT=0;still3=0;map2(0);return}const a=e.target.dataset&&e.target.dataset.a;if(a==='again'){paused=false;startMatch()}else if(a==='bdel'){saveTimes(layoutKey,loadTimes(layoutKey).filter(r=>r.id!==BK.sel));BK.sel=null;BK.out=BK.first=false;menu();timesCard()}else if(a==='back'){$('card').hidden=true;menu()}else if(a==='delyes'){$('card').hidden=true;mine.splice(play.own,1);savePlays();PE.view='list';play=null;planUI()}else if(a==='finish'){paused=false;endMatch()}else if(a==='resume')setPause(false);else if(a==='rerun'){paused=false;startPlay(watch)}else if(a==='place'){paused=false;wasSize=opt.size;openPlace()}else if(a==='teach')openRuns();else if(a==='edit'){paused=false;const q=play;phase='demo';mode='demo';P=[];balls=[];$('hud').hidden=true;$('hud').classList.remove('rep');$('card').hidden=true;$('plan').hidden=false;watch=false;play=q;PE.view='edit';PE.msg='';planUI()}else if(a==='savep')keepPlay($('pn')?$('pn').value:null);else if(a==='askn')askName();else if(a==='drop')leavePlay();else if(a==='stay'){const m=then==='menu';then='';if(m&&$('plan').hidden)phase==='done'?endCard():pauseCard();else $('card').hidden=true}});
// the switch is for the level that's picked. Forgetting is for every layout, and the point being played isn't kept either
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-learn],[data-forget]');if(!b)return;if('forget'in b.dataset){forget();HAB=eye=null}else{opt.learn={...opt.learn,[opt.div]:!learnsAt(opt.div)};save()}learnShow()});
const learnShow=()=>{for(const q of document.querySelectorAll('.learn'))q.outerHTML=learnSeg()};
$('pause').onclick=()=>setPause(true);
// sliding a thumb off any of these buttons also looks around, so you can aim while you hold Shoot
$('spots').addEventListener('pointerdown',e=>{e.stopPropagation();const b=e.target.closest('button');if(b){e.preventDefault();pickSpot(+b.dataset.spot)}});$('spots').addEventListener('click',e=>{const b=e.target.closest('button');if(b)pickSpot(+b.dataset.spot)});
for(const[i,f]of[['bD',()=>S.dive=true],['bR',()=>S.rel=true],['bP',()=>S.peek=!S.peek],['bZ',()=>S.zoom=!S.zoom],['bL',crouch],['bF',e=>S.fire.add(e.pointerId)],['bG',e=>S.fire.add(e.pointerId)]])$(i).addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();audio();f(e);if(i!=='bG'&&i!=='bR')grab(e)});
ov.addEventListener('pointerdown',pdown);addEventListener('pointermove',pmove);addEventListener('pointerup',pup);addEventListener('pointercancel',pup);
for(const t of['touchstart','touchmove'])for(const e of[ov,$('hud')])e.addEventListener(t,e=>{if(!e.target.closest('#pause,#vb,#net'))e.preventDefault()},{passive:false});
addEventListener('gesturestart',e=>e.preventDefault());addEventListener('contextmenu',e=>e.preventDefault());
/* ---------- mouse and keyboard ---------- */
/* On a computer (Goldy, Dec 30: "Typical fps controls, with controls menu to switch"). The mouse aims, and either button shoots, or the right
   one zooms while you hold it. A click in the game takes the mouse, and Esc gives it back and pauses.
   S.keys holds what's pressed by what it does, not by its key: w a s d run, shift goes slow, q and e lean, and f shoots (the mouse buttons).
   A key is known by its place on the keyboard, so Shift or Caps Lock can't change it. Ctrl and Alt are left to the browser: Ctrl W would close
   the game. */
const KEYS=[['w','Run forward','KeyW'],['a','Run left','KeyA'],['s','Run back','KeyS'],['d','Run right','KeyD'],['shift','Go slow','ShiftLeft'],['q','Lean left, left hand','KeyQ'],['e','Lean right, right hand','KeyE'],['c','Crouch, or slide on the run','KeyC'],['dive','Dive, or lie down','Space'],['r','Reload','KeyR'],['zoom','Zoom','KeyF'],['post','Post Up','KeyV']],
 ARROWS={ArrowUp:'w',ArrowLeft:'a',ArrowDown:'s',ArrowRight:'d'},downs=new Set();let byMouse=false,noLock=false,wasLocked=false,freed=-1e9,rZoom=false,waiting='';
const codeOf=a=>typeof opt.keys[a]==='string'?opt.keys[a]:KEYS.find(k=>k[0]===a)[2],doing=code=>(KEYS.find(k=>codeOf(k[0])===code)||[ARROWS[code]])[0];
const keyName=c=>({ShiftLeft:'Left Shift',ShiftRight:'Right Shift'})[c]||c.replace(/^(Key|Digit)/,'').replace(/([a-z])([A-Z0-9])/g,'$1 $2'),keyNames=(...a)=>a.map(k=>keyName(codeOf(k))).join(' ');
const hasMouse=()=>matchMedia('(any-hover:hover) and (any-pointer:fine)').matches;
const locked=()=>document.pointerLockElement===ov,canLock=()=>!!ov.requestPointerLock&&!noLock;
const playing=()=>!paused&&!ctl&&!watch&&phase!=='demo'&&phase!=='done'&&!$('hud').hidden&&$('plan').hidden&&$('card').hidden;
function keyWay(){const K=S.keys;return[(K.d?1:0)-(K.a?1:0),(K.w?1:0)-(K.s?1:0)]}
// both held: the one pressed last
function keyLean(){const K=S.keys;return K.q&&K.e?S.hd:K.e?1:K.q?-1:0}
function press(a){downs.add(a);S.keys[a]=true;const p=P[0];if(a==='dive')S.dive=true;else if(a==='r')S.rel=true;else if(a==='zoom')S.zoom=!S.zoom;else if(a==='post')S.peek=!S.peek;else if(a==='q'||a==='e'){if(!p.out)S.hd=a==='q'?-1:1}
 else if(a==='c'){const sp=hyp(p.vx,p.vy),[x,y]=keyWay(),go=Math.atan2(p.vy,p.vx);if(phase==='live'&&!p.out&&S.fly<=0&&!p.low&&(sp>12||x||y)&&!S.keys.shift&&!busyNow(p))S.move={k:'slide',a:slideTo(x||y?view.yaw+Math.atan2(x,y):go,go,sp)};else crouch()}}
function lift(a){downs.delete(a);S.keys[a]=false}
addEventListener('keydown',e=>{if(waiting&&$('cardIn').querySelector('[data-key]')&&!$('card').hidden){e.preventDefault();if(!e.repeat)setKey(e.code);return}
 if(e.target.tagName==='INPUT'&&e.target.type!=='range')return;const esc=e.key==='Escape',a=e.ctrlKey||e.metaKey||e.altKey?null:doing(e.code);if(a&&playing())e.preventDefault();if(e.repeat)return;if(gl)audio();if(ctl){if(esc)closeCtl();return}if($('hud').hidden)return;
 // Esc gives the mouse back by itself, and some browsers send the key too
 if(esc)return setPause(locked()||performance.now()-freed<300||!paused);if(paused){if(a)downs.add(a);return}
 if(a)press(a);const n=/^Digit([1-5])$/.exec(e.code);if(n)pickSpot(n[1]-1)});
addEventListener('keyup',e=>{const a=doing(e.code);if(a)lift(a)});addEventListener('blur',()=>{for(const a of[...downs])lift(a)});
addEventListener('pointerdown',e=>{if(e.pointerType)byMouse=e.pointerType==='mouse'},true);
// Any click that leaves you in the game takes the mouse: Play, Keep playing, or the field itself
addEventListener('click',()=>{if(!byMouse||!canLock()||locked()||!playing())return;const r=ov.requestPointerLock();if(r&&r.catch)r.catch(()=>{})});
// It can say no for a second after Esc. If it never once said yes, this browser can't, and dragging aims instead.
document.addEventListener('pointerlockerror',()=>{if(!wasLocked)noLock=true});
document.addEventListener('pointerlockchange',()=>{const on=locked();$('hud').classList.toggle('pc',on);if(on){wasLocked=true;return}freed=performance.now();downs.delete('f');if(rZoom)S.zoom=rZoom=false;if(playing())setPause(true)});
addEventListener('mousemove',e=>{if(locked()&&S.fly<=0&&!paused&&!['look','recap','replay'].includes(phase))mouseLook(e.movementX,e.movementY)});
const mouseBtn=e=>{if(!locked()||paused)return;const z=!!opt.rmb&&!!(e.buttons&2);(e.buttons&(opt.rmb?1:3)?press:lift)('f');if(z!==rZoom)S.zoom=rZoom=z};
addEventListener('mousedown',mouseBtn);addEventListener('mouseup',mouseBtn);
/* The controls menu for them. Tap an action, then press its new key. If another action had that key, the two trade. */
let keysMenu=false;
function keysCard(menu=keysMenu){keysMenu=menu;card(back('data-a="'+(menu?'back':'settings')+'"')+'<h2>Mouse and keyboard</h2><div class="row"><b>Mouse speed</b><label class="msp"><input type="range" id="ms" min="0.2" max="4" step="0.1" value="'+opt.ms+'" aria-label="Mouse speed"><span>'+opt.ms.toFixed(1)+'</span></label></div>'+seg('rmb','Right click',[[0,'Shoot'],[1,'Zoom']])+
 '<div class="keys">'+KEYS.map(([a,n])=>`<button data-key="${a}" class="${waiting===a?'on':''}">${n}<kbd>${waiting===a?'Press a key':keyName(codeOf(a))}</kbd></button>`).join('')+'</div><p class="nt">Left click shoots. The arrow keys run too, 1 to 5 pick your spot on the start box, and Esc pauses. Ctrl, Alt, and Esc can’t be picked.</p><button class="plain" data-a="keysreset">Reset</button>',menu?'drop':'drop game',menu?'':'settings')}
function setKey(code){const a=waiting,top=$('cardIn').scrollTop;if(!code||/^(Control|Alt|Meta|OS|ContextMenu)/.test(code))return;waiting='';if(code!=='Escape'){const o=doing(code),was=codeOf(a);opt.keys={...opt.keys,...(o&&codeOf(o)===code?{[o]:was}:{}),[a]:code};downs.clear();save()}keysCard();$('cardIn').scrollTop=top}
$('card').addEventListener('click',e=>{const b=e.target.closest('button'),k=b&&b.dataset.key,top=$('cardIn').scrollTop;if(k){waiting=waiting===k?'':k;keysCard()}else if(b&&b.dataset.a==='keysreset'){waiting='';opt.keys={};opt.ms=DEF.ms;opt.rmb=DEF.rmb;save();keysCard()}else if(b&&b.dataset.a==='settings')return setCard();else return;$('cardIn').scrollTop=top});
$('card').addEventListener('input',e=>{if(e.target.id!=='ms')return;opt.ms=+e.target.value;e.target.nextSibling.textContent=opt.ms.toFixed(1);save()});
/* ---------- controller ---------- */
/* An Xbox-style controller (Goldy, Jan 1: "leaning L/R being the LR bumpers, then i use the joystick to slide out further"). It acts as a thumb would: the left
   stick moves the Run stick, and a bumper is a hold beside it. A bumper sets you up hidden, and the left stick then slides you out that way, with your feet still. */
// what a button can do, and what each one starts as. h: it lasts while you hold it. Menu always pauses, so there's always a way out
const DOES_=[['shoot','Shoot'],['zoom','Zoom'],['lean','Lean'],['leanL','Lean left'],['leanR','Lean right'],['hands','Switch hands'],['handL','Left hand'],['handR','Right hand'],['low','Crouch or slide'],['dive','Dive'],['rel','Reload'],['view','Change view'],['post','Post Up'],['spotL','Spot left'],['spotR','Spot right'],['none','Nothing']],WHILE=new Set(['zoom','lean','leanL','leanR','post']),LASTS=new Set([...WHILE,'shoot','none']);
// The ones in WHILE last only while you hold the button, and are never a tap (Goldy, Jan 1: "a tap to switch hands to that side, then if I hold it down it actually keeps me in place",
// "taps should be taps. it shouldn’t turn things on/off. just do the move and keep going", and "LB to switch it to left, and RB to switch it to righty, then ideally i could use either LB/RB to slide out")
const PADS=[['7','RT','shoot'],['6','LT','zoom'],['4','LB hold','lean'],['4t','LB tap','handL'],['5','RB hold','lean'],['5t','RB tap','handR'],['0','A','low'],['1','B','dive'],['2','X','rel'],['3','Y','view'],['10','Left stick click','post'],['11','Right stick click','none'],['12','D-pad up','none'],['13','D-pad down','none'],['14','D-pad left','spotL'],['15','D-pad right','spotR'],['8','View button','none']];
// opt.pm holds only what you changed, r and l by hand. Lefty is the same as righty until you change it, and only counts while Switch with marker (opt.pw) is on
const padDoes=(k,left=S.hd<0)=>(opt.pw&&left&&opt.pm.l[k])||opt.pm.r[k]||PADS.find(q=>q[0]===k)[2],padOk=m=>Object.fromEntries(Object.entries(m||{}).filter(([k,v])=>PADS.some(q=>q[0]===k)&&DOES_.some(q=>q[0]===v)));
// Before v5.17 a tap could be one of those, and stayed on until the next tap. One saved as Lean left or right is that hand now, and any other goes back to how it started
const padMap=m=>{m=padOk(m);for(const k of['4t','5t'])if(m[k]==='leanL')m[k]='handL';else if(m[k]==='leanR')m[k]='handR';else if(WHILE.has(m[k]))delete m[k];return m};
opt.pm={r:padMap(opt.pm&&opt.pm.r),l:padMap(opt.pm&&opt.pm.l)};
const pad={on:false,why:'',id:null,was:[],t:0,lean:0,leant:-1e9,still:0,pullAt:-1e9,hot:{},hold:0,zoom:false,used:false,rt:false,pulls:0,last:-1e9,ramp:false,due:[],fn:{},at:{},tap:{},wait:{},in:{},run:{},leans:[],shot:-1e9,auto:false,post:false},PADSPEED=3.4,PADTAP=200;
/* The trigger is Semi, NXL Ramp, or Full auto (opt.pr 0, 1, 2), and starts on NXL Ramp (Goldy, Jan 1). NXL Divisional X-Ball Rules 2026, 2.1: three pulls shoot one ball each, and the fourth starts the ramp, if no two pulls are more
   than 200 ms apart (5 a second). It shoots 10.5 a second, one every 95 ms, until 200 ms go by without a pull. Then the next three are one each again. Only the Electro ramps, and touch,
   the mouse, and the keys shoot as they did. pad.due has each pull that hasn't shot yet. Held, the trigger keeps you leaned out and shoots nothing, but for Full auto. */
const RAMP={pulls:4,gap:200,keep:600};
function padTrigger(on,pulls,t){pad.auto=on&&opt.pr===2;
 if(opt.pr===2){pad.ramp=false;if(pulls)pad.due=[t]}
 else{if(t-pad.last>RAMP.gap){pad.ramp=false;if(pulls)pad.pulls=0}for(let i=0;i<pulls;i++){pad.pulls++;pad.last=t;pad.due.push(t);if(opt.pr===1&&pad.pulls>=RAMP.pulls&&P[0].m.bps>10)pad.ramp=true}}
 pad.due=pad.due.filter(q=>t-q<RAMP.keep);if(on||pad.due.length||t-(opt.pr===2?pad.shot:pad.last)<300)S.fire.add('pad');else S.fire.delete('pad')}
const padDry=()=>S.fire.size===1&&S.fire.has('pad')&&!S.keys.f&&!pad.auto&&!pad.ramp&&!pad.due.length;
function padFind(){pad.why='';if(!navigator.getGamepads){pad.why='This browser can’t read controllers.';return null}
 try{const l=[...navigator.getGamepads()].filter(g=>g&&g.connected),busy=g=>g.buttons.some(b=>b.pressed)||g.axes.slice(0,4).some(a=>Math.abs(a)>.5),g=l.find(g=>g.index===pad.id)||l.find(busy)||l[0]||null;pad.id=g?g.index:null;return g}
 catch(e){pad.why='This page isn’t allowed to read controllers. It’s not your controller.';return null}}
const padSays=()=>pad.why||(pad.on?'Controller connected':'No controller found. Connect it, then press A.');
function padNote(){for(const e of document.querySelectorAll('.padn'))e.textContent=padSays()}
function padDrop(){S.fire.delete('pad');if(S.m&&S.m.id==='pad')S.m=null;if(S.lt&&S.lt.id==='pad')S.lt=null;if(pad.zoom)S.zoom=pad.zoom=false;pad.lean=pad.pulls=0;pad.ramp=false;pad.due=[];pad.fn={};pad.tap={};pad.wait={};pad.leans=[];if(pad.post)S.peek=pad.post=false}
// Shooting a lane has no buttons for these, so the controller leaves them alone too
function padDo(k){if(LANE&&['view','dive','rel','spotL','spotR'].includes(k))return;if(k==='low')padLow();else if(k==='dive')S.dive=true;else if(k==='rel')S.rel=true;else if(k==='view'){opt.view3=opt.view3?0:1;save();menu()}else if(k==='spotL')padSpot(-1);else if(k==='spotR')padSpot(1);else if(/^hand/.test(k)&&!P[0].out)S.hd=k==='handL'?-1:k==='handR'?1:-S.hd}
function padLow(){const p=P[0],sp=hyp(p.vx,p.vy),m=S.m,go=Math.atan2(p.vy,p.vx);if(phase==='live'&&!p.out&&S.fly<=0&&!p.low&&sp>12&&!pad.lean&&!busyNow(p))S.move={k:'slide',a:slideTo(m?view.yaw+Math.atan2(m.x-m.ox,m.oy-m.y):go,go,sp)};else crouch()}
function padSpot(d){const at=opt[boxKey()],y=spotAt(0,at)[1],k=[0,1,2,3,4].filter(j=>(spotAt(0,j)[1]-y)*d>0).sort((a,b)=>Math.abs(spotAt(0,a)[1]-y)-Math.abs(spotAt(0,b)[1]-y))[0];if(k!=null)pickSpot(k)}
function padStep(t){const dt=clamp((t-pad.t)/1e3,0,.1),g=padFind(),key=!!g+pad.why;pad.t=t;if(key!==pad.key){pad.key=key;pad.on=!!g;padNote();if(!g){padDrop();pad.was=[];if(pad.used&&playing())setPause(true)}}
 if(!g)return;
 // the triggers count past .3, and again only once they've come back under .2, so a finger resting on one can't flutter
 const was=pad.was,now=Array.from({length:17},(_,i)=>{const b=g.buttons[i],v=b?b.value||(b.pressed?1:0):0;return i===6||i===7?v>(was[i]?.2:.3):!!b&&(b.pressed||v>.25)}),hits=now.map((v,i)=>v&&!was[i]);pad.was=now;
 if(hits[9]&&!$('hud').hidden&&$('plan').hidden&&!ctl){if(gl)audio();setPause(NET?$('card').hidden:!paused);return}
 if(!playing()){padDrop();return}
 pad.used=pad.used||now.some(v=>v);const p=P[0];
 if(phase==='replay'||phase==='recap'){if(hits[0]){if(phase==='replay')after();else if(recap.t>.5)endRecap();return}}
 const AX=opt.px?[2,3,0,1]:[0,1,2,3],ax=i=>+g.axes[AX[i]]||0,out=hyp(ax(0),ax(1))>.25,bump=i=>i===4||i===5,hand=k=>/^hand/.test(k),calm=t-pad.leant>500,runs=out&&!pad.hold&&calm&&(hyp(p.vx,p.vy)>12||t-pad.still>300);let pulls=0;if(!out)pad.still=t;
/* A button does what it did when it went down until you let it go, even if you switch hands meanwhile. A bumper has a hold and a tap. With only one of them set, it acts on the press.
    With both, a tap is a press under PADTAP ms. A hold that leans starts at once, and any other waits PADTAP ms.
    A tap counts while you run, or lean on the other bumper, so there the lean waits PADTAP ms too. It also waits just after a tapped shot, so quick taps don't bob you in and out.
    Push the stick out after the bumper goes down, and it's a lean, not a tap. No tap leaves anything on.
    Lean is the side your marker is on, and the stick can't change that: the other way only tucks you in.
    Picking a hand is the strict tap: no stick unless you were already on the move, no shot unless you were already shooting, and no other bumper, so a quick snap never does it, and nor does a press within half a second of one (Goldy, Jan 1: "don’t want it to switch me back and forth accidentally"). */
 const leans=k=>/^lean/.test(k),side=k=>k==='leanL'?-1:k==='leanR'?1:S.hd,sure=i=>now[i]&&leans(pad.fn[i])&&!(pad.tap[i]&&t-pad.at[i]<PADTAP);let tapped=false;
 const start=(i,k)=>{pad.fn[i]=k;if(k==='shoot')pulls++;if(leans(k))pad.leans.push(i);if(!LASTS.has(k))padDo(k)};
 const tap=k=>{if(k==='shoot'){pulls++;pad.shot=t}else{padDo(k);if(hand(k))pad.leant=-1e9;else tapped=true}};
 for(let i=0;i<17;i++)if(hits[i]&&i!==9&&i!==16){const k=padDoes(''+i),q=bump(i)?padDoes(i+'t'):'none';pad.at[i]=t;pad.tap[i]=pad.wait[i]='';pad.in[i]=!out&&!pad.lean;pad.run[i]=runs;pad.hot[i]=calm&&t-pad.pullAt<400;
  if(q==='none'||q===k)start(i,k);else if(k==='none'){pad.fn[i]=k;tap(q)}
  else if(leans(k)&&!hand(q)&&pad.lean===side(k)&&sure(9-i)){pad.wait[i]=k;tap(q)}
  else{pad.tap[i]=q;if(leans(k)&&(hand(q)?!runs:!(out&&!pad.hold||pad.lean||q==='shoot'&&t-pad.shot<300)))start(i,k);else pad.wait[i]=k}}
 for(const i of[4,5]){const q=pad.tap[i],l=leans(pad.fn[i]||pad.wait[i]),snap=l&&pad.in[i]&&out;
  if(q&&(hand(q)?l&&(now[9-i]||!pad.run[i]&&(out||pad.pullAt>=pad.at[i]&&!pad.hot[i])):snap||q==='shoot'&&Object.entries(pad.fn).some(([j,k])=>k==='shoot'&&!bump(+j))))pad.tap[i]='';
  if(now[i]&&pad.wait[i]&&(snap||t-pad.at[i]>=PADTAP)){start(i,pad.wait[i]);pad.wait[i]=''}}
 for(let i=0;i<17;i++)if(!now[i]&&(pad.fn[i]||pad.wait[i])){pad.leans=pad.leans.filter(q=>q!==i);pad.fn[i]=pad.wait[i]='';if(pad.tap[i]&&t-pad.at[i]<PADTAP)tap(pad.tap[i]);pad.tap[i]=''}
 const last=pad.leans[pad.leans.length-1],lean=last==null?0:side(pad.fn[last]);if(pad.lean&&!lean)pad.hold=tapped?0:pad.lean;else if(lean)pad.hold=0;pad.lean=lean;
 const x=ax(0),y=ax(1),m=hyp(x,y),u=clamp((m-.15)/.77,0,1);
 if(pad.lean){pad.leant=t;if(S.m&&S.m.id==='pad')S.m=null;const s=S.hd=pad.lean,a=Math.abs(x)<.15?0:clamp((Math.abs(x)-.15)/.77,0,1)*Math.sign(x)*s;S.lt={id:'pad',s,h:s,k:1+a}}
 else{if(S.lt&&S.lt.id==='pad')S.lt=null;
  // let go of a bumper with the stick still out that way, and you tuck in. You don't run out of cover until the stick comes back or goes another way
  if(pad.hold&&(m<.3||x*pad.hold<m*.5))pad.hold=0;
  if(u>0&&!pad.hold){if(!S.m||S.m.id==='pad'){const h=stickHome(),d=stickR*(.145+.705*u);S.m={id:'pad',ox:h[0],oy:h[1],x:h[0]+x/m*d,y:h[1]+y/m*d,t,far:99,on:true,tr:[]}}}
  else if(S.m&&S.m.id==='pad')S.m=null}
 const F=Object.values(pad.fn),z=F.includes('zoom'),pu=F.includes('post');if(pulls)pad.pullAt=t;padTrigger(F.includes('shoot'),pulls,t);if(z!==pad.zoom)S.zoom=pad.zoom=z;if(pu!==pad.post)S.peek=pad.post=pu;
 // slow near the middle, and faster toward the edge
 const rx=ax(2),ry=ax(3),q=hyp(rx,ry),v=clamp((q-.12)/.83,0,1);if(v>0&&S.fly<=0&&!['look','recap','replay'].includes(phase)){const k=PADSPEED*opt.ps*v*(.15+.85*v*v)*dt*S.slow/(S.zoom?ZOOM*.85:1);turn(sign('lookX')*rx/q*k,-sign('lookY')*ry/q*k*.65);S.lookT=0}}
/* The Controller page. Tap what a button does, then pick something else. With Switch with marker on, each button has a Righty and a Lefty (Goldy, Jan 1). */
const padName=k=>DOES_.find(q=>q[0]===k)[1];
function padCard(menu=pad.menu,top=0){pad.menu=menu;const cell=(k,n,l)=>`<button data-pb="${k}" data-side="${l}" aria-label="${n}${opt.pw?l?', lefty':', righty':''}">${padName(padDoes(k,!!l))}</button>`;
 card(back('data-a="'+(menu?'back':'viewok')+'"')+'<h2>Controller</h2><p class="nt padn">'+padSays()+'</p><div class="row"><b>Aim speed</b><label class="msp"><input type="range" id="ps" min="0.2" max="2.5" step="0.1" value="'+opt.ps+'" aria-label="Aim speed"><span>'+opt.ps.toFixed(1)+'</span></label></div>'
 +seg('pr','Trigger',[[0,'Semi'],[1,'NXL Ramp'],[2,'Full auto']])+[['lookY','Invert look up and down'],['px','Swap sticks'],['pw','Switch with marker']].map(togBtn).join('')+'<p class="nt">'+(opt.pw?'Each button can do one thing righty, and another lefty.':'Each button does the same in both hands.')+'</p>'
 +'<div class="pmap'+(opt.pw?' two':'')+'">'+(opt.pw?'<div class="ph"><span></span><b>Righty</b><b>Lefty</b></div>':'')+PADS.map(([k,n])=>`<div><span>${n}</span>${cell(k,n,0)}${opt.pw?cell(k,n,1):''}</div>`).join('')+'<div><span>Menu button</span><em>Pause</em></div></div><button class="plain" data-a="padreset">Reset</button>',menu?'drop':'drop game');$('cardIn').scrollTop=top}
function padPick(k,l){const n=PADS.find(q=>q[0]===k)[1],on=padDoes(k,!!l);pad.top=$('cardIn').scrollTop;card(back('data-a="padback"')+'<h2>'+n+(opt.pw?l?', lefty':', righty':'')+'</h2>'+'<div class="ppick">'+DOES_.filter(([v])=>!/t$/.test(k)||!WHILE.has(v)).map(([v,m])=>`<button class="li" data-pv="${v}" data-pk="${k}" data-pl="${l}" aria-pressed="${v===on}">${m}</button>`).join('')+'</div>',pad.menu?'drop':'drop game');$('cardIn').scrollTop=0}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button');if(!b)return;const d=b.dataset;if(d.a==='pad')padCard(!$('menu').hidden);else if(d.a==='padback')padCard(pad.menu,pad.top);else if(d.a==='padreset'){opt.pm={r:{},l:{}};for(const k of['ps','pr','px','pw'])opt[k]=DEF[k];save();padCard()}
 else if(d.pb)padPick(d.pb,+d.side);else if(d.pv){const side=+d.pl?'l':'r';
  // changing righty leaves lefty as it was
  if(side==='r'&&opt.pw&&!opt.pm.l[d.pk])opt.pm.l[d.pk]=padDoes(d.pk,true);opt.pm[side][d.pk]=d.pv;save();padCard(pad.menu,pad.top)}else if(d.t==='pw')padCard(pad.menu,$('cardIn').scrollTop)});
$('card').addEventListener('input',e=>{if(e.target.id!=='ps')return;opt.ps=+e.target.value;e.target.nextSibling.textContent=opt.ps.toFixed(1);save()});
addEventListener('resize',resize);document.addEventListener('visibilitychange',()=>{if(document.hidden){if(NET)clearInput();else setPause(true);hush()}});

/* ---------- run ---------- */
let still3=0,lt=0,acc=0,slow=0,stepD=0,due=0;
/* Phones and tablets draw a steady 30 pictures a second, and computers up to 60 (Goldy, Dec 28). BEAT is how long each picture gets, and lt is when
   the last one was drawn, both in thousandths of a second, like a touch's own time, because flick() compares the two. The game itself always moves in steps of
   1/60 second, so its speed, your aim, and the paint are the same either way. An iPad can say it's a Mac, but no Mac has a touch screen. */
const BEAT=1e3/(PHONE||navigator.maxTouchPoints>1&&/iPad|Macintosh|Android/.test(navigator.userAgent)?30:60);
/* How long this device takes between pictures when nothing is being drawn: right after loading, and whenever you pause. In Low Power Mode Safari holds every
   page to 30 a second, on a computer too. That isn't this device being slow, so the picture stays sharp. 0 until it's known. */
let pace=0,quick=0;
function frame(t){if(!gl)return;requestAnimationFrame(frame);if(locked()&&!playing())document.exitPointerLock();padStep(t);
 // Not this picture's turn yet? A late one doesn't push back the ones after it.
 const late=t-due;if(late<-.16*BEAT)return;due=late<BEAT?due+BEAT+late*.2:t+BEAT;
 const dt=Math.min(.07,(t-lt)/1e3);lt=t;if(hand&&!paused&&$('plan').hidden){if(netOn)acc=netRun(t);else{acc+=dt;let n=0;while(acc>=1/60&&n++<4){tick(1/60);acc-=1/60}if(acc>.1)acc=0}if(phase!=='demo'&&phase!=='done')hudTick();const p=P[0],q=Math.floor(p.step*.62/Math.PI);if(q!==stepD){stepD=q;if(phase==='live'&&p.dive<=0&&p.slide<=0&&p.st===0)sfx('step')}}
 if(paused||!$('plan').hidden||!Player||!pace){if(still3++>2){quick=still3>5?Math.min(quick,dt):dt;if(still3>8)pace=Math.max(BEAT/1e3,quick);return}}else still3=0;
 slow+=((dt>pace*1.3?1:0)-slow)*.02;if(slow>.6&&ptScale>1&&phase!=='demo'){tooMuch[ptScale]=(tooMuch[ptScale]||0)+1;soften(Math.max(1,ptScale-.25))}
 if(soon.length)soon.shift()();
 draw(paused?0:dt,clamp(acc*60,0,1))}
/* Whatever the menu doesn't show gets drawn once, very small, a little before each picture: each of the players' shapes, held either way, then paint, and
   then your own arms and marker. Otherwise each one gets ready the first time it shows, and the game stutters. */
const soon=[],once=f=>soon.push(()=>{gl.setViewport(0,0,8,8);f();gl.setViewport(0,0,W,H)}),bothWays=(w,f)=>{for(const left of[true,false]){w.swap(left);f();gl.render(handS,handC)}};
async function people(){await load();const p=await import('./players'),R=p.rest,len=(a,b)=>R(a).distanceTo(R(b));({B:JT,Player,hold,holdPod,pod:makePod,put:putHand,at:handAt,PART}=p);
 SHO=[R(JT.armL),R(JT.armR)];HIPS=[R(JT.thighL),R(JT.thighR)];FOOT=R(JT.footR).y;L1=len(JT.armR,JT.foreR);L3=len(JT.thighR,JT.shinR);L4=len(JT.shinR,JT.footR);
 const one=new Player(KIT[0],0,0),m=one.mesh;m.frustumCulled=false;once(()=>{handS.add(m);for(const far of[0,1,2])bothWays(one,()=>one.far(far));handS.remove(m);one.dispose()});
 once(()=>{const n=[balls3.count,paint.count];balls3.count=paint.count=1;gl.render(scene,cam);[balls3.count,paint.count]=n});
 once(()=>{if(opt.lit){litMake();litM.visible=true;if(opt.wall)wallMake();gl.render(scene,cam);litM.visible=false;if(wall3)wall3.group.visible=false}});
 await loadOwn();buildHand();once(()=>{bothWays(hand.who,()=>{hand.pod.visible=true});hand.see=[.5,1];hand.tube.visible=true;drawOwn()})}
function boot(){const cover=$('load'),fail=t=>{cover.textContent=t;document.body.append(cover);onOpen(false)};try{init3()}catch(e){return fail('This browser can’t draw 3D here.')}
 loadLayout(0);if(!LANE)fitSize(true);menu();spawn(true);resize();draw(0,1);if(!LANE&&!NET)cover.remove();requestAnimationFrame(frame);onOpen(true);people().then(()=>{if(LANE)laneStart();if(NET)netStart()}).catch(()=>fail('The game didn’t load.'))}
// Closing the game hands the phone its graphics memory back right away, before the 3D field opens again.
function leave(to){save();stopTilt();hush();if(gl){const g=gl;gl=null;g.dispose();g.forceContextLoss()}onLeave(to)}
const font=document.fonts?Promise.race([Promise.all(['800 100px '+FF,'600 14px '+FF].map(q=>document.fonts.load(q))),new Promise(r=>setTimeout(r,1200))]).catch(()=>{}):Promise.resolve();
font.then(boot);

/* ---------- plays: script a breakout or a situation for both teams, then play it live ---------- */
/* A play is plain data, so it can move to another app as is:
   {name, kind:'break'|'sit', layout:the field's id, or a built-in field's name, clock:seconds, goal:'out'|'hold', you:[side,number], runs, wins,
    team:[[five players],[five players]]}   each player: {at:[x,y], out:true|false, steps:[{k:'run',to:[x,y],gun:[x,y] to shoot there while running},{k:'shoot',to:[x,y],t:seconds},{k:'wait',t:seconds}]}
   shoot and wait can leave out t to go on for good, or have until:'mate' or 'opp' in its place, to go on until one of theirs, or one of the others, is out
   x runs 0 to 150 ft from your end of the field to theirs, y runs 0 to 120 ft across. */
// where a play's field is in the list: by its id, or for a built-in field, by its name
const layoutAt=k=>{const i=LAYOUTS.findIndex(l=>l.key===k);return i<0?LAYOUTS.findIndex(l=>l.name===k):i};
let play=null,watch=false,wasSize=5,mine=[],PE={sel:[0,0],tool:'run',view:'list',drag:null,saved:true};
try{mine=JSON.parse(localStorage.getItem('dodgy:fps:plays')||'[]');for(const p of mine)if(p.kind==='break')p.team.forEach((t,s)=>t.forEach(q=>q.at=fromOldRow(s,q.at)))}catch(e){mine=[]}
const savePlays=()=>{try{localStorage.setItem('dodgy:fps:plays',JSON.stringify(mine))}catch(e){}},copy=o=>JSON.parse(JSON.stringify(o)),r1=v=>Math.round(v*10)/10;
// the closest place to hide near a spot, on the side away from the other team
function hideNear(side,x,y,max=99,used){let best=null,bd=max;const[mx,my]=boxAt(1-side),m={x:mx,y:my};for(const b of B){if(b.type==='start'||hyp(b.x-x,b.y-y)>max+b.r+3)continue;for(const e of[-1,1]){const c=coverPos(b,m,e);if(!c)continue;const d=pip(b.p,x,y)?hyp(c.x-x,c.y-y)*.2:hyp(c.x-x,c.y-y);if(d<bd&&!(used&&used.some(u=>u[2]===b||hyp(u[0]-c.x,u[1]-c.y)<5))){bd=d;best=c}}}return best}
/* Ready-made plays, worked out for whichever layout is showing. Spots are [feet from your own box, feet across]. */
const go=(d,y)=>({r:[d,y]}),lane=(d,y,t,until)=>({l:[d,y],t,until}),SAFE=[[go(24,96)],[lane(108,86,2),go(16,60)],[go(22,40)],[lane(108,34,2),go(24,70)],[go(24,20)]];
const READY=[
 ['break','Snake side rush',[[go(50,98)],[go(24,96)],[lane(110,32,2),go(20,62)],[go(24,20)],[lane(108,88,2),go(16,78)]],SAFE],
 ['break','Dorito side rush',[[go(50,16)],[go(38,18)],[lane(110,88,2),go(20,62)],[go(24,96)],[lane(108,32,2),go(16,38)]],SAFE],
 ['break','Safe and shoot',[[lane(108,88,3),go(20,82)],[lane(110,32,3),go(20,36)],[go(14,60)],[go(24,96)],[go(24,20)]],[[go(50,98)],[go(50,16)],[go(24,96)],[go(24,20)],[go(20,60)]]],
 ['sit','1v1 close-out',[[64,96]],[[40,18]],60,'out'],
 ['sit','2v3, you’re down two',[[50,18],[24,70]],[[46,96],[46,18],[20,60]],90,'out'],
 ['sit','3v1, finish it',[[62,96],[50,18],[22,60]],[[36,40]],45,'out'],
 ['sit','Hold the snake for 30 seconds',[[66,96],[20,62]],[[60,96],[46,18],[22,60]],30,'hold'],
 ['sit','15 seconds to hit their box',[[96,20],[60,96]],[[36,94],[26,60]],15,'out'],
 ['break','Hold, and fill when one’s out',[[go(50,98),lane(110,96)],[go(24,96),lane(112,84,0,'mate'),go(44,98)],[lane(110,32,2),go(20,62)],[go(24,20),lane(112,30,0,'opp'),go(48,18)],[lane(108,88,2),go(16,78)]],SAFE]];
function fromReady(q){const[kind,name,a,b,clock,goal]=q,out={name,kind,layout:layoutKey,clock:clock||180,goal:goal||'out',you:[0,0],runs:0,wins:0,team:[]};
 for(const s of[0,1]){const L=s?b:a,used=[],X=d=>s?150-d:d,here=([d,y])=>fit(X(d),y);out.team.push([0,1,2,3,4].map(j=>{const w=L[j];if(kind==='break'){return{at:spotAt(s,j),out:false,steps:(w||[]).map(z=>{if(z.l)return{k:'shoot',to:here(z.l),...(z.t?{t:z.t}:z.until?{until:z.until}:{})};const[x,y]=here(z.r),c=hideNear(s,x,y,60,used)||{x,y};used.push([c.x,c.y,c.b]);return{k:'run',to:[r1(c.x),r1(c.y)]}})}}
  if(!w)return{at:[X(8+j*3),s?116:4],out:true,steps:[]};const[x,y]=here(w),c=hideNear(s,x,y,60,used)||{x,y};used.push([c.x,c.y,c.b]);return{at:[r1(c.x),r1(c.y)],out:false,steps:[]}}));
  // line up in the box by where each player is headed, so nobody crosses, then move any lane that a bunker blocks
  if(kind==='break'){const T=out.team[s],to=q=>where(q)[1];T.slice().sort((a,b)=>to(a)-to(b)).forEach((q,r)=>q.at=spotAt(s,r));for(const q of T)q.steps.forEach((z,i)=>{if(z.k!=='shoot'||!blockedAt(q,i))return;const[x,y]=z.to;for(let d=2;d<34;d+=2)for(const[a,b]of[[0,d],[0,-d],[d/2,d],[-d/2,-d],[d/2,-d],[-d/2,d]]){z.to=[clamp(x+a,8,142),clamp(y+b,4,116)];if(!blockedAt(q,i))return}z.to=[x,y]})}}
 return out}

/* ----- playing one ----- */
function startPlay(w){wonT=0;glog=null;faced=[];watch=!!w;if(opt.layout!==layoutAt(play.layout))loadLayout(layoutAt(play.layout));drill=brk=false;$('plan').hidden=true;$('menu').hidden=true;$('card').hidden=true;$('hud').hidden=false;$('hud').classList.toggle('rep',watch);opt.size=5;mode=placed()?'practice':'match';score=[0,0];pts=0;matchT=0;P=[];clearPaint();dress();if(opt.tilt&&!tilt.on&&!watch)startTilt().then(ok=>{if(!ok)tiltNote()});resize();spawnPlay();plog=placed()?null:new PointLog();logAt=0;phase='count';phT=play.kind==='break'?0:COUNT-3;cnt=4;clock=placed()?0:play.clock;calls=[];spotted={};still=0;say(placed()?'Practice':play.name);hudTick(true)}
/* When you start at a bunker, you start crouched against the middle of its back, where no opp has a shot at you (Goldy, Dec 29).
   It slides off the middle only as far as it takes to get out of their way. Behind a bunker lower than a crouch (snake beam, cake, small wedge on its side), you lie down. */
function tuckIn(p){const b=bunkerBy(p),f=foes(p);p.tuck=null;if(!b||b.type==='start'||!f.length)return;const all=P.filter(q=>q!==p&&!q.gone);
 // the middle is the line from the opps, taken together, through the bunker
 let ux=0,uy=0;for(const e of f){const d=hyp(b.x-e.x,b.y-e.y)||1;ux+=(b.x-e.x)/d;uy+=(b.y-e.y)/d}const d=hyp(ux,uy)||1;ux/=d;uy/=d;
 const L=[],r=RAD+.1;for(let i=0,j=b.p.length-1;i<b.p.length;j=i++){const[x0,y0]=b.p[j],[x1,y1]=b.p[i],l=hyp(x1-x0,y1-y0)||1,n=Math.ceil(l/.3);
  for(let k=0;k<n;k++){const x=x0+(x1-x0)*k/n+(y1-y0)/l*r,y=y0+(y1-y0)*k/n-(x1-x0)/l*r,far=(x-b.x)*ux+(y-b.y)*uy;if(far<0||x<1||x>149||y<1||y>119||!reach[freeCell(cell(x,y))]||B.some(q=>hyp(q.x-x,q.y-y)<q.r+r&&(pip(q.p,x,y)||near(q.p,x,y)[0]<r-.03))||all.some(q=>hyp(q.x-x,q.y-y)<1.9))continue;L.push([Math.abs((y-b.y)*ux-(x-b.x)*uy),x,y])}}
 L.sort((m,n)=>m[0]-n[0]);
 // how much of you the opps can hit from there: both sides of you, high and low, from where they stand (that counts most) and from a lean out either way
 const seen=(x,y,st,most)=>{let n=0;for(const e of f){const D=hyp(e.x-x,e.y-y)||1,sx=(y-e.y)/D,sy=(e.x-x)/D,w=st===2?1.15:RAD;for(const o of[0,2,-2])for(const s of[0,w,-w])for(const z of[.97,.5])if(!through(x+sx*s,y+sy*s,Math.min(HT[st],b.h-UNDER)*z,e.x+sx*o,e.y+sy*o,MZ[0])&&(n+=o?1:10)>=most)return n}return n};
 let best=null,m=1e9;const st=Math.max(1,restStance(b));for(const[mid,x,y]of L){if(mid>=m)break;const n=seen(x,y,st,m-mid)+mid;if(n<m){m=n;best=[x,y]}}
 if(best){[p.x,p.y]=[p.x0,p.y0]=best;p.tuck=st;
  // you look at the bunker you're behind, as long as that's roughly at the opps too
  const a=Math.atan2(-uy,-ux);p.look=a+clamp(adiff(Math.atan2(b.y-p.y,b.x-p.x),a),-.45,.45)}}
// down behind the bunker you're at, from the first moment
function getDown(p){const b=bunkerBy(p);if(p.tuck){p.low=true;p.prone=p.tuck===2;p.auto=!p.prone;p.rest=p.st=p.tuck}else if(b&&b.type!=='start'&&b.h<5.7){p.low=p.auto=true;p.rest=p.st=p.ai?restStance(b):1}else return;p.sunk=sinkTo(p);p.ez=tallAt(p,CE)}
function spawnPlay(){if(paint)clearPaint();pointLv=level();HAB=eye=null;recapAt=null;recapSeen=false;faceField();pointT=0;balls=[];rec=[];calling=[];P=[];const[ys,yj]=play.you,mir=ys===1,X=x=>mir?150-x:x,m=MARK[opt.marker];
 // you are always on the near side: playing an opponent's spot turns the whole field around, since layouts are mirrored
 for(const s of[0,1]){const L=play.team[mir?1-s:s].map((q,j)=>({q,j}));if(!s)L.sort((a,b)=>(b.j===yj)-(a.j===yj));for(const{q,j}of L){const you=!s&&j===yj,p=mk(s,you&&!watch?null:brain(level(),TEAM[j]),P.length,q.at[1]);p.x=X(q.at[0]);p.y=q.at[1];p.x0=p.x;p.y0=p.y;p.nick='#'+(j+1);p.log=[];p.does=styleOf(q,mir?1-s:s);p.tall=(you&&!watch?opt.tall:placed()?tallOf(q):72)/72;p.steps=q.steps.map(z=>({...z,to:z.to&&[X(z.to[0]),z.to[1]],gun:z.gun&&[X(z.gun[0]),z.gun[1]]}));kit(p,m);if(q.out){p.out=p.gone=true;p.outT=-99}P.push(p)}}
 for(const s of[0,1]){const L=P.filter(p=>p.side===s&&!p.gone).flatMap(p=>[...new Set([p,...p.steps.filter(z=>z.k==='run').map(z=>({x:z.to[0],y:z.to[1]}))].map(q=>bunkerBy(q)))]);asPut[s]=new Set(L.filter((b,i)=>b&&L.indexOf(b)!==i))}
 if(play.kind==='break')standBox();else if(!watch)tuckIn(P[0]);
 for(const p of P){if(p.gone)continue;getDown(p);if(play.kind!=='break')for(const e of foes(p))p.mem[e.i]=spotOf(e)}
 for(const p of P)if(p.ai&&!p.gone){if(p.steps.length)p.ai.state='script';else settle(p,play.kind==='break')}
 if(play.teach){readTaught();const led=startLessons();for(const p of P)if(p.ai&&!led.has(p))plan(p,null);setLanes(led)}
 const me=P[0],f=foes(me);if(placed()){for(const p of P)if(!p.gone){p.home=[p.x,p.y];if(p.ai)p.ai.passive=p.does==='still'||p.does==='move',p.ai.way=p.does==='def'?'hold':p.does==='agg'?'push':null}for(const p of P)p.m.inf=true;for(const p of P)if(p.ai&&!p.gone)goHome(p)}
 if(play.kind!=='break'&&f.length){me.a=view.yaw=0}}
/* Practice from anywhere: you put both teams where you want them, and that is where everyone starts, and comes back to after a hit. */
const placed=()=>!!play&&play.kind==='prac';let spots={};try{spots=JSON.parse(localStorage.getItem('dodgy:fps:spots')||'{}')}catch(e){spots={}}
/* How everyone plays: each team has its own pick, and a player can have one of their own, kept with where they're placed. */
const DOES=[['still','Stay put'],['move','Move'],['hold','Hold bunker'],['shoot','Play'],['def','Defensive'],['agg','Aggressive']],teamKey=s=>s?'prac':'pracUs',styleOf=(q,s)=>q.does||opt[teamKey(s)];
function goHome(p){const[x,y]=p.home;p.x=p.x0=x;p.y=p.y0=y;getDown(p);
 const f=foes(p);if(f.length){p.a=Math.atan2(f.reduce((n,e)=>n+e.y,0)/f.length-y,f.reduce((n,e)=>n+e.x,0)/f.length-x);if(p.tuck)p.a=p.look}if(p===P[0])p.a=view.yaw=0;
 if(p.ai){p.ai.mem=null;p.ai.lane=null;if(p.does==='still'){p.ai.state='still';p.ai.path=p.ai.node=null}else settle(p);p.ai.post=p.does==='hold'?{x,y,a:p.a}:null}}
function freshSpots(){const n=wasSize,q=fromReady(['sit','Practice',[[50,98],[50,16],[24,96],[24,20],[18,60]].slice(0,n),[[50,98],[50,16],[24,96],[24,20],[18,60]].slice(0,n)]);
 q.kind='prac';q.team.forEach((t,s)=>t.forEach((p,j)=>{if(p.out)p.at=[s?140-j*13:10+j*13,s?116:4]}));return q}
function openPlace(){openPlans();play=spots[spotKey()]?copy(spots[spotKey()]):freshSpots();PE.view='edit';choosePlayer(...play.you);PE.msg='';asWas=face(play);planUI()}
// each layout remembers one setup for each team size
function spotKey(){return layoutKey+(wasSize===5?'':' '+wasSize)}
function keepSpots(){spots[spotKey()]=copy(play);try{localStorage.setItem('dodgy:fps:spots',JSON.stringify(spots))}catch(e){}}
// Whose playstyle the buttons set: a whole team, or the player you've picked
function styleUI(q,s,j,you){const has=t=>play.team[t].some((p,i)=>!p.out&&!(play.you[0]===t&&play.you[1]===i)),L=[1,0].filter(has).map(t=>[t,t?'Opps':'Teammates']);if(!you&&!q.out)L.push(['one',(s?'Opp ':'Teammate ')+(j+1)]);if(!L.length)return'';
 if(!L.some(l=>l[0]===PE.who))PE.who=L[0][0];const one=PE.who==='one',now=one?styleOf(q,s):opt[teamKey(PE.who)],
 say={still:['Stand there, and don’t shoot','Stands there, and doesn’t shoot'],move:['Move around, and don’t shoot','Moves around, and doesn’t shoot'],hold:['Gunfight from their bunkers','Gunfights from their bunker'],shoot:['Play it out like a real point','Plays it out like a real point'],def:['Hold the gaps to the buzzer, and move only to a better spot','Holds the gaps to the buzzer, and moves only to a better spot'],agg:['Push up fast, from cover to cover','Pushes up fast, from cover to cover']}[now][+one];
 return`<h3>Playstyle</h3><div class="seg">${L.map(([k,n])=>`<button data-p="who-${k}" aria-pressed="${PE.who===k}">${n}</button>`).join('')}</div><div class="seg six">${DOES.map(([k,n])=>`<button data-p="op-${k}" aria-pressed="${now===k}">${n}</button>`).join('')}</div><p class="nt sh">${say}.${one?q.does?' Their own pick.':' Same as their team.':''}</p>`}
// picking a player, by a tap or a drag, is picking who the buttons are for
function choosePlayer(s,j){PE.sel=[s,j];PE.who=play.you[0]===s&&play.you[1]===j?1:'one'}
function placeUI(L){const q=one(),[s,j]=PE.sel,you=play.you[0]===s&&play.you[1]===j;L.innerHTML=`<div class="phead"><h2>Place players</h2><button class="sm" data-p="fresh">Reset</button></div>
 <div class="who" style="--c:${COL[s]}"><b>${you?'You, spot':s?'Opp':'Teammate'} ${j+1}</b><button data-p="you" aria-pressed="${you}"${q.out?' disabled':''}>Play this spot</button><button data-p="out">${q.out?'Put in':'Take out'}</button></div>
 <p class="nt sh">${PE.msg||'Drag anyone to where they start. Gray is out.'}</p>
 ${styleUI(q,s,j,you)}
 <button class="tog" data-p="stay" aria-pressed="${opt.stayOut}">Hit opps stay out until you win</button>
 ${q.out?'':`<div class="ht"><h3>${you?'Your height':'Height'}</h3><div class="seg four">${TALLS.map(n=>`<button data-p="ht-${n}" aria-pressed="${(you?opt.tall:tallOf(q))===n}">${feet(n)}</button>`).join('')}</div></div>`}
 <div class="pgo"><button class="go" data-p="go" style="width:100%;margin:0">Start from here</button></div>`;planDraw()}
// done with the script, or placed at a bunker: hold it, then play on like normal
function settle(p,go){const A=p.ai,c=go?null:hideNear(p.side,p.x,p.y,7);A.path=A.slide=A.rush=null;A.stateT=0;if(c){A.node=c;A.state='cover';A.stage=2;A.hold=rnd(18,7)/A.nerve;A.hide=rnd(.5,.1);A.peek=0}else{A.state='think';A.stage=go?0:2}}
function script(p,c,dt){const A=p.ai,z=p.steps[0];if(!z){settle(p);return null}if(!z.on){z.on=true;z.left=z.t||0;A.path=z.k==='run'?findPath(p.x,p.y,z.to[0],z.to[1]):null;A.stuck=0}
 if(noEnd(z))return holdOn(p,z,c,dt);
 if(z.k==='run'){const w=A.path[0],dx=w?w[0]-p.x:0,dy=w?w[1]-p.y:0,d=hyp(dx,dy),end=A.path.length===1;A.stuck=hyp(p.vx,p.vy)<2?A.stuck+dt:0;if(!w||A.stuck>1.2||d<(end?.8:1.7)){if(w)A.path.shift();if(!A.path.length||A.stuck>1.2){p.log.push(['run',matchT]);p.steps.shift()}}
  else{const k=end?clamp(d/5,.16,1):1;c.mx=dx/d*k;c.my=dy/d*k}return z.gun?{x:z.gun[0],y:z.gun[1],z:3.4}:null}
 z.left-=dt;if(z.left<=0||p.hop<=0)p.steps.shift();if(z.k==='shoot')return{x:z.to[0],y:z.to[1],z:3.4};const b=bunkerBy(p);if(b&&b.h<5.7){p.low=true;p.auto=true}return null}
// A step with no seconds goes on for good, or until someone goes out (until: 'mate' or 'opp'). Each one out sets a player off once.
const noEnd=z=>z.k!=='run'&&!z.t,setOff=(p,z)=>{if(!z.until)return false;const s=z.until==='mate'?p.side:1-p.side,n=P.reduce((k,q)=>k+(q.side===s&&q.out&&q.outAt!=null),0),w=p.saw||(p.saw=[0,0]);if(n<=w[s])return false;w[s]=n;return true};
// Hold an angle, or stay in: two seconds of steady paint, and after that they shoot when an opp shows there or gets close. Paint coming in tucks them back in for a moment.
function holdOn(p,z,c,dt){const A=p.ai,b=bunkerBy(p);if(b&&b.type!=='start'&&b.h<5.7)p.low=p.auto=true;if(z.go==null&&setOff(p,z))z.go=rnd(.7,.3);if(z.go!=null&&(z.go-=dt)<=0){p.steps.shift();return null}
 if(p.hop<p.m.hop*.18&&p.pods>0)c.reload=true;if(z.hide>0){z.hide-=dt;return null}if(A.pin>.6){z.hide=rnd(1.1,.4);return null}
 const at=z.to&&Math.atan2(z.to[1]-p.y,z.to[0]-p.x);let e=null,o=9*DEG;for(const q of foes(p)){if(!p.eyes[q.i])continue;const d=hyp(q.x-p.x,q.y-p.y),k=d<25?0:z.to?Math.abs(adiff(Math.atan2(q.y-p.y,q.x-p.x),at)):9;if(k<o){o=k;e=q}}
 z.seen=e?(z.seen||0)+dt:Math.max(0,(z.seen||0)-dt*4);if(e&&z.seen>A.react)return{x:px(e),y:py(e),live:true,e};if(!z.to)return null;z.shot=(z.shot||0)+dt;c.peek=p.rl<=0;return{x:z.to[0],y:z.to[1],z:3.4,still:z.shot>2}}
// your own steps are only a guide: they tick off as you do them
function guide(dt){const p=P[0],z=p.steps&&p.steps[0];if(!z||p.ai||p.out)return;if(z.k==='run'){if(hyp(p.x-z.to[0],p.y-z.to[1])<4){if(p.log)p.log.push(['run',matchT]);p.steps.shift()}}else if(noEnd(z)){if(setOff(p,z))p.steps.shift()}else{z.left=(z.left??z.t)-(z.k==='wait'||firing()?dt:0);if(z.left<=0)p.steps.shift()}}
function endPlay(){phase='done';say('');const won=score[0]>0;$('hud').classList.remove('rep');if(!watch){play.runs++;if(won)play.wins++;const k=play.own;if(k!=null&&mine[k]){mine[k].runs=play.runs;mine[k].wins=play.wins;savePlays()}}endCard()}
function endCard(){const won=score[0]>0,t=matchT,mir=play.you[0]===1;
 const line=s=>P.filter(p=>p.side===s&&!p.gone).sort((a,b)=>a.nick<b.nick?-1:1).map(p=>{const l=p.log.filter(q=>q[0]==='run').map(q=>q[1].toFixed(1)+' s').join(', '),o=p.out?'Out '+Math.max(0,p.outAt??0).toFixed(1)+' s':'';return`<li class="${s?'t':'u'}"><b>${p.nick}${!s&&p.nick==='#'+(play.you[1]+1)&&!watch?' (you)':''}</b><span>${l?'Made it: '+l:''}</span><i>${o||'Still in'}</i></li>`}).join('');
 card(`<h2>${watch?(score[0]?(mir?'Opps win it':'Your team wins it'):score[1]?(mir?'Your team wins it':'Opps win it'):'Time ran out'):won?play.goal==='hold'&&lastOut==='time'?'You held!':'You got it!':score[1]?play.goal==='hold'&&lastOut==='time'?'They held':'They got it':'Time ran out'}</h2><p>${esc(play.name)}, over in ${Math.round(t)} seconds${play.runs?', won '+play.wins+' of '+play.runs:''}</p>${statsLine()}<button class="go" data-a="rerun">Run it again</button><button class="plain" data-a="${play.teach?'teach':'edit'}">${play.teach?'Change the breakouts':'Change the play'}</button><ol class="br tm">${line(0)}${line(1)}</ol>`,'drop game end wide')}

/* ----- the planner ----- */
const pcv=$('pc'),PM={s:1,ox:0,oy:0,v:false};let planBg=null;
function openPlans(){from=null;PE.view='list';play=null;watch=false;$('menu').hidden=true;$('card').hidden=true;$('hud').hidden=true;$('plan').hidden=false;mode='demo';phase='demo';paused=false;P=[];balls=[];planUI()}
function closePlans(){$('plan').hidden=true;play=null;opt.size=wasSize;fitSize();save();toMenu()}
// what counts as a change: anything but the win count
const face=q=>JSON.stringify([q.name,q.clock,q.goal,q.you,q.team]);let asWas='',then='';const dirty=()=>!!play&&play.own!=null&&!placed()&&face(play)!==asWas;
function askKeep(next){then=next;ask('Save your changes?',`<p>${esc(play.name)}</p><div class="pa"><button class="plain" data-a="drop">Don’t save</button><button class="go" data-a="${play.own!=null?'savep':'askn'}">Save</button></div>`)}
function leavePlay(){const t=then;then='';$('card').hidden=true;if(t==='menu')return $('plan').hidden?toMenu():closePlans();PE.view='list';play=null;planUI()}
function editPlay(q,own){if(layoutAt(q.layout)<0)return ask('That field isn’t here','<p>This play was made on a field that has been deleted. The play is still saved.</p>');play=copy(q);play.own=own;asWas=face(play);PE.view='edit';PE.sel=[...play.you];PE.tool='run';PE.msg='';const i=layoutAt(play.layout);if(i!==opt.layout)loadLayout(i);planUI()}
const TW=[1,2,3,5],one=()=>play.team[PE.sel[0]][PE.sel[1]];
// where a player stands after their first n steps
const where=(q,n=99)=>{let a=q.at;q.steps.slice(0,n).forEach(z=>{if(z.k==='run')a=z.to});return a};
function planUI(){const ed=PE.view==='edit',L=$('pl');$('plan').classList.toggle('list',!ed);if(ed&&placed())return placeUI(L);
 if(!ed){const row=(q,a,n,t)=>`<button class="prow" data-p="${a}"><b>${n}</b><span>${t}</span></button>`;
  L.innerHTML=`<div class="phead"><h2>Plays<button class="up pick" data-p="pick" aria-label="Pick a layout: ${esc(layoutName)}">${esc(layoutName)}</button></h2></div>`+
  (onTeach?row(0,'teach','Breakouts',runName()):'')+
  (mine.length?'<h3>Yours</h3>'+mine.map((q,i)=>row(q,'my'+i,esc(q.name),(layoutAt(q.layout)<0?'Its field was deleted':esc(LAYOUTS[layoutAt(q.layout)].name))+(q.runs?`, won ${q.wins} of ${q.runs}`:''))).join(''):'')+
  '<h3>Example breakouts</h3>'+READY.map((q,i)=>q[0]==='break'?row(q,'rd'+i,q[1],''):'').join('')+row(0,'newb','Blank breakout','')+'<h3>Example situations</h3>'+READY.map((q,i)=>q[0]==='sit'?row(q,'rd'+i,q[1],''):'').join('')+row(0,'news','Blank situation','');planDraw();return}
 const q=one(),[s,j]=PE.sel,you=play.you[0]===s&&play.you[1]===j,last=q.steps[q.steps.length-1],prev=q.steps[q.steps.length-2],timed=last&&last.k!=='run',move=last&&(last.gun||last.k==='shoot'&&prev&&prev.k==='run'),bad=blocked(q);
 L.innerHTML=`<div class="phead"><h2>${esc(play.name)}<button class="up" data-p="list">‹ Plays</button></h2><button class="sm" data-p="save">${play.own!=null?'Save':'Save as'}</button></div>
 <div class="who" style="--c:${COL[s]}"><b>${you?'You, spot':s?'Opp':'Teammate'} ${j+1}</b><button data-p="you" aria-pressed="${you}"${q.out?' disabled':''}>Play this spot</button><button data-p="out">${q.out?'Put back in':'Take out'}</button></div>
 <div class="seg"><button data-p="t-run" aria-pressed="${PE.tool==='run'}">Run to</button><button data-p="t-shoot" aria-pressed="${PE.tool==='shoot'}">Shoot at</button><button data-p="wait">Wait</button><button data-p="undo"${q.steps.length?'':' disabled'}>Undo</button></div>
 <p class="nt">${PE.msg||(q.out?'This player is out. Put them back in to use them.':bad?'The red shot hits a bunker first. Undo it, or drag its end.':q.steps.length?up1(q.steps.map(z=>z.k==='run'?z.gun?'run and shoot':'run':noEnd(z)?(z.k==='shoot'?'hold that angle':'stay in')+(z.until?' until '+(z.until==='mate'?'a teammate’s':'an opp’s')+' out':''):(z.k==='shoot'?'shoot ':'wait ')+z.t+' s').join(', then '))+'.':PE.tool==='run'?'Tap the layout to add a run. Drag a player to move where they start.':'Tap the gap to fill with paint.')}</p>
 ${timed||move?`<div class="seg">${TW.map(t=>`<button data-p="s${t}" aria-pressed="${last.t===t}">${t} s</button>`).join('')}${move?`<button data-p="move" aria-pressed="${!!last.gun}">On the run</button>`:''}</div><div class="seg">${[['no','No limit'],['mate','Till teammate’s out'],['opp','Till opp’s out']].map(([k,n])=>`<button data-p="u-${k}" aria-pressed="${noEnd(last)&&(last.until||'no')===k}">${n}</button>`).join('')}</div>`:''}
 <div class="two"><div class="step"><button data-p="ck-1" aria-label="Less time">‹</button><span>${play.clock/60|0}:${String(play.clock%60).padStart(2,'0')}</span><button data-p="ck1" aria-label="More time">›</button></div><button class="sm" data-p="goal">${play.goal==='hold'?'Teammates win by lasting':'Win by hits or box'}</button></div>
 <div class="two pgo"><button class="plain" data-p="watch">Watch it</button><button class="go" data-p="go">Play it</button></div>${play.own!=null?'<button class="plain del" data-p="del">Delete this play</button>':''}`;planDraw()}
const up1=s=>s[0].toUpperCase()+s.slice(1),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// a lane is blocked if a bunker stops the paint in the first 60 feet
function blocked(q){return q.steps.some((_,i)=>blockedAt(q,i))}
function blockedAt(q,i){const z=q.steps[i];{if(z.k!=='shoot')return false;const a=where(q,i),d=hyp(z.to[0]-a[0],z.to[1]-a[1])||1;return[0,1.5,-1.5].every(l=>{const ux=(z.to[0]-a[0])/d,uy=(z.to[1]-a[1])/d,x=a[0]-uy*l,y=a[1]+ux*l,w=Math.min(d,60),up=drop(d)/d;return[4.9,3.2].every(h=>{for(let k=1;k<w;k+=.7)if(solid(x+ux*k,y+uy*k,h+k*up+(3.4-h)*k/d-drop(k)))return true;return false})})}}
// how long the last step goes on: seconds, until someone goes out, or no limit
function setTime(q,o){let z=q.steps[q.steps.length-1];if(z.gun){q.steps.push({k:'shoot',to:z.gun});delete z.gun;z=q.steps[q.steps.length-1]}delete z.t;delete z.until;Object.assign(z,o)}
const stuck=q=>{const z=q.steps[q.steps.length-1];return!!z&&noEnd(z)&&!z.until},STUCK='They hold there for good. Pick a time, or what ends it, to add more.';
const CK=[10,15,20,30,45,60,90,120,180];
$('pl').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(!b||b.disabled)return;const a=b.dataset.p,q=play&&one();PE.msg='';
 if(a==='pick')return layoutCard();if(a==='teach')return openRuns();
 if(a==='list'){if(dirty())return askKeep('list');PE.view='list';play=null}
 else if(a.startsWith('my'))return editPlay(mine[+a.slice(2)],+a.slice(2));
 else if(a.startsWith('rd'))return editPlay(fromReady(READY[+a.slice(2)]));
 else if(a==='newb'||a==='news'){const k=a==='newb'?['break','New breakout',[],[]]:['sit','New situation',[[50,98],[50,16],[24,96],[24,20],[18,60]],[[50,98],[50,16],[24,96],[24,20],[18,60]],90];return editPlay(fromReady(k))}
 else if(a==='you'){play.you=[...PE.sel]}
 else if(a==='out'){if(play.you[0]===PE.sel[0]&&play.you[1]===PE.sel[1]&&!q.out)PE.msg='That’s your spot. Pick another one to play first.';else{q.out=!q.out;choosePlayer(...PE.sel);if(!q.out&&play.kind!=='break'){const c=hideNear(PE.sel[0],...q.at,60);if(c)q.at=[r1(c.x),r1(c.y)]}}}
 else if(a==='fresh'){delete spots[spotKey()];play=freshSpots();choosePlayer(0,0)}
 else if(a==='stay'){opt.stayOut=!opt.stayOut;save()}
 else if(a.startsWith('who-'))PE.who=a==='who-one'?'one':+a.slice(4);
 else if(a.startsWith('op-')){const k=a.slice(3),s=PE.sel[0];if(PE.who!=='one'){opt[teamKey(PE.who)]=k;save()}else if(k===opt[teamKey(s)])delete q.does;else q.does=k}
 else if(a.startsWith('ht-')){const n=+a.slice(3);if(play.you[0]===PE.sel[0]&&play.you[1]===PE.sel[1]){opt.tall=n;save()}else if(n===72)delete q.tall;else q.tall=n}
 else if(a==='t-run'||a==='t-shoot')PE.tool=a.slice(2);
 else if(a==='wait'){if(stuck(q))PE.msg=STUCK;else if(q.steps.length<8)q.steps.push({k:'wait',t:2})}
 else if(a==='undo')q.steps.pop();
 else if(/^s\d/.test(a)){setTime(q,{t:+a.slice(1)})}
 else if(a.startsWith('u-'))setTime(q,a==='u-no'?{}:{until:a.slice(2)})
 else if(a==='move'){const z=q.steps[q.steps.length-1];if(z.gun){q.steps.push({k:'shoot',to:z.gun,t:2});delete z.gun}else{q.steps.pop();q.steps[q.steps.length-1].gun=z.to}}
 else if(a.startsWith('ck')){const i=CK.findIndex(c=>c>=play.clock);play.clock=CK[clamp((i<0?CK.length-1:i)+ +a.slice(2),0,CK.length-1)]}
 else if(a==='goal')play.goal=play.goal==='hold'?'out':'hold';
 else if(a==='save')return askName();
 else if(a==='del')return ask('Delete this play?',`<p>${esc(play.name)} will be gone for good.</p><div class="pa"><button class="plain" data-a="stay">Cancel</button><button class="plain del" data-a="delyes">Delete</button></div>`)
 else if(a==='go'||a==='watch'){if(placed()){keepSpots();return startPlay(false)}if(!play.team[0].some(p=>!p.out)||!play.team[1].some(p=>!p.out))PE.msg='Each side needs at least one player.';else return startPlay(a==='watch')}
 planUI()});
function askName(){ask('Save this play',`<p><input id="pn" maxlength="32" aria-label="Name" value="${esc(play.name)}" autocomplete="off"></p><div class="pa"><button class="plain" data-a="stay">Cancel</button><button class="go" data-a="savep">Save</button></div>`)}
function keepPlay(n){if(n!=null){n=n.trim().slice(0,32)||'My play';let u=n,k=2;while(mine.some((q,i)=>q.name===u&&i!==play.own))u=n+' '+k++;play.name=u}const o=copy(play);delete o.own;if(play.own==null)play.own=mine.push(o)-1;else mine[play.own]=o;asWas=face(play);savePlays();$('card').hidden=true;if(then)return leavePlay();PE.msg='Saved.';planUI()}

// field feet to planner pixels: your box at the bottom when the screen is tall, on the left when it is wide
const p2=(x,y)=>PM.v?[PM.ox+y*PM.s,PM.oy+(FW-x)*PM.s]:[PM.ox+x*PM.s,PM.oy+y*PM.s],f2=(X,Y)=>PM.v?[FW-(Y-PM.oy)/PM.s,(X-PM.ox)/PM.s]:[(X-PM.ox)/PM.s,(Y-PM.oy)/PM.s];
// as big as it goes, centered, with no corner of the field under the logo
function planFit(w,h,a,b){const L=innerWidth>=700&&innerHeight>=600?92:68,fit=(l,t)=>{const s=Math.min((w-8-l)/a,(h-8-t)/b);return{s,ox:l+(w-l-a*s)/2,oy:t+(h-t-b*s)/2}},q=fit(0,0),x=fit(L,0),y=fit(0,L);return q.ox>=L||q.oy>=L?q:x.s>y.s?x:y}
function planDraw(){if($('plan').hidden)return;const w=pcv.clientWidth,h=pcv.clientHeight,d=Math.min(2,devicePixelRatio||1);if(!w)return;if(pcv.width!==Math.round(w*d)||pcv.height!==Math.round(h*d)){pcv.width=Math.round(w*d);pcv.height=Math.round(h*d);planBg=null}
 PM.v=innerHeight>innerWidth;const a=PM.v?FH:FW,b=PM.v?FW:FH;Object.assign(PM,planFit(w,h,a,b));const key=layoutKey+PM.s+PM.v;
 const c=pcv.getContext('2d'),path=(x,p)=>{x.beginPath();p.forEach((q,i)=>{const z=p2(q[0],q[1]);i?x.lineTo(...z):x.moveTo(...z)})};
 if(!planBg||planBg.key!==key){planBg=canvas(pcv.width,pcv.height,x=>{x.scale(d,d);const A=p2(0,0),Z=p2(FW,FH),X=Math.min(A[0],Z[0]),Y=Math.min(A[1],Z[1]),ww=Math.abs(A[0]-Z[0]),hh=Math.abs(A[1]-Z[1]);x.fillStyle='#2f8a3f';x.beginPath();x.roundRect(X,Y,ww,hh,6);x.fill();
   x.strokeStyle='rgba(255,255,255,.22)';x.lineWidth=1;for(let i=10;i<FW;i+=10){path(x,[[i,0],[i,FH]]);x.stroke()}for(let i=10;i<FH;i+=10){path(x,[[0,i],[FW,i]]);x.stroke()}x.strokeStyle='#fff';x.lineWidth=2;path(x,[[75,0],[75,FH]]);x.stroke();
   for(const b of B){x.fillStyle=b.col[0];path(x,b.p);x.closePath();x.fill();x.strokeStyle='rgba(0,0,0,.35)';x.lineWidth=1;x.stroke()}});planBg.key=key}
 c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,pcv.width,pcv.height);c.drawImage(planBg,0,0);if(!play)return;c.setTransform(d,0,0,d,0,0);c.lineJoin=c.lineCap='round';const R=tokenR();
 const show=(s,j)=>{const q=play.team[s][j],on=PE.sel[0]===s&&PE.sel[1]===j;if(q.out)return;c.globalAlpha=on?1:.62;let a=q.at;for(const[i,z]of q.steps.entries()){if(z.k==='wait')continue;const no=blockedAt(q,i);const A=p2(...a),Z=p2(...z.to);if(z.k==='run'){const pts=on?[a,...findPath(a[0],a[1],z.to[0],z.to[1])]:[a,z.to];for(const[wd,col]of[[on?7:5,INK],[on?3.6:2.4,COL[s]]]){c.strokeStyle=col;c.lineWidth=wd;path(c,pts);c.stroke()}const l=pts[pts.length-2],A2=p2(l[0],l[1]),t=Math.atan2(Z[1]-A2[1],Z[0]-A2[0]);c.save();c.translate(...Z);c.rotate(t);c.fillStyle=COL[s];c.strokeStyle=INK;c.lineWidth=2;c.beginPath();c.moveTo(8,0);c.lineTo(-5,7);c.lineTo(-5,-7);c.closePath();c.fill();c.stroke();c.restore()}
   if(z.k==='shoot'||z.gun){const Z=p2(...(z.gun||z.to));c.setLineDash(z.k==='shoot'&&noEnd(z)?[]:[2,7]);for(const[wd,col]of[[no?7:5.5,INK],[no?4:3,no?'#ff4a3d':'#fff']]){c.strokeStyle=col;c.lineWidth=wd;c.beginPath();c.moveTo(...A);c.lineTo(...Z);c.stroke()}c.setLineDash([]);c.fillStyle='#fff';c.strokeStyle=INK;c.lineWidth=2;c.beginPath();c.arc(...Z,6,0,TAU);c.fill();c.stroke();c.fillStyle=COL[s];c.beginPath();c.arc(...Z,3,0,TAU);c.fill()}if(z.k==='run')a=z.to}c.globalAlpha=1};
 const all=[];for(const s of[0,1])for(let j=0;j<5;j++)all.push([s,j]);const cur=([s,j])=>PE.sel[0]===s&&PE.sel[1]===j;all.sort((a,b)=>cur(a)-cur(b));for(const q of all)show(...q);
 for(const[s,j]of all){const q=play.team[s][j],[x,y]=token(s,j),on=cur([s,j]),you=play.you[0]===s&&play.you[1]===j;c.globalAlpha=q.out?.5:1;if(on){c.fillStyle='#fff';c.beginPath();c.arc(x,y,R+5,0,TAU);c.fill()}c.fillStyle=INK;c.beginPath();c.arc(x,y,R+2,0,TAU);c.fill();c.fillStyle=q.out?'#9aa59c':COL[s];c.beginPath();c.arc(x,y,R,0,TAU);c.fill();c.fillStyle='#0b1a11';c.textAlign='center';c.font=`800 ${you?10.5:13}px ${FF}`;c.fillText(you?'You':j+1,x,y+(you?3.8:4.6));
  // a player with a height or playstyle of their own says so
  const ft=you?opt.tall:tallOf(q);if(placed()&&!q.out&&(ft!==72||q.does&&!you)){const n=[ft!==72&&feet(ft),!you&&q.does&&DOES.find(z=>z[0]===q.does)[1].split(' ')[0]].filter(Boolean).join(' ');c.font=`700 11px ${FF}`;const w=c.measureText(n).width+10,b=y+R+19>pcv.clientHeight?y-R-20:y+R+4;c.fillStyle=INK;c.beginPath();c.roundRect(x-w/2,b,w,16,4);c.fill();c.fillStyle='#fff';c.fillText(n,x,b+12)}c.globalAlpha=1}}
const tokenR=()=>clamp(PM.s*4.2,10,16);
// players in a start box stand closer together than a thumb is wide, so spread them out
function token(s,j){const q=play.team[s][j],[x,y]=q.at,from=([x,y])=>atBox({x,y},s),near=play.team[s].filter(o=>from(o.at)<10).length>2&&from(q.at)<10,mid=boxAt(s)[1];return p2(x+(near?(s?-1:1)*2:0),near?mid+(y-mid)*Math.max(1,(tokenR()*2+5)/PM.s/2.27):y)}
const at=e=>{const r=pcv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
pcv.addEventListener('pointerdown',e=>{e.preventDefault();if(!play)return;const[X,Y]=at(e);let b=null,bd=24;
 // the ends of the picked player's lines first, then any player
 one().steps.forEach((z,i)=>{if(!z.to)return;const q=p2(...z.to),d=hyp(q[0]-X,q[1]-Y);if(d<Math.min(bd,18)){bd=d;b={k:'step',z}}});for(const s of[0,1])for(let j=0;j<5;j++){const q=token(s,j),d=hyp(q[0]-X,q[1]-Y);if(d<bd){bd=d;b={k:'who',s,j}}}
 PE.drag={id:e.pointerId,X,Y,b,moved:false};try{pcv.setPointerCapture(e.pointerId)}catch(_){}});
pcv.addEventListener('pointermove',e=>{const D=PE.drag;if(!D||D.id!==e.pointerId)return;const[X,Y]=at(e);if(!D.moved&&hyp(X-D.X,Y-D.Y)<9)return;D.moved=true;if(!D.b)return;const f=f2(X,Y),x=clamp(f[0],1.5,148.5),y=clamp(f[1],1.5,118.5);if(D.b.k==='who'){choosePlayer(D.b.s,D.b.j);const q=one();if(placed())q.out=false;if(!q.out)q.at=[x,y]}else D.b.z.to=[x,y];planDraw()});
function snapTo(s,x,y){const c=hideNear(s,x,y,placed()?2:5.5);if(c)return[r1(c.x),r1(c.y)];const q=freeCell(cell(x,y)),fx=(q%GW+.5)*GS,fy=((q/GW|0)+.5)*GS;return hyp(fx-x,fy-y)<1.3?[r1(x),r1(y)]:[r1(fx),r1(fy)]}
pcv.addEventListener('pointerup',e=>{const D=PE.drag;PE.drag=null;if(!D||!play)return;PE.msg='';const f=f2(...at(e)),x=clamp(f[0],1.5,148.5),y=clamp(f[1],1.5,118.5),s=PE.sel[0],q=one();
 if(D.moved){if(D.b&&D.b.k==='who'){if(!q.out)q.at=snapTo(s,x,y)}else if(D.b&&D.b.z.k==='run')D.b.z.to=snapTo(s,x,y)}
 else if(D.b&&D.b.k==='who')choosePlayer(D.b.s,D.b.j);
 else if(!D.b&&placed()){q.out=false;q.at=snapTo(s,x,y)}
 else if(!D.b&&!q.out){if(stuck(q))PE.msg=STUCK;else if(q.steps.length>=8)PE.msg='That’s plenty of steps for one player.';else if(PE.tool==='run')q.steps.push({k:'run',to:snapTo(s,x,y)});else q.steps.push({k:'shoot',to:[r1(x),r1(y)],t:2})}
 planUI()});
pcv.addEventListener('pointercancel',()=>{PE.drag=null;planUI()});
// without this the browser takes a quick drag for a scroll, and swallows the next tap
for(const t of['touchstart','touchmove','touchend'])pcv.addEventListener(t,e=>e.preventDefault(),{passive:false});
/* Our breakouts, in the app's own page over the game: which one we run, and your position. It says so when it closes. */
const inMatch=()=>mode==='match'&&!play&&phase!=='demo',
 runName=()=>{const L=(TAUGHT[layoutKey]||{lessons:[]}).lessons,l=L.find(l=>l.id===opt.run[layoutKey]),n=L.filter(l=>l.on).length;return l?esc(l.name)+', you’re '+(opt[boxKey()]+1):n?'Random, '+n+(n===1?' breakout':' breakouts'):L.length?'None in Random':'Draw some for the bots to run'};
function openRuns(){onTeach(layoutKey,{ours:{run:opt.run[layoutKey],spot:opt[boxKey()]},inMatch:inMatch()})}
onTaught((key,{run,spot},go)=>{if(run)opt.run[key]=run;else delete opt.run[key];
 // before the buzzer, it's this point's
 if(inMatch()){readTaught();if(phase==='look'||phase==='count'){DEAL[0]=ourRun()||(DEAL[0]&&TL[0].lessons.find(l=>l.on&&l.id===DEAL[0].id))||draws[0](TL[0].lessons.filter(l=>l.on));const was=paused;paused=false;pickSpot(spot);paused=was;redeal()}opt[boxKey()]=spot;save();return pauseCard()}
 opt[boxKey()]=spot;save();
 if(go==='watch'){play={...fromReady(['break','Your breakouts',[],[]]),teach:true};startPlay(true)}else if(go==='match'){if(!$('plan').hidden)closePlans();else toMenu();opt.mode='match';startMatch()}else if(!$('menu').hidden)menu();else{$('card').hidden=true;openPlans()}});
addEventListener('resize',()=>planDraw());
/* ---------- Shooting a lane (Goldy, Dec 31): Plan and Walk open the game as one player, with opps who stand still, so you see a shot the way that player does. ----------
   Same controls and the same paint as the rest of the game, but every shot flies true: no spread, no bounces, and 290 fps, which is what Plan's own lanes use. It works on a copy
   of the field (LANE), and only tells the app about a shot you save or a slide you keep. src/lanes has the words, the numbers, and the slide. */
const SHOTS=[],LANEUI={};let laneOn=false,laneBusy=false,lanePic=null;
// Nobody placed on this layout: five opps behind bunkers, each a step or so out past theirs, where you have a shot
function laneOpps(me,back){const Q=fromReady(['sit','',[],[[50,98],[46,18],[30,92],[24,24],[22,60]]]).team[1],L=[];for(const q of Q){if(q.out)continue;const x=back?150-q.at[0]:q.at[0],y0=q.at[1];let at=[x,y0];
 for(let d=0;d<9;d+=.5){const y=[y0+d,y0-d].find(y=>laneFree(x,y)&&hyp(x-me[0],y-me[1])<115&&laneSees(me,[x,y]));if(y!==undefined){at=[x,y];break}}L.push({x:at[0],y:at[1],low:false})}return L}
const laneFree=(x,y)=>x>2&&x<148&&y>2&&y<118&&!B.some(b=>hyp(b.x-x,b.y-y)<b.r+1.2&&(pip(b.p,x,y)||near(b.p,x,y)[0]<1.05));
// A lane drawn to a bunker is for whoever plays it, and nobody stands inside one: the closest spot beside or behind it that you can see, or just the closest
const laneIn=(x,y)=>[[0,0],[.7,0],[-.7,0],[0,.7],[0,-.7]].some(([a,b])=>solid(x+a,y+b,.3,1)||solid(x+a,y+b,2.5));
function laneBeside(m,o){if(!laneIn(o.x,o.y))return o;const a=Math.atan2(o.y-m[1],o.x-m[0]);let best=null,any=null,bd=1e9,ad=1e9;
 for(let r=.5;r<=14;r+=.5)for(let i=0;i<24;i++){const t=a+i*TAU/24,x=o.x+Math.cos(t)*r,y=o.y+Math.sin(t)*r,d=r*(1+2*Math.max(0,-Math.cos(t-a)));if(d>=bd||!laneFree(x,y))continue;if(d<ad){ad=d;any=[x,y]}if(laneSees(m,[x,y],o.low)){bd=d;best=[x,y]}}
 const q=best||any;return q?{...o,x:q[0],y:q[1]}:o}
// could you lean out at m, either way, and see that spot's chest?
function laneSees(m,e,low){const a=Math.atan2(e[1]-m[1],e[0]-m[0]);for(const l of[1.8,-1.8,2.6,-2.6]){const x=m[0]-Math.sin(a)*l,y=m[1]+Math.cos(a)*l;if(!solid(x,y,.3,1)&&!through(x,y,5.2,e[0]-Math.cos(a)*1.2,e[1]-Math.sin(a)*1.2,low?2.6:4.2))return true}return false}
function laneStart(){const back=Math.abs(LANE.look)>90,tuck=LANE.here&&laneFree(LANE.x,LANE.y)?null:hideNear(back?1:0,LANE.x,LANE.y,4),at=tuck?[tuck.x,tuck.y]:[clamp(LANE.x,1,149),clamp(LANE.y,1,119)],opps=LANE.opps.length?LANE.opps.map(o=>laneBeside(at,o)):laneOpps(at,back);
 Object.assign(opt,{view3:0,size:5,fps:290,ptype:1,marker:'electro',help:0,tilt:false,lit:0,wall:0,marks:true,mode:'practice'});if(opt.xh===3)opt.xh=1;
 menu();BT={...BT,gone:{...BT.gone,vb:true,bD:true,bR:true,bL:false}};const spot=(x,y)=>({at:[x,y],out:false,steps:[],does:'still'});play={name:'',kind:'prac',layout:layoutKey,clock:180,goal:'out',you:[0,0],runs:0,wins:0,team:[[spot(...at)],opps.map(o=>spot(o.x,o.y))]};
 watch=drill=brk=false;spawnPlay();const me=P[0];for(const p of P)if(p.side){const o=opps[+p.nick.slice(1)-1];[p.x,p.y]=[p.x0,p.y0]=[o.x,o.y];laneStand(p,o.low);p.lx=p.ly=p.tx=p.ty=0;p.a=Math.atan2(me.y-p.y,me.x-p.x)}
 const h=LANE.barrel;if(h||LANE.here)laneStand(me,!!h&&Math.abs(h-tallAt(me,MZ,1,0))<Math.abs(h-tallAt(me,MZ,0)));
 // You start out looking along the lane, or the way you were looking in 3D. After that only you turn.
 view.yaw=me.a=LANE.look*DEG;view.pitch=0;me.m.hop=me.hop=1e9;balls=[];fx.length=0;mode='practice';phase='live';phT=pointT=1;paused=false;acc=0;say('');document.body.classList.add('lane');$('menu').hidden=$('card').hidden=$('plan').hidden=true;$('hud').hidden=false;$('hud').classList.remove('rep');
 laneMake();laneOn=true;resize();laneUI();$('load')?.remove()}
function laneStand(p,low){p.low=low;p.auto=p.prone=false;p.tuck=null;p.st=p.rest=+low;p.lift=p.liftTo=p.sunk=0;p.ez=tallAt(p,CE)}
function laneMake(){const el=document.createElement('div');el.id='lane';el.innerHTML=`<button data-n="back"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>Back</button>
 <div data-n="box"><dl data-n="nums" hidden></dl><p data-n="say" aria-live="polite"></p><div data-n="acts" hidden>${LANE.save?'<button data-n="save">Save lane</button>':''}<button data-n="slide">Slide</button></div></div>
 <div data-n="sheet" hidden><img data-n="pic" alt="The slide for this shot"><div><button data-n="keep">Add to slides</button><button data-n="close">Close</button></div></div>`;
 document.body.append(el);for(const e of el.querySelectorAll('[data-n]'))LANEUI[e.dataset.n]=e;const on=(n,f)=>LANEUI[n]?.addEventListener('click',()=>{audio();f()});
 on('back',()=>leave());on('save',laneSave);on('slide',laneSlide);on('close',laneClose);on('keep',()=>{onSlide(lanePic);LANEUI.keep.disabled=true;LANEUI.keep.textContent='Added to slides'})}
function laneUI(){const s=SHOTS[0],U=LANEUI;U.nums.hidden=U.acts.hidden=!s;U.say.textContent=s?sayShot(s):LANE.name+'. '+(!bunkerBy(P[0])?'Aim, and shoot.':(byMouse?'Lean out':'Hold beside the Run stick to lean out')+'. Then aim, and shoot.');
 if(s){U.nums.innerHTML=numbersOf(s).map(([a,b])=>`<div><dd>${a}</dd><dt>${b}</dt></div>`).join('');if(U.save){U.save.textContent=s.saved?'Saved':'Save lane';U.save.disabled=!!s.saved}}}
function laneSave(){const s=SHOTS[0];if(!s||s.saved)return;s.saved=true;const[x,y,z]=s.path[0];onShot({from:[x,y,z],to:s.at.slice(0,3),up:s.up/DEG});laneUI()}

// Who a shot is for: the opp closest to its line. Hitting somebody else makes it theirs.
const laneBody=e=>e&&{x:px(e),y:py(e),top:topOf(e),low:e.st>0};
function laneFired(b){if(!laneOn||b.s)return;const p=P[0],h=hyp(b.vx,b.vy),ux=b.vx/h,uy=b.vy/h;let who=null,m=1e9;for(const q of P){if(!q.side)continue;const dx=px(q)-b.ox,dy=py(q)-b.oy,s=dx*ux+dy*uy,l=Math.abs(dy*ux-dx*uy);if(s>3&&l<Math.max(5,s*.09)&&l/s<m){m=l/s;who=q}}
 b.fly={path:[[b.ox,b.oy,b.oz,hyp(b.vx,b.vy,b.vz),0]],ux,uy,up:Math.atan2(b.vz,h),eye:null,pitch:view.pitch,yaw:view.yaw,hand:handOf(p),who,t:0}}
// The picture a shot goes off in says where you looked from, whatever the camera does around the marker
const laneEye=f=>f.eye=f.eye||[cam.position.x,cam.position.z,cam.position.y];
const laneStep=(b,h)=>void b.fly.path.push([b.x,b.y,b.z,hyp(b.vx,b.vy,b.vz),b.fly.t+=h]);
function laneLand(b,end,e){const f=b.fly;if(!f)return;b.fly=null;laneEye(f);const[X,Y]=f.path[0],s={...readShot(f,end,laneBody(e||f.who)),yaw:f.yaw,hand:f.hand,born:T};
 s.tube=laneTube(s.path,X,Y);scene.add(s.tube);SHOTS.unshift(s);while(SHOTS.length>3){const t=SHOTS.pop().tube;scene.remove(t);t.geometry.dispose();t.material.dispose()}SHOTS.forEach((q,i)=>q.tube.material.opacity=[.95,.4,.18][i]);laneUI()}
// The flight as a real line on the field, so bunkers hide it. It's thicker farther out, to look the same all the way.
function laneTube(path,X,Y){const L=path.filter(q=>hyp(q[0]-X,q[1]-Y)>TIP+.6);if(L.length<2)L.splice(0,L.length,path[0],path[path.length-1]);const n=Math.max(1,Math.floor(L.length/46)),Q=L.filter((q,i)=>i%n===0);if(Q[Q.length-1]!==L[L.length-1])Q.push(L[L.length-1]);
 const c=new THREE.CatmullRomCurve3(Q.map(q=>new THREE.Vector3(q[0],q[2],q[1]))),N=Q.length*2,g=new THREE.TubeGeometry(c,N,1,6),a=g.attributes.position,v=new THREE.Vector3(),o=new THREE.Vector3();
 for(let i=0;i<=N;i++){c.getPointAt(i/N,o);const r=clamp(hyp(o.x-X,o.z-Y)*.0032,.012,.3);for(let j=0;j<7;j++){const k=i*7+j;v.fromBufferAttribute(a,k).sub(o).multiplyScalar(r).add(o);a.setXYZ(k,v.x,v.y,v.z)}}
 const t=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:'#ffd83a',transparent:true,depthWrite:false,toneMapped:false}));t.frustumCulled=false;return t}
// Where the last shot got to, with how it went for the first 3 seconds
function laneOver(c){for(const b of balls)if(b.fly)laneEye(b.fly);const s=SHOTS[0];if(!s||laneBusy)return;const[x,y,z]=s.at,q=toScreen(x,y,z);if(!q||q[0]<0||q[0]>W||q[1]<0||q[1]>H||through(cam.position.x,cam.position.z,cam.position.y,x-s.ux*.5,y-s.uy*.5,z+.1))return;
 c.beginPath();c.arc(q[0],q[1],4.5,0,TAU);c.fillStyle='#ffd83a';c.fill();c.lineWidth=2;c.strokeStyle=INK;c.stroke();if(T-s.born<3)badge(c,s.word,q[0]+s.word.length*5+34,q[1]+5,'#fff')}

/* The slide. It draws the field again from your eye at that shot, once with your marker up, and once closer. */
function lanePhoto(s,w,h,fov,gun){const c=document.createElement('canvas');c.width=w;c.height=h;const me=P[0],was=[W,H,tall,me.lastFire,kick,hs,lined,upK,me.tk,zoomK,opt.vw1];laneBusy=true;opt.vw1=0;
 for(const q of SHOTS)q.tube.visible=gun&&q===s;gl.setPixelRatio(1);gl.setSize(w,h,false);W=w;H=h;tall=false;cam.clearViewOffset();cam.aspect=w/h;cam.fov=fov;cam.position.set(s.eye[0],s.eye[2],s.eye[1]);cam.rotation.set(s.pitch,-s.yaw-HP,0);cam.updateProjectionMatrix();cam.updateMatrixWorld();balls3.count=0;
 gl.clear();gl.render(scene,cam);if(gun){me.lastFire=T-.1;me.tk=zoomK=0;hs=s.hand;handC.aspect=w/h;drawHand(me,0);drawOwn()}c.getContext('2d').drawImage(gl.domElement,0,0,w,h);const hit=toScreen(...s.at);
 [W,H,tall,me.lastFire,kick,hs,lined,upK,me.tk,zoomK,opt.vw1]=was;for(const q of SHOTS)q.tube.visible=true;laneBusy=false;return{pic:c,hit}}
async function laneSlide(){const s=SHOTS[0];if(!s||lanePic)return;const{laneSlide:make,VIEW,CLOSE_SIZE}=await import('../lanes/slide');
 // close enough to show the spot, the crosshair, and most of whoever it's for
 const half=Math.max(s.dist*Math.tan(1.5*DEG),s.who?4:3,Math.abs(s.under)/12*1.35+.8),near=2*Math.atan(half/Math.max(1,s.dist))/DEG,view3=lanePhoto(s,VIEW.w,VIEW.h,58,true),close=near<32?{...lanePhoto(s,CLOSE_SIZE,CLOSE_SIZE,near,false),times:Math.tan(29*DEG)/Math.tan(near*DEG/2)}:undefined;resize();draw(0,1);
 const pic=make({title:LANE.name,field:layoutName,view:view3,close,shot:s,ours:[],opps:P.filter(p=>p.side).map(p=>[px(p),py(p)]),bunkers:B.filter(b=>b.type!=='start').map(b=>({outline:b.p,color:b.col[0],heightAt:(x,y)=>hyp(x-b.x,y-b.y)<b.r&&pip(b.p,x,y)?hAt(b,x,y):0}))});
 pic.toBlob(b=>{if(!b)return;lanePic=b;LANEUI.pic.src=URL.createObjectURL(b);LANEUI.keep.disabled=false;LANEUI.keep.textContent='Add to slides';LANEUI.sheet.hidden=false;paused=true;clearInput()},'image/jpeg',.88)}
function laneClose(){URL.revokeObjectURL(LANEUI.pic.src);lanePic=null;LANEUI.sheet.hidden=true;paused=false;acc=0;still3=0}

/* ---------- Two phones (the test page, src/play/online): you and a friend, a can each, and nobody else. ----------
   online/match.ts says which tick it is, where your friend is, how old each ball is, and who's out, and the relay keeps the count and the score. This runs the game by it. You're P[0], and
   your friend is P[1], at the other end, as everyone sees themselves on the near side. Nothing here runs without NET. */
let netOn=false,netBot=false,netMe=null,netSaid='',netTold=-1e9,netPics=0,netAt=0,netSent=0,netRang=-1e9;
function netStart(){Object.assign(opt,{size:1,mode:'match',tilt:false,tall:72});menu();drill=brk=watch=paused=false;mode='match';dress();document.body.classList.add('net');$('menu').hidden=$('card').hidden=$('plan').hidden=true;$('hud').hidden=false;$('hud').classList.remove('rep');
 const b=document.createElement('button');b.id='net';$('score').after(b);b.onclick=()=>{netRing();if(performance.now()-netRang>300)setPause(true);setTimeout(netLine,200)};
 // a finger on the field never makes a click, so here lifting it starts the sound
 addEventListener('touchend',netRing,true);for(const t of['pointerdown','keydown'])addEventListener(t,netTouched,true);
 netSpawn();netOn=true;resize();netLine();$('load')?.remove();NET.ready()}
const netQuiet=()=>opt.sound&&(!ac||ac.state!=='running'),netRing=()=>{if(netQuiet()){netRang=performance.now();hush();audio()}}; // the tap that starts the sound does nothing else
/* Everyone back to their can, for each point. Until your friend is in, it's you alone, with all the paint you want. A bot can play this phone too, so one person can try two. */
function netSpawn(){const M=NET.match,was=P[0]?.stats,one=at=>[{at,out:false,steps:[]}],[x,y]=NET.spot;M.fresh=false;watch=netBot;play={name:'',kind:'sit',layout:layoutKey,clock:0,goal:'out',you:[0,0],runs:0,wins:0,team:[one([x,y]),one([150-x,120-y])]};spawnPlay();watch=false;
 const[me,o]=P;if(netOn&&was)me.stats=was;me.tall=1;o.ai=null;o.net=true;o.pi=0;o.t0=topOf(o);netMe={...mk(0,null),bid:9,net:true,t0:o.t0};if(me.ai){me.does='hold';me.home=[me.x,me.y];goHome(me)}
 if(M.stage==='alone'){o.out=o.gone=true;me.m.inf=true}fx.length=0;phase='live';phT=pointT=0;cnt=4;hudTick(true)}
// What to say instead of playing, or null
function netWords(){const L=NET.link,n=L.news;if(L.why==='full')return['Two phones are already in','It tries again by itself.'];if(L.why==='again')return['Open on another page','Tap here to play on this one.'];if(L.why==='old')return['There’s a newer test','Close this page, then open the link again.'];if(L.why==='key')return['This link isn’t whole','Open the one you were sent.'];
 if(L.why==='limit')return['That’s all for today','It starts over at '+new Date(Math.ceil(Date.now()/864e5)*864e5).toLocaleTimeString([],{hour:'numeric'})+'.'];
 if(!n||!L.linked&&!L.road())return['Connecting',''];if(NET.match.stage!=='alone')return null;if(n.idle)return['Still there?','Tap to keep playing.'];return n.here[1-L.seat]?n.up[1-L.seat]?['The other phone’s signal dropped','It goes on when it’s back.']:['The other phone isn’t ready','It’s loading, or it’s off the screen.']:['Waiting for the other phone','Open the same link on it. You can move and shoot until then.']}
function netNow(was){const M=NET.match,n=NET.link.news,w=netWords(),k=w?w.join():'';if(n)score=[n.score[NET.link.seat],n.score[1-NET.link.seat]];
 if(k!==netSaid){netSaid=k;w?say(...w,1e9):say('')}
 if(M.stage===was||was!=='live'||w)return;const win=M.result==='won';
 if(M.stage==='done'){sfx('horn');say((win?'You win ':'You lose ')+score.join(' to '),'The next match starts by itself.',4.5)}else if(M.stage==='over'){sfx('horn');M.result==='again'?say('Both out','Play that point again.',2):say(win?'Got them!':'You’re out','',2)}}
// Someone really is there, so the relay doesn't stop the match
function netTouched(){const L=NET.link,t=performance.now();if(L.why==='again')return L.take();L.hurryUp();if(!L.news||!L.news.idle&&t-netTold<3e4)return;netTold=t;L.say({t:'touch'})}
function netTick(dt){const M=NET.match,was=M.stage;M.tick();if(M.fresh)netSpawn();netNow(was);const[me,o]=P;T+=dt;matchT+=dt;for(let i=fx.length-1;i>=0;i--)if((fx[i].t-=dt)<=0)fx.splice(i,1);
 if(M.stage==='count'){phase='count';phT=COUNT-M.left/60;const c=countAt(phT);if(c!==cnt){cnt=c;if(c<4){say(''+c);sfx('beep')}}}
 else{if(phase==='count'&&M.stage==='live'){phT=pointT=0;say('Go!');sfx('buzzer')}phase='live';phT+=dt;pointT+=dt;if($('msg').firstChild&&T>msgEnd)say('')}
 for(const p of P){p.x0=px(p);p.y0=py(p)}ride(0);
 if(phase==='count'){me.a=view.yaw;if(!me.ai)me.hd=S.hd}
 else{if(++tk%2)me.eyes[1]=canSee(me,o);const c=me.ai?think(me,dt):human(me);step(me,c,dt);if(!me.out)tuck(me,dt);if(me.ai)netBotEyes(me,dt);else if(S.m||S.lt||firing())netTouched()}
 netFriend(o,dt);if(!me.out){netMe.lastFire=me.lastFire;netWear(netMe,netMove())}for(const{shot:s,ball}of M.arrivals()){const a=Math.atan2(s.vy,s.vx);balls.push(netBall({s:1,o:1,b:0,ox:s.x,oy:s.y,oz:s.z,off:[-Math.sin(a)*bore(o),Math.cos(a)*bore(o),gunZ(o)-s.z]},s,ball));o.lastFire=T;sfx('shot',s.x,s.y,1)}
 stepBalls(dt);
 for(const{call:c,mine}of M.words()){const e=P[+mine],i=balls.findIndex(b=>b.net&&b.net.id===c.id&&b.net.mine===mine),b=balls[i];if(c.out){if(b)balls.splice(i,1);netOut(e,b)}else if(b&&b.b<2){b.x=c.x;b.y=c.y;b.z=c.z;netBounce(e,b)}}
 if(M.out[1])netOut(o);if(me.eyes[1]&&!o.out){o.visT=.45;o.last={x:px(o),y:py(o),t:T}}else o.visT-=dt}
/* Your friend, as they were a short wait ago: where they stood, and how. The same is done here for you, as netMe, who's never drawn: paint counts on you just as you look on their screen.
   Both move a tick at a time, so they're the same on both phones, however many pictures each one draws. */
function netWear(p,m){if(m.dive>0&&!(p.dive>0)||m.slide>0&&!(p.slide>0))p.t0=topOf(p);Object.assign(p,m,{out:false,hd:m.left?-1:1,low:m.st>0,prone:m.st===2,rest:m.st,tx:m.lx,ty:m.ly});if(!Player)return;const f=pose(p,px(p),py(p),p.a,1/60,{pi:p.pi});f.T=T;f.g.visible=p!==netMe}
function netFriend(o,dt){const m=NET.match.them;if(o.gone)return;if(o.out){if(T-o.outT>.7)walkOff(o,dt);return}if(!m)return;netWear(o,m);if(hyp(px(o)-o.x0,py(o)-o.y0)>4){o.x0=px(o);o.y0=py(o)}}
// and you, for them
function netMove(){const p=P[0];return{x:p.x,y:p.y,a:p.a,pi:p.ai?T-p.lastFire<1?clamp(Math.atan2(p.aimZ-gunZ(p),p.aimD),-.4,.4):0:barrel(px(p),py(p),p.ez).pitch,lx:p.lx,ly:p.ly,vx:p.out?0:p.vx,vy:p.out?0:p.vy,lift:p.lift,sunk:p.sunk,step:p.step,tk:p.tk||0,tw:p.tw,cr:p.cr,sw:p.sw,
 dive:p.dive,slide:p.slide,glide:p.glide||0,sT:p.sT||0,rise:p.rise||0,l0:p.l0||0,air:p.air||0,arc:p.arc||0,rl:p.rl,st:p.st,out:p.out,left:handOf(p)<0,gun:!!p.gun,full:!!p.full,hk:p.hk||0}}
/* Paint. Both phones fly the same ball from the same start, with the same luck, so it does the same thing on both. */
const netBall=(b,s,n)=>Object.assign(b,{x:s.x,y:s.y,z:s.z,vx:s.vx,vy:s.vy,vz:s.vz,tr:[s.x,s.y,s.z],bn:PAINT[s.paint].bn,net:n,soft:n.rand()});
function netShot(p,b){const o=P[1],{shot,ball}=NET.match.shoot({x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,paint:p.ai?1:opt.ptype},flight(hyp(px(o)-b.x,py(o)-b.y),hyp(b.vx,b.vy))*60);netBall(b,shot,ball)}
// A ball touched someone here. Is it gone? Where the other phone decides, it flies on until the word is in
function netTouch(e,b){if(NET.match.stage!=='live')return true;const r=NET.match.touch(b.net,b,b.soft<bounces(b));if(r==='out')netOut(e,b);else if(r==='bounce')netBounce(e,b);else b.on=true;return r==='out'}
function netBounce(e,b){b.vx*=-.25;b.vy*=.3;b.b=2;fx.push({k:'txt',x:px(e),y:py(e),t:.9,s:'Bounce!'});sfx('bounce',e.x)}
function netOut(e,b){if(e.out)return;const w=P[1-e.i];e.out=true;e.outT=T;e.outAt=matchT;w.stats.elims++;if(b)w.stats.long=Math.max(w.stats.long,hyp(b.x-b.ox,b.y-b.oy));sfx('hit',e.x);fx.push({k:'txt',x:px(e),y:py(e),z:tallAt(e,HT)+1.4,t:1.1,me:!!e.i,s:e.i?'Got one!':'Out!'});
 if(e.i){S.mark=1;cheer(1.5)}else{S.lens=1;S.peek=S.zoom=false;S.hold=null;say('You’re out','',2)}}
// With a bot on, you look out of its eyes
function netBotEyes(p,dt){const k=1-Math.exp(-dt*12);view.yaw+=adiff(p.a,view.yaw)*k;view.pitch+=((T-p.lastFire<1?clamp(Math.atan2(p.aimZ-gunZ(p),p.aimD),-.4,.4):0)-view.pitch)*k;p.ez+=(tallAt(p,CE)-p.ez)*k}
/* One picture: the ticks it's time for, then where you are goes out at once. It gives back how far into the next tick it is, in seconds. */
function netRun(t){const M=NET.match,{ticks,part}=M.run(t);for(let i=0;i<ticks;i++)tick(1/60);M.send(netMove());netPics++;if(t-netAt>1e3){NET.pics=Math.round(netPics*1e3/(t-netAt));netPics=0;netAt=t;netLine();if(M.together&&t-netSent>1e4){netSent=t;netReport()}}return part/60}
/* The numbers, in one line under the score and in the card, which also has what's being tried out. */
const netLate=()=>Math.round(NET.match.friend.wait/.06),netRoad=()=>({direct:'Direct',relay:'Relay'})[NET.link.road()]||'None';
function netLine(){const M=NET.match;$('net').textContent=netQuiet()?'Tap here for sound':!NET.link.linked?'Connecting':M.together?netLate()+' ms late · '+M.friend.freezes+(M.friend.freezes===1?' freeze':' freezes')+' · '+netRoad()+' · '+NET.pics+' pictures a second':'Two-phone test';netList()}
function netList(){const l=$('nn'),M=NET.match,{right,wrong}=M.looks;if(l)l.innerHTML=[['Friend is late',netLate()+' ms'],['Freezes',M.friend.freezes],['Link',netRoad()],['Pictures a second',NET.pics],['Hits that looked wrong',wrong+' of '+(right+wrong)]].map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}
function netCard(){const set=NET.link.news?.set||{},two=(k,t,o)=>`<div class="row"><b>${t}</b><div class="seg">${o.map(([v,s])=>`<button data-net="${k}" data-v="${v}" aria-pressed="${set[k]===v}">${s}</button>`).join('')}</div></div>`;
 card(`<div class="ptop"><h2>Phone test</h2><span>You ${score[0]} · Opp ${score[1]}</span></div><button class="go" data-a="resume">Keep playing</button><button class="tog" data-net="bot" aria-pressed="${netBot}">A bot plays this phone</button>`+two('decide','Who decides a hit',[['target','Who it lands on'],['shooter','Who shot it']])+two('look','Your own paint',[['slow','Flies slower'],['late','Leaves late']])+'<p class="nt">These two change both phones.</p><dl id="nn"></dl>','drop game');netList()}
function netPause(v){clearInput();if(v){if($('card').hidden)netCard()}else{$('card').hidden=true;for(const a of downs)S.keys[a]=true}}
$('card').addEventListener('click',e=>{const b=e.target.closest('[data-net]');if(!b)return;const k=b.dataset.net;if(k==='bot'){netBot=!netBot;const out=P[0].out;netSpawn();P[0].out=out;b.setAttribute('aria-pressed',netBot);return}
 NET.link.say({t:'set',[k]:b.dataset.v});for(const q of b.parentNode.children)q.setAttribute('aria-pressed',q===b)});
// Only numbers about how it ran: nothing about who, or where
function netReport(){const M=NET.match,{decide,look}=NET.link.news.set;NET.link.say({t:'numbers',v:{late:netLate(),came:M.friend.spread(),freezes:M.friend.freezes,road:NET.link.road(),pics:NET.pics,right:M.looks.right,wrong:M.looks.wrong,trip:Math.round(NET.link.clock.trip),phone:PHONE,bot:netBot,decide,look,point:M.point}})}
