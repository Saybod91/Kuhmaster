# Kuhmaster

Вёрстка сайта «Кухмастер» (мебель на заказ) по макету Figma. План — в [roadmap.md](roadmap.md).

## Стек
- HTML + SCSS (`sass`), чистый JS
- Vite — dev-сервер и сборка
- `vite-plugin-html-inject` — HTML-компоненты: `<load src="components/hero/hero.html" />`
- `vite-plugin-singlefile` — сборка в один `index.html`

## Структура
```
index.html
sourses/
  css/   main.scss, _variables.scss
  img/
  js/    main.js
components/
  button/  button.html, button.scss
  hero/    hero.html, hero.scss
roadmap.md    план
tech-debt.md  тех. долг
```

## Компоненты
Папка на компонент: `name.html` + `name.scss` (+ `name.js` при необходимости).
HTML подключается тегом `<load>`, SCSS — через `@use` в `sourses/css/main.scss`.
В SCSS компонента токены доступны как `@use 'variables' as *;` и `@use 'mixins' as *;`.

Кнопка `components/button/button.html`, аргументы: `label`, `href`, `variant` (`light` | `outline`),
`class` (доп. классы), `attrs` (доп. атрибуты, значения в одинарных кавычках):
```html
<load src="components/button/button.html" label="Обсудить проект" href="#contact" variant="light" />
<load src="components/button/button.html" label="Telegram" href="https://t.me/nick" variant="outline"
      attrs="target='_blank' rel='noopener'" />
```

## Запуск
```
npm install
npm run dev      # http://localhost:5274
npm run build    # dist/index.html + dist/img/
npm run preview
```
