const AXES = {
  KeyW: ['pitch', 1], ArrowUp: ['pitch', 1],
  KeyS: ['pitch', -1], ArrowDown: ['pitch', -1],
  KeyA: ['yaw', -1], ArrowLeft: ['yaw', -1],
  KeyD: ['yaw', 1], ArrowRight: ['yaw', 1],
  KeyE: ['throttle', 1], Space: ['throttle', 1],
  KeyQ: ['throttle', -1],
};
const BOOST_KEYS = new Set(['ShiftLeft', 'ShiftRight']);
const ACTION_KEYS = { Escape: 'escape', Enter: 'confirm', KeyP: 'escape' };

export function createInput(target = window) {
  const held = new Set();
  const listeners = new Set();
  const emit = (action) => listeners.forEach((fn) => fn(action));

  const onDown = (e) => {
    if (e.code in AXES || BOOST_KEYS.has(e.code)) {
      e.preventDefault();
      held.add(e.code);
    }
    if (e.code in ACTION_KEYS && !e.repeat) {
      e.preventDefault();
      emit(ACTION_KEYS[e.code]);
    }
  };
  const onUp = (e) => held.delete(e.code);
  const onBlur = () => {
    held.clear();
    emit('blur');
  };

  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);

  return {
    read() {
      const input = { pitch: 0, yaw: 0, throttle: 0, boost: false };
      for (const code of held) {
        const axis = AXES[code];
        if (axis) input[axis[0]] += axis[1];
        else if (BOOST_KEYS.has(code)) input.boost = true;
      }
      input.pitch = Math.max(-1, Math.min(1, input.pitch));
      input.yaw = Math.max(-1, Math.min(1, input.yaw));
      input.throttle = Math.max(-1, Math.min(1, input.throttle));
      return input;
    },
    onAction(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}
