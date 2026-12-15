// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — hud.js kit helper
// Import via import map: 'lib/hud.js' -> './lib/hud.js'
import { clamp } from './math.js';
import { machine } from './machine.js';

// const hud = createHUD()
export function createHUD({
  root = globalThis.document?.getElementById('hud') ?? null,
  speedElement = globalThis.document?.getElementById('spd') ?? null
} = {}) {
  const doc = root?.ownerDocument ?? null;
  const created = [];
  const bars = new Map();

  const state = {
    speed: 0,
    score: 0,
    toast: '',
    subtitle: '',
    countdown: null,
    bars: {}
  };

  function node(style) {
    if (!doc || !root) return null;

    const el = doc.createElement('div');
    Object.assign(el.style, style);
    root.appendChild(el);
    created.push(el);

    return el;
  }

  const scoreEl = node({
    position: 'absolute',
    top: '55px',
    right: '16px',
    fontSize: '20px',
    fontWeight: '800'
  });

  const toastEl = node({
    position: 'absolute',
    top: '22%',
    left: '50%',
    transform: 'translateX(-50%)',
    textAlign: 'center',
    fontSize: '23px',
    fontWeight: '800',
    whiteSpace: 'pre-line'
  });

  const subtitleEl = node({
    position: 'absolute',
    bottom: '12%',
    left: '10%',
    right: '10%',
    textAlign: 'center',
    fontSize: '18px',
    whiteSpace: 'pre-line'
  });

  const countdownEl = node({
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    fontSize: '72px',
    fontWeight: '900'
  });

  let toastTime = 0;
  let subtitleTime = Infinity;
  let countdownTime = -1;
  let countdownDone = null;
  let lastSpeedText = '';

  // hud.speed(12) displays 43 KM/H.
  function speed(metersPerSecond, unit = 'KM/H') {
    state.speed = metersPerSecond;

    const factor = unit === 'MPH' ? 2.236936 : unit === 'M/S' ? 1 : 3.6;
    const value = Math.round(metersPerSecond * factor);
    const text = `${value} ${unit}`;

    if (!speedElement || text === lastSpeedText) return;

    lastSpeedText = text;

    const small = speedElement.ownerDocument.createElement('small');
    small.textContent = ` ${unit}`;

    speedElement.replaceChildren(String(value), small);
  }

  // hud.score(500)
  function score(value, label = 'SCORE') {
    state.score = value;
    if (scoreEl) scoreEl.textContent = `${label} ${value}`;
  }

  // hud.bar('energy', 75, 100)
  function bar(name, value, max = 100, color = '#55e6a5') {
    const ratio = max > 0 ? clamp(value / max) : 0;

    state.bars[name] = { value, max, ratio };

    if (!bars.has(name)) {
      const container = node({
        position: 'absolute',
        left: '16px',
        top: `${54 + bars.size * 30}px`,
        width: '180px',
        height: '18px',
        borderRadius: '5px',
        overflow: 'hidden',
        background: 'rgba(0,0,0,.45)'
      });

      let fill = null;
      let label = null;

      if (container) {
        fill = doc.createElement('div');
        label = doc.createElement('div');

        Object.assign(fill.style, {
          height: '100%',
          width: '0%'
        });

        Object.assign(label.style, {
          position: 'absolute',
          inset: '0',
          fontSize: '11px',
          textAlign: 'center',
          fontWeight: '700'
        });

        container.append(fill, label);
      }

      bars.set(name, { container, fill, label });
    }

    const entry = bars.get(name);

    if (entry.fill) {
      entry.fill.style.width = `${ratio * 100}%`;
      entry.fill.style.background = color;
      entry.label.textContent = `${name} ${Math.round(value)}`;
    }
  }

  // hud.toast('Checkpoint!', 2)
  function toast(text, seconds = 2) {
    state.toast = String(text);
    toastTime = seconds;

    if (toastEl) toastEl.textContent = state.toast;
  }

  // hud.subtitle('Reach the lighthouse', 5)
  function subtitle(text, seconds = Infinity) {
    state.subtitle = String(text);
    subtitleTime = seconds;

    if (subtitleEl) subtitleEl.textContent = state.subtitle;
  }

  // hud.countdown(3, startRace)
  function countdown(seconds = 3, done = null) {
    countdownTime = Math.max(0, seconds);
    countdownDone = done;
    state.countdown = Math.ceil(countdownTime);

    if (countdownEl) {
      countdownEl.textContent = String(state.countdown);
    }
  }

  function update(dt) {
    if (state.toast && (toastTime -= dt) <= 0) toast('');
    if (state.subtitle && (subtitleTime -= dt) <= 0) subtitle('');

    if (countdownTime >= 0) {
      countdownTime -= dt;

      if (countdownTime <= 1e-10) {
        countdownTime = -1;
        state.countdown = null;

        if (countdownEl) countdownEl.textContent = '';

        const done = countdownDone;
        countdownDone = null;
        done?.();
      } else {
        const number = Math.ceil(countdownTime);

        if (number !== state.countdown) {
          state.countdown = number;
          if (countdownEl) countdownEl.textContent = String(number);
        }
      }
    }
  }

  function reset() {
    speed(0);
    state.score = 0;

    if (scoreEl) scoreEl.textContent = '';

    toast('');
    subtitle('');

    countdownTime = -1;
    countdownDone = null;
    state.countdown = null;

    if (countdownEl) countdownEl.textContent = '';

    for (const entry of bars.values()) entry.container?.remove();
    bars.clear();
    state.bars = {};
  }

  function dispose() {
    for (const el of created) el.remove();
    created.length = 0;
    bars.clear();
  }

  return {
    state,
    speed, score, bar, toast, subtitle, countdown,
    update, reset, dispose
  };
}

