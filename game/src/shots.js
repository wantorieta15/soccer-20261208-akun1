// shots.js — deterministic screenshot setups for ?shot=.
// Each preset arranges a real world state with plain numbers (no random
// calls beyond the match RNG, which is re-seeded first), then the normal
// render code draws it — so every screenshot is a true render of the game.
//   ?shot=menu      title screen with team + difficulty select
//   ?shot=kickoff   0-0, ball on the spot, KICK OFF banner
//   ?shot=play      2-1, 01:34 left, striker driving at the box
//   ?shot=goal      3-1, GOAL! banner, confetti, crowd on its feet
//   ?shot=fulltime  3-2 final whistle, result + stats panel
import { FIXED_SEED, GOAL_CELEBRATION_TICKS, PITCH } from './config.js';
import { createMatch, resetKickoff } from './world.js';

function setPlayer(world, team, slot, x, y) {
  const p = world.players.find((q) => q.team === team && q.slot === slot);
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  return p;
}

export function applyShotPreset(name, diffIdx) {
  const world = createMatch(0, 1, diffIdx, FIXED_SEED);
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;

  if (name === 'kickoff') {
    world.screen = 'kickoff';
    world.stateTimer = 60;
    return world;
  }

  if (name === 'play') {
    resetKickoff(world, 0);
    world.screen = 'play';
    world.score = [2, 1];
    world.clockTicks = 94 * 60; // 01:34 left
    world.stats.shots = [7, 4];
    world.stats.onTarget = [4, 2];
    world.stats.possTicks = [5400, 3600];
    // Striker driving at the box, ball at his feet, two defenders closing.
    const fw = setPlayer(world, 0, 4, PITCH.x + PITCH.w - 260, cy + 40);
    fw.face = 0;
    world.ball.owner = fw;
    setPlayer(world, 1, 1, PITCH.x + PITCH.w - 200, cy - 30);
    setPlayer(world, 1, 2, PITCH.x + PITCH.w - 210, cy + 90);
    setPlayer(world, 1, 0, PITCH.x + PITCH.w - 30, cy + 26); // keeper set
    setPlayer(world, 0, 3, PITCH.x + PITCH.w - 380, cy - 60);
    world.crowd = 0.55;
    return world;
  }

  if (name === 'goal') {
    resetKickoff(world, 0);
    world.screen = 'goal';
    world.stateTimer = GOAL_CELEBRATION_TICKS - 40;
    world.score = [3, 1];
    world.goalTeam = 0;
    world.clockTicks = 47 * 60; // 00:47 left
    world.stats.shots = [11, 5];
    world.stats.onTarget = [7, 3];
    world.stats.possTicks = [6100, 4200];
    world.crowd = 1;
    // Ball in the net, scorer wheeling away, confetti already in the air.
    world.ball.owner = null;
    world.ball.x = PITCH.x + PITCH.w + 14;
    world.ball.y = cy - 20;
    world.ball.z = 0;
    world.ball.vx = 30;
    world.ball.vy = 0;
    const fw = setPlayer(world, 0, 4, PITCH.x + PITCH.w - 120, cy + 60);
    fw.face = Math.PI / 2;
    setPlayer(world, 1, 0, PITCH.x + PITCH.w - 24, cy + 40);
    for (let i = 0; i < 70; i++) {
      world.particles.push({
        x: PITCH.x + PITCH.w - world.rng.range(0, 260),
        y: cy + world.rng.range(-140, 140),
        vx: world.rng.range(-60, 60),
        vy: world.rng.range(-30, 30),
        z: world.rng.range(20, 120),
        vz: world.rng.range(-40, 40),
        color: world.rng.pick(['#ffd23e', '#ff7a1a', '#ffffff', '#2f6df6', '#e63946', '#06d6a0']),
        size: world.rng.range(3, 6),
        spin: world.rng.range(-6, 6),
        rot: world.rng.range(0, Math.PI * 2),
        life: 150,
      });
    }
    return world;
  }

  if (name === 'fulltime') {
    resetKickoff(world, 0);
    world.screen = 'fulltime';
    world.result = 'win';
    world.score = [3, 2];
    world.clockTicks = 0;
    world.stats.shots = [12, 9];
    world.stats.onTarget = [7, 5];
    world.stats.possTicks = [6200, 5400];
    world.crowd = 0.85;
    // A quiet final scene: players spread across the pitch.
    setPlayer(world, 0, 4, cx + 120, cy - 40);
    setPlayer(world, 1, 4, cx - 90, cy + 70);
    world.ball.owner = null;
    world.ball.x = cx;
    world.ball.y = cy;
    return world;
  }

  return world; // 'menu' and anything unknown: plain kickoff state
}
