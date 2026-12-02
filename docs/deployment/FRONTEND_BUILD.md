# SupportHub — Phase 6. Сборка и stage

Исторический отчёт Phase 6. Действующая конфигурация описана в [инструкции Phase 8](STAGE_RELEASE.md).

| Параметр | Значение |
|---|---|
| Проект | [SupportHub в GitLab](https://gitlab.wildberries.ru/icad/l2-support/support-hub) |
| Namespace и release | `l2-support`, `l2-analytics` |
| Стейдж | `k8s.stage-el` |
| Производственный кластер | `k8s.prod-xs`; ручной stage job охватывает только стейдж |
| Vault | [Stage](https://vault.wildberries.ru/ui/vault/secrets-engines/services/list/l2-support/stage/) и [prod](https://vault.wildberries.ru/ui/vault/secrets-engines/services/list/l2-support/prd/) |

## Сборка и CI

Dockerfile сначала выполняет `npm ci` и `build:pilot` в отдельном Node 26.13.0 stage. Python runtime получает четыре HTML-входа, манифест и статические ресурсы в `/app/frontend/dist-pilot`. Исходные legacy-страницы, JS, CSS и шаблон отчёта включены в тот же образ для отката. Node, `node_modules` и каталог Storybook нужны только при разработке и проверках. В Python builder расширение Psycopg собирается с dev-заголовками, Python runtime использует системную `libpq` той же версии. [Многостадийная сборка Docker](https://docs.docker.com/build/building/multi-stage/) · [Установка Psycopg](https://www.psycopg.org/psycopg3/docs/basic/install.html)

```powershell
rtk proxy docker build -f deploy/l2-analytics/Dockerfile -t supporthub:phase6 .
```

Для контрольной сборки вне корпоративной сети `BASE_IMAGE` можно заменить на `python:3.12-alpine3.21`. Если требуется зеркало PyPI или npm, используйте `PYTHON_PACKAGE_INDEX` или `NPM_REGISTRY` с адресом без реквизитов доступа.

GitLab `frontend:quality` выполняет typecheck, lint, Stylelint, Prettier, проверки импортов, Vitest и обе сборки. `frontend:visual` запускается при заданном `SUPPORTHUB_WINDOWS_RUNNER_TAG`. Для точного сравнения этому runner нужны исходный профиль Windows, Node и Chromium из [манифеста эталонов](../../tests/legacy-baseline/reference/manifest.json), а также Python для локального FastAPI. В случае падения файлы сравнения сохраняются в артефактах GitLab. [Синтаксис GitLab CI](https://docs.gitlab.com/ci/yaml/)

Внешний шаблон `/pipelines/python.yml` версии `v4.11` закрыт. Перед ручной выкаткой сверьте merged YAML на проекте. Шаблон должен классифицировать защищённую основную ветку как `CI_TMPL_ENVIRONMENT_NAME=stage`, а унаследованные зависимости deploy должны дождаться тестов. Подтвердите доступ runner к Node, npm, Alpine, Harbor и к дочернему stage-пайплайну. Проверьте `imagePullSecrets` и доступ `vault.autoEnv` именно в `l2-support`. Настройки prod-xs подготовлены, правило deploy для него закрыто.

## Stage без Keycloak и PostgreSQL

Stage entrypoint устанавливает `KEYCLOAK_ENABLED=0` и включает Vue четырьмя флагами из [Phase 5](../migration/FUNCTIONAL_MIGRATION.md). При выключенном SSO вход и callback отвечают 503. Портал продолжает проверять сессию, защищённые API возвращают 401. На стейдже доступно проверять запуск, публичную оболочку аналитики, Vue-ресурсы и Ingress. Сценарии с аутентификацией проверяются локально на синтетических сессиях.

Настройки из `/vault/secrets/env` имеют приоритет над entrypoint. Если перечисленные флаги заданы в файле Vault, изменяйте эффективные значения там. После выдачи клиента Keycloak заполните его настройки и включите `KEYCLOAK_ENABLED=1`. При пустом `DB_URL` используется SQLite внутри пода, рассчитанная на проверку запуска. После выдачи корпоративного PostgreSQL подключите его через `DB_URL` с согласованным TLS. В проверках используются данные и реквизиты локальных контейнеров.

## Ingress, проверка и откат

Сохранён внутренний префикс `/l2-support/l2-analytics`. Ingress класса `wb-drive` удаляет его по правилу `/$2`. Внешний HTTPS origin должен отдавать приложение с корня, включая `/portal/pilot-assets/`, `/api/` и `/auth/callback`. Внутренний префикс добавляется внешним upstream.

```powershell
rtk proxy python deploy/l2-analytics/smoke.py --base-url http://l2-support-ingress-controller.l2-support.k8s.stage-el/l2-support/l2-analytics --frontend vue --sso disabled
```

На внешнем адресе используйте его HTTPS origin без внутреннего префикса. Smoke делает GET-запросы и проверяет `/healthz`, CSP, MIME Vue-ресурсов, 401/303/404/503 и HTML-шаблон отчёта.

Для отката Vue установите соответствующие флаги в `legacy` с учётом приоритета Vault, перезапустите экземпляр и запустите тот же smoke с `--frontend legacy`. Откат представления использует тот же образ и БД. Для отдельного отката Kubernetes-релиза подтвердите в Harbor digest предыдущего рабочего образа перед выкаткой. Корпоративный digest и процедура rollback не подтверждены.

## Граница проверки

| Проверка | Статус | Результат |
|---|---|---|
| Docker | PASS | Образ `supporthub:phase6-local` собран с публичным Python 3.12 Alpine 3.21 и зеркалом PyPI после ошибок корпоративного DNS и TLS PyPI. Четыре входа прошли проверку манифеста. В runtime отсутствуют Node, Storybook и `node_modules` |
| FastAPI и откат | PASS | Vue + отключённый SSO через тестовый файл Vault. Тот же образ в legacy-режиме сохранил старые маршруты и шаблон отчёта |
| Rewrite | PASS | Проверено через локальный Nginx с тем же префиксом. Локальный YAML обоих cluster overlays разобран, совпадение маршрутов проверено |
| PostgreSQL | PASS | Приложение запустилось на временном PostgreSQL 16 через Psycopg C и выполнило `select 1` |
| CI и регрессия | PASS | Команды `frontend:quality` прошли в локальном Linux-образе. 119 pytest, 77 Playwright на FastAPI, 71/71 кадров legacy |
| Корпоративный stage | BLOCKED | Недоступны внутренний DNS и подключение kubectl |

GitLab, Harbor, Vault и stage Ingress не разрешились из локальной среды. В `kubectl` отсутствует контекст. Слияние шаблона, корпоративные runners, получение секретов и live-выкатка остаются непроверенными. Состояние корпоративных PostgreSQL и Keycloak соответствует ожиданию выдачи, WB Tracker проверяется локальными тестами с подменённым внешним сервисом.
