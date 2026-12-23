import {test} from 'node:test';
import assert from 'node:assert/strict';
import {raceTheme,validateRaceTheme,themeAllows,stagedTheme} from '../functions/race-theme.mjs';
import {nightRaceConfig,newNightRound,nightRoundView,nightDisplayRound} from '../functions/race-night.mjs';
import {RACE_FORMATS,validConditions,simulateV4} from '../functions/race-rules.mjs';
const config={name:'Christmas race',raceType:'standard',condition:'sunny',entryMode:'bets',horses:['A','B','C','D','E','F']};
const night={code:'XMASQA',hostUid:'host',hostUsername:'Host',members:{Host:{uid:'host'},Guest:{uid:'guest',isGuest:true}}};
test('themes are an allowlisted optional presentation setting; older races remain classic',()=>{
  assert.equal(validateRaceTheme(undefined),'classic');assert.equal(nightRaceConfig(config).theme,'classic');
  assert.equal(nightRaceConfig({...config,theme:'christmas'}).theme,'christmas');
  for(const value of ['snow','__proto__','constructor','',null,{},[],true])assert.throws(()=>validateRaceTheme(value),{code:'invalid-argument'});
  assert.equal(raceTheme('unknown'),'classic');assert.equal(raceTheme(undefined),'classic');
});
test('Christmas is shared with players and the display while entry privacy and seed timing stay intact',()=>{
  const race=newNightRound(night,1,nightRaceConfig({...config,theme:'christmas'}),1000);
  race.members.Host.bets={2:17};race.members.Guest.bets={4:9};race.started=true;race.startedAt=2000;race.countdownSeconds=20;
  for(const now of [2000,21999,22000]){
    const host=nightRoundView(race,'host',now),guest=nightRoundView(race,'guest',now),display=nightDisplayRound(race,now);
    for(const view of [host,guest,display]){assert.equal(view.theme,'christmas');assert.equal(view.seed!==undefined,now>=22000);}
    assert.equal(guest.members.Host.bets,undefined);assert.deepEqual(host.members.Guest.bets,{4:9});assert.equal(display.members,undefined);
  }
});
test('the next race can switch themes without changing the previous race or its ticket',()=>{
  const first=newNightRound(night,1,nightRaceConfig({...config,theme:'christmas'}),1000);first.finished=true;first.memberResults={Guest:{payout:20}};
  const second=newNightRound(night,2,nightRaceConfig({...config,theme:'classic'}),2000);
  assert.equal(second.theme,'classic');assert.equal(nightRoundView(first,'guest',3000).theme,'christmas');assert.equal(first.memberResults.Guest.payout,20);
  assert.deepEqual(second.members.Guest.bets,{});
});
test('Christmas works with every format/condition and both entry styles without changing seeded results',()=>{
  for(const raceType of Object.keys(RACE_FORMATS))for(const condition of validConditions(raceType))for(const entryMode of ['bets','auction']){
    const classic=nightRaceConfig({...config,raceType,condition,entryMode}),holiday=nightRaceConfig({...classic,theme:'christmas'});
    assert.equal(holiday.theme,'christmas');assert.deepEqual(simulateV4(classic.raceType,classic.condition,7),simulateV4(holiday.raceType,holiday.condition,7));
  }
});
test('the 3D style is limited to Standard races on the server and when drawn',()=>{
  for(const raceType of Object.keys(RACE_FORMATS))for(const condition of validConditions(raceType)){
    const wanted={...config,raceType,condition,theme:'3d'};
    if(raceType==='standard'){assert.equal(nightRaceConfig(wanted).theme,'3d');assert.equal(stagedTheme('3d',raceType),'3d');}
    else{assert.equal(themeAllows('3d',raceType),false);assert.throws(()=>nightRaceConfig(wanted),{code:'invalid-argument'});assert.equal(stagedTheme('3d',raceType),'classic');}
    for(const theme of ['classic','christmas'])assert.equal(themeAllows(theme,raceType),true);
  }
});
