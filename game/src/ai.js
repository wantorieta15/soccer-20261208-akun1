// ai.js — the brains of the other 9 players: pressing, covering, running
// into space, and the goalkeeper. Every decision is a pure function of the
// world plus the match RNG, so replays stay deterministic. Difficulty
// scales how often the AI rethinks, how fast it runs and how true it shoots.
import { FORMATION, PITCH } from './config.js';
import { clamp, dist } from './physics.js';

// Where a player should stand when the play is elsewhere: its formation
// anchor, shifted toward the ball — attack when we have it, cover when not.
export function anchorFor(player, ball, hasBall) {
  const f = FORMATION[player.slot];
  const mirror = player.team === 1;
  const ax = PITCH.x + PITCH.w * (mirror ? 1 - f.x : f.x);
  const ay = PITCH.y + PITCH.h * f.y;
  const shift = hasBall ? 0.22 : 0.12; // push up the pitch with the ball
  const dir = player.team === 0 ? 1 : -1;
  const bx = clamp(ball.x, PITCH.x, PITCH.x + PITCH.w);
  const blend = 0.3 + shift;
  return {
    x: ax * (1 - blend) + (ax + dir * (bx - ax) * 0.35) * blend,
    y: ay * 0.7 + clamp(ball.y, PITCH.y + 30, PITCH.y + PITCH.h - 30) * 0.3,
  };
}

// Goalkeeper: hold the line, track the ball, dive at the shot.
export function keeperMove(world, keeper) {
  const ball = world.ball;
  const ownGoalX = keeper.team === 0 ? PITCH.x + 14 : PITCH.x + PITCH.w - 14;
  const cy = PITCH.y + PITCH.h / 2;
  const ballComing = keeper.team === 0 ? ball.vx < -60 : ball.vx > 60;
  const ballNear = keeper.team === 0
    ? ball.x < PITCH.x + 260
    : ball.x > PITCH.x + PITCH.w - 260;
  let tx = ownGoalX;
  // Track the ball's line fully when it is close (a half-hearted 0.45
  // blend leaves the keeper 30+ px off a wide shot); shade toward the
  // centre only while the ball is far away.
  let ty = ballNear ? ball.y : cy + (ball.y - cy) * 0.45;
  let sprint = false;
  if (ballComing && ballNear && ball.z < 80) {
    // Dive at the interception point.
    const t = Math.abs((ownGoalX - ball.x) / (ball.vx || 1));
    tx = ownGoalX;
    ty = clamp(ball.y + ball.vy * t, PITCH.y + 20, PITCH.y + PITCH.h - 20);
    sprint = true;
  }
  return { mx: clamp((tx - keeper.x) / 40, -1, 1), my: clamp((ty - keeper.y) / 40, -1, 1), sprint };
}

