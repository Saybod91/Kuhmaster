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
components/   выделенные компоненты (папка на компонент: .html/.scss/.js)
```

## Запуск
```
npm install
npm run dev      # http://localhost:5274
npm run build    # dist/index.html + dist/img/
npm run preview
```
