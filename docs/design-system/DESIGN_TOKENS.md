# Токены портала

Переменные объявлены на `.portal-theme` в `frontend/src/shared/ui/portal/portal-tokens.css`. Значения взяты из `docs/css/supporthub.css` и правил портала, сохранённых в архиве Playwright baseline.

| Группа | Токен | Значение |
|---|---|---|
| Поверхность | `--portal-surface`, `--portal-glow` | `#f5f3fa`, `#e9e0ff` |
| Текст | `--portal-text`, `--portal-text-secondary` | `#191527`, `#5c526d` |
| Фокус | `--portal-focus`, `--portal-brand-focus` | `#7040c4`, `#8955bd` |
| Гарнитура | `--portal-font` | Segoe UI, system-ui, sans-serif |
| Заголовки | `--portal-title-size`, `--portal-intro-size`, `--portal-card-title-size` | 38–83 px, 17–21 px, 24–36 px с масштабированием по ширине |
| Рамка | `--portal-shell-max`, `--portal-shell-gutter`, `--portal-header-height` | Максимум 1100 px, суммарные поля 64/32 px, шапка 92/68 px |
| Сетка | `--portal-grid-gap` | 20 px |
| Карточка | `--portal-card-height`, `--portal-card-padding`, `--portal-card-radius` | Минимум 300/258 px, внутренний отступ 28/22 px, радиус 26 px |
| Тень карточки | `--portal-card-hover-shadow` | `0 18px 36px #39245f24` |
| Логотип | `--portal-brand-width`, `--portal-brand-radius`, `--portal-brand-gap` | 118–156 px с масштабированием, 7 px, зазор 12/8 px |

Сетка и размеры карточек переключаются при 680 px. Компоновка подписи логотипа переключается при 650 px. Палитры трёх карточек объявлены в их компоненте. Локальные градиенты и геометрия иллюстраций относятся к вариантам карточки.
