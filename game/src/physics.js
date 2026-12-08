// physics.js — pure movement: players, the ball, walls, posts, goals.
// Every function here is deterministic: same state in, same state out.
// Nothing in this file reads input, time or randomness.
import {
  BALL_BOUNCE, BALL_FRICTION, BALL_GRAVITY, BALL_R, GOAL_DEPTH,
  GOAL_MOUTH, PITCH, PLAYER_R, POST_R, TICK,
} from './config.js';

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Move one player toward a velocity target with simple acceleration.
export function stepPlayer(p, mx, my, speed, dt) {
  const targetVx = mx * speed;
  const targetVy = my * speed;
  const k = 1 - Math.pow(0.0001, dt); // frame-rate independent easing
  p.vx += (targetVx - p.vx) * k;
  p.vy += (targetVy - p.vy) * k;
  p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER_R, PITCH.x + PITCH.w - PLAYER_R);
  p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER_R, PITCH.y + PITCH.h - PLAYER_R);
  if (Math.abs(p.vx) > 4 || Math.abs(p.vy) > 4) p.face = Math.atan2(p.vy, p.vx);
}

// Push two overlapping players apart so the pack never collapses into one dot.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// The goal mouth, centred on the pitch's left/right edge.
export function goalMouthTop() {
  return PITCH.y + (PITCH.h - GOAL_MOUTH) / 2;
}

export function goalMouthBottom() {
  return goalMouthTop() + GOAL_MOUTH;
}

function inMouth(y) {
  return y >= goalMouthTop() && y <= goalMouthBottom();
}

// Step the ball one tick. Returns 'home' when team 0 scores (ball crossed
// the RIGHT line, team 1's goal), 'away' when team 1 scores, else null.
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vz -= BALL_GRAVITY * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    if (ball.vz < -140) ball.vz = -ball.vz * 0.35; // small bounce
    else ball.vz = 0;
  }
  const damp = Math.pow(BALL_FRICTION, dt / TICK);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.abs(ball.vx) < 2) ball.vx = 0;
  if (Math.abs(ball.vy) < 2) ball.vy = 0;

  const top = PITCH.y + BALL_R;
  const bottom = PITCH.y + PITCH.h - BALL_R;
  const left = PITCH.x + BALL_R;
  const right = PITCH.x + PITCH.w - BALL_R;

  // Top / bottom walls always bounce.
  if (ball.y < top) { ball.y = top; ball.vy = Math.abs(ball.vy) * BALL_BOUNCE; }
  if (ball.y > bottom) { ball.y = bottom; ball.vy = -Math.abs(ball.vy) * BALL_BOUNCE; }

  // Goal posts: small circles at the mouth corners that deflect the ball.
  for (const px of [PITCH.x, PITCH.x + PITCH.w]) {
    for (const py of [goalMouthTop(), goalMouthBottom()]) {
      const dx = ball.x - px;
      const dy = ball.y - py;
      const d = Math.hypot(dx, dy);
      const min = BALL_R + POST_R;
      if (d > 0.01 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = px + nx * min;
        ball.y = py + ny * min;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx * BALL_BOUNCE;
          ball.vy -= 2 * dot * ny * BALL_BOUNCE;
        }
      }
    }
  }

  // Left / right lines: a goal when the ball crosses inside the mouth,
  // otherwise the wall bounces it back.
  if (ball.x < left) {
    if (inMouth(ball.y) && ball.z < 26) return 'away';
    ball.x = left;
    ball.vx = Math.abs(ball.vx) * BALL_BOUNCE;
  }
  if (ball.x > right) {
    if (inMouth(ball.y) && ball.z < 26) return 'home';
    ball.x = right;
    ball.vx = -Math.abs(ball.vx) * BALL_BOUNCE;
  }
  // The net stops a scored ball a little past the line (goal check above
  // already fired, so this only shapes the celebration bounce).
  if (ball.x < PITCH.x - GOAL_DEPTH) { ball.x = PITCH.x - GOAL_DEPTH; ball.vx = Math.abs(ball.vx) * 0.4; }
  if (ball.x > PITCH.x + PITCH.w + GOAL_DEPTH) { ball.x = PITCH.x + PITCH.w + GOAL_DEPTH; ball.vx = -Math.abs(ball.vx) * 0.4; }
  return null;
}
