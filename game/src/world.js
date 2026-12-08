// world.js — the match itself: state machine, possession, stamina,
// shooting, passing, tackling, the clock, the stats and the confetti.
// One tick of updateWorld is pure simulation: same world + same inputs
// always give the same next world, because every roll uses world.rng.
import {
  BALL_R, CONTROL_R, DIFFICULTIES, DRIBBLE_OFFSET, DRIBBLE_SPEED_MULT,
  FORMATION, GOAL_CELEBRATION_TICKS, KICKOFF_TICKS, LOW_STAMINA_SPEED,
  MATCH_SECONDS, PASS_HOP, PASS_SPEED, PITCH, PLAYER_R, SHOT_RISE_MAX,
  SHOT_SPEED_MAX, SHOT_SPEED_MIN, SPRINT_DRAIN_PER_SEC,
  SPRINT_MULT, STAMINA_REGEN_PER_SEC, STAMINA_SPRINT_FLOOR, TACKLE_R,
  TEAMS, TICK, WALK_SPEED,
} from './config.js';
import { makeRng } from './random.js';
import { aiWithBall, keeperMove, outfieldMove } from './ai.js';
import { clamp, dist, goalMouthBottom, goalMouthTop, separatePlayers, stepBall, stepPlayer } from './physics.js';

export function createMatch(homeIdx, awayIdx, diffIdx, seed) {
  const rng = makeRng(seed);
  const world = {
    rng,
    screen: 'kickoff', // kickoff | play | goal | fulltime
    home: TEAMS[homeIdx],
    away: TEAMS[awayIdx],
    difficulty: DIFFICULTIES[diffIdx],
    players: [],
    ball: { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0 },
    score: [0, 0],
    clockTicks: MATCH_SECONDS * 60,
    kickoffTeam: 0,
    stateTimer: KICKOFF_TICKS,
    goalScorer: null,
    goalTeam: 0,
    controlled: null,
    charge: 0,
    charging: false,
    stats: { shots: [0, 0], onTarget: [0, 0], possTicks: [0, 0] },
    particles: [],
    crowd: 0.25,
    tick: 0,
    paused: false,
    closestToBall: [null, null],
    result: null, // filled at full time: 'win' | 'draw' | 'lose' for team 0
  };
  for (let team = 0; team < 2; team++) {
    for (let slot = 0; slot < 5; slot++) {
      const f = FORMATION[slot];
      world.players.push({
        id: team * 5 + slot,
        team,
        slot,
        role: f.role,
        num: f.num,
        x: 0, y: 0, vx: 0, vy: 0, face: team === 0 ? 0 : Math.PI,
        stamina: 100,
        think: 0,
        decide: 0, // ticks until the AI may pass/shoot again with the ball
        plan: { mx: 0, my: 0, sprint: false },
        tackleCooldown: 0,
        controlled: false,
      });
    }
  }
  resetKickoff(world, 0);
  return world;
}

// Put all 10 players on their formation spots and the ball at the centre.
export function resetKickoff(world, kickingTeam) {
  world.kickoffTeam = kickingTeam;
  world.ball.x = PITCH.x + PITCH.w / 2;
  world.ball.y = PITCH.y + PITCH.h / 2;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.owner = null;
  for (const p of world.players) {
    const f = FORMATION[p.slot];
    const mirror = p.team === 1;
    const fx = mirror ? 1 - f.x : f.x;
    let x = PITCH.x + PITCH.w * fx;
    let y = PITCH.y + PITCH.h * f.y;
    if (p.role === 'FW' && p.team === kickingTeam) {
      // The kicking team's striker starts on the ball.
      x = PITCH.x + PITCH.w / 2 + (p.team === 0 ? -14 : 14);
      y = PITCH.y + PITCH.h / 2;
    }
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.face = p.team === 0 ? 0 : Math.PI;
    p.stamina = Math.min(100, p.stamina + 25);
    p.tackleCooldown = 0;
  }
  const striker = world.players.find((p) => p.team === kickingTeam && p.role === 'FW');
  world.ball.owner = striker;
  world.ball.lastTouch = kickingTeam;
  world.screen = 'kickoff';
  world.stateTimer = KICKOFF_TICKS;
  setControlled(world, world.players.find((p) => p.team === 0 && p.role === 'MF'));
}

