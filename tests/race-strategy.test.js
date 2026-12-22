import test from 'node:test';
import assert from 'node:assert/strict';
import {strategyDistance,parseStrategyTarget,inferRaceTarget,initialRaceStrategy,cleanRaceStrategy,computeRaceStrategy,clockText,racePaceText,raceChecklist,raceDayGuidance} from '../shared/race-strategy.js';
import {cleanAccountState} from '../shared/account-state.js';
import {setRaceCoachGoal,setRaceCoachPlan} from '../shared/coach-workspace.js';

const settings=(target=6300,pacing='even',mode='time')=>({mode,target,pacing,checked:[]});
const race={id:'race_1',name:'Mezza test',distance:'Mezza maratona',date:'2027-03-21',target:'1h45',plan:null};
test('strategy uses official race distances and does not invent a trail distance',()=>{
  assert.equal(strategyDistance('5K'),5);assert.equal(strategyDistance('10K'),10);
  assert.equal(strategyDistance('Mezza maratona'),21.0975);assert.equal(strategyDistance('Maratona'),42.195);
  assert.equal(strategyDistance('Trail'),null);assert.equal(strategyDistance('50 km trail'),null);
});
test('time and explicitly selected pace inputs are validated',()=>{
  for(const text of ['1h45','1h 45m','1:45:00','105:00','105 min'])assert.equal(parseStrategyTarget(text,'time',21.0975),6300);
  assert.equal(parseStrategyTarget('45:00','time',10),2700);
  assert.equal(parseStrategyTarget('4:58/km','pace',21.0975),298);
  assert.equal(parseStrategyTarget('5:00','pace',21.0975),300);
  for(const bad of ['','-1:45','1h99','1:45:99','0:00','4:00','abc','123h'])assert.equal(parseStrategyTarget(bad,'time',21.0975),null);
  for(const bad of ['0:00','1:30','30:00','1:45:00','5:60'])assert.equal(parseStrategyTarget(bad,'pace',21.0975),null);
});
test('existing race goal prefills when unambiguous and leaves ambiguous pace/time blank',()=>{
  assert.deepEqual(inferRaceTarget('1:45',21.0975),{mode:'time',target:6300});
  assert.deepEqual(inferRaceTarget('2:15',21.0975),{mode:'time',target:8100});
  assert.deepEqual(inferRaceTarget('sotto 1h45',21.0975),{mode:'time',target:6300});
  assert.deepEqual(inferRaceTarget('4:58/km',21.0975),{mode:'pace',target:298});
  assert.equal(inferRaceTarget('4:58',21.0975),null);
  assert.equal(initialRaceStrategy({...race,strategy:settings(null)}).target,null);
});
test('half marathon exact time, target average and finish include last partial kilometre',()=>{
  const plan=computeRaceStrategy(race.distance,settings());
  assert.equal(plan.rows.length,22);assert.equal(plan.rows.at(-1).km,21.0975);
  assert.equal(plan.rows.at(-1).seconds,6300);assert.equal(racePaceText(plan.average),'4:59');
  assert.equal(clockText(plan.total),'1:45:00');assert.equal(plan.firstHalf,3150);
  assert.equal(plan.keyRows.at(-1).finish,true);
});
test('controlled pacing keeps same exact target and is a mild negative split',()=>{
  const plan=computeRaceStrategy(race.distance,settings(6300,'controlled'));
  assert.ok(plan.phases[0].pace>plan.average&&plan.phases[2].pace<plan.average);
  assert.ok(Math.abs(plan.phases[0].pace/plan.average-1.02)<1e-10);
  assert.equal(plan.rows.at(-1).seconds,6300);assert.equal(plan.firstHalf+plan.secondHalf,6300);
  assert.ok(plan.secondHalf<plan.firstHalf);
  const integrated=plan.phases.reduce((v,p)=>v+(p.to-p.from)*p.pace,0);
  assert.ok(Math.abs(integrated-6300)<1e-8);
});
test('all road distances and both pacing modes end once, without drift or nonmonotone splits',()=>{
  for(const distance of ['5K','10K','Mezza maratona','Maratona'])for(const pacing of ['even','controlled']){
    const plan=computeRaceStrategy(distance,settings(300,pacing,'pace'));
    assert.equal(plan.total,Math.round(strategyDistance(distance)*300));
    assert.equal(plan.rows.filter(row=>row.finish).length,1);
    assert.equal(plan.rows.at(-1).seconds,plan.total);
    assert.ok(plan.rows.every((r,i,rows)=>i===0||r.km>rows[i-1].km&&r.seconds>rows[i-1].seconds));
  }
});
test('trail and unset goals still receive a checklist and effort-based guidance but no time splits',()=>{
  assert.equal(computeRaceStrategy('Trail',settings()),null);
  assert.ok(raceChecklist('Trail').some(x=>x.id==='trail-kit'));
  assert.match(raceDayGuidance('Trail').start,/sforzo/);
  assert.equal(computeRaceStrategy('Mezza maratona',settings(null)),null);
});
test('cloud sanitation preserves only whitelisted independent strategy fields',()=>{
  const state=cleanAccountState({races:[{...race,strategy:{...settings(6300,'controlled'),checked:['bib','bib','trail-kit','unknown'],stravaData:{secret:'must-not-persist'}}}]});
  assert.deepEqual(state.races[0].strategy,{mode:'time',target:6300,pacing:'controlled',checked:['bib']});
  assert.ok(!JSON.stringify(state).includes('must-not-persist'));
  assert.deepEqual(cleanRaceStrategy({mode:'pace',target:300,pacing:'controlled',checked:['trail-kit','bib']},'Trail'),{mode:'time',target:null,pacing:'even',checked:['trail-kit','bib']});
  assert.equal(cleanRaceStrategy({target:Infinity},race.distance).target,null);
});
test('two races have separate strategy settings; coach changes preserve them',()=>{
  const r1={...race,strategy:settings()};const r2={...race,id:'race_2',strategy:settings(6600)};
  const races=[r1,r2];
  const updated=setRaceCoachGoal(races,r1.id,{daysPerWeek:3},{});
  assert.deepEqual(updated[0].strategy,r1.strategy);assert.deepEqual(updated[1].strategy,r2.strategy);
  assert.deepEqual(setRaceCoachPlan(updated,r1.id,null)[0].strategy,r1.strategy);
  assert.equal(r1.target,'1h45');
});
test('display formatting carries rounded seconds to next minute and hour',()=>{
  assert.equal(clockText(3599.8),'1:00:00');assert.equal(racePaceText(299.8),'5:00');
});
