// Runs the Blender jobs, then compresses the results into client/public/assets.
// npm run assets [-- --draft] [-- --only=characters,rooftop,terraces/near] [-- --skip-blender]
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const args = process.argv.slice(2);
const PLACES = { harbour: ['ground', 'near', 'far'], terraces: ['ground', 'near', 'far'], rooftop: ['ground', 'near'], stadium: ['ground', 'near'] };
const only = (args.find((a) => a.startsWith('--only='))?.slice(7).split(',') ?? ['characters', 'motion', ...Object.keys(PLACES)]).flatMap((j) => PLACES[j]?.map((k) => `${j}/${k}`) ?? j);
const draft = args.includes('--draft') ? ['--draft'] : [];
const OUT = path.resolve('tools/blender/out');
const DEST = path.resolve('client/public/assets');
mkdirSync(OUT, { recursive: true });
for (const v of Object.keys(PLACES)) { mkdirSync(`${OUT}/${v}`, { recursive: true }); mkdirSync(`${DEST}/venues/${v}`, { recursive: true }); }
const dest = (j) => (j.includes('/') ? `${DEST}/venues/${j}` : `${DEST}/${j}`);

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const root = 'C:/Program Files/Blender Foundation';
  if (existsSync(root)) {
    const dirs = readdirSync(root).filter((d) => existsSync(`${root}/${d}/blender.exe`)).sort();
    if (dirs.length) return `${root}/${dirs.at(-1)}/blender.exe`;
  }
  return 'blender';
}

const run = (label, a) => new Promise((ok, fail) => {
  const p = spawn(findBlender(), ['-b', '--factory-startup', '--python-exit-code', '1', '-P', ...a]);
  let log = '';
  const eat = (d) => { log += d; for (const l of String(d).split('\n')) if (/^\[ *\d|^CHAR|^CLIP|Error/.test(l)) console.log(label, l.trim()); };
  p.stdout.on('data', eat); p.stderr.on('data', eat);
  p.on('close', (c) => (c ? fail(new Error(`${label} failed\n${log.slice(-3000)}`)) : ok()));
});

const FONT = 'tools/blender/BagelFatOne.ttf';
if (!args.includes('--skip-blender')) {
  const jobs = only.map((j) => (j === 'characters'
    ? () => run(j, ['tools/blender/characters.py', '--', OUT])
    : j === 'motion' ? () => run(j, ['tools/blender/anims.py', '--', `${OUT}/motion.bin`])
    : () => run(j, ['tools/blender/venue.py', '--', `${OUT}/${j.split('/')[0]}`, ...j.split('/'), ...draft, ...(existsSync(FONT) ? ['--font', FONT] : [])])));
  // GPU memory is limited, so at most two at once.
  await Promise.all([0, 1].map(async () => { while (jobs.length) await jobs.shift()(); }));
}

// Fewer triangles, but colour edges, skin weights and shading count as shape, so hems stay straight and joints bend the same.
const thin = (ratio, error) => (doc) => {
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const get = (n) => p.getAttribute(n), P = get('POSITION'), n = P.getCount(), idx = new Uint32Array(p.getIndices().getArray()), N = get('NORMAL'), U = get('TEXCOORD_0'), C = get('COLOR_0'), J = get('JOINTS_0'), W = get('WEIGHTS_0'), at = new Float32Array(n * 12), lock = new Uint8Array(n), zone = new Uint8Array(n), pos = new Float32Array(n * 3), names = doc.getRoot().listSkins()[0].listJoints().map((j) => j.getName()), v = [];
    const slots = ['hips', 'spine', 'chest', 'arm', 'fore', 'leg', 'shin'];
    for (let i = 0; i < n; i++) { pos.set(P.getElement(i, []), i * 3); at.set(N.getElement(i, []), i * 12); at[i * 12 + 3] = C ? C.getElement(i, v)[0] : 1; zone[i] = Math.floor(U.getElement(i, v)[0] * 16); at[i * 12 + 4] = zone[i]; const j = J.getElement(i, []), w = W.getElement(i, []); j.forEach((b, k) => { const s = slots.findIndex((x) => names[b].startsWith(x)); if (s >= 0) at[i * 12 + 5 + s] += w[k]; }); }
    for (let t = 0; t < idx.length; t += 3) if (zone[idx[t]] !== zone[idx[t + 1]] || zone[idx[t]] !== zone[idx[t + 2]]) lock[idx[t]] = lock[idx[t + 1]] = lock[idx[t + 2]] = 1;
    const [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, at, 12, [0.25, 0.25, 0.25, 0.3, 1, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4], ratio < 0.5 ? null : lock, Math.floor((idx.length * ratio) / 3) * 3, error * 6, ['LockBorder']); p.getIndices().setArray(out);
  }
};
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await Promise.all(only.map(async (j) => {
  if (j === 'motion') { copyFileSync(`${OUT}/motion.bin`, `${DEST}/motion.bin`); console.log('packed motion'); return; }
  // avatars get a light version for phones; positions stay exact so every part fits the same skeleton
  for (const [suffix, ratio] of j === 'characters' ? [['', 0.62], ['-lo', 0.26]] : [['', 0]]) {
    if (!existsSync(`${OUT}/${j}.glb`)) break;
    const doc = await io.read(`${OUT}/${j}.glb`);
    const keep = { keepAttributes: true, keepLeaves: true };
    if (ratio) {
      await doc.transform(dedup(), weld(), thin(ratio, ratio > 0.5 ? 0.0015 : 0.006), prune(keep), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(NORMAL|COLOR_0|TEXCOORD_0|JOINTS_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeColor: 8, quantizeTexcoord: 12, quantizeWeight: 8 }));
      doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    } else await doc.transform(dedup(), weld(), prune(keep), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 14, quantizeColor: 16 }));
    await io.write(`${dest(j)}${suffix}.glb`, doc); if (ratio) console.log(j + suffix, doc.getRoot().listMeshes().filter((m) => /body_human|top_tee|bot_shorts|^shoes|hair_bun|face_smile/.test(m.getName())).map((m) => `${m.getName()} ${m.listPrimitives()[0].getAttribute('POSITION').getCount()}`).join(', '));
  }
  if (j !== 'characters' && existsSync(`${OUT}/${j}.png`)) {
    const { width } = await sharp(`${OUT}/${j}.png`).metadata();
    await sharp(`${OUT}/${j}.png`).webp({ quality: 88 }).toFile(`${dest(j)}.webp`);
    await sharp(`${OUT}/${j}.png`).resize({ width: Math.round(width / 2) }).webp({ quality: 84 }).toFile(`${dest(j)}-lo.webp`);
  }
  console.log('packed', j);
}));
