import * as THREE from 'three';

const V = () => new THREE.Vector3();
export const BEND = .75;              // model units: below this the cloak lies down along the surface

// Cloak trail logic. It runs after the upper body (body.js) and only follows it: the body decides how low it is,
// and here the rest of the cloak turns down and trails along the surface. A short chain of points follows behind, held to whatever is underneath, so that the cloak goes round
// corners after the body does, and swings round when you turn back.
const LINKS = 9, LINK = .25;          // world units
const CURVE = .85, STRETCH = 1, FLATTEN = 2.8;       // radius of the turn, how much the trailing part draws out, and how far
                                      // down the cloak it takes to be pressed flat (much less creases it), in model units
export const HOVER = .3;              // the clear space kept between the surface and the cloak, in world units

export function createCloakTrail(cloak, floor) {
  const chain = Array.from({length: LINKS}, () => ({p: V(), n: V()}));
  const local = chain.map(() => ({p: V(), n: V()}));
  const step = V(), c = V(), n = V(), t = V(), front = V(), side = V(), inverse = new THREE.Quaternion(), scale = V();
  const arc = CURVE * Math.PI / 2;
  let amount = 0, fresh = true, held = false, unit = 1, phase = 0;
  const ref = V(), axis = V();

  // how far to lower the body so that the turn ends on the surface
  const dip = BEND - CURVE - floor;

  // where a vertex resting at (x, y, z) goes, in the cloak's own space
  function spine(x, y, z, out) {
    const s = BEND - y, wide = 1 + Math.min(1, s / 2.2) * .25, ground = .07 - Math.min(0, z) * .16;
    const lie = THREE.MathUtils.smoothstep(s, 0, FLATTEN);
    if (s < arc) {
      const a = s / CURVE;
      c.set(0, BEND - CURVE * Math.sin(a), -CURVE * (1 - Math.cos(a)));
      front.set(0, -Math.sin(a), Math.cos(a));
      side.set(1, 0, 0);
    } else {
      // along the chain, this far behind the point under the body
      let d = (CURVE + (s - arc) * STRETCH) * unit, i = 1;
      while (i < LINKS - 1 && d > LINK) { d -= LINK; i++; }
      const from = local[i - 1], to = local[i], u = d / LINK;
      c.lerpVectors(from.p, to.p, u);
      n.lerpVectors(from.n, to.n, u).normalize();
      t.subVectors(to.p, from.p).normalize();
      front.copy(n).negate();
      side.crossVectors(front, t).normalize();
    }
    // towards the hem it lifts off and ripples, a little as it does when falling
    const tail = Math.min(1, Math.max(0, (s - arc) / 2));
    c.addScaledVector(front, -tail * tail * (.2 + .13 * Math.sin(phase - s * 3.2 + Math.abs(x) * 1.6)));
    // flatten front to back, and keep it just above the surface
    out.copy(c).addScaledVector(side, x * (1 + (wide - 1) * lie)).addScaledVector(front, z * (1 - lie) - ground * lie);
  }

  // foot: the point under the body. under(point) finds the surface there. heading: the way you face.
  // on: standing on something. crouch: 0..1, how low the upper body is; the cloak is draped by the same amount.
  function update(dt, {on, crouch, foot, up, heading, under, still}) {
    amount = crouch || 0;
    phase += dt * 6;
    // letting go: the trail keeps the shape it had relative to the body while it fades (see place), and is laid
    // out afresh next time
    held = on && amount >= .02;
    if (!held) { fresh = true; return; }
    // a still pose has no history: the trail is laid out from scratch, and gone over until it settles
    if (still) { fresh = true; phase = 0; }
    for (let pass = still ? 5 : 1; pass > 0; pass--) { lay(foot, up, heading, under); fresh = false; }
  }

  function lay(foot, up, heading, under) {
    chain[0].p.copy(foot); chain[0].n.copy(up);
    for (let i = 1; i < LINKS; i++) {
      const link = chain[i], before = chain[i - 1];
      if (fresh) { link.p.copy(before.p).addScaledVector(heading, -LINK); link.n.copy(before.n); }
      step.subVectors(link.p, before.p);
      if (step.lengthSq() < 1e-6) step.copy(heading).negate();
      // cloth does not fold back on itself: each link bends only so far from the one before, so that after a
      // turn the trail swings round gradually
      step.normalize();
      if (i === 1) ref.copy(heading).negate(); else ref.subVectors(before.p, chain[i - 2].p).normalize();
      const bend = ref.angleTo(step), most = i === 1 ? .25 : .27;
      if (bend > most) {
        axis.crossVectors(ref, step);
        if (axis.lengthSq() < 1e-6) axis.copy(before.n);
        step.copy(ref).applyAxisAngle(axis.normalize(), most);
      }
      link.p.copy(before.p).addScaledVector(step, LINK);
      const s = under(link.p);
      if (s) { link.p.copy(s.at); link.n.copy(s.n); } else link.n.copy(before.n);
      // putting it on the surface must not draw the cloth out
      if (link.p.distanceTo(before.p) > LINK) link.p.sub(before.p).setLength(LINK).add(before.p);
    }
  }

  // the chain as the cloak sees it; call once the body is placed for this frame
  function place() {
    cloak.updateWorldMatrix(true, false);
    cloak.getWorldQuaternion(inverse).invert();
    unit = cloak.getWorldScale(scale).x;
    if (held) chain.forEach((link, i) => {
      cloak.worldToLocal(local[i].p.copy(link.p).addScaledVector(link.n, HOVER));
      local[i].n.copy(link.n).applyQuaternion(inverse);
    });
  }
  const reset = () => { amount = 0; fresh = true; };
  return {update, reset, place, spine, dip, get amount() { return amount; }};
}
