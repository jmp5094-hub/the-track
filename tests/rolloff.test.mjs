import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {simulateV3,simulateV4,RACE_FORMATS,validConditions,courseRules} from '../functions/race-rules.mjs';
import {simulateRaceWithHistory} from '../functions/race-engine.mjs';
import {raceTimeline,startsTieRound,TIE_BREAK_MS} from '../functions/race-timeline.mjs';
import {buildPlayback,MOVE_END} from '../src/broadcast/playback.mjs';
import {horseLabel} from '../src/data/horse-label.mjs';
const voice=Object.assign({},...['voice','voice-variety','voice-tie'].map(file=>JSON.parse(readFileSync(new URL('../src/broadcast/'+file+'.json',import.meta.url)))));
const fixtures={};
for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type))test(`v4 ${type}/${condition}: simultaneous finishers, three-space roll-offs and synchronized announcements`,()=>{
  let ties=0,repeated=0,threeWay=0;
  for(let seed=0;seed<350;seed++){
    const history=simulateV4(type,condition,seed),rolls=history.rolls,old=simulateV3(type,condition,seed);
    assert.deepEqual(history,simulateRaceWithHistory(type,condition,seed,4));
    const timeline=raceTimeline(history),play=buildPlayback(history,3500,13,3,voice,type,condition);assert.ok(play);
    let tieCount=0;
    for(let i=0;i<rolls.length;i++){
      const roll=rolls[i],newRound=startsTieRound(rolls,i),prev=i&&!newRound?rolls[i-1].positions:Array(6).fill(0);
      if(roll.phase==='main'){
        const {tieRound,...recorded}=roll;assert.deepEqual(recorded,old.rolls[i],'main-race rules changed');
        assert.equal(tieRound,0);
      }else{
        assert.equal(roll.mudDieIdx,null);assert.equal(roll.fogDieIdx,null);assert.deepEqual(roll.events,[]);
        const expected=prev.map((p,id)=>roll.active.includes(id)?Math.min(3,p+roll.dice.filter(d=>d===id+1).length):0);
        assert.deepEqual(roll.positions,expected,'roll-off moved a horse without its matching number');
        assert.ok(roll.legDone.every(v=>!v));
        if(newRound){
          ties++;tieCount++;if(roll.tieRound>1)repeated++;if(roll.active.length===3)threeWay++;
          const prior=rolls[i-1],goal=prior.phase==='tiebreak'?3:['down_back','magic_dice'].includes(type)?-1:13;
          const finishers=prior.active.filter(id=>prior.positions[id]===goal&&(goal!==-1||prior.legDone[id]));
          assert.deepEqual(roll.active,finishers,'not every simultaneous finisher advanced');
          assert.equal(timeline.starts[i]-timeline.starts[i-1],3500+TIE_BREAK_MS);
          const pending=play.sample(play.starts[i-1]+MOVE_END+.01);assert.equal(pending.tiePending,true);assert.equal(pending.done,false);assert.deepEqual(pending.active,finishers);
          const first=play.sample(play.starts[i]+.01);assert.deepEqual(first.previous,Array(6).fill(0));assert.equal(first.goal,3);assert.deepEqual(first.active,finishers);
          fixtures[type+':'+condition]??={seed,tieAt:play.starts[i-1]+MOVE_END+.01,active:finishers};
        }
      }
      const frame=play.sample(play.starts[i]+MOVE_END+.001);
      assert.equal(frame.settled,true);assert.equal(frame.done,i===rolls.length-1);
    }
    const last=rolls.at(-1),goal=last.phase==='tiebreak'?3:['down_back','magic_dice'].includes(type)?-1:13;
    assert.deepEqual(last.active.filter(id=>last.positions[id]===goal&&(goal!==-1||last.legDone[id])),[history.winner]);
    assert.equal(play.sample(play.end).winner,history.winner);
    assert.equal(play.winningRollAt,timeline.winningRollAt/1000);assert.ok(play.end*1000<timeline.duration);
    const announcements=play.cues.filter(c=>c.kind==='tiebreak');assert.equal(announcements.length,tieCount);
    let end=0;for(const cue of play.cues){assert.ok(cue.time>=end-1e-8,'overlapping calls');end=cue.time+cue.duration;}
    for(const cue of announcements){assert.equal(cue.key,'rollOffIntro');const frame=play.sample(cue.time+.01);assert.ok(frame.tiePending);assert.ok(cue.time+cue.duration<play.starts[frame.index+1]);}
  }
  if(type==='magic_dice')assert.equal(ties,0,'only one horse can move on a Magic Dice main-race roll');else assert.ok(ties>0);
  if(type==='triple_dice'&&condition==='sunny'){assert.ok(threeWay>0,'must cover three-way ties');assert.ok(repeated>0,'must cover a tied roll-off');}
});
test('numbered horse labels preserve the correct identity without adding duplicate prefixes',()=>{
  assert.equal(horseLabel(3,'Bay Runner'),'#4 Bay Runner');assert.equal(horseLabel('3','#4 Bay Runner'),'#4 Bay Runner');assert.equal(courseRules(4).tieSpaces,3);assert.equal(courseRules(3).tieSpaces,4);
});