export function setControlled(world, player) {
  if (world.controlled) world.controlled.controlled = false;
  world.controlled = player;
  if (player) player.controlled = true;
}

// The nearest outfield player to the ball on each team, recomputed per tick.
function updateClosest(world) {
  for (let team = 0; team < 2; team++) {
    let best = null;
    let bestD = Infinity;
    for (const p of world.players) {
      if (p.team !== team || p.role === 'GK') continue;
      const d = dist(p.x, p.y, world.ball.x, world.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    world.closestToBall[team] = best;
  }
}

function teamSpeed(world, player) {
  const team = player.team === 0 ? world.home : world.away;
  const rating = (team.attack + team.defense) / 2;
  let speed = WALK_SPEED * (0.92 + rating / 1000);
  if (player.role === 'GK') speed *= 0.92;
  if (player.role === 'FW') speed *= 1.04;
  if (player.stamina <= 0) speed *= LOW_STAMINA_SPEED;
  return speed;
}

function spendStamina(world, player, sprinting, moving) {
  if (sprinting && moving && player.stamina > 0) {
    player.stamina = Math.max(0, player.stamina - SPRINT_DRAIN_PER_SEC * TICK);
  } else {
    player.stamina = Math.min(100, player.stamina + STAMINA_REGEN_PER_SEC * TICK);
  }
}

function kickBall(world, player, tx, ty, speed, rise) {
  const dx = tx - world.ball.x;
  const dy = ty - world.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  world.ball.owner = null;
  world.ball.vx = (dx / d) * speed;
  world.ball.vy = (dy / d) * speed;
  world.ball.vz = rise;
  world.ball.lastTouch = player.team;
  world.ball.saveTried = false; // the keeper gets one save attempt per shot
  world.ball.x += (dx / d) * (PLAYER_R + BALL_R + 2);
  world.ball.y += (dy / d) * (PLAYER_R + BALL_R + 2);
}

function shootBall(world, player, power) {
  const goalX = player.team === 0 ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2;
  const err = (world.rng.next() - 0.5) * 2 * world.difficulty.shotError;
  const speed = SHOT_SPEED_MIN + (SHOT_SPEED_MAX - SHOT_SPEED_MIN) * power;
  // Loft the shot so it rises, peaks mid-flight and dips under the bar at
  // the line: vz is chosen from the flight time, not a fixed range, so a
  // shot from any distance lands just past the goal instead of over it.
  const dGoal = dist(player.x, player.y, goalX, goalY);
  const flightTime = dGoal / speed;
  const rise = Math.min(SHOT_RISE_MAX, 750 * flightTime * world.rng.range(0.85, 1.05));
  world.stats.shots[player.team]++;
  const onTarget = Math.abs(goalY + err - (PITCH.y + PITCH.h / 2)) < (goalMouthBottom() - goalMouthTop()) / 2;
  if (onTarget) world.stats.onTarget[player.team]++;
  kickBall(world, player, goalX, goalY + err, speed, rise);
}

function passBall(world, player, tx, ty) {
  kickBall(world, player, tx, ty, PASS_SPEED, PASS_HOP);
}

// A fast ball at the keeper's body is parried away (or not): the save
// chance is the difficulty's gkSave, so better keepers really save more.
function tryKeeperSave(world) {
  const ball = world.ball;
  if (ball.owner || ball.z > 70 || ball.saveTried) return;
  for (const p of world.players) {
    if (p.role !== 'GK') continue;
    const movingAtGoal = p.team === 0 ? ball.vx < -200 : ball.vx > 200;
    if (!movingAtGoal) continue;
    // Save window: 26 px around the keeper's body. (Was 20: at 600 px/s a
    // shot crosses a 20 px window in ~2 ticks, so the keeper almost never
    // got a roll at all and gkSave barely mattered — conversion ran 81%
    // Amateur / 65% Semi-Pro over 10 seeded demo matches. 26 px lets the
    // difficulty's save chance bite.)
    if (dist(p.x, p.y, ball.x, ball.y) > 26) continue;
    // One roll per shot, whichever way it goes.
    ball.saveTried = true;
    if (world.rng.chance(world.difficulty.gkSave)) {
      const dir = p.team === 0 ? 1 : -1;
      ball.vx = dir * Math.abs(ball.vx) * 0.45 + world.rng.range(-60, 60);
      ball.vy = (ball.y - p.y) * 4 + world.rng.range(-80, 80);
      ball.vz = 160;
      ball.x = p.x + dir * 22;
      ball.owner = null;
    }
  }
}

// A loose ball is picked up by the nearest player inside the control radius.
function tryPickup(world) {
  const ball = world.ball;
  if (ball.owner || ball.z > 10) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 340) return; // too hot to trap
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best && bestD < CONTROL_R + BALL_R) {
    ball.owner = best;
    ball.lastTouch = best.team;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
  }
}

