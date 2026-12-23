/**
 * Converts beige shaker kitchen assets into numbered webp files.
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
const dest = path.join(root, 'sourses/img/works/kitchen-beige');

const files = [
  '1773042347164-3cd49931-f5a7-4b47-a7be-3e70466bf77e.jpg',
  '1773044712886-82bf0e10-f614-444b-9dc7-8a97c8c41c24.jpg',
  '1773044945461_2_-f76e839d-690a-4fb0-86d8-1ad2d1f8fbd7.jpg',
  '1773165221528-5ce5664f-dc0b-4bf5-91f3-94bd593fa86d.jpg',
  '1782901010501-e6ddd49d-0861-44b4-bab4-bca1a4cbf58b.jpg',
  '1782901104922-de03abec-29f3-4bd3-9c73-5fdd24c2fce0.jpg',
  '1790576052648-db189a42-1a48-40e8-a1dd-1b7087e21cd2.png',
  '1790576318891-2ed9587f-8a5a-42e2-9311-a7e75a494bcc.jpg',
  '1790578169273-4bf8abd9-09da-4d08-a358-cefe0ff10d4c.jpg',
  'PSX_20260701_115019-c24f30c7-198a-4609-be59-d82ef11ee017.jpg',
  'Screenshot_20260928_110206_Canva-b9c96b64-17fd-41e5-afac-7ac91d5c08c3.jpg',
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
  execSync(`npx --yes sharp-cli -i "${input}" -o "${out}"`, { stdio: 'inherit' });
});

console.log(`Done: ${files.length} → ${dest}`);