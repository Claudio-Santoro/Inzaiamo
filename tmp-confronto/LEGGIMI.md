# PROTOTIPO ticket 10: confronto generatori di città (da buttare)
Riquadro OSM 38.0150,12.5160 – 38.0240,12.5345 (Via Fardella), Overpass 2026-12-03.
- OSM2World (build 2026-11-11): `java -jar OSM2World.jar convert --config standard.properties -i fardella.osm -o osm2world.glb`
- Blosm free 2.8.2 in Blender 5.2: modalità 3Dsimple, import da file, export glTF
- gltfpack 1.3.0: `npx gltfpack -i X.glb -o X.pack.glb -cc`
- Viste: `npm run dev`, poi `node tmp-confronto/shot.mjs` (righe: nostro, Blosm, OSM2World; colonne: lontano, vicino) → griglia.png
I GLB non sono nel commit (si rigenerano con i comandi sopra).
