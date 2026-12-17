import test from 'node:test';
import assert from 'node:assert/strict';
import { dateAfter, preparationWindow, datedWeeks, assignPlanDates } from '../shared/race-plan.js';

test('calendar uses exact inclusive interval and partial final week',()=>{
  const window=preparationWindow('2026-12-27','2026-12-17');
  assert.equal(window.remainingDays,10);
  assert.equal(window.calendarDays,11);
  assert.equal(window.weeks,2);
  assert.equal(window.fullWeeks,1);
  assert.equal(window.extraDays,4);
  const schedule=datedWeeks(window);
  assert.deepEqual(schedule.map(w=>w.dates.length),[7,4]);
  assert.equal(schedule[0].dates[0],'2026-12-17');
  assert.equal(schedule.at(-1).dates.at(-1),'2026-12-27');
  assert.deepEqual(datedWeeks(window,2),[schedule[1]]);
});
test('today is a valid one-day plan; empty, past and invalid dates are rejected',()=>{
  assert.equal(preparationWindow('2026-12-17','2026-12-17').calendarDays,1);
  assert.throws(()=>preparationWindow('2026-12-16','2026-12-17'),/passata/);
  assert.throws(()=>preparationWindow('','2026-12-17'),/non valida/);
  assert.throws(()=>preparationWindow('2027-02-29','2026-12-17'),/non valida/);
  assert.throws(()=>preparationWindow('2030-01-01','2026-12-17'),/due anni/);
});
test('calendar is exact over daylight saving, leap days and year changes',()=>{
  assert.equal(preparationWindow('2027-03-30','2027-03-24').calendarDays,7);
  assert.equal(dateAfter(2,'2028-02-28'),'2028-03-01');
  assert.equal(dateAfter(1,'2026-12-31'),'2027-01-01');
});
test('AI plans must cover every date, including rest, and calendar labels are deterministic',()=>{
  const schedule=datedWeeks(preparationWindow('2026-12-25','2026-12-17'));
  const mock={weeks:schedule.map(w=>({weekNumber:w.weekNumber,workouts:w.dates.map(()=>({type:'Riposo',day:'incorrect'}))}))};
  const dated=assignPlanDates(mock,schedule);
  assert.equal(dated.weeks[0].workouts[0].date,'2026-12-17');
  assert.equal(dated.weeks.at(-1).workouts.at(-1).date,'2026-12-25');
  assert.notEqual(dated.weeks[0].workouts[0].day,'incorrect');
  assert.equal(dated.weeks.flatMap(w=>w.workouts).length,9);
  mock.weeks[1].workouts.push({type:'Riposo'});
  assert.throws(()=>assignPlanDates(mock,schedule),/esattamente/);
  assert.throws(()=>assignPlanDates({weeks:[mock.weeks[0]]},schedule),/esattamente/);
});
