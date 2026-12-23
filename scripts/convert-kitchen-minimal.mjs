/**
 * Converts white minimal kitchen assets into numbered webp files.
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
const dest = path.join(root, 'sourses/img/works/kitchen-minimal');

const files = [
  '1-64524d0b-a9f7-421b-bc30-76e6ad706ea7.jpg',
  '192-________-1-2a1f702a-6274-450f-bbec-84e3823f32a3.jpg',
  '192-________-2-2b0abf58-97e8-4b8c-a1bf-44d193bed4ff.jpg',
  '192-________-4-62445831-32bf-43b9-9566-434fb3987ac5.jpg',
  '2__2_-da7392c4-f853-460c-b3fd-86b22b095ed8.jpg',
  '3__4_-36fef29f-479f-4bdc-8eae-cac9e4d33224.jpg',
  'photo.jpg__6_-4d723e8f-1037-4ef5-b0e4-6d131d07d86f.webp',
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
    return;
  }
  execSync(`npx --yes sharp-cli -i "${input}" -o "${out}"`, { stdio: 'inherit' });
});

console.log(`Done: ${files.length} → ${dest}`);