import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileP = promisify(execFile);
const { AM } = await import('am-render');
await AM.loadPreset('https://alightcreative.com/am/share/u/pI4CVgastcfloNOyEhWQRk9LD543/p/Kjt3LERDZ7-edc9072a303f9bf6');
await AM.close();
const cacheRoot = '.am-render-cache/projects';
const proj = fs.readdirSync(cacheRoot).map(d => path.join(cacheRoot, d)).find(d => fs.existsSync(path.join(d, 'project.xml')));
console.log('project', proj);
let mapping = [];
try { mapping = JSON.parse(fs.readFileSync(path.join(proj, 'project.json'), 'utf8')).files || []; } catch {}
fs.mkdirSync('bench-proj', { recursive: true });
const mapped = new Set();
for (const [orig, abs] of mapping) {
  const src = path.join(proj, 'media', path.basename(String(abs)));
  if (fs.existsSync(src)) { fs.copyFileSync(src, path.join('bench-proj', path.basename(String(orig)))); mapped.add(path.basename(String(abs))); }
}
const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name);
  if (e.isDirectory()) walk(p); else if (e.name !== 'project.json' && !mapped.has(e.name)) fs.copyFileSync(p, path.join('bench-proj', e.name)); } };
walk(proj);
await execFileP('zip', ['-qr', path.resolve('bench.amproj'), '.'], { cwd: 'bench-proj' });
console.log('bench.amproj siap', fs.statSync('bench.amproj').size);
