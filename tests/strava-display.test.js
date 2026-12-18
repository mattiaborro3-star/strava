import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanStravaRunTotals,activityDisplayPoints,paceLabel} from '../shared/strava-display.js';
import {collectStravaRunTotals} from '../server/strava-stats.js';
import {cleanAccountState} from '../shared/account-state.js';

const totals={recent_run_totals:{count:2,distance:3400,moving_time:1000,elevation_gain:0,secret:'none'},ytd_run_totals:{count:0,distance:0,moving_time:0,elevation_gain:0},all_ride_totals:{count:30}};
test('official run totals are forwarded without local aggregation or non-run data',()=>{
 const t=cleanStravaRunTotals(totals);
 assert.deepEqual(t.recent_run_totals,{count:2,distance:3400,moving_time:1000,elevation_gain:0});
 assert.equal(t.ytd_run_totals.distance,0);
 assert.equal(t.all_ride_totals,undefined);
 assert.equal(cleanStravaRunTotals({recent_run_totals:'',all_run_totals:{distance:'bad'}}),null);
 assert.deepEqual(cleanStravaRunTotals({recent_run_totals:{count:0}}),{recent_run_totals:{count:0,distance:null,moving_time:null,elevation_gain:null}});
});
test('chart preserves individual raw activity metrics, converts units, ignores independent data',()=>{
 const a={id:'strava_1',stravaId:'1',start_date:'2026-03-01T10:00:00Z',distance:5000,average_speed:4,average_heartrate:160,total_elevation_gain:40,moving_time:1500};
 const b={id:'strava_2',stravaId:'2',start_date:'2026-03-02T10:00:00Z',distance:8000,average_speed:null,average_heartrate:0,total_elevation_gain:null};
 const local={...a,id:'manual_1',stravaId:undefined};
 const input=[b,local,a];
 const rows=activityDisplayPoints(input,20);
 assert.deepEqual(rows.map(x=>x.id),['1','2']);
 assert.deepEqual(rows.map(x=>x.km),[5,8]);
 assert.equal(paceLabel(rows[0].pace),'4:10');assert.equal(rows[1].pace,null);assert.equal(rows[1].hr,null);assert.equal(rows[1].elevation,null);
 assert.equal(activityDisplayPoints(input,1)[0].id,'2');
 assert.equal(paceLabel(null),'—');
 assert.equal(cleanAccountState({activities:[a,b,local]}).activities.length,1);
});
test('official stats request is bounded, validates identity, and fails safely',async()=>{
 const r=await collectStravaRunTotals('123','test-token',async(url,options)=>{
   assert.equal(url,'https://www.strava.com/api/v3/athletes/123/stats');
   assert.equal(options.headers.Authorization,'Bearer test-token');
   assert.ok(options.signal);return Response.json(totals);
 });
 assert.equal(r.runTotals.recent_run_totals.count,2);assert.equal(r.runTotalsUnavailable,false);
 assert.deepEqual(await collectStravaRunTotals('123','token',async()=>Response.json({}, {status:403})),{runTotals:null,runTotalsUnavailable:true});
 assert.deepEqual(await collectStravaRunTotals('../../wrong','token',()=>{throw Error('must not fetch')}),{runTotals:null,runTotalsUnavailable:true});
});

import {officialPeriodPace,officialPeriodRange,dateRangeBounds,filterActivitiesInRange} from '../shared/strava-display.js';
import {activityQuery} from '../server/strava-range.js';
test('period pace uses official distance and moving time, not latest run or averages of averages',()=>{
 assert.equal(paceLabel(officialPeriodPace({distance:50000,moving_time:15000})),'5:00');
 assert.equal(paceLabel(officialPeriodPace({distance:10000,moving_time:2700})),'4:30');
 for(const total of [null,{}, {distance:0,moving_time:100},{distance:5000,moving_time:null},{distance:5000,moving_time:0}])assert.equal(officialPeriodPace(total),null);
});
test('preset and custom range dates are inclusive, reject invalid dates, and filter without modifying activities',()=>{
 const now=new Date(2026,11,18,12);
 assert.deepEqual(officialPeriodRange('recent_run_totals',now),{from:'2026-11-21',to:'2026-12-18'});
 assert.deepEqual(officialPeriodRange('ytd_run_totals',now),{from:'2026-01-01',to:'2026-12-18'});
 assert.equal(officialPeriodRange('all_run_totals',now),null);
 const range={from:'2026-12-02',to:'2026-12-02'},b=dateRangeBounds(range.from,range.to);
 assert.equal(b.after,b.start/1000-1);assert.equal(b.before,b.end/1000);
 assert.equal(dateRangeBounds('2026-02-30','2026-03-04'),null);
 assert.equal(dateRangeBounds('2026-12-04','2026-12-03'),null);
 const a=[{id:1,start_date:new Date(b.start-1).toISOString()},{id:2,start_date:new Date(b.start).toISOString()},{id:3,start_date:new Date(b.end-1).toISOString()},{id:4,start_date:new Date(b.end).toISOString()}];
 assert.deepEqual(filterActivitiesInRange(a,range).map(x=>x.id),[2,3]);assert.equal(a.length,4);
});
test('upstream range is bounded to one page and rejects malformed timestamps',()=>{
 const v=activityQuery('1704067199','1706745600');
 assert.equal(v.rangeOnly,true);assert.equal(v.params.get('page'),'1');assert.equal(v.params.get('per_page'),'100');
 assert.equal(activityQuery(null,null).rangeOnly,false);
 assert.equal(activityQuery('123',null),null);assert.equal(activityQuery('123','122'),null);assert.equal(activityQuery('123','x'),null);
});
