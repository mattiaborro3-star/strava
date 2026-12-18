import { cleanStravaRunTotals } from '../shared/strava-display.js';

// Official athlete stats are forwarded for display, not computed from activities.
// The API only includes activities visible to Everyone. Restriction or failure
// of this endpoint must never prevent displaying the authenticated user's runs.
export async function collectStravaRunTotals(athleteId,token,fetcher=fetch){
  const id=String(athleteId||'');
  if(!/^\d+$/.test(id)||!token)return {runTotals:null,runTotalsUnavailable:true};
  try{
    const response=await fetcher(`https://www.strava.com/api/v3/athletes/${id}/stats`,{
      headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(8000)
    });
    if(!response.ok)return {runTotals:null,runTotalsUnavailable:true};
    const runTotals=cleanStravaRunTotals(await response.json());
    return {runTotals,runTotalsUnavailable:!runTotals};
  }catch{return {runTotals:null,runTotalsUnavailable:true};}
}
