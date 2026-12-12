# Fumo dell'auto più realistico

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-12: il fumo che esce dalla macchina più realistico.

Oggi in `src/crashfx.ts`: sbuffi in InstancedMesh a colore pieno (gomme bianco, motore danneggiato grigio, salute
critica nero). Da fare:
- sprite con texture morbida (rumore, bordi sfumati), alfa che si apre e si dissolve, crescita e rotazione lenta;
- illuminazione del fumo con la luce del momento (ticket 46), deriva col vento e con la velocità dell'auto;
- fumo del motore dal cofano, fumo gomme dalle ruote posteriori, fumo nero più denso e lento;
- restano le 4 InstancedMesh massime; overdraw misurato sul telefono (riempimento, skill `threejs-performance`).

Fatto quando:
- scatti prima/dopo in derapata, auto danneggiata e schianto;
- fps del telefono misurati; `npm test` passa.
