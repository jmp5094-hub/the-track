import test from 'node:test';
import assert from 'node:assert/strict';
import {appearanceKey,horseAppearances,coatMark,COATS} from './horse-appearance.mjs';
test('race, private round, replay and winner view resolve the same appearance identity',()=>{
  const keys=[{id:'private_ABCDEF-2'},{code:'ABCDEF-2'},{id:'private_ABCDEF-2',_privateCode:'ABCDEF-2'}].map(appearanceKey);
  assert.equal(new Set(keys).size,1);assert.deepEqual(horseAppearances(keys[0]),horseAppearances(keys[1]));
  assert.notDeepEqual(horseAppearances('ABCDEF-1'),horseAppearances('ABCDEF-2'));
});
test('six distinct coats each race, broad variation, deterministic markings',()=>{
  const names=new Set();for(let i=0;i<100;i++){
    const field=horseAppearances('race-'+i);assert.equal(field.length,6);assert.equal(new Set(field.map(p=>p.name)).size,6);
    field.forEach(p=>names.add(p.name));assert.deepEqual(field,horseAppearances('race-'+i));
  }
  assert.equal(names.size,COATS.length);
});
test('markings remain bounded, socks stay below knees and no random per-frame changes',()=>{
  for(const p of horseAppearances('patterns'))for(let i=0;i<100;i++){
    const x=(i%5)/10-.2,y=(i%7)/5-.7,z=(i%9)/5-.9;
    const m=coatMark(p,x,y,z);assert.ok(m.white>=0&&m.white<=1&&m.dark>=0&&m.dark<=1);assert.deepEqual(m,coatMark(p,x,y,z));
  }
  const p={...horseAppearances('socks')[0],pattern:'solid',face:0,socks:[.2,.2,.2,.2]};
  assert.equal(coatMark(p,.1,-.7,.1).white,1);assert.equal(coatMark(p,.1,-.2,.1).white,0);
});
