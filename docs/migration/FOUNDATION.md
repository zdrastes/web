# SupportHub 2.0 — Phase 2. Foundation

## Результат

Отдельный проект `frontend/` собирает диагностический Vue-экран. Пакеты закреплены в `package-lock.json`. Выбран стек Vue 3.5, Vue Router 4.6, Pinia 3, Vite 8, TypeScript 5.9 в strict mode и Playwright 1.65.1. Запуск проверен на Node.js 26.13.0 и npm 11.20.0. В package.json разрешены ветки Node.js 24 и 26, обе обозначены как LTS. Ветка 24 отдельно не прогонялась. [График выпусков Node.js](https://nodejs.org/en/about/previous-releases)

Единственный Vue-маршрут — диагностическая страница. Точка входа и проверочное состояние находятся в `src/app/`. Для последующих модулей dependency-cruiser проверяет направление слоёв, циклы, невыявленные импорты, импорт между срезами одного слоя и внешний доступ через `index.ts`. Код срезов размещается в подкаталогах `pages`, `widgets`, `features` и `entities`. ESLint проверяет TS/Vue, Prettier форматирование, Stylelint стили SFC.

Сборка использует префикс `/__foundation/`. FastAPI подключает её только через явный аргумент `foundation_dist`. Отдельная CLI-команда поднимает приложение на loopback с временной SQLite и отключает конфигурацию Vault, Keycloak и Tracker до импорта модуля приложения. Обычная точка входа приложения сохраняет прежнюю раздачу. Временный маршрут служит для проверки интеграции сборки, права и миграция страниц обсуждаются в соответствующих этапах.

## Команды

Из корня репозитория.

```powershell
rtk proxy npm --prefix frontend ci
rtk proxy npm --prefix frontend exec playwright -- install chromium
rtk proxy npm --prefix frontend run build
rtk proxy npm --prefix frontend run dev
```

Для разработки Vite выводит локальный адрес. Диагностическая страница открывается по пути `/__foundation/`. После сборки и установки существующих Python-зависимостей можно проверить раздачу через FastAPI.

```powershell
rtk proxy python -m app.foundation_preview
```

В отдельном терминале.

```powershell
$env:FOUNDATION_TEST_ORIGIN = 'http://127.0.0.1:4176'
rtk proxy npm --prefix frontend run test:e2e
Remove-Item Env:FOUNDATION_TEST_ORIGIN
```

Без переменной окружения браузерная проверка запускает Vite preview на свободном локальном порту. С ней запускаются обе проверки, включая HTTP 404 и защищённый legacy-маршрут. Остальные команды.

```powershell
rtk proxy npm --prefix frontend run typecheck
rtk proxy npm --prefix frontend run lint
rtk proxy npm --prefix frontend run lint:styles
rtk proxy npm --prefix frontend run format
rtk proxy npm --prefix frontend run check:boundaries
rtk proxy npm --prefix frontend test
rtk proxy npm --prefix frontend run test:legacy
rtk proxy python -m pytest -q
```

## Проверки и ограничения

| Проверка | Статус | Результат |
|---|---|---|
| Установка и Vite build | PASS | Чистая `npm ci` из lock-файла в отдельном каталоге, сборка HTML/JS/CSS |
| TypeScript, ESLint, Stylelint, Prettier | PASS | Все проверки завершились с кодом 0 |
| Границы импортов | PASS | Чистый граф и намеренные нарушения. Сверено, что проверяются импорты в SFC |
| Vitest | PASS | 2 проверки диагностического состояния и маршрутов |
| FastAPI / pytest | PASS | 112 тестов, включая opt-in mount, MIME, ошибки 404, legacy shell и шаблон отчёта. Временные Python-зависимости установлены из публичного зеркала после ошибки TLS на официальном PyPI |
| Playwright на FastAPI | PASS | 2 проверки с настоящим локальным FastAPI, включая Vue/Pinia, пустой маршрут, отсутствующий ассет, неизвестный API, health и редирект портала |
| Playwright legacy | PASS | 17 текущих HTML/CSS/JS совпадают по SHA-256. Воспроизведены 71/71 PNG и пять групп функциональных проверок на синтетических данных. Условия исходного профиля в [Phase 1](LEGACY_BASELINE.md) |
| Корпоративный npm registry и runners | NOT TESTED | Проверен публичный npm registry и локальная Windows-среда. Адрес внутреннего npm registry в конфигурации проекта не найден |
| Стенд, Docker и production CI | NOT APPLICABLE | Интеграция сборки с контейнером и доставкой запланирована в Phase 6 |

Независимое ревью выявило риск запуска preview с унаследованными интеграциями и обход правила для импортов файлов прямо из корня слоя. Первый закрыт изоляцией CLI, второй отдельным правилом и отрицательной проверкой. Phase 3 начинается отдельным поручением.
