// The thrown dagger's path. Targeting is not physics (you always reach what you aim at), but the flight is shaped
// as if gravity acted: a parabola crossed at a steady rate, so it slows going up and speeds up coming down.
const SHORTEST = .7, PACE = 90, LONGEST = 2;          // seconds; world units per second added to the shortest

// how high the path must rise above the straight line for the given gravity, and how long a flight that high takes
export function naturalFlight(distance, gravity) {
  const time = Math.min(2, SHORTEST + distance / PACE);
  return {time, lift: gravity * time * time / 8};
}
// a path raised to get over something takes longer, as a higher throw would
export const flightTime = (lift, time, gravity) => Math.min(LONGEST, Math.max(time, Math.sqrt(8 * lift / gravity)));

export function arcPoint(from, to, u, lift) {
  const p = from.clone().lerp(to, u);
  p.y += 4 * u * (1 - u) * lift;
  return p;
}
