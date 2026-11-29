import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privateReadiness} from '../functions/private-ready.mjs';
import {availableMemberName} from '../functions/private-invites.mjs';
test('ready board reveals only names and readiness, with no fixed slot count',()=>{
 const members=Object.fromEntries(Array.from({length:522},(_,i)=>['Player '+i,{uid:'uid'+i,bets:{0:12345},pot:12345,confirmed:i%3===0,watching:i%3===1}]));
 const result=privateReadiness({members});assert.equal(result.total,522);assert.equal(result.ready,174);assert.equal(result.watching,174);assert.equal(result.waiting,174);assert.deepEqual(result.players[0],{name:'Player 0',state:'ready'});assert.doesNotMatch(JSON.stringify(result),/uid|12345|bets|pot/);
});
test('large groups can reuse a first name without the old suffix limit',()=>{
 const members=Object.fromEntries(Array.from({length:522},(_,i)=>[i?'Sam ('+(i+1)+')':'Sam',{}]));
 assert.equal(availableMemberName(members,'Sam'),'Sam (523)');
});
