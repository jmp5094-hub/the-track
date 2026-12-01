import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectedFinishers,nextRollChances,finishStory,poolOdds,privateOdds} from './race-insight.mjs';
import {simulateV2,simulateV3,simulateV4,RACE_FORMATS,validConditions,courseRules} from '../../functions/race-rules.mjs';
import {buildPlayback,LAND} from './playback.mjs';
import {withOddsVocabulary} from './insight-voice.mjs';
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const voice=withOddsVocabulary(Object.assign({},...['voice.json','voice-variety.json','voice-story.json','voice-format.json','voice-tie.json','voice-insight.json'].map(read)),read('voice-odds.json'));
const state=(positions,extra={})=>({positions,legDone:Array(6).fill(false),active:[0,1,2,3,4,5],phase:'main',...extra});

test('read-only next-roll projections agree with every recorded engine step across versions, formats and weather',()=>{
  let checked=0;
  for(const simulate of [simulateV2,simulateV3,simulateV4])for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type))for(let seed=0;seed<12;seed++){
    const history=simulate(type,condition,seed),version=history.engineVersion,rules=courseRules(version),returning=['down_back','magic_dice'].includes(type);
    history.rolls.forEach((roll,index)=>{
      let previous=index?history.rolls[index-1]:state(Array(6).fill(0));
      if(roll.phase!==previous.phase||roll.tieRound!==previous.tieRound)previous=state(Array(6).fill(0),{phase:roll.phase,active:roll.active});
      const before=structuredClone(previous),actual=projectedFinishers({roll:previous,type,condition,nextIndex:index,version,dice:roll.dice});
      const expected=roll.active.filter(id=>roll.phase==='tiebreak'?roll.positions[id]>=rules.tieSpaces:returning?roll.legDone[id]&&roll.positions[id]===rules.homeSpace:roll.positions[id]>=rules.spaces);
      assert.deepEqual(actual,expected,`${type}/${condition}/${version}/${seed}/${index}`);assert.deepEqual(previous,before);checked++;
    });
  }
  assert.ok(checked>10000);
});

test('precise chances respect rain cancellation, hurdle gates, homebound legs, magic dice and repeated roll-offs',()=>{
  const options={roll:state([12,0,0,0,0,0]),type:'standard',condition:'sunny',nextIndex:2,version:4};
  assert.equal(nextRollChances(options)[0].key,'need1_0');
  assert.equal(nextRollChances({...options,condition:'rain'})[0].key,'need2_0');
  assert.equal(nextRollChances({...options,roll:state([0,0,0,0,0,12]),condition:'rain'})[0].key,'need1_5','Six always survives the lower-die rain cancellation');
  assert.deepEqual(nextRollChances({...options,roll:state([0,0,12,0,0,0]),condition:'rain'}),[],'Three may escape the rain or be cancelled; avoid a misleading simple requirement');
  assert.deepEqual(nextRollChances({...options,type:'hurdle',roll:state([5,0,0,0,0,0])}),[]);
  assert.equal(nextRollChances({...options,type:'down_back',roll:state([0,0,0,0,0,0],{legDone:[true,false,false,false,false,false]})})[0].key,'need1_0');
  assert.equal(nextRollChances({...options,type:'magic_dice',roll:state([0,0,0,4,0,0],{legDone:[false,false,false,true,false,false]})})[0].key,'magic5_3');
  const tie=nextRollChances({...options,condition:'rain',roll:state([2,2,2,1,0,0],{phase:'tiebreak',active:[2,3],tieRound:2})});
  assert.deepEqual(tie.map(c=>c.key),['need1_2','need2_3']);
  assert.deepEqual(nextRollChances({...options,version:1}),[]);
});

