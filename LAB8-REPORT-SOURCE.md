# Исходные данные для отчёта по лабораторной работе №8

> **Назначение файла:** передать этот материал другой ИИ, чтобы она подготовила полный отчёт по лабораторной работе. Используй приведённые факты и листинги. Не придумывай скриншоты, ссылки, результаты тестов или действия, которых здесь нет. Если нужны личные данные для титульного листа, оставь заполняемые поля.

## Инструкция ИИ, которая будет писать отчёт

Подготовь на русском языке понятный отчёт по лабораторной работе №8 «Контейнеризация приложения с Docker» на основе этой справки. Включи цель, короткую теорию, схему контейнеров, листинги Dockerfile и Compose с объяснениями, порядок запуска, фактическую проверку, дополнительные требования, ответы на все 16 контрольных вопросов и вывод.

В отчёте:

- укажи, что реально проверено, а что ещё нет;
- не утверждай, что сделаны скриншоты: их нужно получить отдельно, оставь заметные места для вставки;
- укажи GitHub URL и ветку из этого файла без изменений;
- добавь изображение QR-кода `github-branch-28-qr.png` (путь относительно корня проекта) в раздел с GitHub-ссылкой; рядом оставь URL обычным текстом;
- обязательно укажи, что репозиторий приватный: преподавателя/читателя нужно добавить в Collaborators, иначе QR-код и URL не дадут ему доступ;
- не копируй значения JWT-секретов и содержимое `.env.docker`;
- не называй старые данные PostgreSQL частью контейнерной MongoDB: миграции данных не было;
- объясни, что выбранное зеркало образов `mirror.gcr.io` действительно использовали и базовые образы были скачаны через него.

## Данные для титульного листа

- Учебное заведение: `[заполнить]`
- Факультет/кафедра: `[заполнить]`
- Дисциплина: ИТиВП
- Работа: лабораторная работа №8 «Контейнеризация приложения с Docker»
- Тема курсового проекта: приложение для генерации и разгадывания кроссвордов и сканвордов («Клетка»)
- Студент, группа, преподаватель: `[заполнить]`
- Год: `[указать требуемый учебный год]`

### GitHub-репозиторий и QR-код

