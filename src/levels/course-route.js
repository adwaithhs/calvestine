// How the autoplay goes round the course, visiting each thing in the checklist.
export function* route(bot) {
  const {S, P, V, say, hold} = bot;
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

  // keys held until something happens, for at most `secs`
  function* until(done, x, y, jump, secs = 6) {
    let i = 0;
    for (; i < secs * 60 && !done(); i++) { hold(x, y, jump); yield; }
    if (i >= secs * 60 && secs > 2) bot.missed();
  }
  const wait = secs => until(() => false, 0, 0, false, secs);
  // turn the view (and so which way is forward) a little at a time
  function* face(yaw, pitch = .2) {
    for (let i = 0; i < 40 && Math.abs(angle(yaw - bot.M.heading())) > .02; i++) {
      S.yaw += angle(yaw - bot.M.heading()) * .16; S.pitch += (pitch - S.pitch) * .16; hold(); yield;
    }
    S.yaw += angle(yaw - bot.M.heading());
  }
  function* walkTo(x, z, secs = 8) {
    const to = () => Math.atan2(x - P.x, z - P.z);
    if (S.ground && !onFloor()) { yield* surge(0, 0); yield* until(onFloor, 0, 0); }   // get down first
    yield* face(to());
    for (let i = 0; i < secs * 60 && Math.hypot(x - P.x, z - P.z) > 1; i++) {
      S.yaw += angle(to() - bot.M.heading()) * .2; hold(0, 1); yield;
    }
    if (Math.hypot(x - P.x, z - P.z) > 1.5) bot.missed();
  }
  function* surge(x, y, jump = false) { hold(x, y, jump); bot.jump(); yield; }
  const onFloor = () => S.ground && S.up.y > .99;
  function* blink(point, normal, mesh) {
    mesh ||= bot.colliders.find(m => {
      if (m.userData.convex) return;
      const l = m.worldToLocal(point.clone()), h = m.userData.half;
      return Math.abs(l.x) < h.x + .1 && Math.abs(l.y) < h.y + .1 && Math.abs(l.z) < h.z + .1 && h.x < 100;
    }) || bot.colliders.find(m => m.userData.half.x > 100);
    bot.blink(mesh, point, normal);
    yield* until(() => !bot.busy(), 0, 0);
    yield* wait(.8);
  }
  function* blinkDragon(type) {
    for (const m of bot.dragon.parts) {
      const middle = m.localToWorld(m.userData.center.clone()), top = middle.clone();
      top.y += m.userData.half.y * .5;
      const up = V(0, 1, 0).applyQuaternion(m.getWorldQuaternion(m.quaternion.clone()).invert());
      const a = bot.arrival(m, top, up);
      if (a.type !== type) continue;
      bot.launch(a);
      yield* until(() => !bot.busy(), 0, 0);
      yield* wait(1.2);
      return;
    }
  }

  say('Walk'); yield* wait(.5); yield* walkTo(0, -54);
  say('Surge onto the steps'); yield* surge(0, 1); yield* until(onFloor, 0, 1);
  say('Over the steps'); yield* walkTo(0, -30.5); yield* wait(.4);
  say('Surge across the gap'); yield* face(0); yield* surge(0, 1); yield* until(() => S.ground && P.z > -17, 0, 1, true, 3);
  yield* wait(.4);
  say('Surge again in mid-air'); yield* face(Math.PI / 2); yield* surge(0, 0); yield* until(() => S.vel.y < 2, 0, 0, false, 1); yield* surge(0, 1);
  yield* until(onFloor, 0, 1, false, 3);

  say('Up the tower'); yield* walkTo(0, 0); yield* face(0);
  yield* until(() => S.up.z < -.99 && P.y > 5, 0, 1); yield* wait(.5);
  say('Over the top'); yield* until(() => onFloor() && P.z > 7, 0, 1); yield* wait(.6);
  say('Down the far wall, head first'); yield* until(() => S.up.z > .99 && P.y < 11, 0, 1); yield* wait(.8);
  say('Round onto the next wall'); yield* until(() => S.up.x > .99 && P.z < 10, 1, 0); yield* wait(.6);
  say('Back over the top'); yield* until(() => onFloor() && P.y > 17, 0, -1); yield* wait(.4);
  say('Glide off the tower'); yield* face(Math.atan2(-21 - P.x, -2 - P.z), .35); yield* surge(0, 1, true);
  yield* until(() => onFloor() || Math.hypot(-21 - P.x, -2 - P.z) < 6, 0, 1, true, 8);
  yield* until(onFloor, 0, 0);

  say('Into an inner corner'); yield* walkTo(-20, 2); yield* face(0);
  yield* until(() => S.up.z < -.99 && P.y > 4, 0, 1); yield* wait(.4);
  yield* until(() => S.up.x > .99, 1, 0); yield* wait(.6);
  say('Push off'); yield* surge(0, 0); yield* until(onFloor, 0, 0);

  say('Up and under the overhang'); yield* walkTo(-18, -14); yield* walkTo(-34, -18); yield* walkTo(-34, -36); yield* walkTo(-22, -34); yield* face(0);
  yield* until(() => S.up.y < -.99 && P.z < -27, 0, 1); yield* wait(1);
  say('Drop'); yield* surge(0, 0); yield* until(onFloor, 0, 0);

  say('Glide into the tall wall'); yield* walkTo(-12, -30); yield* walkTo(-8, -10); yield* walkTo(-8, 30); yield* walkTo(2, 40); yield* walkTo(16, 40); yield* face(Math.PI / 2);
  yield* surge(0, 1, true); yield* until(() => S.ground && !onFloor(), 0, 1, true, 4); yield* wait(.3);
  yield* until(() => P.y > 8, 0, 1); yield* wait(.5);
  say('Push off'); yield* surge(0, 0); yield* until(onFloor, 0, 0);

  say('Up a slope'); yield* walkTo(12, -30, 12); yield* walkTo(20, -49); yield* face(0);
  yield* until(() => P.z > -34, 0, 1); yield* wait(.8);

  say('Blink to the landing pad'); yield* face(.4); yield* blink(V(36, 2, 8), V(0, 1, 0));
  say('Blink onto a wall'); yield* blink(V(31, 12, 40), V(1, 0, 0));
  say('Blink onto the dragon'); yield* blinkDragon('RIDE');
  say('Blink to cling to it'); yield* blinkDragon('CLING');
  say('Blink into mid-air');
  bot.blink(bot.colliders.find(m => m.userData.half.x > 100), V(-20, 0, -10), V(0, 1, 0));
  yield* until(() => false, 0, 0, false, .35); bot.cut(); yield* until(onFloor, 0, 0);
  yield* wait(1);
}
