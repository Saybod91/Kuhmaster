/**
 * One-off: converts PSX wardrobe JPGs from agent assets into numbered webp files.
 */
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.resolve(
  root,
  '../../../Users/bobfi/.grok/agent-host-daemon/projects/C-Web-kuhmaster-web/assets',
);
const dest = path.join(root, 'sourses/img/works/wardrobe/white-ldsp');

fs.mkdirSync(dest, { recursive: true });

const files = fs
  .readdirSync(srcDir)
  .filter((f) => f.startsWith('PSX_20240731_') && f.endsWith('.jpg'))
  .sort();

for (let idx = 0; idx < files.length; idx += 1) {
  const n = String(idx + 1).padStart(2, '0');
  const out = path.join(dest, `${n}.webp`);
  if (fs.existsSync(out)) continue;
  const input = path.join(srcDir, files[idx]);
  execSync(`npx --yes sharp-cli -i "${input}" -o "${out}"`, { stdio: 'inherit' });
}

console.log(`Converted ${files.length} files → ${dest}`);