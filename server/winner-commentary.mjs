import {createHash} from 'node:crypto';

export const DEMO_NAMES=['Railbird','Night Watch','High Note','Bay Runner','Last Call','Homeward'];
const NUMBERS=['one','two','three','four','five','six'];
const PROJECT='the-track-c8138';
const fail=status=>{throw Object.assign(Error('Winner announcement unavailable'),{status});};
export function winnerText(name,horse){
  const clean=String(name||'').replace(/^#?[1-6][\s.·:—-]+/,'').replace(/[^\p{L}\p{N}\s'’-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,80);
  if(!clean||!Number.isInteger(horse)||horse<0||horse>5)fail(400);
  const lines=[`Your winner, number ${NUMBERS[horse]}, ${clean}! Take a bow!`,
    `Into the winner's circle! Number ${NUMBERS[horse]}, ${clean}!`,
    `Let's hear it for number ${NUMBERS[horse]}, ${clean}! Your race winner!`];
  return lines[createHash('sha256').update(clean).digest()[0]%lines.length];
}
function fromFirestore(value){
  if(value?.arrayValue)return (value.arrayValue.values||[]).map(fromFirestore);
  if(value?.mapValue)return Object.fromEntries(Object.entries(value.mapValue.fields||{}).map(([k,v])=>[k,fromFirestore(v)]));
  if(value?.integerValue!==undefined)return Number(value.integerValue);
  return value?.stringValue??value?.doubleValue??value?.booleanValue??null;
}
export function createWinnerCommentary({cache,fetcher=fetch,key=()=>process.env.ELEVENLABS_API_KEY,now=Date.now}){
  const pending=new Map();
  async function json(url,options){
    const response=await fetcher(url,{...options,signal:AbortSignal.timeout(10000)});
    if(!response.ok)fail(response.status===401||response.status===403?403:503);
    const data=await response.json();if(data.error)fail(403);return data;
  }
  async function roster(body,authorization){
    if(body?.demo===true&&Object.keys(body).length===1)return DEMO_NAMES;
    if(!/^Bearer [A-Za-z0-9._-]+$/.test(authorization||''))fail(401);
    if(!body||Object.keys(body).some(k=>!['raceId','privateCode'].includes(k)))fail(400);
    let race;
    if(body.privateCode){
      const code=body.privateCode;
      if(typeof code!=='string'||!/^([A-Z2-9]{6})(-\d{1,6})?$/.test(code))fail(400);
      const night=code.includes('-');
      const data=await json(`https://us-central1-${PROJECT}.cloudfunctions.net/${night?'readRaceNight':'readPrivateRooms'}`,{
        method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify({data:night?{code:code.split('-')[0]}:{}}),
      });
      race=night?data.result?.race:data.result?.races?.[code];
      if(!race||race.code!==code||race.isHost!==true)fail(403);
      if(!race.started)fail(409);
    }else{
      if(typeof body.raceId!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(body.raceId))fail(400);
      for(const document of ['schedule','auctionSchedule']){
        const data=await json(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/global/${document}`,{headers:{Authorization:authorization}});
        race=fromFirestore({mapValue:{fields:data.fields}})?.races?.find(r=>r.id===body.raceId);
        if(race)break;
      }
      if(!race)fail(404);
    }
    const start=Number(race.startedAt??race.startTime);
    if(!Number.isFinite(start)||now()<start-30000||now()>start+86400000)fail(409);
    if(!Array.isArray(race.horses)||race.horses.length!==6||race.horses.some(n=>typeof n!=='string'||!n.trim()||n.length>80))fail(400);
    return race.horses;
  }
  async function clip(name,horse){
    const text=winnerText(name,horse),id='winner-v1-'+createHash('sha256').update(text).digest('hex');
    if(pending.has(id))return pending.get(id);
    const work=(async()=>{
      const saved=await cache.get(id).catch(()=>null);
      if(saved?.audio)return saved;
      if(!key())fail(503);
      const response=await fetcher('https://api.elevenlabs.io/v1/text-to-speech/mR1dRpBxfiThJHgub8nr?output_format=mp3_44100_128',{
        method:'POST',headers:{'xi-api-key':key(),'Content-Type':'application/json',Accept:'audio/mpeg'},signal:AbortSignal.timeout(12000),
        body:JSON.stringify({text:'[excited] '+text,model_id:'eleven_v3',voice_settings:{stability:.5,similarity_boost:.82,use_speaker_boost:true}}),
      });
      if(!response.ok)fail(503);
      const bytes=Buffer.from(await response.arrayBuffer());
      if(bytes.length<100||bytes.length>500000)fail(503);
      const result={name,horse,text,audio:bytes.toString('base64')};
      await cache.set(id,result,{ttl:60*60*24*30,name:'Track winner calls'}).catch(()=>{});
      return result;
    })();
    pending.set(id,work);
    try{return await work;}finally{pending.delete(id);}
  }
  return async function handler(req,res){
    res.setHeader('Cache-Control','private, no-store');
    if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).end();}
    try{
      const names=await roster(req.body,req.headers?.authorization);
      const clips=Array(6).fill(null);let next=0;
      // Prepare every possible winner without inspecting unrevealed dice/results.
      await Promise.all(Array.from({length:2},async()=>{while(next<6){const horse=next++;try{clips[horse]=await clip(names[horse],horse);}catch{ /* Existing finish call remains the fallback. */ }}}));
      if(!clips.some(Boolean))return res.status(503).json({error:'Winner announcement unavailable'});
      return res.status(200).json({clips});
    }catch(error){return res.status(error.status||503).json({error:'Winner announcement unavailable'});}
  };
}
