// config.js — every tunable number of Walta Street Cup lives here.
// One file, one job: constants only. No logic, no randomness, no dates.
export const CANVAS_W = 960;
export const CANVAS_H = 600;
export const HUD_H = 46;
export const TICK = 1 / 60; // fixed simulation step, 60 ticks a second
export const FIXED_SEED = 20261208; // the one seed every match starts from
export const MATCH_SECONDS = 180; // 3-minute matches
export const GOAL_CELEBRATION_TICKS = 156; // 2.6 s of crowd + confetti
export const KICKOFF_TICKS = 72; // 1.2 s "KICK OFF" banner before play

// The pitch: x/y/w/h in canvas pixels. Goals sit on the left/right edges.
export const PITCH = { x: 44, y: 62, w: 872, h: 500 };
export const GOAL_MOUTH = 132; // height of the goal opening, centred
export const GOAL_DEPTH = 26; // how far the net sticks out past the line
export const POST_R = 5;

export const PLAYER_R = 11;
export const BALL_R = 7;
export const CONTROL_R = 17; // how close a player must be to own the ball
export const TACKLE_R = 15;
export const DRIBBLE_OFFSET = 15; // ball sits this far ahead of its carrier

// Movement, in pixels per second. Sprint multiplies speed, stamina pays for it.
export const WALK_SPEED = 168;
export const SPRINT_MULT = 1.45;
export const DRIBBLE_SPEED_MULT = 0.86;
export const SPRINT_DRAIN_PER_SEC = 24;
export const STAMINA_REGEN_PER_SEC = 13;
export const STAMINA_SPRINT_FLOOR = 14; // below this, sprint is refused
export const LOW_STAMINA_SPEED = 0.82; // speed factor when stamina is empty

// Ball physics, per tick.
export const BALL_FRICTION = 0.988; // velocity kept each tick on the ground
export const BALL_BOUNCE = 0.62; // wall / post bounce kept
export const BALL_GRAVITY = 1500; // px/s^2 pulling a risen ball back down
export const PASS_SPEED = 420;
export const PASS_HOP = 90; // little lift so a pass travels visibly
export const SHOT_SPEED_MIN = 460;
export const SHOT_SPEED_MAX = 780;
export const SHOT_RISE_MAX = 520; // loft cap: a shot never rises past this

// 12 original teams. attack/defense are 0-100 ratings that nudge AI speed
// and shot error; colours are the two kit colours shown on the pitch.
export const TEAMS = [
  { name: 'Walta United', short: 'WAL', home: '#ff7a1a', away: '#ffffff', attack: 88, defense: 84 },
  { name: 'Rival Rovers', short: 'RIV', home: '#2f6df6', away: '#ffd23e', attack: 86, defense: 85 },
  { name: 'Bintang Timur', short: 'BIN', home: '#e63946', away: '#1d3557', attack: 84, defense: 82 },
  { name: 'Garuda Muda', short: 'GAR', home: '#f4a261', away: '#264653', attack: 83, defense: 80 },
  { name: 'Pelabuhan FC', short: 'PEL', home: '#06d6a0', away: '#073b4c', attack: 81, defense: 83 },
  { name: 'Kota Hujan', short: 'HUJ', home: '#8338ec', away: '#ffbe0b', attack: 80, defense: 81 },
  { name: 'Selatan Stars', short: 'SEL', home: '#ef476f', away: '#ffd166', attack: 79, defense: 78 },
  { name: 'Utara Thunder', short: 'UTA', home: '#118ab2', away: '#ef476f', attack: 78, defense: 80 },
  { name: 'Pesisir FC', short: 'PES', home: '#06d6a0', away: '#ff7a1a', attack: 77, defense: 76 },
  { name: 'Lembah Hijau', short: 'LEM', home: '#2a9d8f', away: '#e9c46a', attack: 76, defense: 79 },
  { name: 'Metro Kings', short: 'MET', home: '#f4d35e', away: '#22223b', attack: 75, defense: 74 },
  { name: 'Dermaga United', short: 'DER', home: '#8d99ae', away: '#ef233c', attack: 74, defense: 75 },
];

// 3 difficulties: how fast the AI thinks, runs and tackles, and how true it shoots.
export const DIFFICULTIES = [
  { id: 'amateur', name: 'Amateur', blurb: 'Slow press, kind keeper', speed: 0.88, thinkTicks: 18, tackle: 0.10, shotError: 46, gkSave: 0.45 },
  { id: 'semi', name: 'Semi-Pro', blurb: 'Honest press, quick keeper', speed: 1.0, thinkTicks: 10, tackle: 0.22, shotError: 30, gkSave: 0.62 },
  { id: 'pro', name: 'Pro', blurb: 'Relentless press, brick wall', speed: 1.1, thinkTicks: 6, tackle: 0.34, shotError: 18, gkSave: 0.76 },
];

// Formation anchors, in team-local pitch fractions (0..1 across, 0..1 down).
// Team 0 attacks right, team 1 attacks left; anchors mirror for team 1.
export const FORMATION = [
  { role: 'GK', num: 1, x: 0.04, y: 0.5 },
  { role: 'DF', num: 2, x: 0.22, y: 0.22 },
  { role: 'DF', num: 3, x: 0.22, y: 0.78 },
  { role: 'MF', num: 4, x: 0.48, y: 0.38 },
  { role: 'FW', num: 5, x: 0.52, y: 0.62 },
];

export const COLORS = {
  hud: '#101820',
  hudText: '#f5f1e6',
  pitchA: '#2f9e44',
  pitchB: '#2a8c3c',
  line: 'rgba(255,255,255,0.85)',
  stand: '#1c2733',
  crowdDot: ['#ffd23e', '#ff7a1a', '#ffffff', '#2f6df6', '#e63946', '#06d6a0'],
  banner: '#ffd23e',
  shadow: 'rgba(0,0,0,0.35)',
};
