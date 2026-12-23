/**
 * Converts white fluted kitchen assets into numbered webp files.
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
const dest = path.join(root, 'sourses/img/works/kitchen-fluted');

const files = [
  '1.jpg__2_-76092ded-4c73-40c8-a0e7-88ac8f162fd8.webp',
  '2.jpg-fbc13233-8eea-4e5c-9743-51b77f3bd2e0.webp',
  '3__2_-1c2669d4-1ab3-47c1-b97e-7cf772e5ee5f.jpg',
  '4__1_-379280db-ba1c-465e-9c43-37ae47627edf.jpg',
  '5__1_-dafd3602-c9f2-4fe5-87dc-207ece8409ae.jpg',
  '_______-62c726c0-1573-4dd0-b717-2a321707a8ca.webp',
  '______-0ad10004-381e-43cd-8b9e-966a81f6dc89.jpg',
];

fs.mkdirSync(dest, { recursive: true });

files.forEach((name, idx) => {
  const n = String(idx + 1).padStart(2, '0');
  const out = path.join(dest, `${n}.webp`);
  const input = path.join(srcDir, name);
  if (!fs.existsSync(input)) {
    console.error('Missing', input);
    process.exit(1);
  }
  if (name.endsWith('.webp')) {
    fs.copyFileSync(input, out);
    console.log('copy', n);
    return;
  }
  execSync(`npx --yes sharp-cli -i "${input}" -o "${out}"`, { stdio: 'inherit' });
});

console.log(`Done: ${files.length} → ${dest}`);