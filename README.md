# Kuhmaster

Вёрстка сайта «Кухмастер» (мебель на заказ) по макету Figma. План — в [roadmap.md](roadmap.md).

## Стек
- HTML + SCSS (`sass`), чистый JS
- Vite — dev-сервер и сборка
- `vite-plugin-html-inject` — HTML-компоненты: `<load src="components/hero/hero.html" />`
- `vite-plugin-singlefile` — сборка в один `index.html`
- `swiper` — слайдер проектов

## Структура
```
index.html
about.html        страница «Обо мне»
contacts.html     страница «Контакты»
blog.html         лента блога
blog-shkaf.html   статья «Книжный шкаф»
payment.html      оплата, доставка, гарантия
calc.html         расчёт стоимости кухни
staging.html      хоумстейджинг / направление
furniture.html    корпусная мебель / направление
cabinets.html     шкафы / направление (рыба, плейсхолдер)
bathroom.html     ванная / направление (рыба, плейсхолдер)
wardrobe.html     гардеробная / направление (рыба, плейсхолдер)
kids.html         детская / направление
privacy.html      политика конфиденциальности (152-ФЗ, cookie)
sitemap.html      карта сайта
sourses/
  css/   main.scss, _variables.scss
  img/
  js/    main.js
components/
  header/         шапка (компакт на скролле, spy, бургер)
  footer/         подвал
  logo/           знак + слово KuhMaster (шапка/подвал); печать — sourses/img/logo-seal.svg
  button/         button.html (<a>), button-action.html (<button>), button.scss
  hero/           hero.html, hero.scss
  quiz/           секция + quiz-card.html (шаги 1–5, [data-quiz]), quiz.js
  quiz-manager/   менеджер + подсказка шага
  option-card/    карточка-вариант (radio)
  projects/       projects.html, projects.scss, projects.js (табы + Swiper)
  project-card/   карточка проекта
  services/       services.html, services.scss
  service-card/   плитка услуги (номер + заголовок + текст + стрелка)
  realization/    сравнение 3D-проекта и готовой кухни
  contact/        блок контактов на странице
  feedback/       модалка заявки ([data-feedback], кнопки data-feedback-open)
  process/        порядок работ (8 шагов)
  reviews/        виджет отзывов Яндекс Карт
  works/          избранные работы: на главной фильтры + все проекты; на направлениях без фильтра, только своя категория (`works.js`)
  about/          страница «Обо мне»: hero, статья с «читать далее»
  contacts/       страница «Контакты»: интро, связаться, карта Яндекса, реквизиты
  blog/           лента (`blog.html`) и статья (`post.html`)
  payment/        оплата, доставка, гарантия
  calc/           расчёт стоимости + квиз
  staging/        страница направления «Хоумстейджинг»
  furniture/      страница направления «Другая корпусная мебель»
  cabinets/       шкафы на заказ
  bathroom/       мебель для ванной
  wardrobe/       гардеробная на заказ
  privacy/        политика конфиденциальности
  sitemap/        карта сайта
  cookies/        баннер cookie + заглушки Яндекс-виджетов
roadmap.md    план
tech-debt.md  тех. долг
```

## Компоненты
Папка на компонент: `name.html` + `name.scss` (+ `name.js` при необходимости).
HTML подключается тегом `<load>`, SCSS — через `@use` в `sourses/css/main.scss`.
В SCSS компонента токены доступны как `@use 'variables' as *;` и `@use 'mixins' as *;`.

Квиз в любое место: `<load src="components/quiz/quiz-card.html" />` (инициализация `initQuiz()` в `main.js`).
Модалка один раз в конце страницы: `<load src="components/feedback/feedback.html" />`, открытие — `data-feedback-open`.

Кнопка `components/button/button.html`, аргументы: `label`, `href`, `variant` (`light` | `outline`),
`class` (доп. классы), `attrs` (доп. атрибуты, значения в одинарных кавычках):
```html
<load src="components/button/button.html" label="Обсудить проект" href="#feedback" variant="light"
      attrs="data-feedback-open" />
<load src="components/button/button.html" label="Telegram" href="https://t.me/nick" variant="outline"
      attrs="target='_blank' rel='noopener'" />
```

## Запуск
```
npm install
npm run dev         # http://localhost:5274
npm run build       # dist/index.html + dist/img/
npm run build:demo  # demo/index.html (CSS+JS внутри) + картинки, открывается с диска
npm run preview
```

Демонстрация: `npm run build:demo` → `demo/index.html` (CSS+JS внутри) + дерево `demo/sourses/img/`. Пути относительные (`./sourses/img/...`), открывается с диска без сервера. Архив: распаковать так, чтобы `index.html` лежал рядом с папкой `sourses/`, открыть `index.html`. Виджет отзывов Яндекса требует сеть.
