// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — audio.js kit helper
// Import via import map: 'lib/audio.js' -> './lib/audio.js'
import { clamp } from './math.js';

// const audio = audioKit()
export function audioKit({
  volume = 0.6,
  sfxVolume = 0.8,
  musicVolume = 0.5,
  contextFactory = null
} = {}) {
  let context = null;
  let master = null;
  let sfx = null;
  let music = null;
  let muted = false;
  let disposed = false;
  let unlocking = null;

  const voices = new Set();
  const continuous = new Set();

  let detachGesture = null;

  async function unlock() {
    if (disposed) return false;
    if (context?.state === 'running') return true;
    if (unlocking) return unlocking;

    unlocking = (async () => {
      try {
        if (!context) {
          const AudioContextClass =
            globalThis.AudioContext ?? globalThis.webkitAudioContext;

          if (!contextFactory && !AudioContextClass) return false;

          context = contextFactory
            ? contextFactory()
            : new AudioContextClass();

          master = context.createGain();
          sfx = context.createGain();
          music = context.createGain();

          master.gain.value = muted ? 0 : volume;
          sfx.gain.value = sfxVolume;
          music.gain.value = musicVolume;

          sfx.connect(master);
          music.connect(master);
          master.connect(context.destination);
        }

        if (context.state !== 'running') await context.resume();

        return context.state === 'running';
      } catch {
        return false;
      }
    })();

    try {
      return await unlocking;
    } finally {
      unlocking = null;
    }
  }

  // audio.unlockOnGesture(window)
  function unlockOnGesture(target = globalThis.window) {
    detachGesture?.();

    if (!target?.addEventListener) return () => {};

    const types = ['pointerdown', 'keydown', 'touchend'];

    function detach() {
      for (const type of types) {
        target.removeEventListener(type, gesture);
      }
    }

    async function gesture() {
      if (await unlock()) detach();
    }

    for (const type of types) {
      target.addEventListener(type, gesture, { passive: true });
    }

    detachGesture = detach;
    return detach;
  }

  function bus(name) {
    return name === 'music' ? music : sfx;
  }

  // audio.tone({ frequency: 660, duration: 0.15 })
  function tone({
    frequency = 440,
    end = frequency,
    duration = 0.12,
    type = 'sine',
    gain = 0.15,
    channel = 'sfx',
    delay = 0
  } = {}) {
    if (!context || context.state !== 'running' || disposed) return null;
    if (voices.size >= 32) return null;

    const osc = context.createOscillator();
    const envelope = context.createGain();

    const start = context.currentTime + Math.max(0, delay);
    const length = Math.max(0.01, duration);
    const finish = start + length;

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, frequency), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, end), finish);

    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(
      Math.max(0.0001, gain),
      start + Math.min(0.008, length * 0.25)
    );
    envelope.gain.exponentialRampToValueAtTime(0.0001, finish);

    osc.connect(envelope);
    envelope.connect(bus(channel));

    voices.add(osc);

    osc.onended = () => {
      voices.delete(osc);
      osc.disconnect();
      envelope.disconnect();
    };

    osc.start(start);
    osc.stop(finish + 0.01);

    return osc;
  }

  // audio.hover()
  function hover() {
    return tone({
      frequency: 620,
      end: 760,
      duration: 0.055,
      gain: 0.045
    });
  }

  // audio.click()
  function click() {
    return tone({
      frequency: 780,
      end: 420,
      duration: 0.085,
      type: 'triangle',
      gain: 0.12
    });
  }

  // audio.coin()
  function coin() {
    tone({ frequency: 880, duration: 0.09, gain: 0.09 });
    tone({ frequency: 1320, duration: 0.18, delay: 0.07, gain: 0.09 });
  }

  // const hum = audio.hum()
  function hum({
    frequency = 65,
    maxFrequency = 180,
    gain = 0.06,
    type = 'triangle'
  } = {}) {
    let oscillator = null;
    let envelope = null;
    let stopped = false;

    function update(amount = 0) {
      if (stopped || !context || context.state !== 'running') return;

      if (!oscillator) {
        oscillator = context.createOscillator();
        envelope = context.createGain();

        oscillator.type = type;
        oscillator.frequency.value = frequency;
        envelope.gain.value = 0;

        oscillator.connect(envelope);
        envelope.connect(sfx);
        oscillator.start();
      }

      const t = context.currentTime;
      const k = clamp(amount);

      oscillator.frequency.setTargetAtTime(
        frequency + (maxFrequency - frequency) * k,
        t,
        0.08
      );

      envelope.gain.setTargetAtTime(gain * (0.25 + k * 0.75), t, 0.06);
    }

    function stop() {
      if (stopped) return;
      stopped = true;

      if (oscillator) {
        oscillator.stop();
        oscillator.disconnect();
        envelope.disconnect();
      }

      continuous.delete(controller);
    }

    const controller = { update, stop };
    continuous.add(controller);

    return controller;
  }

  // audio.setVolume(0.5, 'music')
  function setVolume(value, channel = 'master') {
    value = clamp(value);

    if (channel === 'music') {
      musicVolume = value;
      if (music) music.gain.value = value;
    } else if (channel === 'sfx') {
      sfxVolume = value;
      if (sfx) sfx.gain.value = value;
    } else {
      volume = value;
      if (master && !muted) master.gain.value = value;
    }
  }

  function mute(value = true) {
    muted = Boolean(value);
    if (master) master.gain.value = muted ? 0 : volume;
  }

  function stopAll() {
    for (const controller of [...continuous]) controller.stop();

    for (const osc of [...voices]) {
      try {
        osc.stop();
      } catch {
        // Already stopped.
      }
    }
  }

  async function dispose() {
    if (disposed) return;

    disposed = true;
    detachGesture?.();
    stopAll();

    if (context && context.state !== 'closed') {
      await context.close();
    }
  }

  return {
    unlock, unlockOnGesture,
    tone, hover, click, coin, hum,
    setVolume, mute, stopAll, dispose,
    get unlocked() { return context?.state === 'running'; },
    get muted() { return muted; }
  };
}
