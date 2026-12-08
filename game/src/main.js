// main.js — wiring: canvas, fixed-timestep loop, menu, demo/shot modes.
// The simulation advances in exact 1/60 s ticks driven by an accumulator,
// so the match plays the same on any display; rendering only draws the
// current world. No Math.random / Date.now / performance.now anywhere in
// the simulation path — the clock the player sees is world.clockTicks.
import { CANVAS_H, CANVAS_W, DIFFICULTIES, FIXED_SEED, TEAMS, TICK } from './config.js';
import { makeRng } from './random.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { createMatch, updateWorld, worldSnapshot } from './world.js';
import { drawFullTimePanel, drawMatch, drawMenu, makeCrowdDots } from './render.js';
import { applyShotPreset } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

const params = new URLSearchParams(window.location.search);
const sounds = new SoundBank();
const input = new Input(canvas);
input.onFirstGesture = () => sounds.unlock();

// Crowd seats: one deterministic layout for the whole session.
const crowdDots = makeCrowdDots(makeRng(FIXED_SEED));

// ---- menu state ----
const menu = {
  tick: 0,
  teams: TEAMS,
  difficulties: DIFFICULTIES,
  homeIdx: 0,
  awayIdx: 1,
  diffIdx: 1, // Semi-Pro by default
};

// ---- app state ----
let screen = 'menu'; // menu | match
let world = null;
let demo = params.get('demo') === '1';
let shot = params.get('shot') || '';

// Deterministic screenshot states: build the world, show it, never simulate
// past it (the render loop still runs so banners/particles draw).
const frozenShot = shot !== '';
if (shot === 'menu' || shot === '') {
  // plain menu below
} else {
  world = applyShotPreset(shot, menu.diffIdx);
  screen = 'match';
  if (shot === 'fulltime') world.paused = false;
}

function startMatch() {
  world = createMatch(menu.homeIdx, menu.awayIdx, menu.diffIdx, FIXED_SEED);
  screen = 'match';
  sounds.click();
}

// Demo/attract mode: jump straight into a match the AI plays on both sides,
// so ?demo=1 shows live play with no click needed.
if (demo && !shot) {
  startMatch();
}

function backToMenu() {
  screen = 'menu';
  world = null;
  sounds.click();
}

// Menu geometry, shared with render.js's drawing (same numbers).
function menuHitZones() {
  const zones = [];
  menu.teams.forEach((t, i) => {
    zones.push({ kind: 'team', idx: i, x: 92, y: 190 + i * 22 - 11, w: 316, h: 22 });
  });
  menu.difficulties.forEach((d, i) => {
    zones.push({ kind: 'diff', idx: i, x: 300 + i * 180 - 78, y: 490 - 18, w: 156, h: 36 });
  });
  zones.push({ kind: 'kickoff', x: CANVAS_W / 2 - 130, y: 546 - 22, w: 260, h: 44 });
  return zones;
}

function handleMenuClick(click) {
  if (!click) return;
  for (const z of menuHitZones()) {
    if (click.x >= z.x && click.x <= z.x + z.w && click.y >= z.y && click.y <= z.y + z.h) {
      if (z.kind === 'team') {
        menu.homeIdx = z.idx;
        menu.awayIdx = (z.idx + 1) % menu.teams.length;
        sounds.click();
      } else if (z.kind === 'diff') {
        menu.diffIdx = z.idx;
        sounds.click();
      } else if (z.kind === 'kickoff') {
        startMatch();
      }
      return;
    }
  }
}

function handleMenuKeys() {
  if (input.wasPressed('ArrowUp')) {
    menu.homeIdx = (menu.homeIdx + menu.teams.length - 1) % menu.teams.length;
    menu.awayIdx = (menu.homeIdx + 1) % menu.teams.length;
  }
  if (input.wasPressed('ArrowDown')) {
    menu.homeIdx = (menu.homeIdx + 1) % menu.teams.length;
    menu.awayIdx = (menu.homeIdx + 1) % menu.teams.length;
  }
  if (input.wasPressed('ArrowLeft')) menu.diffIdx = (menu.diffIdx + menu.difficulties.length - 1) % menu.difficulties.length;
  if (input.wasPressed('ArrowRight')) menu.diffIdx = (menu.diffIdx + 1) % menu.difficulties.length;
  if (input.wasPressed('Enter') || input.wasPressed('Space')) startMatch();
}

function handleMatchKeys() {
  if (!world) return;
  if (input.wasPressed('KeyP')) {
    world.paused = !world.paused;
    sounds.click();
  }
  if (input.wasPressed('KeyM')) sounds.toggleMute();
  if (input.wasPressed('Escape')) backToMenu();
  if (world.screen === 'fulltime') {
    const click = input.takeClick();
    if (input.wasPressed('Enter')) startMatch();
    else if (click) {
      if (click.y > 300 && click.y < 344) {
        if (click.x > CANVAS_W / 2 - 270 && click.x < CANVAS_W / 2 - 10) startMatch();
        else if (click.x > CANVAS_W / 2 + 10 && click.x < CANVAS_W / 2 + 270) backToMenu();
      }
    }
  }
}

// ---- fixed-timestep loop ----
let accumulator = 0;
let lastStamp = 0;

function frame(stamp) {
  requestAnimationFrame(frame);
  if (!lastStamp) lastStamp = stamp;
  let elapsed = (stamp - lastStamp) / 1000;
  lastStamp = stamp;
  if (elapsed > 0.25) elapsed = 0.25; // tab was hidden: never spiral
  accumulator += elapsed;

  while (accumulator >= TICK) {
    accumulator -= TICK;
    if (screen === 'menu') {
      menu.tick++;
      handleMenuKeys();
      handleMenuClick(input.takeClick());
    } else if (world) {
      menu.tick++;
      handleMatchKeys();
      if (!world.paused && !frozenShot) {
        // Demo mode: the AI plays both sides (input ignored by updateWorld).
        updateWorld(world, demo ? null : input, sounds);
      }
      if (world.screen === 'fulltime' && input.wasPressed('Enter')) startMatch();
    }
    input.endTick();
  }

  // Draw the latest world, every animation frame.
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  if (screen === 'menu') {
    drawMenu(ctx, menu, crowdDots, input.mouse);
  } else if (world) {
    if (world.screen === 'fulltime') {
      drawMatch(ctx, world, crowdDots);
      drawFullTimePanel(ctx, world, input.mouse);
    } else {
      drawMatch(ctx, world, crowdDots);
    }
  }
}

requestAnimationFrame(frame);

// Test hook: deterministic snapshot for the dossier's build check.
// (Used by the builder's Node test harness through a headless page; the
// shipped game never calls it on its own.)
window.__waltaCup = {
  snapshot: () => (world ? worldSnapshot(world) : null),
  state: () => (world ? { screen: world.screen, score: world.score, clock: world.clockTicks } : { screen }),
};
