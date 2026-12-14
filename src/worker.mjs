// Segment processing worker: claims one job, exports it, returns result.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileP = promisify(execFile);
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const QUEUE = (process.env.QUEUE_URL || '').replace(/\/$/, '');
const SECRET = process.env.QUEUE_SECRET;
const WORKER_ID = process.env.WORKER_ID || 'mac-absent-1';
const API = `https://api.telegram.org/bot${TOKEN}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function queue(method, p, body) {
  const r = await fetch(QUEUE + p, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${SECRET}` }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`queue ${p}: ${j.error || r.status}`);
  return j;
}
async function tg(method, body) {
  const r = await fetch(`${API}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json(); if (!j.ok) throw new Error(j.description); return j.result;
}
async function download(fileId, dest) {
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const f = await tg('getFile', { file_id: fileId });
      const r = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${f.file_path}`);
      if (!r.ok) throw new Error('download ' + r.status);
      fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
      return;
    } catch (err) {
      lastErr = err;
      console.log('download retry', attempt + 1, err.message);
      if (attempt < 3) await sleep(3000 * (attempt + 1));
    }
  }
  throw lastErr;
}
async function processJob(job) {
  const dir = path.resolve('data', job.id); fs.mkdirSync(dir, { recursive: true });
  const started = Date.now();
  const hb = setInterval(() => queue('POST', `/jobs/${job.id}/heartbeat`, { workerId: WORKER_ID }).catch(() => {}), 30000);
  try {
    if (!job.presetArchive?.url) throw new Error('preset archive missing');
    const r = await fetch(job.presetArchive.url); if (!r.ok) throw new Error('archive ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (crypto.createHash('sha256').update(buf).digest('hex') !== job.presetArchive.sha256) throw new Error('checksum mismatch');
    const tgz = path.join(dir, 'preset.tgz'); fs.writeFileSync(tgz, buf);
    const preset = path.join(dir, 'preset'); fs.mkdirSync(preset, { recursive: true });
    await execFileP('tar', ['-xzf', tgz, '-C', preset]);
    // Media files in the archive use hashed names; project.xml references
    // the original names. project.json "files" maps original -> hashed path,
    // so rename back to original names or the importer finds no media and
    // exports a black video.
    const proj = path.join(dir, 'proj'); fs.mkdirSync(proj, { recursive: true });
    let mapping = [];
    try { mapping = JSON.parse(fs.readFileSync(path.join(preset, 'project.json'), 'utf8')).files || []; } catch {}
    const mapped = new Set();
    for (const [orig, abs] of mapping) {
      const src = path.join(preset, 'media', path.basename(String(abs)));
      if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(proj, path.basename(String(orig)))); mapped.add(path.basename(String(abs))); }
      else console.log('media missing in archive', orig);
    }
    const walk2 = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk2(p); else if (e.name !== 'project.json' && !mapped.has(e.name)) fs.copyFileSync(p, path.join(proj, e.name)); } };
    walk2(preset);
    console.log('proj files', fs.readdirSync(proj));
    // Replace slot media files with user media by exact original filename.
    // Slot IDs from the preset reader are "amproj:<original filename>".
    // Never fall back to an arbitrary image: multi-project packages contain
    // media from the other project, and overwriting one of those leaves the
    // selected project's slots showing their original media.
    const projectXml = fs.readFileSync(path.join(proj, 'project.xml'), 'utf8');
    for (const [i, photo] of (job.photos || []).entries()) {
      const raw = String(photo.slotId || '');
      const base = path.basename(raw.replace(/^amproj:/, ''));
      const target = path.join(proj, base);
      if (!base || !fs.existsSync(target) || !projectXml.includes(base)) {
        throw new Error(`slot media not found in selected project: ${base || raw}`);
      }
      const incoming = path.join(dir, `slot-${i}-incoming`);
      await download(photo.fileId, incoming);
      if (/\.(jpe?g|png|webp)$/i.test(base)) {
        // Telegram photos are usually JPEG even when the slot file is PNG.
        // Convert to the slot's own format so the importer cannot reject it
        // based on the filename extension.
        const converted = path.join(dir, `slot-${i}${path.extname(base)}`);
        await execFileP('ffmpeg', ['-v', 'error', '-y', '-i', incoming, converted]);
        fs.copyFileSync(converted, target);
      } else {
        fs.copyFileSync(incoming, target);
      }
      console.log('slot', i, base, '->', path.basename(target));
    }
    const amproj = path.join(dir, 'input.amproj');
    await execFileP('zip', ['-qr', amproj, '.'], { cwd: proj });
    const res = Number(String(job.quality).split('-')[0]) || 720;
    const fps = job.quality.endsWith('-120') ? 120 : job.quality.endsWith('-60') ? 60 : 30;
    const outDir = path.join(dir, 'out'); fs.mkdirSync(outDir, { recursive: true });
    const app = process.env.ABSENT_APP;
    const jars = [];
    const walk3 = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk3(p); else if (e.name.endsWith('.jar')) jars.push(p); } };
    walk3(app);
    const cp = ['src', ...jars].join(':');
    console.log('export start', job.quality, res, fps, 'jars', jars.length);
    const { stdout, stderr } = await execFileP('java', [`-Dcompose.application.resources.dir=${process.env.ABSENT_RES || path.join(app, 'Contents/Resources')}`, '-cp', cp, 'Export', amproj, outDir, String(res), String(fps)], { timeout: 50 * 60_000, maxBuffer: 64 * 1024 * 1024 }).catch(e => { console.log(e.stdout || ''); console.error(e.stderr || ''); throw e; });
    console.log(stdout.slice(-2000)); if (stderr) console.error(stderr.slice(-1000));
    const outs = fs.readdirSync(outDir).filter(f => f.endsWith('.mp4'));
    if (!outs.length) throw new Error('no output mp4');
    const outFile = path.join(outDir, outs[0]);
    const probe = await execFileP('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames,r_frame_rate', '-of', 'json', outFile]).then(x => JSON.parse(x.stdout)).catch(() => ({}));
    const st = probe.streams?.[0] || {};
    // Guard: never send a black/empty result as success.
    for (const t of [1.5, Math.max(1.5, (job.durationMs || 3000) / 2000)]) {
      const { stderr: ss } = await execFileP('ffmpeg', ['-v', 'info', '-ss', String(t), '-i', outFile, '-frames:v', '1', '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YAVG', '-f', 'null', '-']).catch(e => ({ stderr: e.stderr || '' }));
      const m = String(ss).match(/YAVG=([0-9.]+)/);
      console.log('frame luma at', t, m ? m[1] : 'unknown');
      if (m && Number(m[1]) > 5) break;
      if (t > 1.5) throw new Error('export result is black/empty');
    }
    const renderSeconds = Math.round((Date.now() - started) / 1000);
    const form = new FormData();
    form.append('chat_id', String(job.chatId));
    form.append('caption', `Selesai. ${st.width || res}x${st.height || ''}, render ${renderSeconds} detik di Worker Mac.`);
    form.append('video', new Blob([fs.readFileSync(outFile)], { type: 'video/mp4' }), 'render.mp4');
    const sent = await fetch(`${API}/sendVideo`, { method: 'POST', body: form }).then(x => x.json());
    if (!sent.ok) throw new Error('sendVideo: ' + sent.description);
    await queue('POST', `/jobs/${job.id}/complete`, { workerId: WORKER_ID, result: { width: st.width, height: st.height, frameCount: Number(st.nb_frames) || job.frameCount, renderSeconds, workerId: WORKER_ID, fileId: sent.result.video?.file_id } });
    console.log('done', renderSeconds, 's');
  } catch (err) {
    console.error('job failed:', err.message);
    await queue('POST', `/jobs/${job.id}/fail`, { workerId: WORKER_ID, error: err.message }).catch(() => {});
  } finally { clearInterval(hb); }
}
for (let i = 0; i < 12; i++) {
  const { job } = await queue('POST', '/claim', { workerId: WORKER_ID }).catch(() => ({ job: null }));
  if (job) { await processJob(job); process.exit(0); }
  await sleep(10000);
}
console.log('no job, exit');
