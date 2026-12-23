/**
 * Appends kitchen-fluted works article with lorem ipsum captions.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const kitchenHtml = path.join(root, 'components/works/by-cat/kitchen.html');

if (kitchenHtml.includes('id="kitchen-fluted"')) {
  console.log('kitchen-fluted already present');
  process.exit(0);
}

const n = 7;
const base = '/sourses/img/works/kitchen-fluted/';
const alt = 'Lorem ipsum dolor sit amet';
const cap = 'Lorem ipsum';
let album = '';
for (let i = 1; i <= n; i += 1) {
  const num = String(i).padStart(2, '0');
  album += `            <figure>
              <img data-project-photo src="${base}${num}.webp" alt="${alt}" width="1080" height="1440" loading="lazy">
              <figcaption>${cap}</figcaption>
            </figure>
`;
}

const article = `<article
        class="works__project"
        id="kitchen-fluted"
        data-project
        data-cat="kitchen"
        data-num="06"
        data-type="Кухня на заказ"
        itemscope
        itemtype="https://schema.org/Product"
      >
        <button class="works__item" type="button" data-open="kitchen-fluted">
          <img src="${base}01.webp" alt="${alt}" width="1080" height="1440" loading="lazy">
          <span class="works__go" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8h12M9 3l5 5-5 5"/></svg></span>
          <span class="works__meta">
            <small>06 / Кухня на заказ</small>
            Lorem ipsum
            <small>Lorem ipsum</small>
          </span>
        </button>
        <button class="works__params" type="button" data-open="kitchen-fluted">Параметры</button>

        <div class="works__passport">
          <h3 class="works__passport-title" data-project-title itemprop="name">Lorem ipsum dolor sit amet</h3>
          <p class="works__passport-lead" itemprop="description">Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p>
          <p class="works__passport-place" data-project-place itemprop="areaServed">Lorem ipsum</p>

          <div class="works__album" data-project-album>
${album}          </div>
        </div>
      </article>
`;

fs.appendFileSync(kitchenHtml, `\n${article}`);
console.log('Appended kitchen-fluted article');