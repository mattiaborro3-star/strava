import { runningGearId } from '../shared/strava-shoes.js';

const string = value => typeof value === 'string' ? value.trim().slice(0, 160) : '';
export async function collectStravaGear(activities, token, fetcher = fetch) {
  const ids = [...new Set(activities.map(runningGearId).filter(Boolean))];
  const gear = [];
  const failures = [];
  // One bounded request per unique shoe attached to a running activity.
  // Never query equipment IDs supplied independently by a browser.
  const signal = AbortSignal.timeout(8000);
  let cursor = 0;
  async function worker() {
    while (cursor < ids.length && !signal.aborted) {
      const id = ids[cursor++];
      try {
        const response = await fetcher(`https://www.strava.com/api/v3/gear/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` }, signal });
        if (!response.ok) throw new Error('gear_unavailable');
        const g = await response.json();
        if (g.id !== id || typeof g.distance !== 'number' || !Number.isFinite(g.distance) || g.distance < 0) throw new Error('invalid_gear');
        gear.push({ id, name: string(g.name), brand: string(g.brand_name), model: string(g.model_name), distanceKm: g.distance / 1000 });
      } catch {
        failures.push(id);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, ids.length) }, worker));
  failures.push(...ids.slice(cursor));
  return { gear, gearUnavailable: failures };
}
