// Verifies the five language packs: same keys everywhere, same {placeholders},
// and every static $t('key') / t('key') used in src exists in en.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const LOCALES = ['en', 'zu', 'xh', 'af', 'nso'];
const packs = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(fs.readFileSync(path.join(root, 'i18n', `${l}.json`), 'utf8'))]));

const flat = (obj, pre = '', out = {}) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = pre ? `${pre}.${k}` : k;
    if (v && typeof v === 'object') flat(v, key, out);
    else out[key] = String(v);
  }
  return out;
};
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

const en = flat(packs.en);
let problems = 0;
const report = (msg) => { problems += 1; console.log(msg); };

for (const l of LOCALES.slice(1)) {
  const p = flat(packs[l]);
  for (const k of Object.keys(en)) {
    if (!(k in p)) report(`[${l}] missing ${k}`);
    else if (ph(en[k]) !== ph(p[k])) report(`[${l}] placeholder mismatch ${k}: en{${ph(en[k])}} ${l}{${ph(p[k])}}`);
    else if (l !== 'en' && !k.startsWith('language.') && p[k] === en[k] && en[k].replace(/\{\w+\}/g, '').replace(/[^A-Za-z]/g, '').length > 3 && !/^[A-Z][\w ]+$/.test(en[k])) report(`[${l}] untranslated? ${k}`);
  }
  for (const k of Object.keys(p)) if (!(k in en)) report(`[${l}] extra ${k}`);
}
for (const [l, pack] of Object.entries(packs)) {
  for (const [k, v] of Object.entries(flat(pack))) {
    if (/[@|]/.test(v)) report(`[${l}] ${k} contains a vue-i18n special character (@ or |)`);
  }
}

const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(vue|js)$/.test(f)) files.push(p); } };
walk(root);
const used = new Set();
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\$?\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) used.add(m[1]);
  for (const m of src.matchAll(/(titleKey|key):\s*'([a-zA-Z0-9_.]+\.[a-zA-Z0-9_.]+)'/g)) used.add(m[2]);
}
for (const k of used) if (!(k in en) && !Object.keys(en).some((x) => x.startsWith(`${k}.`))) report(`[src] key not in en.json: ${k}`);

console.log(problems ? `\n${problems} problem(s)` : `OK: ${Object.keys(en).length} keys x ${LOCALES.length} locales, ${used.size} static keys used in src`);
process.exit(problems ? 1 : 0);
