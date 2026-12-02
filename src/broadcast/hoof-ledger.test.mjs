import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHoofLedger,MAX_HOOF_MARKS,MAX_HOOF_BURSTS} from './hoof-ledger.mjs';
const frame=(time,rest={})=>({time,into:1.8,active:[0],moving:[true,false,false,false,false,false],jumps:[0,0,0,0,0,0],jumping:[false,false,false,false,false,false],directions:[1,1,1,1,1,1],...rest});
const feet=(height,x=0)=>Array.from({length:6},(_,id)=>Array.from({length:4},(_,foot)=>({x:x+foot*.1,y:height,z:id*1.56})));
test('only real descending hoof contacts stamp the track; resting and inactive horses do not',()=>{
 const ledger=createHoofLedger();ledger.update(frame(0),feet(.2));ledger.update(frame(.1),feet(.04,1));assert.equal(ledger.marks.length,4);assert.ok(ledger.marks.every(m=>m.horse===0&&m.x>=1));
 ledger.update(frame(.12),feet(.04,1));assert.equal(ledger.marks.length,4,'held contact cannot stamp twice');
 ledger.update(frame(.3),feet(.2));ledger.update(frame(.4,{moving:Array(6).fill(false)}),feet(.04));assert.equal(ledger.marks.length,4);
});
test('hurdle air time creates no footprints; landing resumes contacts',()=>{
 const ledger=createHoofLedger();ledger.update(frame(0),feet(.2));ledger.update(frame(.1,{jumps:[1,0,0,0,0,0],jumping:[true]}),feet(.04));assert.equal(ledger.marks.length,0);
 ledger.update(frame(.2,{jumps:[.3],jumping:[true]}),feet(.2));ledger.update(frame(.3,{into:2.55,moving:[false],jumps:[0],jumping:[true]}),feet(.04));assert.equal(ledger.marks.length,4);
});
test('paused playback cannot add marks; seeks clear future marks and tab returns skip old bursts',()=>{
 const ledger=createHoofLedger();ledger.update(frame(0),feet(.2));ledger.update(frame(.1),feet(.04));const marks=ledger.marks.length;
 ledger.update(frame(.1),feet(.2));ledger.update(frame(.1),feet(.04));assert.equal(ledger.marks.length,marks);
 ledger.update(frame(5),feet(.2));assert.equal(ledger.bursts.length,0);assert.equal(ledger.marks.length,marks);
 ledger.update(frame(1),feet(.04));assert.equal(ledger.marks.length,0);assert.equal(ledger.bursts.length,0);
});
test('long races have bounded marks and spray; reduced motion retains prints without bursts',()=>{
 const ledger=createHoofLedger();for(let i=0;i<1000;i++){ledger.update(frame(i*.4),feet(.2,i));ledger.update(frame(i*.4+.2),feet(.04,i));}
 assert.equal(ledger.marks.length,MAX_HOOF_MARKS);assert.ok(ledger.bursts.length<=MAX_HOOF_BURSTS);
 const reduced=createHoofLedger();reduced.update(frame(0),feet(.2),true);reduced.update(frame(.1),feet(.04),true);assert.equal(reduced.marks.length,4);assert.equal(reduced.bursts.length,0);
});
test('contact count remains stable at 30, 60 and 120 frames per second',()=>{
 const run=fps=>{const ledger=createHoofLedger();for(let i=0;i<fps*4;i++){const time=i/fps;ledger.update(frame(time),feet(.15+.12*Math.cos(time*Math.PI*4),time));}return ledger.marks.length;};
 assert.ok(run(60)>0);assert.equal(run(30),run(60));assert.equal(run(120),run(60));
});
