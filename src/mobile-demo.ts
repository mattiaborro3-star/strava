// Test fixtures only, isolated from the real API. Never imported by main.tsx.
import {buildFreePlan, dateAfter, localDate} from '../shared/race-plan.js';
import {cleanAccountState} from '../shared/account-state.js';

export function demoFetch(){
  const today=localDate();
  const athlete={id:1,firstname:'Atleta',lastname:'Demo'};
  const goal={targetDistance:'10K',daysPerWeek:3,raceDate:dateAfter(55,today),targetTimeOrPace:'',maxHr:190,focus:'Resistenza',coachProfile:{weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,easyPace:'6:00',recent10kMinutes:50,referenceEffort:'race',referenceDate:today,recoveryPattern:'normal'}};
  const races=[{id:'race_demo_1',name:'10 km di primavera',date:dateAfter(40,today),distance:'10K',target:'50:00',priority:'B'},{id:'race_demo_2',name:'Mezza maratona',date:dateAfter(83,today),distance:'Mezza maratona',target:'1h50',priority:'A'}];
  let revision=1;
  let state=cleanAccountState({goalConfig:goal,trainingPlan:buildFreePlan(goal,[],today),calendarPlanKey:'free',races});
  const activities=[8.1,10.2,6.4,9.3,12.2,5.1,8.5,10.5].map((km,i)=>{
    const moving_time=Math.round(km*(305+i*6));
    return {id:'demo-run-'+i,name:['Corsa facile','Progressivo','Corsa serale','Fondo lento','Lungo domenicale','Corsa del mattino','Allenamento al parco','10 km'][i],start_date:dateAfter(-1-i*3,today)+'T12:00:00Z',distance:km*1000,moving_time,average_speed:km*1000/moving_time,average_heartrate:145+i*3,average_cadence:84+i%3,total_elevation_gain:20+i*4,type:'Run',gear_id:'demo-shoe'};
  });
  const total={distance:activities.reduce((n,a)=>n+a.distance,0),moving_time:activities.reduce((n,a)=>n+a.moving_time,0),elevation_gain:activities.reduce((n,a)=>n+a.total_elevation_gain,0),count:activities.length};
  const runTotals={recent_run_totals:total,ytd_run_totals:total,all_run_totals:total};
  const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  return async(input:any,init:any={})=>{
    const url=new URL(typeof input==='string'?input:input.url,location.origin);
    if(url.origin!==location.origin)return reply({error:'Solo dati dimostrativi.'},403);
    if(url.pathname==='/api/strava/status')return reply({connected:true,athlete});
    if(url.pathname==='/api/account/state'){
      if(init.method==='POST'){
        const data=JSON.parse(init.body);
        if(data.revision!==revision)return reply({error:'Revisione non corrispondente.'},409);
        state=cleanAccountState(data.state);revision++;
      }
      return reply({athleteId:String(athlete.id),state,revision});
    }
    if(url.pathname==='/api/strava/activities')return reply({athlete,activities,runTotals,gear:[{id:'demo-shoe',name:'Scarpe demo',brand:'RunCoach',model:'Demo',distanceKm:342.5}]});
    return reply({error:'Questa azione è disponibile soltanto nella versione reale.'},403);
  };
}
