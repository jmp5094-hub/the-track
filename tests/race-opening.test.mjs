import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OPENING_SECONDS,openingSeconds,raceTimeline} from '../functions/race-timeline.mjs';
import {addUpcomingOpening,raceStartAt,bettingClosesAt,privateStartAt} from '../functions/race-timing.mjs';
import {simulateV4,RACE_FORMATS,validConditions} from '../functions/race-rules.mjs';
import {buildPlayback} from '../src/broadcast/playback.mjs';
import {raceAudioPlan} from '../src/broadcast/audio-plan.mjs';
const voice=JSON.parse(readFileSync(new URL('../src/broadcast/voice.json',import.meta.url)));
for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type))test(`opening ${type}/${condition}: gate, off call, first roll, ties and settlement share one clock`,()=>{
 const old=simulateV4(type,condition,7),next={...old,openingSeconds:OPENING_SECONDS},before=raceTimeline(old),after=raceTimeline(next),p=buildPlayback(next,3500,12,3,voice,type,condition);
 assert.equal(after.starts[0],3700);assert.equal(after.duration-before.duration,2400);assert.deepEqual(after.starts,before.starts.map(n=>n+2400));assert.equal(next.rolls,old.rolls);assert.equal(next.winner,old.winner);
 assert.equal(p.sample(2.99).launched,false);assert.equal(p.sample(3).launched,true);assert.equal(p.sample(3.699).index,-1);assert.equal(p.sample(3.7).index,0);assert.equal(p.sample(3.7).rolling,true);
 const off=p.cues.find(c=>c.kind==='open');assert.equal(off.text,"And they're off!");assert.ok(off.time<3.7&&off.time+off.duration>3.7);assert.deepEqual(p.starts,after.starts.map(ms=>ms/1000));assert.ok(p.end<after.duration/1000);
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
});
