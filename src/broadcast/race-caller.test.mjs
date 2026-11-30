import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {playRaceCall} from './race-caller.mjs';
import {createCommentaryMemory} from './commentary-memory.mjs';
import {createRaceStory,rollStory} from './race-events.mjs';
import {buildPlayback} from './playback.mjs';
import {simulateV4,RACE_FORMATS,validConditions} from '../../functions/race-rules.mjs';
const read=f=>JSON.parse(readFileSync(new URL(f,import.meta.url),'utf8'));
const voice=Object.assign({},...['voice','voice-variety','voice-tie','voice-story','voice-format'].map(f=>read('./'+f+'.json')));
const all=[0,1,2,3,4,5];

test('late render frames play complete first and last words; stale calls and overlong filler are skipped',()=>{
 const attempts=[],manager={playVoice:(buffer,options)=>{attempts.push(options);return options;}},cue={offset:42,duration:1.5,time:10,deadline:12};
 assert.ok(playRaceCall(manager,{},cue,10.21));assert.deepEqual(attempts[0],{offset:42,duration:1.5,speed:1,interrupt:false});
 assert.equal(playRaceCall(manager,{},cue,10.5),null);assert.equal(playRaceCall(manager,{},cue,9.9),null);
 assert.equal(playRaceCall(manager,{}, {...cue,deadline:11.6},10.21),null);assert.equal(attempts.length,1);
});

test('commentator remembers earned comebacks, regained leads and sustained leads, then resets for roll-offs',()=>{
 const memory=createRaceStory();let previous=all.map(()=>0);
 const observe=current=>{const s=memory.observe(rollStory({roll:{dice:[1,2]},previous,current,active:all,goal:13,type:'standard'}),previous,current,all);previous=current;return s;};
 observe([4,0,0,0,0,0]);observe([4,2,0,0,0,0]);observe([4,4,0,0,0,0]);
 assert.equal(observe([4,5,0,0,0,0]).comeback,1);assert.equal(observe([6,5,0,0,0,0]).retake,0);
 observe([7,5,0,0,0,0]);observe([8,5,0,0,0,0]);assert.equal(observe([9,5,0,0,0,0]).sustained,0);
 memory.reset();previous=all.map(()=>0);const fresh=observe([1,0,0,0,0,0]);assert.equal(fresh.comeback,null);assert.equal(fresh.retake,null);assert.equal(fresh.sustained,null);
});

test('consecutive missed winning opportunities are remembered but ordinary early rolls are not near misses',()=>{
 const m=createRaceStory(),current=[12,7,0,0,0,0],args={roll:{dice:[3,4]},previous:current,current,active:all,goal:13,type:'standard'};
 for(let i=1;i<=4;i++)assert.equal(m.observe(rollStory(args),current,current,all).misses,i);
 const early=all.map(()=>0);assert.equal(m.observe(rollStory({...args,previous:early,current:early}),early,early,all).misses,0);
});

test('session memory carries heard calls to the next race without changing the current race on rerender or reload',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},m=createCommentaryMemory(storage);
 const first=m.forRace('race-one');m.heard('storypressure2');m.heard('alt12');
 assert.deepEqual(m.forRace('race-one'),first);assert.deepEqual(first.recent,[]);
 const next=m.forRace('race-two');assert.ok(next.recent.includes('storypressure2'));assert.notEqual(first.seed,next.seed);
 const reload=createCommentaryMemory(storage);assert.deepEqual(reload.forRace('race-one'),first);assert.deepEqual(reload.forRace('race-two'),next);
});

test('all formats and weather preserve every basic call, tie explanation and result with the complete voice library',()=>{
 const seen=new Set();let ties=0;
 for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type))for(let seed=0;seed<100;seed++){
  const history={...simulateV4(type,condition,seed),openingSeconds:2.4},run=buildPlayback(history,3500,13,3,voice,type,condition,{seed});
  assert.ok(run);assert.equal(run.cues.filter(c=>c.kind==='dice').length,history.rolls.length,type+'/'+condition+'/'+seed);
  let end=0;for(const c of run.cues){assert.ok(c.time>=end,`${c.key} overlaps`);assert.ok(c.time+c.duration<=c.deadline||c.kind==='winner');end=c.time+c.duration;seen.add(c.key);}
  const boundaries=history.rolls.filter((r,i)=>i&&r.phase==='tiebreak'&&(history.rolls[i-1].phase!=='tiebreak'||r.tieRound!==history.rolls[i-1].tieRound)).length;
  assert.equal(run.cues.filter(c=>c.kind==='tiebreak').length,boundaries);ties+=boundaries;
  assert.equal(run.sample(run.end+.01).winner,history.winner);assert.ok(end+.28<run.end+run.endHold);
  for(const c of run.cues.filter(c=>c.kind==='dice')){const f=run.sample(c.time+.001);assert.ok(f.revealed);if(c.key.startsWith('magic'))assert.equal(c.key,'magic'+f.roll.dice.join(''));if(c.key.startsWith('triple'))assert.equal(c.key,'triple'+[...f.roll.dice].sort().join(''));}
 }
 assert.ok(ties>0);for(const key of Object.keys(read('./voice-story.json')))assert.ok(seen.has(key),'New story line cannot fit: '+key);
});

test('a new race avoids recently heard story lines while preserving basic dice and winner announcements',()=>{
 const history=simulateV4('standard','sunny',12),first=buildPlayback(history,3500,13,3,voice,'standard','sunny',{seed:12});
 const recent=first.cues.filter(c=>c.key.startsWith('story')).map(c=>c.key);assert.ok(recent.length);
 const next=buildPlayback(history,3500,13,3,voice,'standard','sunny',{seed:12,recent});
 assert.equal(next.cues.filter(c=>c.kind==='dice').length,history.rolls.length);assert.equal(next.cues.at(-1).kind,'winner');
 assert.ok(next.cues.every(c=>!recent.includes(c.key)));
});
