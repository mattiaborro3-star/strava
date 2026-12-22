import test from 'node:test';
import assert from 'node:assert/strict';
import {SHOE_CATALOG,SHOE_CATALOG_DATE} from '../shared/shoe-catalog.js';
import {adviseShoes,checkShoeCondition,rotationAdvice,cleanShoeQuery} from '../shared/shoe-advisor.js';

test('curated catalog has unique models, secure official source links and no invented durability per model',()=>{
  assert.equal(SHOE_CATALOG.length,new Set(SHOE_CATALOG.map(s=>s.id)).size);
  assert.ok(new Set(SHOE_CATALOG.map(s=>s.brand)).size>=6);
  assert.equal(SHOE_CATALOG_DATE,'22/12/2026');
  for(const s of SHOE_CATALOG){
    assert.match(s.source,/^https:\/\//);
    assert.ok(!('lifespanKm' in s));
    assert.ok(s.price===null||typeof s.price==='number'&&s.price>0);
  }
});
test('finder respects use, terrain, confirmed wide fit, support and budget without widening constraints',()=>{
  const q={surface:'road',use:'daily',width:'wide',support:'guided',budget:160,feel:'soft'};
  const r=adviseShoes(q);
  assert.ok(r.choices.length>0);
  assert.ok(r.choices.every(s=>s.wide&&s.support==='guided'&&s.surface==='road'&&s.price<=160&&s.uses.includes('daily')));
  assert.ok(r.choices.some(s=>s.caveat));
  const impossible=adviseShoes({surface:'trail',use:'race',width:'wide',budget:100,plate:'carbon'});
  assert.equal(impossible.choices.length,0);
  assert.notEqual(impossible.blocked,'');
});
test('road race carbon choice never includes trainers or noncarbon shoes',()=>{
  const r=adviseShoes({surface:'road',use:'race',plate:'carbon'});
  assert.ok(r.choices.length>0);
  assert.ok(r.choices.every(s=>s.plate==='carbon'&&s.uses.includes('race')));
  assert.ok(adviseShoes({surface:'road',use:'daily',budget:100}).choices.every(s=>s.price!==null&&s.price<=100));
});
test('daily runner may choose a trainer without assuming a preference or requiring carbon',()=>{
  const r=adviseShoes({surface:'road',use:'daily'});
  assert.ok(r.choices.length>=4);
  assert.ok(r.choices.some(s=>s.price===null));
  assert.ok(r.choices.every(s=>s.plate==='none'));
  assert.ok(adviseShoes({surface:'trail',use:'long'}).choices.every(s=>s.surface==='trail'));
});
test('catalog advice ignores injected activity history and gear payloads',()=>{
  const q={surface:'road',use:'daily',budget:160};
  const tainted={...q,activity_history:[{distance:999999}],stravaGear:{id:'g1',brand:'Secret model'},athleteId:123,age:99,weight:100};
  assert.deepEqual(adviseShoes(tainted),adviseShoes(q));
  assert.deepEqual(cleanShoeQuery(tainted),cleanShoeQuery(q));
  assert.equal(cleanShoeQuery({use:'daily',plate:'carbon'}).plate,'any');
});
test('physical condition overrides mileage and missing data never claims the pair is safe',()=>{
  assert.equal(checkShoeCondition({km:'30',damaged:true}).level,'stop');
  assert.equal(checkShoeCondition({km:'30',deformed:true}).level,'stop');
  assert.equal(checkShoeCondition({km:'100',sole:true}).level,'check');
  assert.equal(checkShoeCondition({km:'799'}).level,'watch');
  assert.equal(checkShoeCondition({km:'800'}).level,'check');
  assert.equal(checkShoeCondition({}).level,'unknown');
  assert.equal(checkShoeCondition({km:'-1'}).level,'invalid');
});
test('rotation uses only user-declared roles; a daily shoe can serve multiple road uses',()=>{
  const pairs={daily:'Paio A',speed:'Paio B'};
  assert.equal(rotationAdvice({use:'speed',pairs}).shoe,'Paio B');
  assert.equal(rotationAdvice({use:'long',pairs:{daily:'Paio A'}}).shoe,'Paio A');
  assert.equal(rotationAdvice({surface:'trail',use:'race',pairs}).shoe,null);
  assert.equal(rotationAdvice({surface:'trail',use:'race',pairs:{trail:'Paio C'}}).shoe,'Paio C');
});
