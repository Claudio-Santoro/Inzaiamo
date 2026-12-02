# Netcode multiplayer su Cloudflare

Type: research
Status: resolved
Blocked by: 01

## Question

Come si fa un multiplayer di corse con Durable Objects (server autoritativo, rollback/riconciliazione, latenze mobili) e quanto conta il determinismo del motore fisico scelto?

## Answer

Ricerca: [docs/research/07-netcode.md](../../../docs/research/07-netcode.md).
- Jolt npm 1.1.2 è compilato **senza** `CROSS_PLATFORM_DETERMINISTIC`, ma tutti i browser eseguono lo stesso `.wasm` e la spec WASM fissa IEEE 754: probabilmente deterministico tra browser, **non ancora verificato** (ticket 11).
- Il punto debole è il nostro JS: `Math.tan`, `hypot`, `sin`, `cos`, `atan2` sono approssimati a discrezione del motore JS (`src/car.ts` e il kit li usano a ogni passo).
- Architettura: un Durable Object per stanza che simula Jolt a 60 Hz (server autoritativo); input quantizzati con numero di tick; snapshot a 20-30 Hz; il client predice la propria auto e riconcilia con `RestoreState`; contatti e takedown li decide il server. Niente lockstep, niente GGPO puro.
- Ostacolo: il `.wasm` npm parte con 128 MB fissi, quanto un isolate Workers intero: serve una build propria di Jolt (memoria iniziale più piccola, flag deterministico) per client e server.
- Costo stimato ~1 centesimo per ora-stanza oltre la franchigia.
- Decisioni per l'utente, quando si apre il multiplayer: patch o fork del kit `jolt-driving` (oggi "copiato invariato") per togliere le funzioni `Math` non deterministiche; quando passare alla build propria di Jolt.
