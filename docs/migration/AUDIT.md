# SupportHub 2.0 — Discovery

Дата аудита — 2 декабря 2026 года. Область — текущий checkout `l2-analytics-demo`.

## Git и область аудита

Ветка `main` отслеживает локальную ссылку `origin/main`. HEAD — `e20bbd65f88ea6f9a0be106921f5377a156b666a`. Удалённая ветка отдельно не обновлялась. На входе 36 отслеживаемых файлов были изменены или удалены, 12 файлов не отслеживались. В числе изменений есть SSO, Tracker, портал, тесты, Dockerfile, Helm values и GitLab CI. Аудит описывает это рабочее дерево. HEAD сам по себе его не воспроизводит. Корпоративный deployment и соответствие другой копии SupportHub этой ревизии требуют отдельного подтверждения.

## Среда

| Проверка | Статус | Результат |
|---|---|---|
| Глобальный и проектный AGENTS.md | PASS | Оба прочитаны. Проектный файл игнорируется Git |
| Global Codex Team 2.3 | NOT TESTED | Правила команды и четыре файла team-policy доступны. Маркер версии 2.3 не найден в проверенных глобальных инструкциях и политиках |
| EXPERT | PASS | Подтверждён как текстовый режим по EXECUTION_MODES.md. Указание MODE во вложении применено к архитектурному аудиту. Один исполнитель, без переключения модели |
| Профили | PASS | Локальные профили architect, designer, frontend, backend, qa, reviewer, security, devops присутствуют и перечислены в интерфейсе запуска. Вызов профилей не проверялся |
| Shared Project Memory 1.0 | PASS | Прочитаны политика, индекс и состояние. `docs/agents/` игнорируется Git |
| Superpowers и RTK | PASS | Skill-файлы прочитаны, RTK 0.44.2 запускался |
| Python suite | BLOCKED | Python 3.15 без pytest. Установленный Python 3.13 из WindowsApps не запускается в сессии. CI использует Python 3.12 |
| Статический JS | PASS | Проверку записали в разделе «Верификация» ниже |
| Docker engine | BLOCKED | CLI доступен, локальный named pipe движка недоступен |
| Корпоративный стенд | NOT TESTED | Доступность тестового GitLab runner, Harbor, Ingress, Keycloak, Tracker и постоянной БД не подтверждена |
| Визуальный baseline | NOT TESTED | Съёмка относится к Phase 1 |

## Реальная архитектура

```text
Браузер ── same origin ── FastAPI ── SQLAlchemy ── SQLite / PostgreSQL
                             ├── OIDC ── Keycloak
                             ├── sync_service → tracker_client → WB Tracker
                             └── app/static/ + allowlist файлов docs/
Аналитика: dashboard-app → L2Dashboard (core) ↔ L2Import + JSZip
Портал: portal-tasks → L2TaskAssignments, профиль → SupportHubSession
        employee-workspace → SupportHubSession
```

- `app/main.py` раздаёт публичную оболочку аналитики и защищённые HTML-страницы портала. Аналитика, справочники и задачи имеют серверные проверки функций. Публичный OpenAPI отключён. Маршруты и права сведены в [API_CONTRACTS.md](API_CONTRACTS.md).
- `app/keycloak.py`, `app/auth.py`, `app/db.py` обслуживают OIDC, серверные сессии, учётные записи, доступы, настройки продуктов, групп, меток и спринтов, кэш Tracker и состояние синхронизации. По умолчанию используется SQLite, драйвер Psycopg предусмотрен для PostgreSQL.
- `app/tracker_client.py` загружает и нормализует задачи. `app/sync_service.py` пишет кэш по продуктам, а `app/aggregator.py` собирает отчёт. Первая синхронизация стартует в фоне при настроенном Tracker, далее действует планировщик. Блокировка параллельной синхронизации локальна процессу.
- Портал и аналитика используют прямые DOM-операции, события и отдельные скрипты. Связи, стили, состояние и покрытие будущими тестами перечислены в [UI_INVENTORY.md](UI_INVENTORY.md).

## Инфраструктура

- `deploy/l2-analytics/Dockerfile` собирает Python venv в builder и копирует `app/` и отобранные страницы и ресурсы `docs/`. Runtime слушает порт 8000, один worker. Frontend build в образе отсутствует.
- `.gitlab-ci.yml` подключает корпоративный Python-шаблон v4.11, чарт common-deploy v10.1.0 и задаёт правило production deploy для защищённого семантического тега. `tox.ini` выполняет pytest с JUnit. Итоговый граф заданий и правила MR зависят от подключённого шаблона.
- В трёх cluster-values указан Ingress класса `wb-drive`, regex-путь с внутренним префиксом и rewrite `/$2`. README описывает публичный HTTPS с корня домена и тот же origin для страниц, API и SSO. `common-svc-values.yml` включает Vault autoEnv, путь файла конфигурации задан Dockerfile. Значения из Vault не потребовались.
- `GET /healthz` проверяет ответ процесса. Фактические настройки проб, внешний upstream, доступность предыдущего Docker-образа и поведение релиза не подтверждены.

## Верификация

Статически проверены исходники, маршруты, клиентские вызовы, тестовые сценарии и конфигурация доставки. `node --check` прошёл для `portal-tasks.js`, `employee-workspace.js` и `dashboard-app.js`. В репозитории есть pytest-тесты API/RBAC/OIDC, конфигурации, кэша, агрегации и Tracker. Запуск backend suite заблокирован описанной выше средой. TypeScript, Storybook и проверки Vue неприменимы к текущему checkout. Функциональный и визуальный паритет будут измеряться относительно согласованного снимка.

Результат Discovery — [план миграции](MIGRATION_PLAN.md), [контракты](API_CONTRACTS.md), [инвентарь UI](UI_INVENTORY.md), [риски](RISK_REGISTER.md) и [приёмка](ACCEPTANCE_CRITERIA.md). Переход к Phase 1 требует согласования плана.
