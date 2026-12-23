export const IDLE_AFTER_MS = 10 * 60 * 1000;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'focus'] as const;

interface IdleTimerOptions {
  onIdle: () => void;
  onActive: () => void;
}

/**
 * Notices when nothing has happened for a while: a tab left open would otherwise keep the server and the
 * database awake for nobody. `touch` counts other activity, such as changes made by someone else.
 */
export function createIdleTimer({ onIdle, onActive }: IdleTimerOptions) {
  let isIdle = false;
  let timer = window.setTimeout(becomeIdle, IDLE_AFTER_MS);

  function becomeIdle() {
    isIdle = true;
    onIdle();
  }

  function touch() {
    window.clearTimeout(timer);
    timer = window.setTimeout(becomeIdle, IDLE_AFTER_MS);
    if (isIdle) {
      isIdle = false;
      onActive();
    }
  }

  ACTIVITY_EVENTS.forEach((eventName) => window.addEventListener(eventName, touch, { capture: true, passive: true }));
  return {
    touch,
    stop() {
      window.clearTimeout(timer);
      ACTIVITY_EVENTS.forEach((eventName) => window.removeEventListener(eventName, touch, { capture: true }));
    },
  };
}