- Репозиторий: [https://github.com/kpetrachkov/---](https://github.com/kpetrachkov/---)
- Ветка по заданию: [`28`](https://github.com/kpetrachkov/---/tree/28)
- QR-код, ведущий непосредственно на ветку `28`: `github-branch-28-qr.png` в корне проекта.
- Репозиторий **приватный**. Чтобы преподаватель смог открыть его по URL или QR-коду, владелец должен пригласить GitHub-аккаунт преподавателя в Collaborators. QR-код не делает приватный репозиторий публичным.

## Цель и вариант реализации

Цель работы — упаковать приложение курсового проекта в Docker-образы и запускать связанные сервисы через Docker Compose.

Выбрана **MongoDB-версия приложения**. Compose запускает отдельную MongoDB 7, MongoDB REST API на Node.js/Express, Socket.IO backend и React frontend. Это альтернативная контейнерная конфигурация проекта; обычный `npm start` по-прежнему относится к прежнему PostgreSQL-варианту.

Лабораторная просит PostgreSQL **или** MongoDB. В этой работе выбрана MongoDB; PostgreSQL в Compose нет.

## Кратко: что сделано и что нет

### Реализовано и проверено

- Корневой Dockerfile backend.
- Многоэтапный Dockerfile React frontend: Node builder, затем Nginx.
- `docker-compose.yml` с четырьмя сервисами: `mongo`, `api`, `realtime`, `frontend`.
- MongoDB named volume `mongo_data`.
- Переменные окружения из локального `.env.docker`.
- Healthcheck MongoDB, REST API и Socket.IO backend.
- Разделение на сети `edge` и закрытую изолированную `data`.
- Nginx в frontend-контейнере отдаёт React и проксирует запросы к API/Socket.IO.
- Для скачивания базовых образов применён реестр-зеркало `mirror.gcr.io`. Глобальный `daemon.json` менять не пришлось; аккаунт Docker Hub не использовался.
- Выполнены `docker compose config --quiet` и `docker compose up --build -d`.
- Четыре контейнера реально запущены. MongoDB и оба backend-сервиса показывали `healthy`; frontend был `Up`.
- Проверены frontend, REST API, health endpoints, Socket.IO polling handshake и сохранность тестового MongoDB-документа после перезапуска MongoDB-контейнера.
- `npm test`: 38 тестов пройдены, ошибок нет.

### Не делать вид, что выполнено

- Не проводилась ручная проверка полного сценария регистрации, создания головоломки через UI и чата в двух окнах.
- Не сделаны и не приложены скриншоты для отчёта.
- Создан приватный GitHub-репозиторий и опубликована ветка `28`. Ссылка и QR-код приведены выше. Преподавателю нужно выдать доступ через Collaborators, если репозиторий остаётся приватным.
- Не переносились существующие аккаунты и головоломки из PostgreSQL или MongoDB Atlas в контейнерную MongoDB.

## Что такое Docker в контексте этого проекта

- **Образ (image)** — шаблон с программой и её окружением. Базовые образы Node.js, Nginx и MongoDB были скачаны с `mirror.gcr.io`; образы backend и frontend собираются из файлов проекта.
- **Контейнер** — запущенный экземпляр образа. Compose создал контейнеры `mongo`, `api`, `realtime` и `frontend`.
- **Dockerfile** — инструкция, по которой собирается образ.
- **Docker Compose** — YAML-конфигурация связанных сервисов; запускает их общей командой.
- **Volume** — постоянное хранилище MongoDB, независимое от жизненного цикла контейнера.
- **Сеть Compose** — позволяет сервисам обращаться друг к другу по имени, например backend подключается к `mongo:27017`.
- **Реестр образов** — место, откуда Docker получает готовые базовые образы. В проекте явно использован `mirror.gcr.io`, потому что доступ к Docker Hub в регионе может быть нестабильным. Проект в Docker Hub не загружался.

## Архитектура

```text
Браузер
  |
  | http://localhost:8080
  v
frontend-контейнер: Nginx + собранный React
  | /puzzles, /auth, /profile, /admin
  +-------------------------------------> api:3001
  | /socket.io/
  +-------------------------------------> realtime:3002
                                               |
                         api и realtime -------+
                                               v
                                         mongo:27017
                                               |
                                               v
                                      volume mongo_data
```

Nginx находится **внутри** frontend-контейнера, отдельного пятого сервиса Nginx нет. MongoDB доступна сервисам в сети Docker, но порт `27017` не открыт на компьютере.

### Сервисы и порты

| Compose-сервис | Назначение | Порт контейнера | Адрес компьютера |
|---|---|---:|---|
| `mongo` | MongoDB 7 | 27017 | наружу не опубликован |
| `api` | REST API, `server-mongo.js` | 3001 | `http://localhost:3101` |
| `realtime` | Socket.IO, `server-socket.js` | 3002 | `http://localhost:3102` |
| `frontend` | React + Nginx reverse proxy | 80 | `http://localhost:8080` |

Порты компьютера `3101`, `3102`, `8080` привязаны к `127.0.0.1`. Внутри контейнера API по-прежнему слушает `3001`, а Socket.IO — `3002`.

## Фактический корневой Dockerfile backend

```dockerfile
FROM mirror.gcr.io/library/node:22-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

EXPOSE 3001 3002

CMD ["node", "server-mongo.js"]
```

Пояснения:

- `FROM` задаёт базовый образ Node.js 22 через зеркало.
- `WORKDIR` создаёт/выбирает рабочую папку `/app`.
- Сначала копируются `package.json` и lock-файл, затем `npm ci` устанавливает зафиксированные production-зависимости. Это позволяет эффективнее использовать Docker build cache.
- `COPY . .` копирует исходный код; `.dockerignore` исключает из build context ненужные файлы и локальные секреты.
- `EXPOSE` документирует порты, но сам по себе не публикует их на хост.
- `CMD` задаёт запуск REST API. Compose переопределяет команду для сервиса `realtime`, используя тот же образ.
- Используется Debian-based `bookworm-slim`; он выбран с учётом зависимостей проекта, включая нативный bcrypt.

## Фактический многоэтапный Dockerfile frontend

```dockerfile
FROM mirror.gcr.io/library/node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM mirror.gcr.io/library/nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

Пояснения:

1. Этап `builder` устанавливает клиентские зависимости и выполняет production-сборку Vite/React в `dist`.
2. Финальный этап содержит Nginx и собранную статику, но не Node.js-инструменты сборки и не клиентские `node_modules`.
3. `COPY --from=builder` переносит из первого этапа только готовую папку `dist`.
4. Nginx остаётся работающим процессом контейнера благодаря `daemon off`.

## Фактический `docker-compose.yml`

```yaml
services:
  mongo:
    image: mirror.gcr.io/library/mongo:7.0
    restart: unless-stopped
    volumes:
      - mongo_data:/data/db
    networks:
      - data
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "mongodb://localhost:27017/admin", "--eval", "db.adminCommand('ping').ok"]
      interval: 10s
      timeout: 5s
      retries: 10
      start_period: 10s

  api:
    image: crosswords-api-backend:local
    build:
      context: .
      dockerfile: Dockerfile
    restart: unless-stopped
    command: ["node", "server-mongo.js"]
    env_file:
      - .env.docker
    environment:
      PORT: "3001"
    depends_on:
      mongo:
        condition: service_healthy
    ports:
      - "127.0.0.1:3101:3001"
    networks:
      - edge
      - data
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3001/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 10s

  realtime:
    image: crosswords-api-backend:local
    pull_policy: never
    restart: unless-stopped
    command: ["node", "server-socket.js"]
    env_file:
      - .env.docker
    environment:
      SOCKET_PORT: "3002"
    depends_on:
      mongo:
        condition: service_healthy
    ports:
      - "127.0.0.1:3102:3002"
    networks:
      - edge
      - data
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3002/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 10s

  frontend:
    build:
      context: ./client
      dockerfile: Dockerfile
    restart: unless-stopped
    ports:
      - "127.0.0.1:8080:80"
    depends_on:
      api:
        condition: service_healthy
      realtime:
        condition: service_healthy
    networks:
      - edge

networks:
  edge:
  data:
    internal: true

volumes:
  mongo_data:
```

Важные решения:

- MongoDB хранит данные в named volume `mongo_data`.
- Сеть `data` объявлена `internal: true`, MongoDB не публикуется напрямую на хост.
- Backend-сервисы ждут `mongo` в состоянии `service_healthy`; frontend ждёт healthcheck обоих backend-сервисов.
- `api` собирает локальный образ `crosswords-api-backend:local`. `realtime` использует тот же образ с другой командой. `pull_policy: never` предотвращает попытку скачать этот локальный тег из внешнего реестра.
- `env_file: .env.docker` передаёт контейнерам локальные настройки. В отчёт нельзя включать фактическое содержимое этого файла. Безопасный адрес Mongo в примере: `mongodb://mongo:27017/crosswords`. JWT secret — локальный dev-секрет, не для production.
- Nginx внутри frontend-контейнера проксирует `/puzzles`, `/auth`, `/profile`, `/admin` к `api:3001`, а `/socket.io/` к `realtime:3002`.

## Как запускать и проверять

Команды выполняются в PowerShell из `E:\ITIVP\crosswords-api`:

```powershell
docker info --format 'Docker Engine: {{.ServerVersion}}'
docker compose config --quiet
docker compose up --build -d
docker compose ps
```

Для остановки без удаления данных:

```powershell
docker compose down
```

Не использовать `docker compose down -v`, если необходимо сохранить содержимое MongoDB.

Проверенные URL и результаты:

| URL/проверка | Фактический результат |
|---|---|
| `http://localhost:8080/` | HTTP 200, возвращает React HTML |
| `http://localhost:8080/healthz` | HTTP 200, `ok` |
| `http://localhost:8080/puzzles` | HTTP 200, JSON `{"count":0,"data":[]}` |
| `http://localhost:3101/health` | HTTP 200, `status: ok`, `database: connected` |
| `http://localhost:3102/health` | HTTP 200, `status: ok`, `database: connected` |
| `http://localhost:8080/socket.io/?EIO=4&transport=polling` | HTTP 200, Socket.IO handshake с `sid` и `upgrades:["websocket"]` |
| `http://localhost:3102/socket.io/?EIO=4&transport=polling` | HTTP 200, Socket.IO handshake |

Проверка volume: записан тестовый документ в MongoDB, контейнер MongoDB перезапущен, документ найден после перезапуска, затем тестовый документ удалён. Это подтверждает сохранность через restart контейнера. Полный сценарий `docker compose down` → `up` отдельно не тестировался.

На момент проверки `docker compose ps` показывал:

- `mongo` — `healthy`;
- `api` — `healthy`;
- `realtime` — `healthy`;
- `frontend` — `Up` (у frontend нет Compose healthcheck).

Также ранее запущены `npm test` — 38 тестов пройдены, и `npm --prefix client run build` — сборка frontend успешна. В ходе Docker `npm ci` вывел предупреждения npm audit: 5 уязвимостей зависимостей backend и 4 frontend; они не остановили сборку, обновление зависимостей не выполнялось.

## Важное про пустую MongoDB

Compose запускает отдельную MongoDB. Данные прежней PostgreSQL-версии или MongoDB Atlas автоматически не импортируются. В свежей базе ожидаем `0` головоломок; именно такой ответ `{"count":0,"data":[]}` был получен при проверке.

Если нужно показать вход и пользовательский CRUD, зарегистрировать надо отдельный тестовый аккаунт в Docker-версии (`http://localhost:8080`), затем создать головоломку. Пароль регистрации: 10–72 байта, строчная и заглавная латинские буквы, цифра и спецсимвол. Перенос старых аккаунтов/пазлов условия лабораторной не требуют.

## Какие дополнительные требования выполнены

Выбрано больше одного дополнительного требования:

1. **Переменные окружения:** `.env.docker` передаётся через `env_file`; файл не включать в отчёт, чтобы не раскрыть секреты.
2. **Healthcheck backend и базы:** MongoDB проверяется через `mongosh`; REST и Socket.IO проверяются запросом к `/health`.
3. **Volume базы:** `mongo_data:/data/db`, сохранность проверена тестовым документом через перезапуск MongoDB-контейнера.
4. **Изоляция сетей:** внешняя сеть приложения `edge` и внутренняя `data`.
5. **Reverse proxy Nginx:** Nginx отдаёт frontend и маршрутизирует REST/Socket.IO.

PgAdmin, Mongo Express, Redis и отдельный volume для backend-логов не добавлялись — они для выбранного решения не обязательны.

## Реестр образов и Docker Hub

В Dockerfile и Compose образы явно ссылаются на:

```text
mirror.gcr.io/library/node:22-bookworm-slim
mirror.gcr.io/library/node:22-alpine
mirror.gcr.io/library/nginx:alpine
mirror.gcr.io/library/mongo:7.0
```

Во время выполнения работы все эти базовые образы были скачаны с `mirror.gcr.io`; сборка и Compose запуск после этого прошли. Глобальный Docker registry mirror не настраивался, файл daemon config не менялся. Аккаунт Docker Hub не нужен, и собственные образы туда не публиковались. В отчёте нужно написать, что использовалось зеркало `mirror.gcr.io`.

## Скриншоты: что надо получить отдельно

Настоящие скриншоты в этот файл не вложены. Их нужно сделать пользователю, когда Docker Desktop и контейнеры запущены:

1. **`docker ps`/`docker compose ps`:** открыть PowerShell в проекте, выполнить команду, сделать скриншот списка контейнеров и статусов.
2. **Frontend:** открыть `http://localhost:8080` и сделать скриншот страницы приложения.
3. **Backend health:** открыть `http://localhost:3101/health` и показать JSON о подключённой базе.
4. **Docker Desktop:** при необходимости сделать скриншот вкладки Containers с четырьмя сервисами.

Если на момент написания отчёта контейнеры остановлены, перед скриншотами запустить их командой `docker compose up --build -d`. Не подменять скриншоты текстовыми макетами и не выдавать ранее полученный вывод за новый снимок экрана.

## Требования сдачи, которые остаются за пределами локального запуска

- В условии сказано сдать PDF в СЭО. Этот файл является источником фактов для подготовки отчёта, а не PDF.
- Условие требует ссылку на GitHub с кодом и веткой `28`; репозиторий уже создан, ветка опубликована. В отчёт вставить ссылку и QR-код из этого файла. Проверить, что преподавателю выдан доступ к приватному репозиторию.
- Скриншоты ещё не сделаны.
- Ручной end-to-end сценарий регистрации, создания головоломки и чата ещё нужно пройти, если преподаватель требует показать пользовательскую работу приложения.

## Ответы на контрольные вопросы

### 1. Чем отличается Docker-образ от Docker-контейнера?

Образ — неизменяемый шаблон, содержащий приложение и нужные компоненты. Контейнер — запущенный экземпляр образа с собственным процессом и настройками. Из одного образа можно создать несколько контейнеров. Например, `api` и `realtime` используют один backend-образ, но запускают разные файлы сервера.

### 2. Для чего используется `COPY --from=builder` в многоэтапной сборке?

Она копирует файлы из предыдущего build-этапа. В нашем frontend Dockerfile готовый `/app/dist` из Node-этапа переносится в Nginx-этап. В итоговый frontend-образ не нужны исходники сборочного этапа и Node `node_modules`.

### 3. Как в Docker Compose организовать связь между контейнерами по имени сервиса?

Подключить сервисы к общей Compose-сети. Внутри этой сети Docker DNS разрешает имя сервиса в его IP. Например, backend использует `mongodb://mongo:27017/crosswords`, а Nginx отправляет запросы на `api:3001` и `realtime:3002`. Внутри контейнера `localhost` указывает на этот же контейнер, а не на соседний.

### 4. Что такое volume и зачем он нужен для базы данных?

Volume — постоянное хранилище, которым управляет Docker. В этой работе `mongo_data` подключён к `/data/db` MongoDB. Благодаря ему данные сохраняются при удалении/пересоздании контейнера; удаление volume (`docker compose down -v`) удалит и данные.

### 5. Как посмотреть логи запущенных контейнеров?

Для всех сервисов: `docker compose logs`. Следить за новыми сообщениями: `docker compose logs -f`. Для одного сервиса, например API: `docker compose logs -f api`. `docker compose logs --tail 50` показывает последние 50 строк. Для всех контейнеров хоста также есть `docker logs <имя-или-id>`.

### 6. Как уменьшить размер Docker-образа? Назовите не менее трёх способов.

1. Использовать небольшой базовый образ, например `*-slim`, если он совместим с приложением.
2. Использовать multi-stage build и не включать инструменты сборки в финальный runtime-образ.
3. Добавить `.dockerignore`, исключая `.git`, локальные `node_modules`, сборки и прочий мусор из build context.
4. Устанавливать только production-зависимости backend командой `npm ci --omit=dev`.
5. Не копировать в image файлы, которые не требуются при запуске.

### 7. Какая инструкция Dockerfile задаёт команду по умолчанию при запуске контейнера?

`CMD`. В backend Dockerfile по умолчанию это `node server-mongo.js`. Compose может переопределить команду сервиса, как сделано для `realtime`.

### 8. В чём разница между `CMD` и `ENTRYPOINT`?

`ENTRYPOINT` задаёт основной исполняемый процесс контейнера; его обычно не заменяют при передаче аргументов. `CMD` задаёт команду по умолчанию или аргументы для `ENTRYPOINT`; её проще заменить при запуске. В текущих Dockerfile использован `CMD`, `ENTRYPOINT` не задаётся.

### 9. Как в Docker Compose задать зависимость запуска контейнеров?

Через `depends_on`. Для ожидания готовности базы добавляют healthcheck и условие `condition: service_healthy`. В этой работе `api` и `realtime` ждут healthy `mongo`, а frontend — healthy backend-сервисы. Обычный `depends_on` без healthcheck подтверждает порядок старта, но не обязательно готовность приложения.

### 10. Как выполнить команду внутри запущенного контейнера?

Через `docker compose exec <service> <command>`. Например, открыть Mongo shell: `docker compose exec mongo mongosh crosswords`. Для POSIX-оболочки в Node контейнере можно выполнить `docker compose exec api sh`. Для standalone-контейнера есть `docker exec -it <container> sh`.

### 11. Как пробросить порт с хоста в контейнер в Docker Compose?

В `ports` указывается `HOST:CONTAINER`. Например, `"127.0.0.1:3101:3001"` связывает порт 3101 компьютера с портом 3001 контейнера и доступен только на loopback хоста. Frontend использует `"127.0.0.1:8080:80"`.

### 12. Как в Docker Compose использовать файл `.env` для переменных окружения?

`env_file: - .env.docker` передаёт переменные из файла в окружение контейнера. Compose также автоматически читает `.env` рядом с compose-файлом для подстановки переменных в YAML, но сам по себе не передаёт все значения внутрь контейнера. В этой работе задан `env_file: .env.docker`. Секреты не помещают в образ и не публикуют.

### 13. Что такое healthcheck и зачем он нужен?

Healthcheck — периодическая команда проверки, которая отмечает контейнер как `healthy` или `unhealthy`. В работе Mongo проверяется `mongosh` ping-командой, а API/Socket.IO — запросом к `/health`. Compose использует `service_healthy`, чтобы зависимые сервисы не стартовали до готовности базы/backend.

### 14. Как опубликовать собственный образ в альтернативный реестр, например GitLab Container Registry?

В общем случае нужно:

1. Создать проект/registry в GitLab и токен с правами на чтение и запись Container Registry.
2. Авторизоваться: `docker login registry.gitlab.com`.
3. Пометить локальный образ полным именем, например `docker tag my-image:latest registry.gitlab.com/group/project/my-image:latest`.
4. Отправить его: `docker push registry.gitlab.com/group/project/my-image:latest`.

В этой лабораторной собственный образ в GitLab или Docker Hub не публиковался. Вместо этого базовые образы скачивались из `mirror.gcr.io`; пользовательский код собирался локально.

### 15. Что будет, если не смонтировать volume для базы данных?

Данные будут находиться в writable layer конкретного контейнера. Обычный restart того же контейнера обычно не удаляет их, но удаление/пересоздание контейнера или замена контейнера может привести к потере данных. Volume хранит данные отдельно от контейнера и позволяет пережить его пересоздание.

### 16. Как масштабировать сервис и какие ограничения?

В общем случае можно попробовать `docker compose up --scale api=3`. Все реплики должны получать трафик через reverse proxy/load balancer; приложениям может понадобиться stateless-дизайн и общая база/хранилище. Фиксированный host port, заданный одинаково каждой реплике, конфликтует: несколько контейнеров нельзя одновременно привязать к одному `HOST:PORT`. В этом проекте сервис `api` публикует `127.0.0.1:3101:3001`, поэтому масштабировать его напрямую без изменения port mapping и маршрутизации нельзя. Также нельзя задавать один фиксированный `container_name` репликам.

## Возможный вывод

В лабораторной работе подготовлены Dockerfile backend и многоэтапной сборки frontend, а также Compose-конфигурация MongoDB, REST API, Socket.IO и Nginx/React. Для сохранения данных MongoDB используется named volume; готовность сервисов контролируется healthcheck-ами; сеть `edge` используется для frontend/backend-взаимодействия, а MongoDB размещена в изолированной сети `data`. Для доступа к базовым образам применено зеркало `mirror.gcr.io`. Образы успешно собраны, сервисы запущены и проверены HTTP/health запросами, а сохранение данных проверено после перезапуска MongoDB-контейнера. Код опубликован в приватном GitHub-репозитории в ветке `28`; в отчёт следует вставить ссылку и QR-код и убедиться, что преподавателю выдан доступ. Ручной полный сценарий работы UI и скриншоты остаются отдельными действиями и не должны описываться как выполненные.
