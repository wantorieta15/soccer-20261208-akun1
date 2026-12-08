// input.js — keyboard and mouse, read once per tick, edges consumed once.
// The game is played with keyboard AND mouse: arrows/WASD move, Space
// shoots, Shift sprints, X or a left-click on the pitch passes, Q switches
// player, P pauses, M mutes. Menus are clicked or driven with arrows+Enter.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered: cleared after each tick
    this.mouse = { x: 0, y: 0, down: false };
    this.clicked = null; // {x, y} in canvas pixels, consumed once per tick
    this.canvas = canvas;
    this.onFirstGesture = null; // called once, to unlock audio

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.keys.add(e.code);
        this.pressed.add(e.code);
      }
      this.unlockAudio();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
    });

    const toCanvas = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height,
      };
    };
    canvas.addEventListener('mousemove', (e) => {
      const p = toCanvas(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = toCanvas(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.down = true;
      if (e.button === 0) this.clicked = { x: p.x, y: p.y };
      this.unlockAudio();
    });
    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  unlockAudio() {
    if (this.onFirstGesture) {
      const fn = this.onFirstGesture;
      this.onFirstGesture = null;
      fn();
    }
  }

  down(code) {
    return this.keys.has(code);
  }

  // True once, on the tick the key went down; then cleared.
  wasPressed(code) {
    return this.pressed.has(code);
  }

  // -1/0/1 movement vector from WASD or arrows.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('ArrowLeft') || this.down('KeyA')) x -= 1;
    if (this.down('ArrowRight') || this.down('KeyD')) x += 1;
    if (this.down('ArrowUp') || this.down('KeyW')) y -= 1;
    if (this.down('ArrowDown') || this.down('KeyS')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.sqrt(2);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  get sprinting() {
    return this.down('ShiftLeft') || this.down('ShiftRight');
  }

  get shootHeld() {
    return this.down('Space');
  }

  // A click is consumed the first tick something reads it.
  takeClick() {
    const c = this.clicked;
    this.clicked = null;
    return c;
  }

  // Called at the end of every simulation tick.
  endTick() {
    this.pressed.clear();
  }
}
