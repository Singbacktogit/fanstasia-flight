export const TRANSITIONS = {
  title: { start: 'playing' },
  playing: { pause: 'paused', finish: 'finished' },
  paused: { resume: 'playing', restart: 'playing', quit: 'title' },
  finished: { restart: 'playing', quit: 'title' },
};

export function createGameState(initial = 'title') {
  let phase = initial;
  const listeners = new Set();

  return {
    get phase() {
      return phase;
    },
    can(event) {
      return event in TRANSITIONS[phase];
    },
    send(event) {
      const next = TRANSITIONS[phase][event];
      if (!next) return false;
      const prev = phase;
      phase = next;
      for (const listener of listeners) listener({ phase, prev, event });
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
