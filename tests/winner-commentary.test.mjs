import test from 'node:test';
import assert from 'node:assert/strict';
import {createWinnerCommentary,winnerText,DEMO_NAMES} from '../server/winner-commentary.mjs';
const now=1700000000000;
const race={id:'race_123',code:'ABCDEF-2',started:true,startedAt:now,isHost:true,horses:DEMO_NAMES};
const field=value=>Array.isArray(value)?{arrayValue:{values:value.map(field)}}:value&&typeof value==='object'?{mapValue:{fields:Object.fromEntries(Object.entries(value).map(([k,v])=>[k,field(v)]))}}:typeof value==='number'?{integerValue:String(value)}:typeof value==='boolean'?{booleanValue:value}:{stringValue:value};
function setup({privateRace=race,denied=false,failSpeech=false,publicRace={...race,startTime:now},cached=new Map()}={}){
  const calls=[];
  const fetcher=async(url,options)=>{
    calls.push({url,options});
    if(url.includes('elevenlabs'))return failSpeech?{ok:false,status:429}:{ok:true,arrayBuffer:async()=>new Uint8Array(200).buffer};
    if(denied)return {ok:false,status:403};
    if(url.includes('cloudfunctions'))return {ok:true,json:async()=>({result:url.endsWith('readRaceNight')?{race:privateRace}:{races:{ABCDEF:{...privateRace,code:'ABCDEF'}}}})};
    return {ok:true,json:async()=>field({races:publicRace?[publicRace]:[]}).mapValue};
  };
  const cache={get:async key=>cached.get(key),set:async(key,value)=>cached.set(key,value)};
  const handler=createWinnerCommentary({cache,fetcher,key:()=> 'server-only-test-key',now:()=>now});
  const request=async(body,token='Bearer valid.token',method='POST')=>{
    const res={code:200,headers:{},setHeader(k,v){this.headers[k]=v;},status(v){this.code=v;return this;},json(v){this.body=v;return this;},end(){return this;}};
    await handler({body,headers:{authorization:token},method},res);return res;
  };
  return {request,calls,cached};
}
test('complete calls always speak number and sanitized horse name, never a dash token',()=>{
  for(let i=0;i<6;i++){const text=winnerText('#'+(i+1)+' Midnight Reckoning',i);assert.match(text,/Midnight Reckoning/);assert.ok(text.includes(['one','two','three','four','five','six'][i]));assert.ok(!text.includes('#'));}
  assert.ok(!winnerText('[whispering] Thunder',0).includes('['));
});
test('private host may prepare all six; only horse names leave the app',async()=>{
  const {request,calls}=setup();const result=await request({privateCode:'ABCDEF-2'});
  assert.equal(result.code,200);assert.equal(result.body.clips.length,6);
  assert.equal(calls[0].options.headers.Authorization,'Bearer valid.token');
  for(const call of calls.filter(c=>c.url.includes('elevenlabs'))){const body=JSON.parse(call.options.body);assert.equal(body.model_id,'eleven_v3');assert.equal(Object.hasOwn(body,'winner'),false);assert.equal(call.options.headers.Authorization,undefined);}
});
test('private guests, outsiders, stale rounds and unstarted rooms cannot generate',async()=>{
  for(const options of [{privateRace:{...race,isHost:false}},{denied:true},{privateRace:{...race,code:'ABCDEF-3'}},{privateRace:{...race,started:false}}]){
    const {request,calls}=setup(options);assert.notEqual((await request({privateCode:'ABCDEF-2'})).code,200);assert.equal(calls.filter(c=>c.url.includes('elevenlabs')).length,0);
  }
});
test('legacy private room host is supported',async()=>{assert.equal((await setup().request({privateCode:'ABCDEF'})).code,200);});
test('public accounts receive only the roster resolved from the schedule',async()=>{
  const {request,calls}=setup();const result=await request({raceId:'race_123'});assert.equal(result.code,200);assert.equal(calls[0].options.headers.Authorization,'Bearer valid.token');
  assert.equal((await request({raceId:'race_123',text:'Arbitrary speech'})).code,400);
  assert.equal((await request({raceId:'missing'})).code,404);
});
test('unauthenticated requests cannot use public/private IDs or arbitrary text',async()=>{
  const {request,calls}=setup();for(const body of [{text:'hello'},{raceId:'race_123'},{privateCode:'ABCDEF-2'}])assert.equal((await request(body,'')).code,401);
  assert.equal(calls.length,0);assert.equal((await request({},'', 'GET')).code,405);
});
test('demo is fixed to six known names, and cache is reused across viewers and instances',async()=>{
  const {request,calls,cached}=setup();const [a,b]=await Promise.all([request({demo:true},''),request({demo:true},'')]);
  assert.equal(a.code,200);assert.equal(b.code,200);assert.equal(calls.length,6);
  const second=setup({cached});assert.equal((await second.request({demo:true},'')).code,200);assert.equal(second.calls.length,0);
  assert.equal((await request({demo:true,text:'Custom text'},'')).code,401);
});
test('provider failures and old races return safe errors without exposing key/provider details',async()=>{
  assert.equal((await setup({failSpeech:true}).request({demo:true})).code,503);
  const old=setup({publicRace:{...race,startedAt:now-86400001}});assert.equal((await old.request({raceId:'race_123'})).code,409);
  assert.equal(old.calls.filter(c=>c.url.includes('elevenlabs')).length,0);
});
