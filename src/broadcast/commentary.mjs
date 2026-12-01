import {rollStory,createRaceStory} from './race-events.mjs';
import {startsTieRound} from '../../functions/race-timeline.mjs';
import {CALL_GAP} from './race-caller.mjs';
import {nextRollChances} from './race-insight.mjs';
import {pricedLead} from './insight-voice.mjs';

// Only revealed history influences wording. Future timestamps reserve speech room.
export function planCommentary({rolls,positions,cycle,starts,extendedTies,goalAt,tieStart,tieActive,type,condition,version,voice,timing,palette={},finalOdds=[]}) {
  const {FIRST_ROLL,GO,VOICE,MOVE_END}=timing,all=[0,1,2,3,4,5],gate=all.map(()=>0);
  const cues=[],stories=[],used=new Map(),counts=new Map(),lastDice=new Map(),memory=createRaceStory();
  const salt=palette.seed??rolls[0].dice.reduce((n,d)=>n*7+d,0),recent=new Set(palette.recent||[]);
  let stretchCalled=false,chanceCalled=false,lastColour=-20,lastOoh=-3,lastChance=-10,chancesCalled=0,lastOdds=-10,oddsCalled=0;
  const chanceHeard=new Set(),oddsHeard=new Set();
  voice={...voice};
  finalOdds.forEach((value,id)=>{const call=pricedLead(id,value,voice);if(call)voice['pricedLead'+id]=call;});
  const backed=finalOdds.filter(v=>Number.isFinite(v)&&v>=1),minimum=Math.min(...backed),maximum=Math.max(...backed);
  const choose=(keys,time,kind,deadline=Infinity,cooldown=0)=>{
    let options=keys.filter(key=>voice[key]&&!(key.startsWith('story')&&recent.has(key))&&time-(used.get(key)??-Infinity)>=cooldown&&time+voice[key].duration+.025<=deadline);
    if(!options.length)return null;
    const fresh=options.filter(key=>!recent.has(key));if(fresh.length)options=fresh;
    options.sort((a,b)=>(counts.get(a)||0)-(counts.get(b)||0));
    const key=options[0];used.set(key,time);counts.set(key,(counts.get(key)||0)+1);
    return {...voice[key],key,time,kind,deadline};
  };
  const rotate=keys=>{const n=salt%keys.length;return [...keys.slice(n),...keys.slice(0,n)];};
  const open=choose(timing.opening?['open']:rotate(['open','openAlt']),GO+.04,'open',FIRST_ROLL+VOICE-CALL_GAP);
  if(open)cues.push(open);
  rolls.forEach((roll,index)=>{
    const start=starts?.[index]??FIRST_ROLL+index*cycle,tiebreak=tieStart>0&&index>=tieStart;
    const newRound=startsTieRound(rolls,index),tiePending=index+1<rolls.length&&startsTieRound(rolls,index+1);
    if(newRound){memory.reset();stretchCalled=false;chanceCalled=false;chanceHeard.clear();chancesCalled=0;lastChance=-10;}
    const previous=index===0||newRound?gate:positions[index-1],active=tiebreak?(roll.active||tieActive):all;
    const story=memory.observe(rollStory({roll,previous,current:positions[index],active,goal:goalAt(index),type,tiebreak,first:index===0||newRound,tiePending,done:index===rolls.length-1}),previous,positions[index],active);
    if(story.reaction==='ooh'){if(index-lastOoh<3)story.reaction=null;else lastOoh=index;}
    stories.push(story);
    const faces=[...roll.dice].sort((a,b)=>a-b).join('');
    const magic=type==='magic_dice'&&!tiebreak,triple=roll.dice.length===3;
    const pair=magic?'magic'+roll.dice.join(''):triple?'triple'+faces:faces;
    const urgent=story.previousLeft<=3||tiebreak;
    const early=story.previousLeft>goalAt(index)*.65;
    const normal=early||(index+salt)%2?[`alt${pair}`,pair]:[pair,`alt${pair}`];
    const choices=magic||triple?[pair]:urgent?[`urgent${pair}`,...normal]:normal;
    const alternatives=choices.filter(key=>voice[key]&&key!==lastDice.get(pair));
    const previousCue=cues.at(-1),primaryTime=Math.max(start+VOICE,(previousCue?.time||0)+(previousCue?.duration||0)+CALL_GAP);
    const primary=choose(alternatives.length?alternatives:choices,primaryTime,'dice',start+cycle+VOICE-CALL_GAP);
    if(primary){lastDice.set(pair,primary.key);cues.push(primary);}
    const beatTime=Math.max(start+MOVE_END,(primary?.time||0)+(primary?.duration||0)+CALL_GAP,(previousCue?.time||0)+(previousCue?.duration||0)+CALL_GAP);
    // Small, bounded spill into the next reveal is natural; long filler is skipped.
    const deadline=start+cycle+VOICE+.32;
    let cue=null,kind;
    if(tiePending&&beatTime<start+cycle-.06){
      cue=choose(extendedTies?['rollOffIntro']:['tiebreakAlt','tiebreak'],beatTime,'tiebreak',extendedTies?starts[index+1]-.15:start+cycle+MOVE_END-.8);
    }else if(story.left>0&&index<rolls.length-1&&beatTime<start+cycle-.06){
      const options=[];
      if(story.jumping)options.push(['jump',[...rotate(['storyjump1','storyjump2']),'jump','jumpAlt']]);
      if(story.turn)options.push(['turn',rotate(['turn','turnAlt'])]);
      if(story.comeback!==null)options.push(['comeback',[`storyComeback${story.comeback+1}`]]);
      if(story.retake!==null)options.push(['retake',[`storyRetake${story.retake+1}`]]);
      const lead=story.leaders[0];
      if(story.leadChange&&!tiebreak&&oddsCalled<2&&index-lastOdds>=4&&!oddsHeard.has(lead)&&backed.length>=2){
        const value=finalOdds[lead],special=value===minimum&&backed.filter(v=>v===minimum).length===1?'favorite':value>=6&&value===maximum&&maximum>minimum?'outsider':null;
        options.push(['oddsLead',special&&oddsCalled===0?[special+lead,`pricedLead${lead}`]:[`pricedLead${lead}`,...(special?[special+lead]:[])]]);
      }
      if(story.leadChange)options.push(['lead',urgent?[`leadAlt${lead+1}`,`lead${lead+1}`]:[`lead${lead+1}`,`leadAlt${lead+1}`]]);
      if(chancesCalled<(tiebreak?1:3)&&index-lastChance>=3){
        const chances=nextRollChances({roll,type,condition,nextIndex:index+1,version});
        const fresh=chances.filter(c=>!chanceHeard.has(c.key)).sort((a,b)=>a.needed-b.needed||a.id-b.id);
        if(fresh.length)options.push(['nextRoll',fresh.map(c=>c.key)]);
      }
      if(!stretchCalled&&story.left<=3)options.push(['stretch',[...rotate(['storystretch1','storystretch2','storystretch3']),'stretchAlt','stretch','stretchClose']]);
      if(!chanceCalled&&story.left===1)options.push(['chance',[...rotate(['storychance1','storychance2','storychance3']),'chanceAlt','chance','chanceClose']]);
      if(beatTime-lastColour>=6){
        if(story.misses>=3)options.push(['repeatedMiss',rotate(['storymiss1','storymiss2','storymiss3','storymiss4'])]);
        if(story.reaction==='ooh')options.push(['miss',rotate(['miss','missAlt'])]);
        if(story.blocked)options.push(['blocked',[...rotate(['storyblocked1','storyblocked2']),'blocked','blockedAlt']]);
        if(story.closesGap)options.push(['closesGap',[...rotate(['storypressure1','storypressure2','storypressure3']),'closesGap']]);
        if(story.opensGap)options.push(['opensGap',[...rotate(['storyclear1','storyclear2','storyclear3']),'opensGap']]);
        if(story.level)options.push(['level',[...rotate(['storylevel1','storylevel2']),'level','levelAlt']]);
        if(story.sustained!==null)options.push(['sustained',[`storyHold${story.sustained+1}`]]);
        if(story.rain)options.push(['rain',rotate(['rain','rainAlt'])]);
        if(story.fog)options.push(['fog',rotate(['fog','fogAlt'])]);
      }
      for(const [event,keys] of options){
        // Once these dice are visible and the horses are moving, a brief
        // next-roll call can begin. Finish before the NEXT dice are revealed.
        const chanceTime=Math.max(start+MOVE_END-.4,(primary?.time||0)+(primary?.duration||0)+CALL_GAP,(previousCue?.time||0)+(previousCue?.duration||0)+CALL_GAP);
        const until=event==='nextRoll'?Math.min(deadline,start+cycle+.64-.03):deadline;
        cue=choose(keys,['nextRoll','oddsLead'].includes(event)?chanceTime:beatTime,event,until,keys.some(k=>k.startsWith('story'))?22:14);
        if(cue){kind=event;break;}
      }
      if(cue){lastColour=cue.time;if(kind==='stretch')stretchCalled=true;if(kind==='chance')chanceCalled=true;
        if(kind==='nextRoll'){lastChance=index;chancesCalled++;chanceHeard.add(cue.key);chanceCalled=true;}
        if(kind==='oddsLead'){lastOdds=index;oddsCalled++;oddsHeard.add(lead);}
      }
    }
    if(cue)cues.push(cue);
  });
  return {cues,stories};
}
