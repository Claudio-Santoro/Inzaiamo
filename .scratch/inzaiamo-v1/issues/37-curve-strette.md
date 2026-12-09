# Strade con curve strette

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-09: le strade con curve strette sono da sistemare.

Prima di cambiare qualcosa bisogna capire quale difetto si vede, perché "da sistemare" può voler dire:
- **geometria**: nastro d'asfalto che si accavalla o si pizzica sul lato interno; marciapiedi e cordoli a cuneo;
  lampioni o alberi sulla carreggiata; linee della segnaletica che si incrociano. Il codice è in `city.ts`,
  `streets.ts`, `roadnet.ts` e, in salita, `hillroads.ts`;
- **guida**: l'auto non ci passa, sbatte sul cordolo interno, o la camera entra nei muri.

Cosa fare:
1. trovare in automatico i tratti con raggio sotto ~15 m (in città e sui tornanti della SP31) ed elencarli con
   coordinate;
2. fare uno scatto per ognuno con la pagina d'inquadrature;
3. mostrare all'utente i 3-4 casi peggiori e chiedergli se sono quelli che intendeva;
4. correggere la causa comune, cioè l'offset dei bordi sul lato interno, non i punti uno per uno.

Fatto quando:
- gli scatti prima/dopo di tutti i tratti elencati sono puliti;
- i difetti della rete (`rete.page.ts`, oggi 2346) non aumentano;
- il determinismo è identico (`npm run determinismo`);
- `npm test` è verde.

## Comments
