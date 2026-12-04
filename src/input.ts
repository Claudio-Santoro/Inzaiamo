// Tutti i comandi (tastiera, gamepad, touch, giroscopio) diventano un unico Input, letto a ogni tick di fisica.
export type Input = { gas: number; brake: number; steer: number; handbrake: boolean; reset: boolean; boost?: boolean };

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// Touch: ogni pulsante con data-ctl="gas|brake|left|right|handbrake|boost" è premuto finché almeno un dito resta giù.
const touch = new Set<string>();
const touchEls: { el: HTMLElement; ctl: string; ids: Set<number> }[] = [];
for (const el of document.querySelectorAll<HTMLElement>('[data-ctl]')) {
  const ctl = el.dataset.ctl!, ids = new Set<number>();
  touchEls.push({ el, ctl, ids });
  // Lo stato premuto (.down) lo mettiamo noi al primo contatto: :active sui telefoni arriva tardi o, con preventDefault, mai.
  const on = (e: PointerEvent) => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch { /* pointer già rilasciato o sintetico */ }
    ids.add(e.pointerId);
    touch.add(ctl);
    el.classList.add('down');
  };
  const off = (e: PointerEvent) => {
    ids.delete(e.pointerId);
    if (ids.size === 0) { touch.delete(ctl); el.classList.remove('down'); }
  };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('lostpointercapture', off);
}
/** Azzera i comandi touch attivi (apertura menu, cambio scheda, perdita focus) perché non restino bloccati. */
export function clearTouch() {
  touch.clear();
  for (const t of touchEls) { t.ids.clear(); t.el.classList.remove('down'); }
}
addEventListener('blur', clearTouch);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearTouch(); });

// Giroscopio: si attiva su gesto (iOS chiede il permesso). Sterzo = inclinazione come un volante.
let tilt = 0;
let gyro = false;
export const GYRO_MAX_DEG = 30; // inclinazione per sterzo pieno
export const GYRO_INVERT = 1; // ponytail: segno da tarare su telefono vero; -1 se sterza al contrario
let listening = false;
/** Dalle opzioni: acceso chiede il permesso (iOS, su gesto) la prima volta; spento ignora l'inclinazione. */
export async function setGyro(on: boolean) {
  if (!on) { gyro = false; tilt = 0; return true; }
  const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
  if (DOE.requestPermission && (await DOE.requestPermission()) !== 'granted') return false;
  if (!listening) addEventListener('deviceorientation', (e) => {
    const angle = screen.orientation?.angle ?? 0;
    const landscape = angle === 90 || angle === 270 || angle === -90;
    const deg = landscape ? (e.beta ?? 0) * (angle === 90 ? 1 : -1) : (e.gamma ?? 0);
    tilt = Math.max(-1, Math.min(1, deg / GYRO_MAX_DEG)) * GYRO_INVERT;
  });
  listening = true;
  gyro = true;
  return true;
}

const key = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);
const dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : v);

export function readInput(): Input {
  const pad = navigator.getGamepads?.().find((p) => p) ?? null; // mappatura "standard": RT=7, LT=6, A=0, Y=3
  const padSteer = pad ? dead(pad.axes[0] ?? 0) : 0;
  const keySteer = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft');
  const touchSteer = (touch.has('right') ? 1 : 0) - (touch.has('left') ? 1 : 0);
  const steer = keySteer || touchSteer || padSteer || (gyro ? tilt : 0);
  return {
    gas: Math.max(key('KeyW', 'ArrowUp'), touch.has('gas') ? 1 : 0, pad?.buttons[7]?.value ?? 0),
    brake: Math.max(key('KeyS', 'ArrowDown'), touch.has('brake') ? 1 : 0, pad?.buttons[6]?.value ?? 0),
    steer: Math.max(-1, Math.min(1, steer)),
    handbrake: !!(key('Space') || touch.has('handbrake') || pad?.buttons[0]?.pressed),
    reset: !!(key('KeyR') || pad?.buttons[3]?.pressed),
    boost: !!(key('ShiftLeft', 'ShiftRight') || touch.has('boost') || pad?.buttons[5]?.pressed), // RB
  };
}
