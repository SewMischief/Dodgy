// The worn DBS kit is Play's own, a tap makes the bunkers normal, and a field set to Normal in Build stays normal (Goldy, Dec 29).
const F=s=>`(async()=>{${s}})()`;
const see=`const wait=ms=>new Promise(r=>setTimeout(r,ms)),see=async()=>{await wait(900);draw(1/60,1);draw(1/60,1);const m=layoutG.children[0].material;return{worn:m===MATS[1],logos:B.filter(logoOf).length}},tap=v=>document.querySelector('#menu [data-k=kit][data-v="'+v+'"]').click();`;
module.exports=[['kit-worn',F(see+`goLayout(LAYOUTS.length-1);menu();const r=await see();if(!r.worn||!r.logos)throw Error('no worn kit: '+JSON.stringify(r));return r`)],
['kit-normal',F(see+`tap(0);const r=await see();if(r.worn||r.logos)throw Error('still worn: '+JSON.stringify(r));if(JSON.parse(localStorage.getItem('dodgy:fps:settings')).kit!==0)throw Error('not saved');return r`)],
['kit-back',F(see+`tap(1);const r=await see();if(!r.worn||!r.logos)throw Error('not back: '+JSON.stringify(r));return r`)],
['kit-build-normal',F(see+`LAYOUTS[opt.layout].normal=true;buildField();menu();const r=await see();if(r.worn||r.logos||!document.querySelector('#segs3 .nt'))throw Error('Build said normal: '+JSON.stringify(r));return r`)]];
