/**
 * Converts dark gray kitchen assets into numbered webp files.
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
const dest = path.join(root, 'sourses/img/works/kitchen-gray');

const files = [
  '1.jpg__4_-4c4682a9-6a57-41a6-b939-ea813e3bd45a.webp',
  '2.jpg__2_-ad3fe1d5-43ce-4d77-81b8-718c6fc949a2.webp',
  '3.jpg__1_-2136da57-bee3-466c-9997-e328af00a943.webp',
  'PSX_20220704_150007-fba6b571-0c43-4864-93e4-29f621da3fff.jpg',
  'PSX_20220704_150032-ef0c05a1-c4fd-4900-bf68-2ddbb0dfb11c.jpg',
  'PSX_20220704_150220-61b40d23-ae93-41dd-a1ad-7d693ef3dba0.jpg',
  'PSX_20220704_150333-6995faf5-d0cd-4bda-9267-33702df87af5.jpg',
  'PSX_20220704_150420-c05f8b6d-2c34-482b-9fe4-348b076e0aee.jpg',
  'PSX_20220704_150550-66e78917-825b-4227-bcce-7290441fd6d4.jpg',
  'PSX_20220704_150642-34a18f6e-ba69-4160-ab51-170a4b27bb3a.jpg',
  'PSX_20220704_150658-99c1b0de-1f2f-4c1c-b205-67e5357e8df3.jpg',
  'PSX_20220704_150716-64ce0edf-d3c5-4f8d-90d1-4fe05886a578.jpg',
  'PSX_20220704_152441-23ca7042-dcbc-41e5-adbd-d03144adae65.jpg',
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