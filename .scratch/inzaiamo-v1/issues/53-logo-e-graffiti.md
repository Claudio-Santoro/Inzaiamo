# Logo Inzaiamo nel gioco e graffiti in città

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-12: inserire il logo Inzaiamo nel gioco, e anche come graffiti in alcune zone della
città.

Sorgenti dati dall'utente (in `assets/master/logo/`, mai da modificare):
- `inzaiamo-logo.jpg` (1408×768): bianco/arancio su fondo nero, per menu, schermata di avvio, icona PWA;
- `inzaiamo-graffiti.jpg` (1408×768): versione a colori (ciano, rosa, giallo) con "ARCADE STREET RACING / 90S EDITION"
  su un vicolo scuro, per i muri della città.

Da fare:
1. **ritaglio**: tutti e due sono JPG con fondo; serve una versione con trasparenza (PNG/WebP con alfa, o KTX2) senza
   il fondo nero e senza il vicolo. Per il graffito decidere se tenere la scritta "ARCADE STREET RACING 90S EDITION";
2. **nel gioco**: logo in schermata di avvio e in testa al menu (ticket 54 lo ridisegna: coordinarsi), icone PWA in
   `public/icons/` e `manifest.webmanifest`;
3. **graffiti**: decalcomanie su muri ciechi, muri di sostegno (ticket 50) e sotto i cavalcavia, in 5-8 punti scelti a
   mano in zone credibili (periferia, porto, lungomare), non sui monumenti né nel centro storico. Una texture in
   atlante, +1 draw call al massimo, con lieve usura (alfa a rumore) perché sembri spruzzata sul muro;
4. peso misurato (web ≤ ~150 KB in più), versione HD in `assets/master/`.

Fatto quando:
- logo visibile all'avvio e nel menu, icona PWA aggiornata;
- scatti dei graffiti in almeno 3 punti, di giorno e di sera;
- draw call e fps del telefono invariati (`?misura`);
- `npm test` passa.