test('finish descriptions require an actual comeback, continuous lead, close finish or roll-off',()=>{
  const choose=(positions,tieStart=-1)=>finishStory({positions,winner:0,tieStart});
  assert.equal(choose([[1,4,5,6,7,8],[13,10,11,9,8,7]]),'comeback');
  assert.equal(choose([[1,0,0,0,0,0],[7,3,2,0,0,0],[13,8,5,4,3,2]]),'runaway');
  assert.equal(choose([[1,2,0,0,0,0],[13,12,5,4,3,2]]),'close');
  assert.equal(choose([[1,2,0,0,0,0],[13,8,5,4,3,2]]),null,'Taking over later is not wire to wire');
  assert.equal(choose([[2,1,0,0,0,0],[3,2,0,0,0,0]],1),'rolloff');
});

test('public and private odds adapters use only aggregate betting odds',()=>{
  assert.deepEqual(poolOdds({totalPot:100,betsPerHorse:{0:25,2:50}}),[4,null,2,null,null,null]);
  assert.deepEqual(privateOdds({oddsView:{horses:[{id:0,odds:4}]},auction:{pot:900},members:{secret:{bets:{1:30}}}}),[4,null,null,null,null,null]);
  assert.deepEqual(privateOdds({}),Array(6).fill(null));
});

test('new calls keep every dice call, finish before deadlines and do not change any winner',()=>{
  const kinds=new Set(),byType=new Map(),horses=new Set(),prices=new Set(),finalOdds=[2,4,3.5,6,10,18];
  for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type))for(let seed=0;seed<30;seed++){
    const history=simulateV4(type,condition,seed),copy=structuredClone(history),run=buildPlayback(history,3500,13,3,voice,type,condition,{},finalOdds);
    assert.equal(run.cues.filter(c=>c.kind==='dice').length,history.rolls.length,`${type}/${condition}/${seed}: dice call lost`);
    let end=0;for(const cue of run.cues){
      assert.ok(cue.time>=end-1e-8,'Speech overlaps');end=cue.time+cue.duration;assert.ok(end<=(cue.deadline??Infinity)+1e-8);kinds.add(cue.kind);
      if(cue.kind==='nextRoll'){
        const frame=run.sample(cue.time+.001),next=run.starts[frame.index+1];assert.ok(end<next+LAND);assert.ok(frame.revealed&&frame.into>=2.12);
        assert.ok(nextRollChances({roll:frame.roll,type,condition,nextIndex:frame.index+1,version:4}).some(c=>c.key===cue.key));byType.set(type,(byType.get(type)||0)+1);horses.add(Number(cue.key.split('_')[1]));
      }
      if(cue.kind==='oddsLead'){const frame=run.sample(cue.time+.001);assert.ok(frame.revealed&&frame.leadChange&&!frame.tiebreak);if(cue.parts)prices.add(cue.text);}
    }
    assert.deepEqual(history,copy);assert.equal(run.sample(run.end+.001).winner,history.winner);assert.ok(end<=run.end+run.endHold);
    assert.ok(run.cues.filter(c=>c.kind==='oddsLead').length<=2);
  }
  assert.ok(kinds.has('nextRoll'));assert.ok(kinds.has('oddsLead'));
  assert.equal(horses.size,6);assert.ok(prices.size>=4,'Read actual fractional prices, not only favorite labels');
  for(const type of Object.keys(RACE_FORMATS))assert.ok(byType.get(type)>0,`No usable chance call for ${type}`);
});

test('every short chance clip fits the normal opportunity window and new finishes retain a standard winner fallback',()=>{
  for(const [key,clip] of Object.entries(read('voice-insight.json')))if(/^(need|magic)/.test(key))assert.ok(clip.duration<1.965,`${key} cannot fit`);
  let endings=0;
  for(let seed=0;seed<100;seed++){
    const h=simulateV4('standard','sunny',seed),run=buildPlayback(h,3500,13,3,voice),win=run.cues.at(-1);
    if(win.key.startsWith('finish')){assert.ok(win.fallback.key.endsWith(String(h.winner+1)));assert.equal(win.fallback.kind,'winner');assert.ok(win.time+win.fallback.duration+.28<run.end+run.endHold);endings++;}
  }
  assert.ok(endings>0);
});
