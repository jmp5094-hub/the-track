import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OPENING_SECONDS,openingSeconds,openingTiming,raceTimeline} from '../functions/race-timeline.mjs';
import {addUpcomingOpening,raceStartAt,bettingClosesAt,privateStartAt} from '../functions/race-timing.mjs';
import {simulateV4,RACE_FORMATS,validConditions} from '../functions/race-rules.mjs';
import {buildPlayback,shotAt,cameraBlend} from '../src/broadcast/playback.mjs';
import {raceAudioPlan} from '../src/broadcast/audio-plan.mjs';
const voice=JSON.parse(readFileSync(new URL('../src/broadcast/voice.json',import.meta.url)));
for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type))test(`opening ${type}/${condition}: gate, off call, first roll, ties and settlement share one clock`,()=>{
 const old=simulateV4(type,condition,7),next={...old,openingSeconds:OPENING_SECONDS},before=raceTimeline(old),after=raceTimeline(next),p=buildPlayback(next,3500,12,3,voice,type,condition);
 assert.equal(after.starts[0],5300);assert.equal(after.duration-before.duration,4000);assert.deepEqual(after.starts,before.starts.map(n=>n+4000));assert.equal(next.rolls,old.rolls);assert.equal(next.winner,old.winner);
 assert.equal(p.sample(4.599).launched,false);assert.equal(p.sample(4.6).launched,true);assert.equal(p.sample(5.299).index,-1);assert.equal(p.sample(5.3).index,0);assert.equal(p.sample(5.3).rolling,true);
 const off=p.cues.find(c=>c.kind==='open');assert.equal(off.text,"And they're off!");assert.ok(off.time<5.3&&off.time+off.duration>5.3);assert.deepEqual(p.starts,after.starts.map(ms=>ms/1000));assert.ok(p.end<after.duration/1000);
 const replay=p.sample(after.winningRollAt/1000+2.52);assert.equal(replay.done,true);assert.equal(replay.winner,old.winner);
 const quiet=raceAudioPlan({...p.sample(1),countdown:0});assert.equal(quiet.active,true);assert.equal(quiet.music,0);assert.equal(quiet.effects,true);assert.equal(raceAudioPlan({...p.sample(0),countdown:1}).active,false);assert.equal(raceAudioPlan(p.sample(1),{enabled:false}).active,false);assert.equal(raceAudioPlan(p.sample(1),{mix:'caller'}).effects,false);
});
test('opening metadata changes only future races, preserving odds windows and old recordings',()=>{
 const now=100000,base={type:'standard',status:'upcoming',startTime:now+60000};
 assert.equal(raceStartAt(addUpcomingOpening(base,now)),base.startTime);assert.equal(raceStartAt(base)-bettingClosesAt(base),20000);assert.equal(privateStartAt({startedAt:now,started:true,countdownSeconds:20}),now+20000);
 for(const race of [{...base,startTime:now},{...base,startTime:now+30000},{...base,status:'finished'},{...base,openingSeconds:OPENING_SECONDS}])assert.equal(addUpcomingOpening(race,now),race);
 assert.equal(addUpcomingOpening(base,now).openingSeconds,OPENING_SECONDS);
 for(const value of [undefined,null,NaN,-1,5000])assert.equal(openingSeconds({openingSeconds:value}),0);
 assert.equal(raceTimeline({rolls:[{}]}).starts[0],1300);
 assert.equal(openingSeconds({openingSeconds:2.4}),2.4);
 assert.equal(raceTimeline({rolls:[{}],openingSeconds:2.4}).starts[0],3700);
});
test('gate dolly reaches the exact whole-field view at release, with no late-join or first-roll jump',()=>{
 for(const opening of [2.4,OPENING_SECONDS])for(const type of Object.keys(RACE_FORMATS))for(const aspect of [.5,1,1.78,2.16,2.8]){
  const p=buildPlayback({...simulateV4(type,'sunny',33),openingSeconds:opening},3500,13,3,{},type),{launchAt,firstRollAt}=openingTiming(opening);
  const sample=t=>({...p.sample(t),overview:true}),start=shotAt(sample(0),aspect),wide=shotAt(sample(launchAt),aspect);
  assert.notDeepEqual(start,wide);assert.deepEqual(shotAt(sample(firstRollAt),aspect),wide);
  const near=shotAt(sample(launchAt-.001),aspect);assert.ok(near.from.every((v,i)=>Math.abs(v-wide.from[i])<.00001));
  assert.deepEqual(shotAt(sample(1),aspect,true),wide);assert.deepEqual(shotAt({...sample(1),steady:true},aspect),wide);
  for(const fps of [24,30,60,120])for(let t=0;t<firstRollAt;t+=1/fps){const frame=sample(t);assert.equal(cameraBlend(frame,t-1/fps),1);assert.deepEqual(frame.progress,[0,0,0,0,0,0]);}
  assert.equal(cameraBlend(sample(8),undefined),1);assert.equal(cameraBlend(sample(8),3),1);assert.equal(cameraBlend(sample(3),8),1);
 }
});
test('tracking damping follows elapsed time, not the number of rendered frames',()=>{
 const follow=fps=>{let position=0;for(let n=1;n<=fps;n++){const time=10+n/fps;position+=(1-position)*cameraBlend({sceneTime:time,time,firstRollAt:5.3},10+(n-1)/fps);}return position;};
 for(const fps of [24,30,60,120])assert.ok(Math.abs(follow(fps)-follow(60))<1e-10);
});
