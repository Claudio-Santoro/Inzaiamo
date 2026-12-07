// node scripts/glb-replace-images.mjs <file.glb> <base.jpg> [normal.jpg]
// Sostituisce nel GLB le immagini baseColor (e normal) del primo materiale, lasciando invariato tutto il resto:
// riscrive il chunk BIN con i bufferView in ordine, allineati a 4 byte. Usato da scripts/debadge-porcedes.py.
import { readFileSync, writeFileSync } from 'node:fs';

const [file, baseJpg, normalJpg] = process.argv.slice(2);
if (!file || !baseJpg) throw new Error('uso: node scripts/glb-replace-images.mjs <file.glb> <base.jpg> [normal.jpg]');
const glb = readFileSync(file);
if (glb.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: non è un GLB`);
const jsonLen = glb.readUInt32LE(12);
const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8, binLen = glb.readUInt32LE(20 + jsonLen);
const bin = glb.subarray(binStart, binStart + binLen);

const mat = json.materials[0];
const viewOf = (texInfo) => json.images[json.textures[texInfo.index].source].bufferView;
const replace = new Map([[viewOf(mat.pbrMetallicRoughness.baseColorTexture), readFileSync(baseJpg)]]);
if (normalJpg) replace.set(viewOf(mat.normalTexture), readFileSync(normalJpg));

// Nuovo BIN: ogni bufferView copiato (o sostituito) in ordine, ciascuno allineato a 4 byte.
const parts = [];
let off = 0;
json.bufferViews.forEach((bv, i) => {
  const data = replace.get(i) ?? bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
  const pad = (4 - (off % 4)) % 4;
  if (pad) { parts.push(Buffer.alloc(pad)); off += pad; }
  bv.byteOffset = off; bv.byteLength = data.length;
  parts.push(data); off += data.length;
});
const newBin = Buffer.concat(parts, off);
const binPadded = Buffer.concat([newBin, Buffer.alloc((4 - (newBin.length % 4)) % 4)]);
json.buffers[0].byteLength = newBin.length;

let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
const total = 12 + 8 + jsonBuf.length + 8 + binPadded.length;
header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(total, 8);
jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
bh.writeUInt32LE(binPadded.length, 0); bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(file, Buffer.concat([header, jh, jsonBuf, bh, binPadded]));
console.log(`${file}: ${replace.size} immagini sostituite, ${(glb.length / 1024).toFixed(0)} → ${(total / 1024).toFixed(0)} KB`);
