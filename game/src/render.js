// render.js — everything the eye sees: pitch, stands, crowd, players,
// ball, scoreboard, banners, menus. Drawing reads the world and the tick
// count only — no randomness, no clock — so any world state renders the
// same frame every time.
import {
  BALL_R, CANVAS_H, CANVAS_W, COLORS, GOAL_DEPTH, GOAL_MOUTH, HUD_H,
  MATCH_SECONDS, PITCH, PLAYER_R,
} from './config.js';
import { clockText } from './world.js';
import { goalMouthBottom, goalMouthTop } from './physics.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// The crowd dots are precomputed once from the fixed seed (see main.js):
// 320 seats around the pitch, each with a colour and a phase.
export function makeCrowdDots(rng) {
  const dots = [];
  const seats = [];
  for (let x = PITCH.x + 10; x < PITCH.x + PITCH.w - 10; x += 17) {
    seats.push({ x, y: 50 });
    seats.push({ x, y: CANVAS_H - 12 });
  }
  for (let y = PITCH.y + 12; y < PITCH.y + PITCH.h - 8; y += 17) {
    seats.push({ x: 16, y });
    seats.push({ x: CANVAS_W - 16, y });
  }
  for (const s of seats) {
    dots.push({ x: s.x, y: s.y, color: rng.pick(COLORS.crowdDot), phase: rng.range(0, Math.PI * 2) });
  }
  return dots;
}

function drawCrowd(ctx, world, dots) {
  ctx.fillStyle = COLORS.stand;
  ctx.fillRect(0, HUD_H, CANVAS_W, PITCH.y - HUD_H);
  ctx.fillRect(0, PITCH.y + PITCH.h, CANVAS_W, CANVAS_H - (PITCH.y + PITCH.h));
  ctx.fillRect(0, PITCH.y, PITCH.x - 8, PITCH.h);
  ctx.fillRect(PITCH.x + PITCH.w + 8, PITCH.y, CANVAS_W - (PITCH.x + PITCH.w) - 8, PITCH.h);
  const energy = world.crowd;
  for (const d of dots) {
    const jump = Math.max(0, Math.sin(world.tick / 9 + d.phase)) * energy * 5;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y - jump, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Mow stripes.
  const stripes = 11;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLORS.pitchA : COLORS.pitchB;
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.line;
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 3, 0, Math.PI * 2);
  ctx.fill();
  // Boxes, six-yard boxes and penalty spots, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 130), PITCH.y + 90, 130, PITCH.h - 180);
    ctx.strokeRect(Math.min(x0, x0 + dir * 52), PITCH.y + 160, 52, PITCH.h - 320);
    ctx.beginPath();
    ctx.arc(x0 + dir * 88, PITCH.y + PITCH.h / 2, 3, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs, one quarter-circle each.
    ctx.beginPath();
    ctx.arc(PITCH.x, PITCH.y, 12, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w, PITCH.y, 12, Math.PI / 2, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w, PITCH.y + PITCH.h, 12, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x, PITCH.y + PITCH.h, 12, Math.PI * 1.5, Math.PI * 2);
    ctx.stroke();
  }
  // Goals: white frames + net hatching outside the line.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x0, goalMouthTop(), GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(x0, goalMouthTop(), GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let gx = x0 + 6; gx < x0 + GOAL_DEPTH; gx += 7) {
      ctx.beginPath();
      ctx.moveTo(gx, goalMouthTop());
      ctx.lineTo(gx, goalMouthBottom());
      ctx.stroke();
    }
  }
}

