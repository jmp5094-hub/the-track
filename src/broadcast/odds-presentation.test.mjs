import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {oddsPresentation,numberClips,oddsClips,oddsCallPlan,oddsCueAt,canStartOddsCue} from './odds-presentation.mjs';
import {formatOdds} from '../data/odds-format.mjs';
import {RACE_FORMATS,validConditions} from '../../functions/race-rules.mjs';
const clips=JSON.parse(readFileSync(new URL('./voice-odds.json',import.meta.url)));
const fixture=(odds=[6,2.25,null,4.5,6,18],pot=123.45)=>({horses:['A','B','C','D','E','F'],oddsView:{totalPool:pot,horses:odds.map((odds,id)=>({id,odds}))}});
test('favorite to long shot is stable for tied odds; unbacked horses stay last',()=>{
  const view=oddsPresentation(fixture());assert.deepEqual(view.rows.map(r=>r.id),[1,3,0,4,5,2]);assert.equal(view.totalPot,123.45);
  assert.equal(oddsPresentation({horses:['A']}).ready,false);
  assert.deepEqual(oddsPresentation(fixture([null,null,null,null,null,null],0)).rows.map(r=>r.id),[0,1,2,3,4,5]);
});
test('amount clips preserve cents, zero and larger pots for auction and pot calls',()=>{
  assert.deepEqual(numberClips(3.05),['n3','point','n0','n5']);assert.deepEqual(numberClips(0),['n0']);
  assert.deepEqual(numberClips(1234.56),['n1','thousand','n2','hundred','n30','n4','point','n5','n6']);
  assert.deepEqual(numberClips(10),['n10']);assert.deepEqual(numberClips(100.01),['n1','hundred','point','n0','n1']);
});

test('spoken odds match the rounded profit odds displayed on screen',()=>{
  assert.deepEqual(oddsClips(4),['ratio3_1']);
  assert.deepEqual(oddsClips(3.33),['ratio5_2']);
  assert.deepEqual(oddsClips(1.5),['n1','toTwo']);
  assert.deepEqual(oddsClips(7),['n6','toOne']);
  assert.deepEqual(oddsClips(1.25),['n1','to','n4']);
  assert.deepEqual(oddsClips(2),['evenMoney']);
  assert.deepEqual(oddsClips(1),['stakeReturned']);
  assert.deepEqual(oddsClips(null),['unbacked']);
  const view=oddsPresentation(fixture()),plan=oddsCallPlan(view,clips);
  for(const row of view.rows){
    const cue=plan.find(c=>c.horseId===row.id);
    assert.ok(cue.text.endsWith(formatOdds(row.odds,'Unbacked')));
    assert.ok(cue.parts.every(key=>!key.startsWith('times')));
  }
});
test('odds pronunciation uses complete price recordings and intact endings at every prepared tempo',()=>{
  for(const suffix of ['', '@1.25', '@1.5', '@1.75', '@2', '@2.25', '@2.5']){
    for(const [key,text] of [['ratio3_1','three to one'],['ratio5_2','five to two'],['toOne','to one'],['toTwo','to two'],['to','to']]){
      const clip=clips[key+suffix];assert.equal(clip.text,text);assert.ok(clip.duration>0);
      assert.ok(clip.offset>157,'Use repaired audio, never the old five/to splice');
    }
  }
});
test('auction total includes both pools while return odds remain the betting-pool odds',()=>{
  const race={...fixture(),entryMode:'auction',auction:{pot:75.05}},view=oddsPresentation(race);
  assert.equal(view.totalPot,198.5);assert.equal(view.bettingPot,123.45);assert.equal(view.auctionPot,75.05);assert.equal(view.rows[0].odds,2.25);
  const display=oddsPresentation({horses:race.horses,odds:race.oddsView.horses,totalPool:123.45,entryMode:'auction',auction:race.auction});assert.deepEqual(display,view);
});
test('auction races call the combined pot and the auction pot before the gate opens',()=>{
  const cases=[
    [fixture(),75.05,'Total pot · 198.5','Auction pot · 75.05'],
    [fixture(Array(6).fill(null),0),0,'Total pot · 0','Auction pot · 0'],
    [fixture([1.1,50.23,100.99,1500.25,9999.99,100000.25],5999900.99),5999900.99,'Total pot · 11,999,801.98','Auction pot · 5,999,900.99'],
  ];
  for(const [race,pot,totalCaption,auctionCaption] of cases){
    const plan=oddsCallPlan(oddsPresentation({...race,entryMode:'auction',auction:{pot}}),clips);
    const [total,auction]=plan.slice(-2);
    assert.equal(plan.filter(cue=>cue.horseId!==undefined).length,6);
    assert.equal(total.text,totalCaption);
    assert.equal(auction.key,'auctionPot');
    assert.equal(auction.text,auctionCaption);
    assert.deepEqual(auction.parts.map(key=>key.split('@')[0]),['auction',...numberClips(pot)]);
    assert.ok(auction.time>=total.time+total.duration/total.speed);
    assert.ok(auction.time+auction.duration/auction.speed<=-.59);
  }
});
for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type))test(`${type}/${condition}: all six fractional odds and the pot finish inside the 20-second clock`,()=>{
  for(const [odds,pot] of [[[6,6,6,6,6,6],6],[[1.55,3.33,5.67,9.85,18.01,99.23],1234.56],[[1.1,50.23,100.99,1500.25,9999.99,100000.25],6000000],[[null,null,null,null,null,null],0],[[1,2,1.5,3.5,4,1.01],100]]){
    const view=oddsPresentation({...fixture(odds,pot),raceType:type,condition}),plan=oddsCallPlan(view,clips);
    assert.deepEqual(plan.filter(c=>c.horseId!==undefined).map(c=>c.horseId),view.rows.map(r=>r.id));
    assert.equal(plan.length,8);assert.equal(plan.at(-1).key,'pot');assert.equal(plan[0].time,-19.2);
    assert.ok(plan.at(-1).time+plan.at(-1).duration/plan.at(-1).speed<=-.59);
    assert.ok(plan.every(c=>c.speed===1),'Use pitch-preserving clips for supported amounts');
    for(let i=1;i<plan.length;i++)assert.ok(plan[i].time>=plan[i-1].time+plan[i-1].duration);
    for(const cue of plan)for(const key of cue.parts)assert.ok(clips[key]?.duration>0);
  }
});
test('late joins, mute and foreground changes do not queue stale odds; racing clears the cue',()=>{
  const plan=oddsCallPlan(oddsPresentation(fixture()),clips),cue=plan[2],seen=new Set();
  assert.equal(canStartOddsCue(cue,cue.time,seen),true);seen.add(cue.key);assert.equal(canStartOddsCue(cue,cue.time+.1,seen),false);
  assert.equal(canStartOddsCue(cue,cue.time+.31,new Set()),false);assert.equal(oddsCueAt(plan,0),null);assert.equal(oddsCueAt(plan,-20),null);
});
