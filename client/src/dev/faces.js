// Opened as /?faces by tools/faces.js to render character portraits to files.
import { CHARACTERS } from '../../../shared/rules.js';
import { portrait } from '../players/studio.js';

const out = {};
for (const c of CHARACTERS) out[c] = await portrait(c, 256);
window.__faces = out;
