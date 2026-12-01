import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fractionalOdds,formatOdds,spokenOdds} from '../src/data/odds-format.mjs';
import {priceTicket} from '../functions/race-store.mjs';

test('fractional odds show profit, not the stored total-return multiplier',()=>{
  for(const [multiplier,label,speech] of [[4,'3-1','3 to 1'],[3.5,'5-2','5 to 2'],[1.5,'1-2','1 to 2'],[2,'1-1','even money'],[1,'0-1','stake returned']]){
    assert.equal(formatOdds(multiplier),label);assert.equal(spokenOdds(multiplier),speech);
  }
  assert.equal(formatOdds('4'),'3-1');
});

test('readable odds round short prices, half steps up to 5-1, and whole long prices',()=>{
  for(const [multiplier,label] of [[1.33,'1-3'],[1.04,'1-20'],[1.005,'1-200'],[2.24,'5-4'],[3.33,'5-2'],[4.76,'4-1'],[6.51,'6-1'],[100.23,'99-1']])assert.equal(formatOdds(multiplier),label);
  assert.equal(formatOdds(null,'Unbacked'),'Unbacked');
  for(const invalid of [undefined,null,'',NaN,Infinity,-2,0,.5])assert.equal(formatOdds(invalid),'—');
});

test('rounded odds stay monotonic and never turn a positive profit into zero',()=>{
  let previous=0;
  for(let cents=101;cents<=12000;cents++){
    const {numerator,denominator}=fractionalOdds(cents/100),ratio=numerator/denominator;
    assert.ok(ratio>=previous);assert.ok(numerator>0);previous=ratio;
  }
});

test('displaying rounded odds cannot change a ticket or its exact settlement',()=>{
  const receipt=priceTicket({0:10,1:5},100,{0:30,1:70},0),before=structuredClone(receipt);
  assert.equal(formatOdds(receipt.odds[0]),'5-2');
  assert.equal(spokenOdds(receipt.odds[0]),'5 to 2');
  assert.equal(receipt.payout,33.33); // Not 35 from the rounded display.
  assert.equal(receipt.odds[0],100/30);assert.deepEqual(receipt,before);
  assert.equal(priceTicket({1:5},100,{0:30,1:70},0).payout,0);
});
