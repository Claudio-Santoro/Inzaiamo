// Tutti i comandi (tastiera, gamepad, touch, giroscopio) diventano un unico Input, letto a ogni tick di fisica.
import { storage } from './platform';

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

// Tastiera rimappabile (ticket 25): due tasti per azione (e.code, indipendente dal layout), salvati in storage.
// Il gamepad resta sulla mappatura "standard" e il touch sui suoi pulsanti; Esc apre sempre il menu.
export type Action = 'gas' | 'brake' | 'left' | 'right' | 'handbrake' | 'boost' | 'reset' | 'audio';
export const ACTIONS: Action[] = ['gas', 'brake', 'left', 'right', 'handbrake', 'boost', 'reset', 'audio'];
type Keys = Record<Action, [string, string]>;
const DEFAULT_KEYS: Keys = {
  gas: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space', ''], boost: ['ShiftLeft', 'ShiftRight'], reset: ['KeyR', ''], audio: ['KeyM', ''],
};
const KEYS_KEY = 'inzaiamo.tasti';
const bindings: Keys = structuredClone(DEFAULT_KEYS);
try {
  const saved = JSON.parse(storage.get(KEYS_KEY) ?? 'null') as Partial<Keys> | null;
  for (const a of ACTIONS) { const k = saved?.[a]; if (Array.isArray(k) && k.length === 2 && k.every((c) => typeof c === 'string')) bindings[a] = [k[0], k[1]]; }
} catch { /* tasti illeggibili: restano quelli predefiniti */ }
export const keysOf = (a: Action): readonly [string, string] => bindings[a];
export const isKey = (a: Action, code: string) => code !== '' && bindings[a].includes(code);
/** Assegna `code` allo slot `slot` di `a`; se il tasto era di un'altra azione, lì si libera (un tasto, un'azione). */
export function setKey(a: Action, slot: 0 | 1, code: string) {
  for (const b of ACTIONS) bindings[b] = bindings[b].map((c) => (c === code ? '' : c)) as [string, string];
  bindings[a][slot] = code;
  storage.set(KEYS_KEY, JSON.stringify(bindings));
}
export function resetKeys() {
  for (const a of ACTIONS) bindings[a] = [...DEFAULT_KEYS[a]];
  storage.set(KEYS_KEY, JSON.stringify(bindings));
}
const ARROWS: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
/** Nome breve del tasto (posizione fisica: W resta W anche su AZERTY), `space` è "Spazio" / "Space". */
export function keyLabel(code: string, space: string): string {
  if (!code) return '';
  if (code === 'Space') return space;
  return ARROWS[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ').replace(/(Left|Right)$/, '').replace(/^Control$/, 'Ctrl').replace(/^Meta$/, 'Cmd');
}

const key = (a: Action) => (bindings[a].some((c) => c !== '' && keys.has(c)) ? 1 : 0);
const dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : v);

export function readInput(): Input {
  const pad = navigator.getGamepads?.().find((p) => p) ?? null; // mappatura "standard": RT=7, LT=6, A=0, Y=3
  const padSteer = pad ? dead(pad.axes[0] ?? 0) : 0;
  const keySteer = key('right') - key('left');
  const touchSteer = (touch.has('right') ? 1 : 0) - (touch.has('left') ? 1 : 0);
  const steer = keySteer || touchSteer || padSteer || (gyro ? tilt : 0);
  return {
    gas: Math.max(key('gas'), touch.has('gas') ? 1 : 0, pad?.buttons[7]?.value ?? 0),
    brake: Math.max(key('brake'), touch.has('brake') ? 1 : 0, pad?.buttons[6]?.value ?? 0),
    steer: Math.max(-1, Math.min(1, steer)),
    handbrake: !!(key('handbrake') || touch.has('handbrake') || pad?.buttons[0]?.pressed),
    reset: !!(key('reset') || pad?.buttons[3]?.pressed),
    boost: !!(key('boost') || touch.has('boost') || pad?.buttons[5]?.pressed), // RB
  };
}