function drawPlayers(ctx, world) {
  for (const p of world.players) {
    const team = p.team === 0 ? world.home : world.away;
    const isControlled = p === world.controlled && world.screen === 'play';
    // Ring under the controlled player + stamina bar.
    if (isControlled) {
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - 16, p.y + PLAYER_R + 6, 32, 5);
      ctx.fillStyle = p.stamina > 30 ? '#06d6a0' : '#e63946';
      ctx.fillRect(p.x - 15, p.y + PLAYER_R + 7, 30 * (p.stamina / 100), 3);
    }
    // Shadow, body, kit ring, number.
    ctx.fillStyle = COLORS.shadow;
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 4, PLAYER_R, PLAYER_R * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.home;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Kit sash: a band in the team's away colour across the shirt, clipped
    // to the body circle, so the two teams read apart at a glance instead
    // of as plain coloured dots.
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = team.away;
    ctx.fillRect(p.x - PLAYER_R, p.y - 3.5, PLAYER_R * 2, 7);
    ctx.restore();
    // Facing tick: where the player is running.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER_R + 3), p.y + Math.sin(p.face) * (PLAYER_R + 3));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Dark outline so the number stays readable where it crosses the sash.
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 3;
    ctx.strokeText(String(p.num), p.x, p.y + 0.5);
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    if (p.role === 'GK') {
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 8px sans-serif';
      ctx.fillText('GK', p.x, p.y - PLAYER_R - 7);
    }
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  // Ground shadow shrinks as the ball rises; the ball itself draws higher.
  const h = ball.z;
  ctx.fillStyle = COLORS.shadow;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 3, Math.max(2, BALL_R - h * 0.012), Math.max(1.5, BALL_R * 0.45 - h * 0.006), 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - h;
  // Loose-ball halo: a slow gold pulse while nobody owns the ball, so the
  // eye finds it instantly after a tackle, a parry or a long pass. The
  // pulse reads world.tick (simulation state), never the wall clock.
  if (!ball.owner) {
    const pulse = 0.45 + 0.25 * Math.sin(world.tick / 14);
    ctx.strokeStyle = `rgba(255,210,62,${pulse.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL_R + 7 + Math.sin(world.tick / 14) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The ball draws bigger than its physics radius (BALL_R + 2): the sim
  // still uses BALL_R, only the picture grows, so this cannot change a
  // bounce, a pickup or a goal. Pentagon patches make it read as a ball,
  // not a white dot, in still images.
  const VR = BALL_R + 2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, VR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, by, 2.4, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.5;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * (VR - 2.5), by + Math.sin(a) * (VR - 2.5), 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, by - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x - (ball.vx / speed) * (VR + 2), by - (ball.vy / speed) * (VR + 2));
    ctx.stroke();
  }
}

function drawHud(ctx, world) {
  ctx.fillStyle = COLORS.hud;
  ctx.fillRect(0, 0, CANVAS_W, HUD_H);
  ctx.fillStyle = COLORS.hudText;
  ctx.textBaseline = 'middle';
  // Home side.
  ctx.textAlign = 'left';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = world.home.home;
  ctx.fillText('●', 16, HUD_H / 2 + 1);
  ctx.fillStyle = COLORS.hudText;
  ctx.fillText(`${world.home.short}  ${world.home.name}`, 34, HUD_H / 2 + 1);
  // Score in the middle, clock just beneath it.
  ctx.textAlign = 'center';
  ctx.font = 'bold 21px sans-serif';
  ctx.fillStyle = COLORS.hudText;
  ctx.fillText(`${world.score[0]}  -  ${world.score[1]}`, CANVAS_W / 2, 16);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(clockText(world), CANVAS_W / 2, 36);
  // Away side.
  ctx.textAlign = 'right';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = world.away.home;
  ctx.fillText('●', CANVAS_W - 16, HUD_H / 2 + 1);
  ctx.fillStyle = COLORS.hudText;
  const awayLabel = `${world.away.name}  ${world.away.short}`;
  ctx.fillText(awayLabel, CANVAS_W - 34, HUD_H / 2 + 1);
  // Thin clock bar under the HUD: how much of the 3 minutes is left.
  const frac = world.clockTicks / (MATCH_SECONDS * 60);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, HUD_H - 4, CANVAS_W, 4);
  ctx.fillStyle = frac > 0.25 ? '#06d6a0' : '#e63946';
  ctx.fillRect(0, HUD_H - 4, CANVAS_W * frac, 4);
  // Shot charge meter above the controlled player.
  if (world.charging && world.controlled) {
    const p = world.controlled;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    rr(ctx, p.x - 26, p.y - PLAYER_R - 22, 52, 8, 4);
    ctx.fill();
    ctx.fillStyle = world.charge > 0.66 ? '#e63946' : world.charge > 0.33 ? '#ffd23e' : '#06d6a0';
    rr(ctx, p.x - 24, p.y - PLAYER_R - 20, 48 * world.charge, 4, 2);
    ctx.fill();
  }
}

function drawBanner(ctx, title, sub) {
  ctx.fillStyle = 'rgba(10,16,22,0.72)';
  ctx.fillRect(0, CANVAS_H / 2 - 62, CANVAS_W, 124);
  ctx.fillStyle = COLORS.banner;
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, CANVAS_W / 2, CANVAS_H / 2 - 14);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(sub, CANVAS_W / 2, CANVAS_H / 2 + 32);
  }
}

function drawConfetti(ctx, world) {
  for (const pt of world.particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y - pt.z);
    ctx.rotate(pt.rot);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
    ctx.restore();
  }
}

function drawControlsHint(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'WASD move  •  SPACE hold to shoot  •  X / CLICK pass  •  SHIFT sprint  •  Q switch  •  P pause  •  M mute',
    CANVAS_W / 2, CANVAS_H - 26,
  );
}

// ---- screens ----

export function drawMatch(ctx, world, dots) {
  drawCrowd(ctx, world, dots);
  drawPitch(ctx);
  drawPlayers(ctx, world);
  drawBall(ctx, world);
  drawConfetti(ctx, world);
  drawHud(ctx, world);
  if (world.screen === 'kickoff') {
    drawBanner(ctx, 'KICK OFF', `${world.home.short} vs ${world.away.short}  •  ${world.difficulty.name}`);
  } else if (world.screen === 'goal') {
    const team = world.goalTeam === 0 ? world.home : world.away;
    drawBanner(ctx, 'GOAL!', `${team.name} scores  •  ${world.score[0]} - ${world.score[1]}`);
  }
  // Full time has its own panel (drawFullTimePanel), drawn by main.js.
  if (world.paused) drawBanner(ctx, 'PAUSED', 'P to resume  •  Esc for menu');
  else if (world.screen === 'play') drawControlsHint(ctx);
}

// The menu is drawn on top of a quiet pitch so the game reads instantly.
export function drawMenu(ctx, menu, dots, mouse) {
  const fake = { crowd: 0.3, tick: menu.tick, particles: [], screen: 'menu' };
  drawCrowd(ctx, fake, dots);
  drawPitch(ctx);
  ctx.fillStyle = 'rgba(8,14,20,0.62)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.banner;
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText('WALTA STREET CUP', CANVAS_W / 2, 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('5-a-side  •  3-minute matches  •  12 teams  •  3 difficulties  •  4 skills: pass, shoot, sprint, tackle', CANVAS_W / 2, 132);
  // Team columns.
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('YOUR TEAM  (click or ↑ ↓)', 250, 168);
  ctx.fillText('OPPONENT  (auto: next team)', 710, 168);
  // Two columns, each listing all 12 teams: left picks YOUR team, right
  // shows the opponent (auto: the next team after yours).
  menu.teams.forEach((t, i) => {
    const y = 190 + i * 22;
    for (const col of [0, 1]) {
      const isPicked = col === 0 ? i === menu.homeIdx : i === menu.awayIdx;
      const bx = col === 0 ? 92 : 552;
      const tx = col === 0 ? 100 : 560;
      const dotX = col === 0 ? 318 : 778;
      if (isPicked) {
        ctx.fillStyle = col === 0 ? 'rgba(255,210,62,0.9)' : 'rgba(47,109,246,0.85)';
        rr(ctx, bx, y - 11, 316, 22, 6);
        ctx.fill();
        ctx.fillStyle = '#101820';
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
      }
      ctx.textAlign = 'left';
      ctx.font = `${isPicked ? 'bold ' : ''}14px sans-serif`;
      ctx.fillText(`${t.short}   ${t.name}   \u00b7   ${t.attack}/${t.defense}`, tx, y);
      // Kit dot.
      ctx.fillStyle = t.home;
      ctx.beginPath();
      ctx.arc(dotX, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.stroke();
    }
  });
  // Difficulty buttons.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('DIFFICULTY', CANVAS_W / 2, 462);
  menu.difficulties.forEach((d, i) => {
    const x = 300 + i * 180;
    const y = 490;
    const selected = i === menu.diffIdx;
    const hover = mouse.x > x - 78 && mouse.x < x + 78 && mouse.y > y - 18 && mouse.y < y + 18;
    ctx.fillStyle = selected ? '#ffd23e' : hover ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.12)';
    rr(ctx, x - 78, y - 18, 156, 36, 8);
    ctx.fill();
    ctx.fillStyle = selected ? '#101820' : '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(d.name, x, y - 1);
  });
  // Kick-off button.
  const kx = CANVAS_W / 2;
  const ky = 546;
  const khover = mouse.x > kx - 130 && mouse.x < kx + 130 && mouse.y > ky - 22 && mouse.y < ky + 22;
  ctx.fillStyle = khover ? '#ff9d45' : '#ff7a1a';
  rr(ctx, kx - 130, ky - 22, 260, 44, 10);
  ctx.fill();
  ctx.fillStyle = '#101820';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('▶  KICK OFF', kx, ky + 1);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px sans-serif';
  ctx.fillText('WASD move  •  SPACE shoot  •  X / CLICK pass  •  SHIFT sprint  •  Q switch', CANVAS_W / 2, 584);
}

// Full-time panel, drawn over the frozen pitch.
export function drawFullTimePanel(ctx, world, mouse) {
  const poss0 = world.stats.possTicks[0] + world.stats.possTicks[1] || 1;
  const p0 = Math.round((world.stats.possTicks[0] / poss0) * 100);
  ctx.fillStyle = 'rgba(8,14,20,0.66)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const title = world.result === 'win' ? 'YOU WIN!' : world.result === 'lose' ? 'YOU LOSE' : 'DRAW';
  ctx.fillStyle = COLORS.banner;
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(title, CANVAS_W / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${world.home.name}  ${world.score[0]} - ${world.score[1]}  ${world.away.name}`, CANVAS_W / 2, 205);
  ctx.font = '17px sans-serif';
  ctx.fillText(`Shots   ${world.stats.shots[0]} - ${world.stats.shots[1]}      On target   ${world.stats.onTarget[0]} - ${world.stats.onTarget[1]}      Possession   ${p0}% - ${100 - p0}%`, CANVAS_W / 2, 250);
  // Buttons: rematch / menu.
  const buttons = [
    { label: '↻  REMATCH', x: CANVAS_W / 2 - 140, w: 260 },
    { label: 'MENU', x: CANVAS_W / 2 + 140, w: 260 },
  ];
  for (const b of buttons) {
    const hover = mouse.x > b.x - b.w / 2 && mouse.x < b.x + b.w / 2 && mouse.y > 300 && mouse.y < 344;
    ctx.fillStyle = hover ? '#ff9d45' : '#ff7a1a';
    rr(ctx, b.x - b.w / 2, 300, b.w, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#101820';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(b.label, b.x, 323);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px sans-serif';
  ctx.fillText('Enter: rematch   •   Esc: menu', CANVAS_W / 2, 380);
}
