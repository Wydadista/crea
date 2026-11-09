const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../src/model');
test('stingers use clip end and skip all internal joined cuts', () => {
  const clips = [
    {id:'a',track:0,start:0,in:0,out:10,groupId:'joined'},
    {id:'b',track:0,start:10,in:10,out:20,groupId:'joined'},
    {id:'c',track:0,start:20,in:20,out:30,groupId:'joined'},
    {id:'d',track:0,start:30,in:0,out:10},
  ];
  const p = {clips};
  for (const at of [0,5,10,19.99,20,29.99,30]) assert.equal(T.stingerPosition(p,at,0),30);
  assert.equal(T.stingerPosition(p,35,0),40);
  assert.equal(T.stingerPosition(p,1,0,['d']),40);
  assert.equal(T.stingerPosition(p,35,0,['a']),30);
  assert.throws(()=>T.stingerPosition(p,0,1),/Seleziona/);
  assert.equal(T.stingerPosition({clips:[]},5,0),0);
  for (const c of clips) delete c.groupId;
  assert.equal(T.stingerPosition(p,5,0),10);
  assert.equal(T.stingerPosition(p,10,0),10);
  assert.equal(T.stingerPosition(p,15,0),20);
  clips[3].start=50;
  assert.equal(T.stingerPosition(p,45,0),30);
});