// Defenders steal: automatic pressure for AI, and a committed tackle on X
// for the human-controlled defender standing on the carrier.
function tryTackles(world, input) {
  const ball = world.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  for (const p of world.players) {
    if (p.team === carrier.team || p.tackleCooldown > 0) continue;
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    if (d > TACKLE_R + 4 || ball.z > 8) continue;
    let steal = false;
    if (p.controlled && input && input.wasPressed('KeyX')) steal = world.rng.chance(0.65);
    else if (!p.controlled) steal = world.rng.chance(world.difficulty.tackle * 0.09);
    if (steal) {
      ball.owner = p;
      ball.lastTouch = p.team;
      p.tackleCooldown = 45;
      if (world.controlled && world.controlled.team === carrier.team) {
        setControlled(world, world.closestToBall[carrier.team]);
      }
    } else if (p.controlled && input && input.wasPressed('KeyX')) {
      p.tackleCooldown = 30; // whiffed tackle: a short recovery
    }
  }
}

function spawnConfetti(world, x, y) {
  const colors = ['#ffd23e', '#ff7a1a', '#ffffff', '#2f6df6', '#e63946', '#06d6a0'];
  for (let i = 0; i < 90; i++) {
    world.particles.push({
      x,
      y: y - 10,
      vx: world.rng.range(-160, 160),
      vy: world.rng.range(-320, -40),
      z: world.rng.range(0, 60),
      vz: world.rng.range(60, 240),
      color: world.rng.pick(colors),
      size: world.rng.range(3, 6),
      spin: world.rng.range(-6, 6),
      rot: world.rng.range(0, Math.PI * 2),
      life: world.rng.range(90, 170),
    });
  }
}