// const menu = menuState({ onStart: startGame })
export function menuState({
  parent = globalThis.document?.body,
  title = 'NEW GAME',
  onStart = null,
  onRestart = null,
  onChange = null
} = {}) {
  const doc = parent?.ownerDocument;
  const overlay = doc?.createElement('div') ?? null;

  if (overlay) {
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '16px',
      background: 'rgba(5,7,13,.78)',
      color: 'white',
      zIndex: '8'
    });

    parent.appendChild(overlay);
  }

  function show(label, buttons) {
    if (!overlay) return;

    overlay.replaceChildren();
    overlay.style.display = 'flex';

    const heading = doc.createElement('h1');
    heading.textContent = label;
    overlay.appendChild(heading);

    for (const [text, fn] of buttons) {
      const button = doc.createElement('button');
      button.textContent = text;

      Object.assign(button.style, {
        minWidth: '180px',
        padding: '12px 22px',
        fontSize: '17px',
        borderRadius: '8px',
        border: 'none',
        cursor: 'pointer'
      });

      button.addEventListener('click', fn);
      overlay.appendChild(button);
    }
  }

  const fsm = machine('menu', {
    menu: {
      enter() {
        show(title, [['PLAY', start]]);
        onChange?.('menu');
      }
    },
    playing: {
      enter() {
        if (overlay) overlay.style.display = 'none';
        onChange?.('playing');
      }
    },
    paused: {
      enter() {
        show('PAUSED', [
          ['RESUME', resume],
          ['RESTART', restart]
        ]);
        onChange?.('paused');
      }
    },
    finished: {
      enter(ctx, previous, data) {
        show(data ?? 'FINISHED', [
          ['PLAY AGAIN', restart],
          ['MENU', home]
        ]);
        onChange?.('finished');
      }
    }
  });

  function start() {
    onStart?.();
    fsm.go('playing');
  }

  function restart() {
    if (onRestart) onRestart();
    else onStart?.();

    fsm.go('playing');
  }

  function pause() {
    if (fsm.is('playing')) fsm.go('paused');
  }

  function resume() {
    if (fsm.is('paused')) fsm.go('playing');
  }

  function finish(text = 'FINISHED') {
    fsm.go('finished', text);
  }

  function home() {
    fsm.go('menu');
  }

  return {
    start, restart, pause, resume, finish, home,
    get playing() { return fsm.is('playing'); },
    get state() { return fsm.state; },
    dispose() { overlay?.remove(); }
  };
}
