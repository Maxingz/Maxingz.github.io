import { steps } from './timers.js?v=f444b060a4cb';
export { steps };
const [on, approach, feed, lock, off, reset] = steps;
export const period = reset.at;
export const finish = feed.at + (feed.to - approach.to) / feed.speed;
export const home = (feed.to - reset.to) / reset.speed;
export const pitch = 3 * 2.5; // Three large-grid cells between adjacent connectors.

export function state(t) {
  // The saved rig is at full stroke. Start in a running loop just as 14 starts 9.
  const lap = Math.floor(t / period);
  const local = t - lap * period;
  const active = steps.find(s => s.at > local);
  const timeLeft = active.at - local;
  const last = steps[(steps.indexOf(active) + steps.length - 1) % steps.length];
  let piston, phase;
  if (local < approach.at) {
    piston = Math.max(reset.to, feed.to - local * reset.speed);
    phase = local < home ? 'return' : local < on.at ? 'home' : 'build';
  } else if (local < feed.at) {
    piston = Math.min(approach.to, reset.to + (local - approach.at) * approach.speed);
    phase = piston < approach.to ? 'approach' : 'contact';
  } else {
    piston = Math.min(feed.to, approach.to + (local - feed.at) * feed.speed);
    phase = local < finish ? 'feed' : local < lock.at ? 'hold' : local < off.at ? 'lock' : 'release';
  }
  const merge = local < on.at || local >= off.at ? off.merge : on.merge;
  const locked = local < feed.at || local >= lock.at ? lock.lock : feed.lock;
  // 7.3 m of commanded travel plus 0.2 m of assumed seating at the three-cell pitch.
  const travel = feed.to - approach.to;
  const travelNow = local <= feed.at ? 0 :
    piston - approach.to + (pitch - travel) * Math.min(1, local - feed.at);
  const depth = lap * pitch + travelNow;
  const segments = lap + Number(local >= finish);
  return { active, timeLeft, last, piston, phase, merge, locked, depth, segments, lap, local };
}

// Advance in simulated seconds, integrating across speed boundaries even on a slow frame.
const rates = [[on.at,2], [approach.at-1,2.5], [approach.at+1,1], [feed.at,2],
  [finish,5], [lock.at,48], [period,2]];
export function speedAt(t, speed) {
  return Number(speed) || rates.find(([until]) => t % period < until)[1];
}
export function advance(t, seconds, speed) {
  if (Number(speed)) return t + seconds * Number(speed);
  while (seconds > 0) {
    const local = t % period;
    const [until, rate] = rates.find(([limit]) => local < limit);
    const span = (until - local) / rate;
    if (seconds <= span) return t + seconds * rate;
    seconds -= span;
    t = t - local + until;
  }
  return t;
}
