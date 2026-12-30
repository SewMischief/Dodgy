// Play's bunkers start worn, with no logos. Settings has Worn DBS and Normal too, and a field's own pick in Build wins (Goldy, Dec 29).
const F=s=>`(async()=>{${s}})()`;
const see=`const wait=ms=>new Promise(r=>setTimeout(r,ms)),see=async(worn,logos)=>{await wait(900);draw(1/60,1);draw(1/60,1);const r={worn:layoutG.children[0].material===MATS[1],logos:[...new Set(B.filter(logoOf).map(b=>b.type))].sort().join()};if(r.worn!==worn||!!r.logos!==logos)throw Error(JSON.stringify(r));return r},tap=v=>document.querySelector('#menu [data-k=kit][data-v="'+v+'"]').click();`;
module.exports=[['kit-worn',F(see+`goLayout(LAYOUTS.length-1);menu();return see(true,false)`)],
['kit-dbs',F(see+`tap(2);const r=await see(true,true);if(!/^[a-z,]*$/.test(r.logos)||r.logos.split(',').some(t=>!['can','maya','giantbrick'].includes(t)))throw Error('logos on '+r.logos);return r`)],
['kit-normal',F(see+`tap(0);if(JSON.parse(localStorage.getItem('dodgy:fps:settings')).kit!==0)throw Error('not saved');return see(false,false)`)],
['kit-back',F(see+`tap(1);return see(true,false)`)],
['kit-from-build',F(see+`LAYOUTS[opt.layout].kit=0;buildField();menu();await see(false,false);if(!/Normal in Build/.test(document.querySelector('#segs3 .nt').textContent))throw Error('no note');LAYOUTS[opt.layout].kit=2;buildField();menu();const r=await see(true,true);delete LAYOUTS[opt.layout].kit;buildField();menu();return r`)]];
