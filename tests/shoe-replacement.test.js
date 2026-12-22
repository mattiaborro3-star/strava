import test from 'node:test';
import assert from 'node:assert/strict';
import {REPLACEMENT_CATALOG,recommendReplacement,recentIndependentTraining,initialReplacementProfile,independentRaceOptions,cleanReplacementProfile} from '../shared/shoe-replacement.js';
import {MARKET_CHECKED} from '../shared/shoe-market.js';

test('market catalog has 27 unique exact models, photos and price references',()=>{
 assert.equal(REPLACEMENT_CATALOG.length,27);
 assert.equal(new Set(REPLACEMENT_CATALOG.map(s=>s.id)).size,27);
 assert.equal(MARKET_CHECKED,'22/12/2026');
 for(const s of REPLACEMENT_CATALOG){
  assert.ok(s.market.min>0&&s.market.max>=s.market.min);
  for(const key of ['priceSource','imageSource'])assert.match(s.market[key],/^https:\/\//);
 }
});
test('five unique suitable road replacements, excludes original model and keeps variety',()=>{
 let r=recommendReplacement({current:'HOKA Clifton 10',weeklyKm:32,usualRuns:3,longestKm:16,goal:'half',ageYears:31,weightKg:75});
 assert.equal(r.choices.length,5);assert.ok(r.choices.every(s=>s.id!=='hoka-clifton-10'&&s.surface==='road'&&s.uses.includes('daily')));
 assert.ok(new Set(r.choices.map(s=>s.brand)).size>=3);
 assert.match(r.advice,/escluso il modello attuale/);assert.match(r.advice,/Età e peso/);
 assert.ok(r.context.includes('Mezza maratona'));
});
test('long goals and regular volume change priority without prescribing a shoe by age or weight',()=>{
 const base={surface:'road',use:'daily'};
 const plain=recommendReplacement(base);const marathon=recommendReplacement({...base,goal:'marathon',longestKm:22,weeklyKm:50,usualRuns:4});
 assert.ok(marathon.choices.every(s=>s.uses.includes('long')));
 assert.notDeepEqual(plain.choices.map(s=>s.id),marathon.choices.map(s=>s.id));
 assert.deepEqual(recommendReplacement({...base,ageYears:25,weightKg:60}).choices.map(s=>s.id),recommendReplacement({...base,ageYears:72,weightKg:100}).choices.map(s=>s.id));
 const comfort=recommendReplacement({...base,load:'comfort',ageYears:72,weightKg:100});
 assert.equal(comfort.choices[0].feel,'soft');
});
test('constraints stay hard, and fewer results are honest, never fill with unrelated models',()=>{
 const r=recommendReplacement({surface:'road',use:'daily',support:'guided',width:'wide',budget:160});
 assert.ok(r.choices.length<5&&r.choices.length>0);
 assert.ok(r.choices.every(s=>s.support==='guided'&&s.wide&&s.market.max<=160));
 assert.match(r.warning,/meno di cinque/);
 const impossible=recommendReplacement({surface:'trail',support:'guided',width:'wide',budget:100});
 assert.equal(impossible.choices.length,0); assert.match(impossible.warning,/Nessuna/);
});
test('daily trail and dedicated road race have five suitable candidates',()=>{
 assert.equal(recommendReplacement({surface:'trail',use:'daily'}).choices.length,5);
 assert.equal(recommendReplacement({surface:'road',use:'race'}).choices.length,5);
});
test('whitelisted manual inputs, rejects Strava records before reading metrics and shoe names',()=>{
 const forbiddenShoe={id:'shoe_1',stravaGearId:'g123',get brand(){throw Error('Strava shoe read')},get model(){throw Error('Strava model read')}};
 const options=independentRaceOptions([
 {id:'race_1',name:'Mezza test',distance:'Mezza maratona',date:'2027-03-21'},
 {id:'race_2',source:'strava',get distance(){throw Error('Strava race read')},date:'2027-03-21'},
 {id:'race_3',name:'Old',distance:'10K',date:'2026-01-01'}],'2026-12-22');
 assert.equal(options.length,1);
 const q=initialReplacementProfile({ageYears:31,weightKg:75,weeklyKm:32,usualRuns:3,longestKm:16},options,[forbiddenShoe]);
 assert.equal(q.current,'');assert.equal(q.goal,'half');assert.equal(q.weeklyKm,32);
 assert.equal(initialReplacementProfile({},options,[{id:'shoe_2',brand:'Brooks',model:'Ghost 17'},forbiddenShoe]).current,'Brooks Ghost 17');
 const tainted={surface:'road',get activities(){throw Error('history read')},get stravaGear(){throw Error('gear read')}};
 assert.deepEqual(recommendReplacement(tainted),recommendReplacement({surface:'road'}));
 assert.equal(cleanReplacementProfile({weeklyKm:'',weightKg:'',ageYears:12}).weightKg,null);
});

test('recent load uses only independent activities, all four weekly buckets and no double count',()=>{
 const today='2026-12-22';
 const entries=['2026-12-22','2026-12-15','2026-12-08','2026-12-01'].map((d,i)=>({id:'manual_'+i,start_date:d+'T10:00:00Z',distance:10000,moving_time:3600}));
 const strava={id:'manual_999',source:'strava',stravaId:123,get distance(){throw Error('Strava distance accessed')},get start_date(){throw Error('Strava date accessed')}};
 assert.deepEqual(recentIndependentTraining([...entries,entries[0],strava],today),{weeklyKm:10,usualRuns:1,longestKm:10,count:4});
 assert.equal(recentIndependentTraining(entries.slice(0,3),today),null);
 assert.deepEqual(recentIndependentTraining([...entries,{...entries[0],id:'manual_new',distance:12000}],today),{weeklyKm:13,usualRuns:1.3,longestKm:12,count:5});
});
