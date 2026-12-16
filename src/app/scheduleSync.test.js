import test from 'node:test';
import assert from 'node:assert/strict';
import { createScheduleSynchronizer } from './scheduleSync.js';
const slot=(id,angle=0)=>({cmd:'schedule',action:'set',id,angle});
test('unchanged snapshots send nothing, edits send only the changed slot',async()=>{
  const messages=[];
  const sync=createScheduleSynchronizer(async command=>messages.push(command));
  await sync.sync([slot(1),slot(2)]);
  await sync.sync([slot(1),slot(2)]);
  await sync.sync([slot(1,70),slot(2)]);
  assert.deepEqual(messages,[slot(1),slot(2),slot(1,70)]);
});
test('overlapping snapshots stay ordered and intermediate edits coalesce',async()=>{
  const messages=[];
  let release;
  const blocked=new Promise(resolve=>{release=resolve;});
  const sync=createScheduleSynchronizer(async command=>{
    messages.push(command);
    if(messages.length===1)await blocked;
  });
  const first=sync.sync([slot(1),slot(2)]);
  sync.sync([slot(1,10),slot(2)]);
  const latest=sync.sync([slot(1,70),slot(2)]);
  release();await Promise.all([first,latest]);
  assert.deepEqual(messages,[slot(1),slot(2),slot(1,70)]);
});
test('failed publishes are retried and reconnect invalidates the cache',async()=>{
  let fail=true;const messages=[];
  const sync=createScheduleSynchronizer(async command=>{
    if(fail){fail=false;throw Error('offline');}
    messages.push(command);
  });
  await assert.rejects(sync.sync([slot(1)]),/offline/);
  await sync.sync([slot(1)]);
  sync.reset();await sync.sync([slot(1)]);
  assert.deepEqual(messages,[slot(1),slot(1)]);
});
test('disconnect cancels remaining messages from the old connection',async()=>{
  const messages=[];let release;
  const blocked=new Promise(resolve=>{release=resolve;});
  const sync=createScheduleSynchronizer(async command=>{messages.push(command);await blocked;});
  const active=sync.sync([slot(1),slot(2)]);
  sync.reset();release();await active;
  assert.deepEqual(messages,[slot(1)]);
});
