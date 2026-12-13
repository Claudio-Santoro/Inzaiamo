// Italiano + inglese fin da subito (PRODUCT.md). Lingua scelta nel menu (storage), altrimenti quella del browser;
// ogni elemento con data-i18n viene riempito.
import { storage } from './platform';

const STRINGS = {
  it: { gyro: 'GIROSCOPIO', on: 'SÌ', off: 'NO', gyroNo: 'Permesso negato', resume: 'RIPRENDI', landRoad: 'ATTERRA SULLA STRADA', landBase: 'TORNA IN CASERMA', heli: 'ELICOTTERO!', heliTip: 'Gas avanti · freno indietro · sterzo vira · boost sale · freno a mano scende · R o menu per atterrare', restart: 'RICOMINCIA', exit: 'ESCI DALLA GARA', options: 'Opzioni', boostMax: 'MAX',
    left: 'SINISTRA', right: 'DESTRA', gas: 'GAS', brake: 'FRENO', handbrake: 'FRENO A\u00a0MANO', map: 'Mappa: la freccia è la tua auto, in alto è avanti', health: 'SALUTE', crash: 'SCHIANTO!', crashSub: 'AUTO NUOVA IN ARRIVO',
    timeTrial: 'PROVA A TEMPO', ttHint: 'Anello di Via Fardella: segui la linea arancione fino al portale a scacchi', lap: 'GIRO', record: 'RECORD', noRecord: 'nessun record',
    hillclimb: 'CRONOSCALATA', ericeClimb: 'Monte Erice (SP3)', climbInfo: 'salita · fantasma del record',
    climbHint: 'Salita SP3 Ericina fino a Porta Trapani: passa sotto il portale a scacchi',
    ttLost: 'PROVA ANNULLATA', finished: 'ARRIVO', newRecord: 'NUOVO RECORD!', medals: ['ORO', 'ARGENTO', 'BRONZO'],
    go: 'VIA!', perfectStart: 'PARTENZA PERFETTA', race: 'GARA TAKEDOWN', raceHint: 'Lungomare Dante Alighieri: segui la linea arancione fino al portale a scacchi, 5 rivali, 2 giri', takedowns: 'TAKEDOWN',
    raceHintCentro: 'Centro storico: segui la linea arancione fino al portale a scacchi, 5 rivali, 2 giri',
    menu: 'MENU', loading: 'Caricamento Trapani…', play: 'Scegli dove guidare', freeRide: 'GUIDA LIBERA', freePlace: 'Trapani aperta', freeHint: 'Trapani aperta: i portali a scacchi fanno partire gare e prove', car: 'Auto', mood: 'Cielo', moodMorning: 'Mattina', dayCycle: 'CICLO DEL GIORNO', moodDay: 'Pomeriggio', moodSunset: 'Tramonto', moodNight: 'Sera bagnata',
    tabRaces: 'GARE', tabGarage: 'GARAGE', tabOptions: 'OPZIONI', raceNow: 'CORRI', bestResult: 'MIGLIOR RISULTATO', kmLabel: 'CHILOMETRI', rivalsLabel: 'RIVALI', lapsLabel: 'GIRI', modeLabel: 'MODALITÀ', ghostLabel: 'FANTASMA', uphillLabel: 'SALITA', freeLabel: 'LIBERA', freeKpi: 'APERTA', menuNavHint: '↑ ↓ evento · ← → tab · Invio corri',
    lungomare: 'Lungomare Dante Alighieri', centro: 'Centro storico', fardella: 'Via Fardella', rivalsLaps: '5 rivali · 2 giri', ghostLaps: '2 giri · fantasma del record',
    takedown: 'TAKEDOWN!', raceLost: 'GARA ANNULLATA', places: ['1° POSTO', '2° POSTO', '3° POSTO', '4° POSTO', '5° POSTO', '6° POSTO'],
    lidarCredit: 'Rilievo LiDAR: MASE, Piano Straordinario di Telerilevamento (CC BY 4.0), modificato',
    quality: 'QUALITÀ', qAuto: 'AUTO', qLow: 'BASSO', qMed: 'MEDIO', qHigh: 'ALTO', qUltra: 'ULTRA',
    language: 'LINGUA', langName: 'ITALIANO', audio: 'AUDIO', volEngine: 'MOTORE', volFx: 'EFFETTI', fpsMax: 'MAX', stars: 'STELLE', starsHint: 'Gare: 1°, 2° e 3° posto · Prove: oro, argento e bronzo', starsAria: 'stelle su 3',
    controls: 'COMANDI', controlsTitle: 'Comandi da tastiera', pressKey: 'Premi un tasto', pressKeyHint: 'Premi il tasto da assegnare, Esc annulla', noKey: 'nessuno', keySlot: 'tasto', resetKeys: 'RIPRISTINA', done: 'FATTO',
    actReset: 'RADDRIZZA', space: 'Spazio', arrows: 'frecce', hHandbrake: 'freno a mano', hReset: 'raddrizza', hBoost: 'boost', hAudio: 'audio',
    garageHint: 'Trascina per girare l\'auto · ← → cambia auto · Invio sceglie · Esc annulla', prevCar: 'Auto precedente', nextCar: 'Auto successiva',
    resistance: 'RESISTENZA', topSpeed: 'VELOCITÀ', accel: 'SCATTO', zero100: (s: string) => `0-100 in ${s} s`, engine: 'MOTORE', paint: 'VERNICE', choose: 'SCEGLI', cancel: 'ANNULLA', carPill: 'AUTO', sky: 'CIELO', loadingCar: 'Arriva in garage…',
    resistanceAria: 'resistenza ai danni', ofTen: 'su 10',
    carType: { fuat: 'Utilitaria 4x4 anni \'80', porcedes: 'Compatta sportiva', masuki: 'Fuoristrada', tanky: 'Berlina sportiva' },
    engineName: { fuat: '4 cilindri brillante', porcedes: '2.0 turbo', masuki: 'Aspirato, nota 4x4', tanky: 'V6 rotondo' },
    paintNames: { stock: 'Di serie', red: 'Rosso', yellow: 'Giallo', sand: 'Sabbia', white: 'Bianco', blue: 'Blu', black: 'Nero', night: 'Blu notte', olive: 'Verde oliva', silver: 'Argento', grey: 'Grigio scuro', wine: 'Bordeaux' },
    padHelp: 'Gamepad: levetta sinistra sterzo · RT gas · LT freno · A freno a mano · RB boost · Y raddrizza' },
  en: { gyro: 'TILT STEERING', on: 'ON', off: 'OFF', gyroNo: 'Permission denied', resume: 'RESUME', landRoad: 'LAND ON THE ROAD', landBase: 'BACK TO THE BARRACKS', heli: 'HELICOPTER!', heliTip: 'Gas forward · brake back · steer turns · boost climbs · handbrake descends · R or menu to land', restart: 'RESTART', exit: 'QUIT RACE', options: 'Options', boostMax: 'MAX',
    left: 'LEFT', right: 'RIGHT', gas: 'GAS', brake: 'BRAKE', handbrake: 'HANDBRAKE', map: 'Map: the arrow is your car, up is ahead', health: 'HEALTH', crash: 'WRECKED!', crashSub: 'NEW CAR INCOMING',
    timeTrial: 'TIME TRIAL', ttHint: 'Via Fardella loop: follow the orange line to the checkered gate', lap: 'LAP', record: 'RECORD', noRecord: 'no record yet',
    hillclimb: 'HILLCLIMB', ericeClimb: 'Monte Erice (SP3)', climbInfo: 'uphill · record ghost',
    climbHint: 'SP3 Ericina climb to Porta Trapani: pass under the checkered gate',
    ttLost: 'TRIAL CANCELLED', finished: 'FINISH', newRecord: 'NEW RECORD!', medals: ['GOLD', 'SILVER', 'BRONZE'],
    go: 'GO!', perfectStart: 'PERFECT START', race: 'TAKEDOWN RACE', raceHint: 'Lungomare Dante Alighieri: follow the orange line to the checkered gate, 5 rivals, 2 laps', takedowns: 'TAKEDOWNS',
    raceHintCentro: 'Old town: follow the orange line to the checkered gate, 5 rivals, 2 laps',
    menu: 'MENU', loading: 'Loading Trapani…', play: 'Pick where to drive', freeRide: 'FREE RIDE', freePlace: 'Trapani wide open', freeHint: 'Trapani wide open: checkered gates start races and trials', car: 'Car', mood: 'Sky', moodMorning: 'Morning', dayCycle: 'DAY CYCLE', moodDay: 'Afternoon', moodSunset: 'Sunset', moodNight: 'Wet night',
    tabRaces: 'RACES', tabGarage: 'GARAGE', tabOptions: 'OPTIONS', raceNow: 'RACE', bestResult: 'BEST RESULT', kmLabel: 'KILOMETRES', rivalsLabel: 'RIVALS', lapsLabel: 'LAPS', modeLabel: 'MODE', ghostLabel: 'GHOST', uphillLabel: 'UPHILL', freeLabel: 'FREE', freeKpi: 'OPEN', menuNavHint: '↑ ↓ event · ← → tab · Enter race',
    lungomare: 'Lungomare Dante Alighieri', centro: 'Old town', fardella: 'Via Fardella', rivalsLaps: '5 rivals · 2 laps', ghostLaps: '2 laps · record ghost',
    takedown: 'TAKEDOWN!', raceLost: 'RACE CANCELLED', places: ['1ST PLACE', '2ND PLACE', '3RD PLACE', '4TH PLACE', '5TH PLACE', '6TH PLACE'],
    lidarCredit: 'LiDAR survey: Italian Ministry of Environment (MASE), PST (CC BY 4.0), modified',
    quality: 'QUALITY', qAuto: 'AUTO', qLow: 'LOW', qMed: 'MEDIUM', qHigh: 'HIGH', qUltra: 'ULTRA',
    language: 'LANGUAGE', langName: 'ENGLISH', audio: 'SOUND', volEngine: 'ENGINE', volFx: 'EFFECTS', fpsMax: 'MAX', stars: 'STARS', starsHint: 'Races: 1st, 2nd and 3rd place · Trials: gold, silver and bronze', starsAria: 'stars out of 3',
    controls: 'CONTROLS', controlsTitle: 'Keyboard controls', pressKey: 'Press a key', pressKeyHint: 'Press the key to assign, Esc cancels', noKey: 'none', keySlot: 'key', resetKeys: 'RESET', done: 'DONE',
    actReset: 'RESET CAR', space: 'Space', arrows: 'arrows', hHandbrake: 'handbrake', hReset: 'reset', hBoost: 'boost', hAudio: 'sound',
    garageHint: 'Drag to turn the car · ← → switch car · Enter picks · Esc cancels', prevCar: 'Previous car', nextCar: 'Next car',
    resistance: 'TOUGHNESS', topSpeed: 'TOP SPEED', accel: 'PICKUP', zero100: (s: string) => `0-100 in ${s} s`, engine: 'ENGINE', paint: 'PAINT', choose: 'PICK', cancel: 'CANCEL', carPill: 'CAR', sky: 'SKY', loadingCar: 'Rolling into the garage…',
    resistanceAria: 'damage toughness', ofTen: 'out of 10',
    carType: { fuat: '80s 4x4 city car', porcedes: 'Sporty hatchback', masuki: 'Off-roader', tanky: 'Sports saloon' },
    engineName: { fuat: 'Lively four-cylinder', porcedes: '2.0 turbo', masuki: 'Naturally aspirated, 4x4 note', tanky: 'Smooth V6' },
    paintNames: { stock: 'Factory', red: 'Red', yellow: 'Yellow', sand: 'Sand', white: 'White', blue: 'Blue', black: 'Black', night: 'Midnight blue', olive: 'Olive green', silver: 'Silver', grey: 'Dark grey', wine: 'Burgundy' },
    padHelp: 'Gamepad: left stick steers · RT gas · LT brake · A handbrake · RB boost · Y reset car' },
};
export const LANG_KEY = 'inzaiamo.lingua';
const saved = storage.get(LANG_KEY);
const lang = saved === 'it' || saved === 'en' ? saved : navigator.language.toLowerCase().startsWith('it') ? 'it' : 'en';
export const otherLang = lang === 'it' ? 'en' : 'it';
export const num = (v: number, d = 1) => v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d });
export const t = STRINGS[lang];
document.documentElement.lang = lang;
for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = String(t[el.dataset.i18n as keyof typeof t]);
for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-label]')) el.setAttribute('aria-label', String(t[el.dataset.i18nLabel as keyof typeof t]));
