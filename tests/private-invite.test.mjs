import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privateInviteRoute,privateInviteUrl} from '../src/data/private-invite.mjs';
import {guestName,availableMemberName} from '../functions/private-invites.mjs';
test('invite token stays in fragment and route round-trips with QA isolation',()=>{
  const url=new URL(privateInviteUrl('https://www.thetrack.bet','FAMILY','x'.repeat(32),true));
  assert.equal(url.searchParams.has('invite'),false);assert.equal(url.searchParams.get('qa'),'1');
  assert.deepEqual(privateInviteRoute(url.href),{code:'FAMILY',token:'x'.repeat(32)});
  assert.equal(privateInviteRoute('https://www.thetrack.bet/'),null);
});
test('guest display names normalize and cannot impersonate an existing member',()=>{
  assert.equal(guestName('  Sarah   Jane '),'Sarah Jane');
  assert.equal(availableMemberName({Sarah:{},'sarah (2)':{}},'SARAH'),'SARAH (3)');
  for(const name of ['__proto__','Constructor','<Sarah>','a','Sarah\u200b'])assert.throws(()=>guestName(name));
});