// Outfield AI, re-decided every thinkTicks: press the carrier, hold shape,
// or burst into space when a teammate has the ball.
export function outfieldMove(world, player, rng) {
  const diff = world.difficulty;
  const ball = world.ball;
  const myTeamHasIt = ball.owner && ball.owner.team === player.team;
  const iAmClosest = world.closestToBall[player.team] === player;
  const oppHasIt = ball.owner && ball.owner.team !== player.team;

  // Think in bursts: keep the last decision until the think timer lapses.
  // Except on a loose ball: a cached anchor plan held for up to thinkTicks
  // after the ball goes loose is what made teammates look passive while it
  // rolled free, so a loose ball always forces a fresh decision now.
  if (ball.owner === null) player.think = 0;
  if (player.think > 0) {
    player.think--;
    return player.plan;
  }
  player.think = diff.thinkTicks + rng.int(0, 4);

  let tx;
  let ty;
  let sprint = false;
  if (ball.owner === player) {
    // I have the ball: dribble at the goal, picking a lane through the defence.
    const goalX = player.team === 0 ? PITCH.x + PITCH.w : PITCH.x;
    const goalY = PITCH.y + PITCH.h / 2;
    // Fresh decision (this branch only runs when the think timer lapsed):
    // pick a new lane through the defence.
    player.lane = rng.range(-56, 56);
    tx = goalX;
    ty = goalY + player.lane;
    sprint = dist(player.x, player.y, goalX, goalY) > 200;
  } else if (ball.owner === null && iAmClosest) {
    // Loose ball: chase it.
    tx = ball.x;
    ty = ball.y;
    sprint = dist(player.x, player.y, ball.x, ball.y) > 130;
  } else if (oppHasIt && (iAmClosest || dist(player.x, player.y, ball.owner.x, ball.owner.y) < 110)) {
    // Press the carrier, aiming a step ahead of them. The closest player
    // always presses; a second defender joins when already near the ball.
    const c = ball.owner;
    tx = c.x + c.vx * 0.25;
    ty = c.y + c.vy * 0.25;
    sprint = true;
  } else if (myTeamHasIt && player.role !== 'GK') {
    // Make a run: push toward the opponent goal, away from the carrier.
    const anchor = anchorFor(player, ball, true);
    const dir = player.team === 0 ? 1 : -1;
    tx = clamp(anchor.x + dir * 90, PITCH.x + 30, PITCH.x + PITCH.w - 30);
    ty = clamp(anchor.y + (player.slot % 2 === 0 ? -70 : 70), PITCH.y + 30, PITCH.y + PITCH.h - 30);
    sprint = rng.chance(0.3);
  } else {
    const anchor = anchorFor(player, ball, false);
    tx = anchor.x;
    ty = anchor.y;
  }

  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  const plan = d < 6
    ? { mx: 0, my: 0, sprint: false }
    : { mx: dx / d, my: dy / d, sprint };
  player.plan = plan;
  return plan;
}

// When the AI has the ball: pass to the most open teammate, or shoot when
// the goal is close and the angle is good. Returns an action or null.
export function aiWithBall(world, player, rng) {
  const diff = world.difficulty;
  const goalX = player.team === 0 ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2;
  const dGoal = dist(player.x, player.y, goalX, goalY);
  // How central the shooter is: 0 = straight at the goal, larger = wide.
  // (Absolute values so both teams, attacking opposite ways, read the same.)
  const angle = Math.atan2(Math.abs(player.y - goalY), Math.abs(goalX - player.x));

  // Shoot: close, central, and the keeper is not set — error grows with difficulty.
  if (dGoal < 190 && angle < 0.7 && rng.chance(0.35)) {
    const err = (rng.next() - 0.5) * 2 * diff.shotError;
    return { type: 'shoot', power: 0.55 + rng.next() * 0.45, tx: goalX, ty: goalY + err };
  }
  // Pass: only when pressed or when a teammate is clearly the better option.
  // A carrier under no pressure keeps dribbling; one being closed down moves it.
  let nearestOpp = 9999;
  for (const o of world.players) {
    if (o.team !== player.team) nearestOpp = Math.min(nearestOpp, dist(player.x, player.y, o.x, o.y));
  }
  const pressured = nearestOpp < 55;
  if (!pressured && !rng.chance(0.3)) return null;
  const mates = world.players.filter((p) => p.team === player.team && p !== player && p.role !== 'GK');
  let best = null;
  let bestScore = -1;
  for (const m of mates) {
    const forward = player.team === 0 ? m.x - player.x : player.x - m.x;
    if (forward < -20) continue; // no backward passes unless desperate
    let nearestToMate = 9999;
    for (const o of world.players) {
      if (o.team !== player.team) nearestToMate = Math.min(nearestToMate, dist(m.x, m.y, o.x, o.y));
    }
    const score = forward * 0.6 + nearestToMate + (m === world.controlled ? 120 : 0); // feed the human
    if (score > bestScore) { bestScore = score; best = m; }
  }
  if (best && rng.chance(0.8)) return { type: 'pass', tx: best.x, ty: best.y };
  return null;
}
