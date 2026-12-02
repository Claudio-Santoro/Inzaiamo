# Pipeline città OSM → Blender → GLB

Type: research
Status: resolved

## Question

Qual è la pipeline più affidabile per trasformare un'area OSM in una città giocabile in GLB (Blosm free vs alternative), con budget di triangoli, materiali e texture per mobile, LOD e streaming a chunk? Include licenze dei dati e degli addon.

## Answer

Ricerca: [docs/research/02-pipeline-citta.md](../../../docs/research/02-pipeline-citta.md).
- La geometria della città resta **generata in codice**, ma cotta una volta per città (script Node) in GLB a riquadri di ~256 m: edifici, strade con incroci e marciapiedi, verde, collisione, versione lontana. Compressione gltfpack (meshopt + KTX2) e controllo del budget in uno script.
- Blender solo per l'arte (trim sheet delle facciate, monumenti, arredo), lanciato senza interfaccia. Blosm Pro non serve.
- Nel gioco: riquadri caricati in un raggio attorno all'auto, LOD + nebbia, `InstancedMesh` per l'arredo, una mesh statica Jolt per riquadro.
- Budget di partenza (da misurare): ≤300k triangoli visibili, ≤100 draw call (40 per la città), 1-2 materiali città, ~64 MB VRAM texture.
- ODbL: la città che si vede è un "Produced Work" (basta l'avviso); `public/data/*.json` è un "Derivative Database" (ODbL, con il metodo di estrazione disponibile).
- Aperto, passa al ticket 10: confronto pratico OSM2World / Blosm free / codice nostro su Via Fardella.
