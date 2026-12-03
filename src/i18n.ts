// Italiano + inglese fin da subito (PRODUCT.md). Lingua dal browser; ogni elemento con data-i18n viene riempito.
const STRINGS = {
  it: { help: 'WASD / frecce · Spazio freno a mano · R raddrizza', gyro: 'Attiva giroscopio', gyroOn: 'Giroscopio attivo', gyroNo: 'Permesso negato',
    left: 'SINISTRA', right: 'DESTRA', gas: 'GAS', brake: 'FRENO', handbrake: 'FRENO A\u00a0MANO', map: 'Mappa: la freccia è la tua auto, in alto è avanti', health: 'SALUTE', crash: 'SCHIANTO!', crashSub: 'AUTO NUOVA IN ARRIVO' },
  en: { help: 'WASD / arrows · Space handbrake · R reset', gyro: 'Enable tilt steering', gyroOn: 'Tilt steering on', gyroNo: 'Permission denied',
    left: 'LEFT', right: 'RIGHT', gas: 'GAS', brake: 'BRAKE', handbrake: 'HANDBRAKE', map: 'Map: the arrow is your car, up is ahead', health: 'HEALTH', crash: 'WRECKED!', crashSub: 'NEW CAR INCOMING' },
};
const lang = navigator.language.toLowerCase().startsWith('it') ? 'it' : 'en';
export const t = STRINGS[lang];
document.documentElement.lang = lang;
for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = t[el.dataset.i18n as keyof typeof t];
for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-label]')) el.setAttribute('aria-label', t[el.dataset.i18nLabel as keyof typeof t]);