function updateParticles(world) {
  for (const pt of world.particles) {
    pt.x += pt.vx * TICK;
    pt.y += pt.vy * TICK;
    pt.z += pt.vz * TICK;
    pt.vz -= 900 * TICK;
    if (pt.z < 0) { pt.z = 0; pt.vz = 0; pt.vx *= 0.98; pt.vy *= 0.98; }
    pt.rot += pt.spin * TICK;
    pt.life--;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
}

function onGoal(world, scoringTeam, sounds) {
  world.score[scoringTeam]++;
  world.goalTeam = scoringTeam;
  const scorer = world.ball.lastTouch === scoringTeam
    ? world.players.find((p) => p.team === scoringTeam && p.role === 'FW')
    : null;
  world.goalScorer = scorer ? `${scorer.num} ${world.home && scoringTeam === 0 ? world.home.short : world.away.short}` : null;
  world.screen = 'goal';
  world.stateTimer = GOAL_CELEBRATION_TICKS;
  world.crowd = 1;
  const gx = scoringTeam === 0 ? PITCH.x + PITCH.w : PITCH.x;
  spawnConfetti(world, gx, PITCH.y + PITCH.h / 2);
  if (sounds) {
    sounds.cheer();
    sounds.whistle(1);
  }
}

function endMatch(world, sounds) {
  world.screen = 'fulltime';
  world.result = world.score[0] > world.score[1] ? 'win' : world.score[0] < world.score[1] ? 'lose' : 'draw';
  world.crowd = world.result === 'win' ? 0.9 : 0.3;
  if (sounds) sounds.whistle(3);
}

// One fixed tick. input is null in demo/attract mode (AI plays both sides).
export function updateWorld(world, input, sounds) {
  world.tick++;
  updateParticles(world);
  world.crowd = Math.max(0.22, world.crowd - 0.0012);
  for (const p of world.players) if (p.tackleCooldown > 0) p.tackleCooldown--;

  if (world.screen === 'kickoff') {
    world.stateTimer--;
    if (world.stateTimer <= 0) {
      world.screen = 'play';
      if (sounds) sounds.whistle(1);
    }
    return;
  }

  if (world.screen === 'goal') {
    world.stateTimer--;
    if (world.stateTimer <= 0) resetKickoff(world, 1 - world.goalTeam);
    return;
  }

  if (world.screen !== 'play') return;

  // The clock runs only while the ball is live.
  world.clockTicks--;
  if (world.clockTicks <= 0) {
    world.clockTicks = 0;
    endMatch(world, sounds);
    return;
  }

  const ball = world.ball;
  updateClosest(world);
  if (ball.owner) world.stats.possTicks[ball.owner.team]++;

  // --- the human-controlled player ---
  const me = world.controlled;
  if (me && input) {
    const mv = input.moveVector();
    const moving = mv.x !== 0 || mv.y !== 0;
    const wantSprint = input.sprinting && me.stamina > STAMINA_SPRINT_FLOOR;
    let speed = teamSpeed(world, me);
    if (ball.owner === me) speed *= DRIBBLE_SPEED_MULT;
    if (wantSprint) speed *= SPRINT_MULT;
    if (world.charging) speed *= 0.55;
    stepPlayer(me, mv.x, mv.y, speed, TICK);
    spendStamina(world, me, wantSprint && moving, moving);

    // Q cycles control to the next teammate toward the ball.
    if (input.wasPressed('KeyQ')) {
      const mates = world.players
        .filter((p) => p.team === 0 && p.role !== 'GK' && p !== me)
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
      if (mates.length > 0) setControlled(world, mates[0]);
    }

    if (ball.owner === me) {
      // Hold Space to charge the shot, release to fire.
      if (input.shootHeld && !world.charging) {
        world.charging = true;
        world.charge = 0;
      }
      if (world.charging) {
        world.charge = Math.min(1, world.charge + TICK / 0.7);
        if (!input.shootHeld) {
          shootBall(world, me, 0.35 + world.charge * 0.65);
          world.charging = false;
          world.charge = 0;
          if (sounds) sounds.kick(0.4 + world.charge);
        }
      }
      // X passes to the best teammate; a mouse click passes toward the click.
      const click = input.takeClick();
      if (input.wasPressed('KeyX') || click) {
        let target = null;
        if (click && click.x > PITCH.x && click.x < PITCH.x + PITCH.w && click.y > PITCH.y && click.y < PITCH.y + PITCH.h) {
          const mates = world.players.filter((p) => p.team === 0 && p !== me);
          let bestD = Infinity;
          for (const m of mates) {
            const d = dist(m.x, m.y, click.x, click.y);
            if (d < bestD) { bestD = d; target = m; }
          }
          if (!target || bestD > 280) {
            passBall(world, me, click.x, click.y);
            if (sounds) sounds.kick(0.3);
          }
        }
        if (!click || (target && dist(target.x, target.y, click ? click.x : 0, click ? click.y : 0) <= 280)) {
          if (!target) {
            const action = aiWithBall(world, me, world.rng);
            if (action && action.type === 'pass') {
              const mates = world.players.filter((p) => p.team === 0 && p !== me && p.role !== 'GK');
              let bestD = Infinity;
              for (const m of mates) {
                const d = dist(m.x, m.y, action.tx, action.ty);
                if (d < bestD) { bestD = d; target = m; }
              }
            }
          }
          if (target) {
            passBall(world, me, target.x + target.vx * 0.2, target.y + target.vy * 0.2);
            if (sounds) sounds.kick(0.3);
          }
        }
      }
    }
  }

  // --- everyone else: AI (in demo mode the human side is AI too) ---
  for (const p of world.players) {
    if (p === me && input) continue;
    if (p.tackleCooldown > 0) p.tackleCooldown--;
    if (p.decide > 0) p.decide--;
    const mv = p.role === 'GK' ? keeperMove(world, p) : outfieldMove(world, p, world.rng);
    let speed = teamSpeed(world, p) * world.difficulty.speed;
    if (ball.owner === p) speed *= DRIBBLE_SPEED_MULT;
    if (mv.sprint && p.stamina > STAMINA_SPRINT_FLOOR) speed *= SPRINT_MULT;
    stepPlayer(p, mv.mx, mv.my, speed, TICK);
    spendStamina(world, p, mv.sprint, mv.mx !== 0 || mv.my !== 0);
    // The carrier decides what to do with the ball only every ~24 ticks:
    // holding it and dribbling between decisions is what builds a move.
    if (ball.owner === p && p.decide <= 0) {
      const action = aiWithBall(world, p, world.rng);
      p.decide = 22 + world.rng.int(0, 12);
      if (action) {
        if (action.type === 'shoot') {
          shootBall(world, p, action.power);
          if (sounds) sounds.kick(action.power);
        } else {
          passBall(world, p, action.tx, action.ty);
          if (sounds) sounds.kick(0.3);
        }
      }
    }
  }

  // --- the ball ---
  if (ball.owner) {
    const c = ball.owner;
    const fx = Math.cos(c.face);
    const fy = Math.sin(c.face);
    ball.x = c.x + fx * DRIBBLE_OFFSET;
    ball.y = c.y + fy * DRIBBLE_OFFSET;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    // The ball rides ahead of its carrier, so without this the carrier
    // could dribble it across the goal line into the net (a phantom goal):
    // keep the owned ball inside the pitch, sliding along the line.
    ball.x = clamp(ball.x, PITCH.x + BALL_R, PITCH.x + PITCH.w - BALL_R);
    ball.y = clamp(ball.y, PITCH.y + BALL_R, PITCH.y + PITCH.h - BALL_R);
    // The carrier's facing follows their movement.
    if (Math.abs(c.vx) > 4 || Math.abs(c.vy) > 4) c.face = Math.atan2(c.vy, c.vx);
  } else {
    const scored = stepBall(ball, TICK);
    if (scored) {
      onGoal(world, scored === 'home' ? 0 : 1, sounds);
      return;
    }
    tryKeeperSave(world);
    tryPickup(world);
  }
  tryTackles(world, input);
  separatePlayers(world.players);

  // Auto-switch control to the teammate closest to the ball when the
  // other team takes it, so the human is always in the play.
  if (input && ball.owner && ball.owner.team === 1 && world.controlled) {
    const best = world.closestToBall[0];
    if (best && best !== world.controlled && dist(best.x, best.y, ball.x, ball.y) < dist(world.controlled.x, world.controlled.y, ball.x, ball.y) - 40) {
      setControlled(world, best);
    }
  }
  if (input && !ball.owner) {
    const best = world.closestToBall[0];
    if (best && best !== world.controlled) setControlled(world, best);
  }
}

// Clock text, "02:47".
export function clockText(world) {
  const s = Math.ceil(world.clockTicks / 60);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// A stable, round-numbered snapshot of the simulation for determinism tests:
// two runs with the same seed and inputs must produce the same string.
export function worldSnapshot(world) {
  const round3 = (v) => Math.round(v * 1000) / 1000;
  return JSON.stringify({
    tick: world.tick,
    screen: world.screen,
    score: world.score,
    clockTicks: world.clockTicks,
    ball: {
      x: round3(world.ball.x), y: round3(world.ball.y), z: round3(world.ball.z),
      vx: round3(world.ball.vx), vy: round3(world.ball.vy),
      owner: world.ball.owner ? world.ball.owner.id : null,
    },
    players: world.players.map((p) => ({
      id: p.id, x: round3(p.x), y: round3(p.y),
      vx: round3(p.vx), vy: round3(p.vy), stamina: round3(p.stamina),
    })),
    stats: world.stats,
    particles: world.particles.length,
  });
}
