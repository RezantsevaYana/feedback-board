# Feedback Board

Единое место для багов и предложений, вместо разрозненных сообщений по чатам и тредам.

## Идея

Сейчас баги и идеи пишут куда придётся: в чат разработки, в чат продукта, в треды, в общий чат. Они теряются, а автор не знает, что с его предложением.

Feedback Board решает это так:

- **Одна форма / виджет** — баг или предложение отправляется в одно место.
- **Статус и приоритет** — команда разбирает предложения и ведёт их по статусам.
- **Прозрачность для автора** — автор видит на доске, в каком статусе его предложение, и получает уведомление, когда оно выполнено.
- **Голосование** — за идеи можно голосовать, чтобы выделить самые нужные.

Проект самостоятельный и общий для любых продуктов: каждый продукт подключает виджет одним скриптом и получает свою доску.

## Запуск локально

Нужен только Docker.

```bash
docker compose up
```

Первый старт занимает пару минут: ставятся зависимости и создаётся база. Для создания демо-проекта и локального администратора на новой базе выполни в другом терминале после запуска backend:

```bash
docker compose exec backend php artisan db:seed
```

При последующих запусках демо-данные автоматически не создаются. Дальше:

| Адрес | Что это |
|---|---|
| http://localhost:5176/demo | Доска демо-проекта |
| http://localhost:5175 | «Чужой сайт» с подключённым виджетом |
| http://localhost:8000/api/… | API (на доске доступно через тот же адрес :5176) |
| http://localhost:8025 | Mailpit: все письма сервиса (подтверждение почты, сброс пароля) |

**Режим команды:** на доске нажмите «Войти» внизу бокового меню (ведёт на `/app/login` и обратно на доску) и войдите как `admin@example.com` / `password` (только для локальной разработки).

### Проверка с телефона по Wi-Fi

В корневом `.env` укажи локальный IP компьютера без схемы и порта, например `VITE_HOST=192.168.1.100`. Телефон и компьютер должны быть в одной сети. Примени настройку:

```bash
docker compose up -d --force-recreate frontend backend
```

На телефоне открой `http://192.168.1.100:5176/app/boards` или `http://192.168.1.100:5176/demo`, подставив свой IP. На компьютере можно продолжать пользоваться `http://localhost:5176`. Настройка задаёт адрес HMR, ссылок и разрешённый origin для входа в аккаунт; `backend/.env` менять не нужно. Не используй `docker compose restart`: он не обновляет переменные окружения контейнеров. Если в Laravel ранее кешировали конфигурацию, выполни `docker compose exec backend php artisan config:clear`.

Прототипы доступны по `http://192.168.1.100:5175/settings-rework-prototype.html`, почта — на порту `8025`. Для возврата к обычным локальным адресам поставь `VITE_HOST=localhost` и повтори команду. Сетевые адреса демо-страниц с встраиваемым виджетом и разрешённые домены самой доски настраиваются отдельно.

Демо-данные создаются один раз. Чтобы сбросить их:

```bash
docker compose exec backend php artisan migrate:fresh --seed
```

### Проекты и админы

```bash
docker compose exec backend php artisan project:create "My Product" --slug=my-product --origin=https://app.example.com
docker compose exec backend php artisan admin:create anna@example.com --project=my-product   # выведет пароль один раз
docker compose exec backend php artisan admin:password anna@example.com                     # новый пароль
docker compose exec backend php artisan superadmin:grant anna@example.com                   # админка сервиса (--revoke — забрать)
```

**Админка сервиса** — `/admin` (Orchid Platform на бэкенде), пункт «Админка сервиса» в меню аккаунта: все доски (включая корзину) и все пользователи, редактирование прав/ролей — пока только просмотр списка досок. Открывается только тем, кому выданы права командой `superadmin:grant`; локальный `admin@example.com` получает их из сидов.

Admin-вход отделён от входа в кабинет: `/admin` сидит на собственном guard `platform` и всегда просит ввести пароль, даже если ты залогинена в `/app` под обычным пользователем. Разлогин в админке не выбрасывает из кабинета, и наоборот.

На проде веб-сервер (nginx) должен проксировать на бэкенд два пути: `/admin` (все URL админки Orchid) и `/vendor/orchid` (её css/js-ассеты, лежат рядом с `public/index.php`). Локально это делает dev-прокси Vite — см. `frontend/vite.config.ts`.

Виджет на сайте продукта подключается одной строкой:

```html
<script src="https://<сервис>/widget.js" data-project="my-product" defer></script>
```

### Проверки

```bash
docker compose exec backend php artisan test        # тесты API
docker compose exec frontend npm run type-check     # типы фронтенда
docker compose exec frontend npm run lint
```

## Устройство

- `backend/` — Laravel 13 (PHP 8.5), REST API, Postgres, вход команды через Sanctum (сессия).
  API: `routes/api.php`, публичная часть — `/api/public/*`, режим команды — `/api/admin/*`.
- `frontend/` — Vue 3 + TypeScript + Vite: доска с режимом команды (отдельной админки нет).
  - `src/widget/` — виджет: собирается отдельно в один файл `public/widget.js`, рендерится в Shadow DOM.
  - `src/shared/components/SubmitForm.vue` — форма отправки, общая для виджета и доски.
  - Структура и правила фронтенда — в `frontend/CLAUDE.md`.
  - `demo/` — страница «чужого сайта» для проверки виджета.
- Docker Compose поднимает Postgres, бэкенд, фронтенд и демо-сайт.

## Документы

- `docs/TZ.md` — техническое задание на MVP
- `docs/BACKLOG.md` — идеи и отложенные решения (что обсудить, прежде чем брать в работу)
- `docs/prototype.html` — кликабельный прототип и схемы работы сервиса
- `frontend/demo/roles-prototype.html` и `roles-checklist.html` — флоу ролей и чеклист их ручной проверки (http://localhost:5175/roles-checklist.html)

## Демо на GitHub Pages

Отдельная демо-сборка работает без Laravel и базы данных. Доступны публичная доска,
канбан, поиск, фильтры, рейтинги, голосование и создание предложений со скриншотами.
Данные тестовые; все изменения сбрасываются при обновлении страницы. Вход, настройки,
отправка писем и серверная админка требуют полной версии и в демо недоступны.

```bash
cd frontend
npm ci
npm run build:demo
npm run preview
```

Откройте показанный Vite адрес с путём `/feedback-board/#/demo`.
Демо включается только через `--mode demo`; обычная сборка продолжает работать с API.

Для публикации в настройках репозитория **Settings → Pages → Source** выберите
**GitHub Actions**. Workflow `.github/workflows/pages.yml` публикует демо при push
в `main`; его также можно запустить вручную на вкладке Actions.
После успешного workflow доска доступна по адресу:
https://rezantsevayana.github.io/feedback-board/#/demo
