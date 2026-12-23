/**
 * Converts the white-brick kitchen photo set into numbered webp files.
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
const dest = path.join(root, 'sourses/img/works/kitchen-brick');

const files = [
  'PSX_20230317_180546-d084bcaf-b6c4-4f4c-94c2-34d542e908ce.jpg',
  'PSX_20230317_181744-dc372446-161a-48ee-93d0-e9a00d2a6d77.jpg',
  'PSX_20230317_182150-3d36ed30-19ae-4791-81ce-ef44cb201534.jpg',
  'PSX_20230317_190053-52c81328-aa5b-491d-b8d7-7e956d57cdde.jpg',
  'PSX_20230319_090916-252ff5ea-bd9f-41d6-9b85-45170fcb78c2.jpg',
  'PSX_20230319_091125-261f499b-f202-478a-b98c-e69b1dcefa67.jpg',
  'PSX_20230319_091604-91df3887-4539-482e-bbc5-87f129046f67.jpg',
  'PSX_20230319_091824-7ad0a51c-275c-4bb7-b3d3-73f5deeb4612.jpg',
  'PSX_20230319_092517-f0397857-d50a-40b6-bfe0-163b70999a5a.jpg',
  'PSX_20230319_093415-bcfaeb58-2412-43c9-9442-65126d6e954c.jpg',
  'PSX_20230320_083640-26bda90f-312d-4682-9ac2-3fb58f231a8c.jpg',
  'PSX_20230320_111005-719beca5-fb9b-4a45-8cfe-fbd316e4d912.jpg',
  'PSX_20230320_111155-d6426608-67ba-42ec-9074-dcddc5690bf0.jpg',
  'PSX_20230320_115908-05df0a95-87a1-45af-8c15-17fadf5433ce.jpg',
  'PSX_20230320_121830-28a95755-4485-435e-a53e-fa3180a06def.jpg',
  'PSX_20230320_123911-34f5eeac-415f-44ab-a7b5-d75e95c61092.jpg',
  'PSX_20230320_124123-b0dc500b-7d82-4979-a9fb-0f18a94f8eb8.jpg',
  'PSX_20230320_124216-db5f9865-3e6d-439b-b23b-f3f6216c9ce9.jpg',
  '_______-cd01f0f0-67f2-45eb-b3a6-062a40a4caa0.webp',
  '______-4726b9d1-2afb-48fe-ab27-b038cd934656.jpg',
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