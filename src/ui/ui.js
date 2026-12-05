import './style.css';
import { createMinimap } from './minimap.js';

const SCREENS_BY_PHASE = {
  title: ['title'],
  playing: ['hud'],
  paused: ['hud', 'pause'],
  finished: ['finish'],
};

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function createUI(root, { send, layout, config }) {
  const field = (name) => root.querySelector(`[data-field="${name}"]`);
  const screens = [...root.querySelectorAll('[data-screen]')];
  const startButton = root.querySelector('[data-event="start"]');
  const fields = {
    speed: field('speed'),
    altitude: field('altitude'),
    time: field('time'),
    rings: field('rings'),
    ringsPanel: field('ringsPanel'),
    boost: field('boost'),
    finalTime: field('finalTime'),
    status: field('status'),
    backend: field('backend'),
  };
  const minimap = createMinimap(field('minimap'), layout, config);
  const shown = {};
  const setText = (key, text) => {
    if (shown[key] !== text) {
      shown[key] = text;
      fields[key].textContent = text;
    }
  };

  root.addEventListener('click', (e) => {
    const button = e.target.closest('[data-event]');
    if (button && !button.disabled) {
      button.blur();
      send(button.dataset.event);
    }
  });

  return {
    showPhase(phase) {
      const wanted = SCREENS_BY_PHASE[phase];
      for (const screen of screens) screen.classList.toggle('active', wanted.includes(screen.dataset.screen));
      root.querySelector('.screen.active [data-event].primary')?.focus({ preventScroll: true });
    },
    ready(backendLabel) {
      startButton.disabled = false;
      fields.status.textContent = 'Press Start or Enter to take off.';
      fields.backend.textContent = `Renderer: ${backendLabel}`;
    },
    fail(message) {
      fields.status.textContent = message;
      fields.status.classList.add('error');
    },
    updateHud({ flight, rings, counts, next, time }) {
      setText('speed', String(Math.round(flight.speed)));
      setText('altitude', `${Math.round(flight.position.y - config.world.groundY)}`);
      setText('time', formatTime(time));
      setText('rings', `${counts.collected} / ${counts.total}`);
      fields.boost.style.transform = `scaleX(${flight.boostEnergy.toFixed(3)})`;
      minimap.draw(flight, rings, next);
    },
    pulseRings() {
      const panel = fields.ringsPanel;
      panel.classList.remove('pulse');
      void panel.offsetWidth;
      panel.classList.add('pulse');
    },
    showFinish(time) {
      fields.finalTime.textContent = formatTime(time);
    },
  };
}
