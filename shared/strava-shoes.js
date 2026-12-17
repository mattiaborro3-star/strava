export const isRunningActivity = a => ['Run', 'TrailRun', 'VirtualRun'].includes(a?.sport_type || a?.type);
export const runningGearId = a => isRunningActivity(a) && typeof a.gear_id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(a.gear_id) ? a.gear_id : null;
export const stravaShoeId = id => `strava-gear_${id}`;
export const nonnegative = value => {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
};
const unique = activities => [...new Map(activities.map(a => [String(a.stravaId || a.id), a])).values()];
export function mergeStravaShoes(previous, activities, gear = [], now = new Date().toISOString()) {
  const result = new Map(previous.map(s => [s.id, s]));
  const details = new Map(gear.map(g => [g.id, g]));
  const byGear = new Map();
  for (const activity of unique(activities)) {
    const id = runningGearId(activity);
    if (!id) continue;
    const date = typeof activity.start_date === 'string' ? activity.start_date.slice(0,10) : null;
    const previousDate = byGear.get(id);
    byGear.set(id, previousDate && (!date || previousDate < date) ? previousDate : date);
  }
  for (const [gearId, date] of byGear) {
    const id = stravaShoeId(gearId);
    const old = result.get(id);
    const g = details.get(gearId);
    const validKm = typeof g?.distanceKm === 'number' && Number.isFinite(g.distanceKm) && g.distanceKm >= 0;
    const firstObserved = old?.firstObserved && (!date || old.firstObserved < date) ? old.firstObserved : date;
    result.set(id, {
      ...old, id, stravaGearId: gearId,
      brand: g?.brand || old?.brand || '',
      model: g?.model || old?.model || '',
      stravaName: g?.name || old?.stravaName || '',
      firstObserved, lifespanKm: old?.lifespanKm || 700,
      stravaKm: validKm ? g.distanceKm : old?.stravaKm ?? null,
      stravaUpdatedAt: validKm ? now : old?.stravaUpdatedAt || null,
      stravaStale: !validKm
    });
  }
  return [...result.values()];
}
export function shoeTitle(shoe) {
  return [shoe.brand, shoe.model].filter(Boolean).join(' ') || shoe.stravaName || (shoe.stravaGearId ? `Scarpa Strava (${shoe.stravaGearId})` : 'Scarpa');
}
export function shoeMileage(shoe, activities) {
  const assigned = unique(activities).filter(a => a.shoeId === shoe.id || (shoe.stravaGearId && a.stravaId && runningGearId(a) === shoe.stravaGearId));
  const sum = list => list.reduce((n, a) => n + nonnegative(a.distance) / 1000, 0);
  if (!shoe.stravaGearId) {
    return { totalKm: nonnegative(shoe.initialKm ?? shoe.km) + sum(assigned), stravaKm: null, localKm: 0, partial: false };
  }
  // The official equipment total already contains all Strava runs. Only
  // separately logged local runs may add to that total.
  const official = typeof shoe.stravaKm === 'number' && Number.isFinite(shoe.stravaKm);
  const localKm = sum(assigned.filter(a => !a.stravaId));
  const partialKm = sum(assigned.filter(a => a.stravaId && runningGearId(a) === shoe.stravaGearId));
  const stravaKm = official ? nonnegative(shoe.stravaKm) : partialKm;
  return { totalKm: stravaKm + localKm, stravaKm, localKm, partial: !official };
}
