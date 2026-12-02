# Grafica AAA su mobile con three WebGPU

Type: research
Status: resolved

## Question

Quali tecniche danno il salto visivo più grande restando a 60 fps su un telefono medio (post-processing TSL, riflessi, ombre, illuminazione, asfalto bagnato) e come si organizzano in preset di qualità con fallback WebGL2?

## Answer

Ricerca: [docs/research/04-grafica-mobile.md](../../../docs/research/04-grafica-mobile.md). I costi sono stime: vanno misurati sul telefono.
- Il fallback WebGL2 è frequente (iOS < 26, GPU Xclipse, Firefox Android): un solo codice TSL, gli effetti li decide il **preset**, non il backend.
- Ordine consigliato: 1) mappa d'ambiente PMREM + vernice `clearcoat`; 2) bloom a metà risoluzione + `lut3D` + `radialBlur` solo in boost; 3) asfalto bagnato "finto" da materiale, `SkyMesh`, nebbia color orizzonte; 4) preset Basso/Medio/Alto con risoluzione dinamica (si parte da Basso su WebGL2, Medio su WebGPU).
- Da evitare su mobile: SSAO/GTAO/SSGI in tempo reale (meglio cuocerli in Blender), cubemap dinamica dell'auto. Anti-aliasing: MSAA.
- Passa al ticket 08 (mondo visivo), che decide lo stile.
