import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {freshHorseNames} from '../src/data/fresh-field.mjs';
import {horseAppearances,appearanceKey} from '../src/broadcast/horse-appearance.mjs';

test('next race and shuffle exclude every previous name, including case variants',()=>{
  const make=seed=>seed.endsWith('-0')?['old','Old Two','A','B','C','C']:['a','b','D','E','F','G'];
  assert.deepEqual(freshHorseNames(make,['OLD','Old Two'],'new'),['A','B','C','D','E','F']);
});
test('the real name pool supplies fresh fields without repeats or fallback over a long race night',()=>{
  const source=readFileSync(new URL('../src/the-track.jsx',import.meta.url),'utf8');
  const pool=source.slice(source.indexOf('const HORSE_NAME_POOL'),source.indexOf('// ─── AI HORSE NAME GENERATOR'));
  const make=vm.runInNewContext(pool+'\npickHorseNames');
  let previous=make('first');const fields=new Set();
  for(let round=1;round<=100;round++){
    const next=freshHorseNames(make,previous,'new-round-'+round);
    assert.equal(new Set(next).size,6);assert.ok(next.every(n=>!previous.includes(n)&&!n.startsWith('Newcomer ')));
    fields.add(next.join('|'));previous=next;
  }
  assert.equal(fields.size,100);
});
test('a small custom name source cannot hang next-race setup or repeat the old field',()=>{
  const names=freshHorseNames(()=>['Old'],['Old'],'small');assert.equal(names.length,6);assert.equal(new Set(names).size,6);assert.ok(!names.includes('Old'));
});
test('consecutive private races draw six completely different coats for every horse',()=>{
  for(const room of ['ABCDEF','GHJKL2','ZTWR89']){
    let previous=horseAppearances(room);
    for(let round=2;round<=50;round++){
      const key=room+'-'+round,field=horseAppearances(key),old=new Set(previous.map(p=>p.name));
      assert.equal(new Set(field.map(p=>p.name)).size,6);assert.ok(field.every(p=>!old.has(p.name)));
      assert.deepEqual(field,horseAppearances(appearanceKey({id:'private_'+key})));
      assert.deepEqual(field,horseAppearances(appearanceKey({code:key})));
      previous=field;
    }
  }
});
