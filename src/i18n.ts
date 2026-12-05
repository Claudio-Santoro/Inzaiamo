// Italiano + inglese fin da subito (PRODUCT.md). Lingua dal browser; ogni elemento con data-i18n viene riempito.
const STRINGS = {
  it: { help: 'WASD / frecce · Spazio freno a mano · R raddrizza · Shift boost · M audio', gyro: 'GIROSCOPIO', on: 'SÌ', off: 'NO', gyroNo: 'Permesso negato', resume: 'RIPRENDI', restart: 'RICOMINCIA', exit: 'ESCI DALLA GARA', options: 'Opzioni', boostMax: 'MAX',
    left: 'SINISTRA', right: 'DESTRA', gas: 'GAS', brake: 'FRENO', handbrake: 'FRENO A\u00a0MANO', map: 'Mappa: la freccia è la tua auto, in alto è avanti', health: 'SALUTE', crash: 'SCHIANTO!', crashSub: 'AUTO NUOVA IN ARRIVO',
    timeTrial: 'PROVA A TEMPO', ttHint: 'Anello di Via Fardella: segui la linea arancione fino al portale a scacchi', lap: 'GIRO', record: 'RECORD', noRecord: 'nessun record',
    hillclimb: 'CRONOSCALATA', ericeClimb: 'Monte Erice (SP3)', climbInfo: 'salita · fantasma del record',
    climbHint: 'Salita SP3 Ericina fino a Porta Trapani: passa sotto il portale a scacchi',
    ttLost: 'PROVA ANNULLATA', finished: 'ARRIVO', newRecord: 'NUOVO RECORD!', medals: ['ORO', 'ARGENTO', 'BRONZO'],
    race: 'GARA TAKEDOWN', raceHint: 'Lungomare Dante Alighieri: segui la linea arancione fino al portale a scacchi, 5 rivali, 2 giri', takedowns: 'TAKEDOWN',
    raceHintCentro: 'Centro storico: segui la linea arancione fino al portale a scacchi, 5 rivali, 2 giri',
    menu: 'MENU', play: 'Scegli dove guidare', freeRide: 'GUIDA LIBERA', freeHint: 'Trapani aperta: i portali a scacchi fanno partire gare e prove', car: 'Auto', mood: 'Cielo', moodDay: 'Pomeriggio', moodSunset: 'Tramonto', moodNight: 'Sera bagnata',
    lungomare: 'Lungomare Dante Alighieri', centro: 'Centro storico', fardella: 'Via Fardella', rivalsLaps: '5 rivali · 2 giri', ghostLaps: '2 giri · fantasma del record',
    takedown: 'TAKEDOWN!', raceLost: 'GARA ANNULLATA', places: ['1° POSTO', '2° POSTO', '3° POSTO', '4° POSTO', '5° POSTO', '6° POSTO'],
    lidarCredit: 'Rilievo LiDAR: MASE, Piano Straordinario di Telerilevamento (CC BY 4.0), modificato',
    quality: 'QUALITÀ', qAuto: 'AUTO', qLow: 'BASSO', qMed: 'MEDIO', qHigh: 'ALTO', qUltra: 'ULTRA' },
  en: { help: 'WASD / arrows · Space handbrake · R reset · Shift boost · M sound', gyro: 'TILT STEERING', on: 'ON', off: 'OFF', gyroNo: 'Permission denied', resume: 'RESUME', restart: 'RESTART', exit: 'QUIT RACE', options: 'Options', boostMax: 'MAX',
    left: 'LEFT', right: 'RIGHT', gas: 'GAS', brake: 'BRAKE', handbrake: 'HANDBRAKE', map: 'Map: the arrow is your car, up is ahead', health: 'HEALTH', crash: 'WRECKED!', crashSub: 'NEW CAR INCOMING',
    timeTrial: 'TIME TRIAL', ttHint: 'Via Fardella loop: follow the orange line to the checkered gate', lap: 'LAP', record: 'RECORD', noRecord: 'no record yet',
    hillclimb: 'HILLCLIMB', ericeClimb: 'Monte Erice (SP3)', climbInfo: 'uphill · record ghost',
    climbHint: 'SP3 Ericina climb to Porta Trapani: pass under the checkered gate',
    ttLost: 'TRIAL CANCELLED', finished: 'FINISH', newRecord: 'NEW RECORD!', medals: ['GOLD', 'SILVER', 'BRONZE'],
    race: 'TAKEDOWN RACE', raceHint: 'Lungomare Dante Alighieri: follow the orange line to the checkered gate, 5 rivals, 2 laps', takedowns: 'TAKEDOWNS',
    raceHintCentro: 'Old town: follow the orange line to the checkered gate, 5 rivals, 2 laps',
    menu: 'MENU', play: 'Pick where to drive', freeRide: 'FREE RIDE', freeHint: 'Trapani wide open: checkered gates start races and trials', car: 'Car', mood: 'Sky', moodDay: 'Afternoon', moodSunset: 'Sunset', moodNight: 'Wet night',
    lungomare: 'Lungomare Dante Alighieri', centro: 'Old town', fardella: 'Via Fardella', rivalsLaps: '5 rivals · 2 laps', ghostLaps: '2 laps · record ghost',
    takedown: 'TAKEDOWN!', raceLost: 'RACE CANCELLED', places: ['1ST PLACE', '2ND PLACE', '3RD PLACE', '4TH PLACE', '5TH PLACE', '6TH PLACE'],
    lidarCredit: 'LiDAR survey: Italian Ministry of Environment (MASE), PST (CC BY 4.0), modified',
    quality: 'QUALITY', qAuto: 'AUTO', qLow: 'LOW', qMed: 'MEDIUM', qHigh: 'HIGH', qUltra: 'ULTRA' },
};
const lang = navigator.language.toLowerCase().startsWith('it') ? 'it' : 'en';
export const t = STRINGS[lang];
document.documentElement.lang = lang;
for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = String(t[el.dataset.i18n as keyof typeof t]);
for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-label]')) el.setAttribute('aria-label', String(t[el.dataset.i18nLabel as keyof typeof t]));
