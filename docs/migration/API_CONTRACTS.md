# Контракты текущего SupportHub

Источник — обработчики и модели запросов `app/main.py`, сериализаторы `app/db.py`, поведение клиентов `app/static/js/dashboard-app.js`, `docs/js/portal-tasks.js` и тесты `tests/test_api.py`, `tests/test_auth_oidc.py`. Статическая сверка. Автоматически опубликованной схемы нет: FastAPI создаётся с `openapi_url=None`.

| Метод и путь | Доступ | Запрос и результат |
|---|---|---|
| GET `/api/me` | Публичный | `username`, `display_name`, `is_admin`, `permissions[]`. Аноним получает null, null, false и пустой список |
| GET `/api/data` | `dashboard` | `weeks` 1–104 при явной передаче, либо пара `date_from` / `date_to`; возвращает `source`, `generated_at`, `stale`, `data`. Приоритет — диапазон, спринты, недельное окно. Некорректный диапазон даёт 422 |
| GET / PUT `/api/settings` | `settings` | PUT передаёт `groups`, включая привязку к продукту и порядок меток. Оба возвращают `products`, `groups` |
| GET / POST `/api/products` | `settings` | POST принимает имя, namespace и код проекта. Возвращают `products` |
| PUT / DELETE `/api/products/{product_id}` | `settings` | PUT обновляет продукт и возвращает `products`. DELETE возвращает `products`, `groups` |
| GET / PUT `/api/sprints` | `sprints` | PUT заменяет `sprints[]`, оба возвращают список. Сохраняются проверки границ, дубликатов и пересечений |
| GET / PUT `/api/labels` | `settings` | GET возвращает `notes` и `defaults`. PUT принимает и возвращает `notes` |
| GET / POST `/api/users` | GET — `users`; POST — `users` и роль admin | POST создаёт карточку. Оба возвращают `users` |
| PUT `/api/users/{username}` | `users` и роль admin | Редактирует карточку, возвращает `users`. Попытка изменить собственную роль или функции даёт 422 |
| GET `/api/tracker/labels` | `settings` | Query `product`; ответ `product_id`, `labels[{label,groups}]`, `hidden[]` |
| PUT `/api/tracker/labels/hidden` | `settings` | Query `product`, тело `{labels: string[]}`, обновлённый справочник |
| POST `/api/sync` | `sync` | Запускает синхронизацию, возвращает сводку. 409 при параллельном запуске в процессе, 503 при недоступности или отсутствии конфигурации |
| GET `/portal/api/tasks` | `dashboard`; дополнительно `settings` для `personal=false` | По умолчанию `personal=true`. До 1000 записей кэша в `tasks`, личная выборка проверяет логин исполнителя на сервере |

Запись задачи содержит `id`, `cache_key` (`product_id:issue_key`), `title`, `status`, `open`, `labels`, `created_at`, `executor`, `executor_name`. UI переводит даты задач в московскую календарную дату. Действия ежедневного списка и операции пространства сотрудника используют browser storage. Для них API в текущем дереве отсутствует.

## Сессия и раздача

- `GET /auth/login` → Keycloak с PKCE. `GET /auth/callback` завершает вход и устанавливает серверную сессию через cookie. `POST /auth/logout` завершает сессию и возвращает `{ok: true, logout_url}`. UI работает с текущей cookie-сессией.
- Отсутствие действующей сессии для защищённых API даёт 401, отсутствие функции даёт 403. Права читаются сервером на каждом запросе. Скрытие элемента интерфейса повторяет серверное правило для UX. Для изменяющих запросов middleware проверяет origin и Fetch Metadata.
- Пресеты `app/db.py`: viewer — `dashboard`; editor — `dashboard`, `sync`, `settings`, `period`, `sprints`; admin — все функции, включая `users`. Явный список функций заменяет пресет, пустой список допустим. `period` и `sprints` проверяются как самостоятельные функции.
- `/` и `/l2-report.html` отдают HTML аналитики. `/portal/`, `/portal/tasks.html`, `/portal/employee.html` требуют действующую сессию и перенаправляют анонима. `/portal/analytics.html` перенаправляет на `/`. Маршруты статики портала ограничены allowlist. `/healthz` отдаёт `{"status":"ok"}`.
- Для Vue предлагается сохранить same-origin запросы, типизировать DTO по наблюдаемому поведению и контрактным fixtures. Для ответов на базе `dict[str, Any]` типы подтверждаются снимками тестовых ответов. Генерацию типов оценить после появления достаточно полной локальной схемы.
