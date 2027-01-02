const H=Math.PI/2;
const one={th:H,hand:true,hip:2.8,lean:.3,out:1.15,z:-.15,turn:.08,ty:1.35,tz:.55,gx:.85,gz:.62,cy:.45,hy:.25,look:1.35,free:[.85,-1.15,.35],bf:[-.65,.4],ff2:[.85,.45],tipb:-.5};
const two={th:0,hand:true,hip:2.85,lean:.24,out:1.35,z:-2.75,turn:-.785,ty:1.3,tz:-2.05,gx:1.05,gz:-2.15,cy:.35,hy:.2,look:.75,free:[.8,-1.2,.3],bf:[-.5,.45],ff2:[.7,.45],tipb:-.4};
const three={th:0,hand:true,hip:2.88,lean:.2,out:1.05,z:0,turn:0,ty:1.3,tz:.72,gx:.82,gz:.88,cy:.35,look:0,free:[.8,-1.25,.3],bf:[-.5,.45],ff2:[.6,.45],tipb:-.35};
const mir=c=>({...c,th:-c.th,hand:!c.hand,z:-c.z,turn:-c.turn,tz:-c.tz,gz:-c.gz,look:-c.look});
exports.CFG=[one,two,three,mir(two),mir(one)];
// The same spots with the other hand, and crouched. Only what changes is listed; 4 and 5 are mirrors of 2 and 1.
const OFF={one:{hand:false,z:0,tz:-.72,gz:-.8,cy:.05,hy:.05,look:1.4},two:{hand:false,tz:-3.3,gz:-3.35,gx:.95,cy:.2,look:.75},three:{hand:false,tz:-.72,gz:-.88}};
const LOW={hip:1.62,lean:.62,ty:.4,free:[1,-1,.4],ff2:[.95,.5],bf:[-.75,.45],tipb:-.95};
const LOWBY={one:{out:1.35,gx:1.15},two:{out:1.45,gx:1.2},three:{out:1.25,gx:1.15}};
/** Spot 1 to 5, marker in the right hand or not, crouched or not. */
exports.pose=(spot,right,low)=>{const m=spot>3,k=['one','two','three'][(m?6-spot:spot)-1],c={...{one,two,three}[k],...(right!==m?{}:OFF[k]),...(low?{...LOW,...LOWBY[k]}:{})};return m?mir(c):c};
