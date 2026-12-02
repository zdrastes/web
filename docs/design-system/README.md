# SupportHub — Design System

Phase 3 охватывает компоненты главной страницы портала. Источник оформления — [legacy-эталон](../migration/LEGACY_BASELINE.md). Витрина и [пилот](../migration/PILOT.md) используют одну Vue-композицию.

## Каталог

- **Foundation / Portal tokens** — образцы цветовых токенов.
- **UI / Portal header** — шапка и описание входных параметров.
- **UI / Portal section card** — три варианта карточки, длинный заголовок, переход фокуса клавишей Tab и интерактивный hover.
- **Layout / Portal home** — полная композиция главной для сопоставления с исходными кадрами.

Storybook 11 использует Vue/Vite, Controls, Autodocs и панель Accessibility. Команды запускаются из корня репозитория.

```powershell
rtk proxy npm --prefix frontend ci
rtk proxy npm --prefix frontend exec playwright -- install chromium
rtk proxy npm --prefix frontend run storybook
rtk proxy npm --prefix frontend run test:design
rtk proxy npm --prefix frontend run test:legacy
```

Локальный каталог слушает порт 6006. `test:design` собирает статический Storybook, открывает историю в Chromium и сравнивает её с эталоном. При расхождении Playwright сохраняет фактический PNG и diff в `frontend/design-test-results/`. Значения пиксельного допуска равны нулю. Дополнительно сравниваются хеши PNG, а режим записи эталонов отклоняется перед запуском. [Storybook для Vue/Vite](https://storybook.js.org/docs/get-started/frameworks/vue3-vite)

## Проверки Phase 3

| Проверка | Статус | Результат |
|---|---|---|
| Паритет главной | PASS | Семь из семи полных кадров Storybook совпали с legacy побайтно на исходном профиле Windows и Chromium 159.0.8154.6 |
| Интерактивность и изоляция | PASS | Видимый фокус, порядок четырёх ссылок, нативный hover, reduced motion, ширины 650/651 и 680/681 px и отсутствие стилей карточки у соседнего элемента |
| Компонентные и сборочные проверки | PASS | 5 новых тестов Vue Test Utils, 7 Vitest всего. Прошли Storybook build, сборка Foundation, strict TypeScript, ESLint, Stylelint, Prettier и границы импортов |
| Legacy-регрессия | PASS | 17 исходных файлов и 71 из 71 эталонных кадров совпали |
| Другие UI-профили | NOT TESTED | Остальные ОС, браузеры и профили шрифтов требуют собственных сравнений |

Независимое ревью привело к проверке настоящим указателем, явному языку русского контента и защите эталонов от режима обновления. Первые прогоны показали различие в растеризации логотипа на двух размерах. Возврат к исходному способу отрисовки фонового PNG устранил расхождение. Новые dev-зависимости закреплены в lock-файле. Из-за требований jsdom ветка Node.js 24 начинается с 24.15, локальный прогон выполнен на 26.13. Vite выдаёт предупреждение о размере отдельных чанков Storybook. Статический каталог собирается отдельно от runtime.

См. [токены](DESIGN_TOKENS.md), [компоненты](COMPONENT_GUIDE.md) и [правила CSS](CSS_POLICY.md).
