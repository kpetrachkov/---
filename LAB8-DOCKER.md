# Лабораторная работа №8. Контейнеризация приложения с Docker

**Дисциплина:** ИТиВП  
**Тема курсового проекта:** приложение для генерации и разгадывания кроссвордов и сканвордов  
**Ветка, указанная в задании:** `28`  
**GitHub, ветка `28`:** [приложение-кроссворд](https://github.com/kpetrachkov/---/tree/28) (приватный репозиторий).

![QR-код на GitHub-репозиторий, ветка 28](./github-branch-28-qr.png)

> Репозиторий приватный. Чтобы преподаватель или другой человек смог открыть ссылку/QR-код, владелец должен добавить его GitHub-аккаунт в Collaborators. Сам QR-код не открывает доступ к закрытому репозиторию.

> Это руководство объясняет, что добавлено для лабораторной, что такое Docker, как запустить весь проект, как проверить контейнеры, где увидеть сохранённые данные и какие скриншоты подготовить. Для базовых образов настроен адрес зеркала `mirror.gcr.io`; образы успешно скачаны. Итог сборки и запуска описан в разделе 18.

---

## 1. Что сделано

Подготовлена контейнерная версия **MongoDB-варианта** приложения. Она запускает локальную MongoDB в Docker и не требует подключения к Atlas:

1. **MongoDB 7** — база головоломок и истории чата.
2. **Node.js/Express backend** — существующий MongoDB REST API из лабораторной №6.
3. **Node.js/Socket.IO backend** — комнаты по головоломкам и сообщения чата из лабораторной №7.
4. **React frontend** — генератор кроссвордов и сканвордов, библиотека и игровой экран; собирается в отдельном этапе Dockerfile.
5. **Nginx reverse proxy** — отдаёт React и направляет запросы авторизации, головоломок и Socket.IO к нужным backend-сервисам.

Добавлены Dockerfile для backend и frontend, `docker-compose.yml`, конфигурация Nginx, `.dockerignore` и отдельная локальная конфигурация `.env.docker`.

Для дополнительного требования реализованы **healthcheck-и backend/Socket.IO/MongoDB**, постоянный volume для базы, отдельные Docker-сети, Nginx reverse proxy и переменные окружения для MongoDB URI и JWT.

MongoDB-вариант также включает регистрацию/вход, права владельца, генерацию сетки по введённым парам «слово + подсказка», разгадывание и пользовательский прогресс. Публичный API не отдаёт ответы неразгаданной головоломки.

### Что остаётся прежним

- `npm start` по-прежнему запускает прежний PostgreSQL сервер вне Docker.
- `npm run start:mongo` и `npm run start:socket` по-прежнему можно запускать локально без Docker.
- В Compose используется MongoDB для ЛР6–ЛР8; данные из Docker MongoDB не синхронизируются с Atlas.
- Код загружен в приватный GitHub-репозиторий в ветку `28`; доступ есть только у владельца и приглашённых участников.

---

## 2. Docker простыми словами

### Образ (image)

Образ — это подготовленный шаблон программы. Например, образ MongoDB содержит готовый сервер базы, а наш backend-образ содержит Node.js-приложение и его зависимости.

Можно представить образ как рецепт или установочный комплект. Сам по себе образ ещё не является запущенной программой.

### Контейнер (container)

Контейнер — запущенный экземпляр образа. Из одного образа можно запустить несколько контейнеров. Например, один и тот же backend-образ используется в двух контейнерах:

- `api` запускает `server-mongo.js`;
- `realtime` запускает `server-socket.js`.

Они используют один код, но выполняют разные команды и слушают разные порты.

### Dockerfile

Текстовый файл-инструкция, по которой Docker собирает образ. В проекте:

- корневой [Dockerfile](/E:/ITIVP/crosswords-api/Dockerfile) собирает backend;
- [client/Dockerfile](/E:/ITIVP/crosswords-api/client/Dockerfile) сначала собирает React, затем упаковывает его в Nginx.

### Docker Compose

Compose описывает несколько взаимосвязанных контейнеров в одном YAML-файле. В [docker-compose.yml](/E:/ITIVP/crosswords-api/docker-compose.yml) указаны база, API, Socket.IO, frontend, сети, healthcheck-и и том.

Вместо того чтобы вручную запускать четыре контейнера и настраивать им адреса, достаточно одной команды `docker compose up --build`.

### Volume (том)

Том — отдельное постоянное хранилище Docker. Контейнер MongoDB можно удалить и пересоздать, а данные в томе `mongo_data` сохранятся. Если удалить и volume командой `down -v`, данные базы будут удалены.

### Docker network

Внутренняя сеть позволяет контейнерам обращаться друг к другу по имени сервиса: backend подключается к хосту `mongo`, а Nginx обращается к `api` и `realtime`. Для контейнеров `localhost` означает **сам контейнер**, а не компьютер и не соседний сервис.

### Docker Hub и реестры

Реестр — место, откуда Docker скачивает готовые образы (`node`, `nginx`, `mongo`). Docker Hub — распространённый реестр, но проект не обязан пользоваться именно им. В Dockerfile и Compose сейчас явно указан `mirror.gcr.io` — зеркало образов Docker Hub. Аккаунт Docker Hub не нужен, и проект туда не загружается.

---

## 3. Схема контейнеров и адресов

```text
Браузер пользователя
http://localhost:8080
         |
         v
┌──────────────────────────────────────────┐
│ frontend: Nginx + собранное React SPA     │
│ контейнерный порт 80, на компьютере 8080 │
└───────────────┬───────────────────┬──────┘
                │ /puzzles          │ /socket.io/
                v                   v
       ┌─────────────────┐   ┌────────────────────┐
       │ api              │   │ realtime            │
       │ Express/Mongoose │   │ Express/Socket.IO   │
       │ порт 3001        │   │ порт 3002           │
       └────────┬─────────┘   └─────────┬──────────┘
                └────────────┬──────────┘
                             v
                    ┌───────────────────┐
                    │ mongo              │
                    │ MongoDB 7          │
                    │ volume mongo_data  │
                    └───────────────────┘
```

Для браузера frontend, REST API и Socket.IO выглядят как один origin — `http://localhost:8080`. Nginx внутри Docker пересылает соответствующие запросы нужным контейнерам.

### Порты компьютера

| Адрес на компьютере | Куда ведёт | Для чего |
|---|---|---|
| `http://localhost:8080` | Nginx/frontend | Открыть React-приложение |
| `http://localhost:8080/puzzles` | Nginx → MongoDB REST API | Получить JSON со списком головоломок |
| `http://localhost:8080/healthz` | Nginx | Проверить, что frontend/Nginx отвечает |
| `http://localhost:3101/health` | MongoDB REST API | Проверить состояние Mongoose-подключения |
| `http://localhost:3102/health` | Socket.IO API | Проверить Socket.IO сервер и состояние MongoDB |

В контейнерах backend-порты остаются `3001` и `3002`, а на компьютере опубликованы как `3101` и `3102`. Так Docker-вариант не конфликтует с локально запущенными серверами из предыдущих лабораторных работ. Браузер по-прежнему использует только `http://localhost:8080` через Nginx.

Порт `27017` MongoDB наружу не опубликован. Внутри Docker сеть контейнеров его видит, а пользовательские запросы к базе проходят через backend. Это уменьшает ненужный внешний доступ к базе.

---

## 4. Что лежит в новых файлах

| Файл | Назначение |
|---|---|
| `Dockerfile` | Production-образ Node.js backend |
| `.dockerignore` | Исключает `.env`, `node_modules`, сборки и прочее из Docker build context |
| `docker-compose.yml` | Описание MongoDB, REST API, Socket.IO, frontend, healthcheck-ов, сетей и volume |
| `.env.docker.example` | Образец URI для MongoDB-контейнера |
| `.env.docker` | Локальный URI и dev-only JWT ключ для Compose; игнорируется Git |
| `client/Dockerfile` | Два этапа: сборка React в Node и публикация через Nginx |
| `client/.dockerignore` | Исключает локальные env-файлы, `node_modules` и `dist` из frontend-образа |
| `client/nginx.conf` | SPA fallback и проксирование REST/Socket.IO |
| `LAB8-DOCKER.md` | Эта инструкция |

Дополнительно `/health` добавлен в `server-mongo.js`, чтобы Docker мог автоматически проверять, что backend не только запущен, но и видит базу.

---

## 5. Как устроены Dockerfile

### 5.1. Backend: корневой `Dockerfile`

Главные инструкции:

```dockerfile
FROM mirror.gcr.io/library/node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
EXPOSE 3001 3002
CMD ["node", "server-mongo.js"]
```

- `FROM` — базовый Linux-образ с Node.js.
- `WORKDIR /app` — рабочая папка внутри контейнера.
- `COPY package*.json ./` — сначала копируются manifest и lock-файл зависимостей.
- `RUN npm ci --omit=dev` — ставятся production-зависимости из lock-файла.
- `COPY . .` — копируется исходный код. `.dockerignore` не даёт копировать `.env` и `node_modules`.
- `EXPOSE` — документирует порты, которые может слушать приложение; сам по себе не публикует порт на компьютер.
- `CMD` — команда по умолчанию запускает REST API. Compose переопределяет её для контейнера `realtime`.

Использован `mirror.gcr.io/library/node:22-bookworm-slim` (Debian-based), а не Alpine: в общих зависимостях проекта есть bcrypt с нативной частью, для которой Alpine/musl может потребовать отдельной компиляции. Debian-based Node образ снижает этот риск.

### 5.2. Frontend: `client/Dockerfile`, многоэтапная сборка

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

Здесь два этапа:

1. **builder** содержит Node.js и npm. Он собирает React в папку `dist`.
2. **nginx** содержит только веб-сервер и готовые файлы сайта. В production-образ не копируются исходники Node и `node_modules` клиента.

Многоэтапная сборка уменьшает конечный frontend-образ и отделяет инструменты разработки от сервера статики.

### 5.3. Файл `.dockerignore`

Docker передаёт файлы из build context Docker Engine. `.dockerignore` исключает то, что не должно попасть в этот контекст:

- `node_modules` (будет установлен внутри образа);
- `client/dist` (пересобирается внутри frontend Dockerfile);
- `.env` и `.env.*` (секреты и локальные настройки не упаковываются в образ);
- `.git` и журналы npm.

Переменные, необходимые работающему приложению, Compose передаёт при запуске контейнера через `env_file`, а не встраивает в образ.

---

## 6. Docker Compose: сервисы, сети и данные

Файл `docker-compose.yml` описывает четыре сервиса:

### `mongo`

- образ MongoDB версии 7;
- использует named volume `mongo_data:/data/db`;
- не публикует порт базы наружу;
- подключён к внутренней сети `data`;
- healthcheck выполняет команду `ping` MongoDB через `mongosh`.

### `api`

- строится из корневого Dockerfile;
- запускает `node server-mongo.js`;
- перед запуском ждёт, пока MongoDB станет healthy;
- получает `MONGO_URI` из `.env.docker`;
- проверяется запросом на `/health`;
- внутренний порт 3001 доступен на компьютере как `127.0.0.1:3101`.

### `realtime`

- использует тот же backend image;
- не пытается скачивать этот локальный образ из реестра (`pull_policy: never`): его собирает сервис `api`;
- запускает `node server-socket.js`;
- подключается к той же MongoDB;
- проверяется через `http://127.0.0.1:3102/health`;
- внутренний порт 3002 доступен на компьютере как `127.0.0.1:3102`.

Оба backend-контейнера используют образ `crosswords-api-backend:local`, собранный сервисом `api`. Для `realtime` задан `pull_policy: never`, чтобы Compose не пытался искать этот локальный тег на Docker Hub.

### `frontend`

- строит отдельный multi-stage image;
- запускает Nginx на внутреннем порту 80;
- публикует его на `127.0.0.1:8080`;
- ждёт готовности API и Socket.IO;
- является входной точкой для браузера.

### Две сети

- `edge` — соединяет Nginx с API и Socket.IO.
- `data` — внутренняя сеть MongoDB, API и Socket.IO. Она объявлена `internal: true`, поэтому сама база не выставлена в Интернет.

### Переменная окружения

В `.env.docker` записана строка для общения **между контейнерами**:

```env
MONGO_URI=mongodb://mongo:27017/crosswords
```

Здесь `mongo` — имя сервиса в Compose. Внутри Docker нельзя писать `localhost:27017` для подключения из API-контейнера: это означало бы MongoDB внутри самого API-контейнера. Файл также содержит `JWT_SECRET`, который REST API использует для подписи токенов, а Socket.IO — для их проверки.

Файл `.env.docker` предназначен только для локального учебного запуска и исключён из Git. Образец находится в `.env.docker.example`. Не копируйте в него Atlas-пароль для этой схемы: Compose запускает собственную локальную MongoDB. Примерный JWT ключ — только для localhost; перед любым развёртыванием вне личного компьютера установите свой секрет и не публикуйте его.

---

## 7. Что нужно установить перед запуском

### На Windows

1. Установить Docker Desktop для Windows.
2. Во время настройки включить backend на WSL 2, если Docker Desktop предложит это.
3. Запустить Docker Desktop и дождаться состояния, что Docker Engine работает.
4. Открыть PowerShell в корневой папке проекта.

Docker CLI сам по себе недостаточен: команда должна соединиться с работающим Docker Engine. Проверка:

```powershell
docker --version
docker compose version
docker info
```

`docker info` должен вывести сведения о **Server**. Если пишет `failed to connect to the docker API` или не найден pipe Docker Desktop, запустите Docker Desktop и дождитесь запуска Engine.

### Установка зависимостей Node для локальной разработки

Для Docker-запуска Node-пакеты хоста не являются обязательным условием: backend и client устанавливаются внутри Docker images. Однако lock-файлы и manifest должны находиться в проекте. Если `node_modules` отсутствуют и планируется также работать без Docker:

```powershell
npm install
cd client
npm install
cd ..
```

В текущем проекте зависимости Socket.IO/Mongoose уже внесены в `package.json` и lock-файлы.

---

## 8. Первый запуск всего приложения

> **Прямо сейчас проект уже запущен:** можно сразу открыть `http://localhost:8080`. Если позже понадобится запустить его заново, выполняйте шаги ниже. Ничего вручную добавлять в Docker Desktop не надо.

### Шаг 1. Запустить Docker Desktop

1. Откройте меню **Пуск** Windows, найдите и запустите **Docker Desktop**.
2. Подождите, пока приложение закончит запуск и Docker Engine станет доступен. Первый запуск Docker Desktop может занять минуту или две.
3. Не закрывая Docker Desktop, откройте PowerShell или терминал VS Code.

Если Docker Engine уже работает, этот шаг можно пропустить. Проверить его можно командой `docker info` на шаге 3.

### Шаг 2. Перейти в папку проекта

В PowerShell выполните:

```powershell
Set-Location 'E:\ITIVP\crosswords-api'
```

Это важно: команды ниже нужно выполнять именно в папке, где лежит `docker-compose.yml`. Проверить текущую папку можно командой:

```powershell
Get-Location
```

В результате должен отображаться путь `E:\ITIVP\crosswords-api`.

### Шаг 3. Убедиться, что Docker готов

```powershell
docker info --format 'Docker Engine: {{.ServerVersion}}'
```

Если команда показала номер версии (например, `29.4.0`), Docker готов. Если появилась ошибка про невозможность подключиться к Docker Engine, вернитесь в Docker Desktop, дождитесь его полной загрузки и повторите команду.

### Шаг 4. Проверить настройки приложения

Убедитесь, что локальный файл настроек на месте:

```powershell
Test-Path .env.docker
```

Должно быть `True`. Если получилось `False`, создайте файл из примера:

```powershell
Copy-Item .env.docker.example .env.docker
```

Файл `.env.docker` содержит настройки MongoDB и ключ приложения. Не публикуйте его и не отправляйте другим людям.

### Шаг 5. Собрать и запустить проект

Скопируйте и выполните:

```powershell
docker compose up --build -d
```

Что означают части команды:

- `docker compose` — запустить все сервисы, описанные в `docker-compose.yml`;
- `up` — создать и запустить контейнеры;
- `--build` — перед запуском собрать образы приложения из Dockerfile;
- `-d` — оставить сервисы работать в фоне и вернуть приглашение PowerShell.

**Образы вручную добавлять или запускать по одному не нужно.** Compose автоматически скачивает базовые образы Node.js, Nginx и MongoDB с `mirror.gcr.io`, а затем собирает образы backend и frontend проекта. Скачивание может занять несколько минут; при повторном запуске уже скачанные слои обычно используются из локального кэша.

В тексте задания команда записана как `docker-compose up --build`. В установленном здесь Docker Compose используется современная запись `docker compose up --build`; это тот же Compose. Добавленный флаг `-d` запускает сервисы в фоне, чтобы PowerShell сразу стал доступен для следующих команд. Без `-d` терминал будет показывать логи и оставаться занятым.

### Шаг 6. Посмотреть, что всё запустилось

```powershell
docker compose ps
```

В списке должны быть четыре сервиса:

- `mongo` — база данных, состояние `healthy`;
- `api` — REST API, состояние `healthy`;
- `realtime` — Socket.IO, состояние `healthy`;
- `frontend` — веб-сайт, состояние `Up`.

Если видите эти сервисы, откройте в браузере:

```text
http://localhost:8080
```

Для Docker-версии используется порт **8080**, не порт `5173` из локального режима разработки.

### Первый запуск: почему аккаунт не входит и головоломок пока 0

Compose запускает отдельную локальную MongoDB в контейнере. Она не копирует пользователей и головоломки из PostgreSQL, MongoDB Atlas или обычного локального запуска приложения. Поэтому при первом запуске ожидаемо:

- `/puzzles` возвращает пустой список и приложение показывает `0` головоломок;
- старый аккаунт из PostgreSQL/Atlas не находится в новой MongoDB, и вход сообщает «Неверный email или пароль». Такой же текст показывается, если пароль введён неверно.

Чтобы проверить вход в Docker-версии:

1. На `http://localhost:8080` открой вкладку **Регистрация**.
2. Создай отдельный тестовый аккаунт: укажи имя, корректный email и новый пароль.
3. Пароль должен быть длиной 10–72 байта и содержать строчную и заглавную латинские буквы, цифру и спецсимвол.
4. После сообщения об успешной регистрации войди под этими же данными.
5. Создай головоломку в приложении — после сохранения она появится в MongoDB-версии.

Перенос старых аккаунтов и данных PostgreSQL в MongoDB условия лабораторной не требуют. Для проверки лабораторной достаточно создать тестовые данные в контейнерной версии и убедиться, что API их сохраняет.

### Где найти образы и контейнеры в Docker Desktop

В Docker Desktop откройте вкладку **Images**: там будут скачанные базовые образы с `mirror.gcr.io` и собранные образы проекта `crosswords-api-backend` и `crosswords-api-frontend`.

Откройте вкладку **Containers**: там будет группа Compose-проекта `crosswords-api` с четырьмя контейнерами. Здесь можно посмотреть их состояние и логи. Не нажимайте **Run** на базовых образах по одному: Compose уже правильно соединил базу, backend и frontend в сеть и подключил хранилище.

### Как остановить и снова запустить

Остановить контейнеры, сохранив их и данные:

```powershell
docker compose stop
```

Снова запустить остановленные контейнеры:

```powershell
docker compose start
```

Удалить контейнеры и сеть, но сохранить базу:

```powershell
docker compose down
```

Чтобы снова создать и запустить проект после `down`, используйте `docker compose up --build -d`.

> **Не запускайте `docker compose down -v`, если хотите сохранить данные.** Флаг `-v` удалит volume с MongoDB и всё, что хранится в этой базе.

Посмотреть последние сообщения программ:

```powershell
docker compose logs --tail 50
```

Подробные проверки API и типичные ошибки приведены в следующих разделах.

---

## 9. Проверка результата

### Проверка статуса контейнеров

В новом PowerShell из корня проекта:

```powershell
docker compose ps
```

Ожидаются четыре сервиса: `mongo`, `api`, `realtime`, `frontend`. После прохождения healthcheck у backend сервисов в статусе будет `healthy`. У MongoDB также должен быть статус healthy.

Обычная команда для списка всех работающих контейнеров:

```powershell
docker ps
```

### Проверить frontend

Открыть в браузере:

```text
http://localhost:8080
```

Или в PowerShell:

```powershell
Invoke-WebRequest http://localhost:8080/healthz
```

Ожидается HTTP 200 и текст `ok`.

### Проверить REST API

Откройте:

```text
http://localhost:8080/puzzles
```

Ответ — JSON вида `{ "count": ..., "data": [...] }`. Пустой список допустим при первой загрузке.

Проверка состояния backend напрямую:

```powershell
Invoke-RestMethod http://localhost:3101/health
```

Ожидается JSON со `status: "ok"` и `database: "connected"`.

### Проверить Socket.IO

```powershell
Invoke-RestMethod http://localhost:3102/health
```

Это проверяет HTTP health endpoint Socket.IO процесса. Само WebSocket-соединение проверяется интерактивно через страницу: в комнате должен появиться статус подключения.

Чтобы проверить создание, разгадывание и чат:

1. Зарегистрируйтесь/войдите в аккаунт через панель приложения.
2. Создайте сетку из списка слов и подсказок; для чата второго пользователя выберите «Опубликовать».
3. Нажмите «Разгадывать», внесите буквы и проверьте отдельный ответ. Прогресс сохраняется для аккаунта.
4. Откройте опубликованную головоломку в двух окнах. Во втором окне войдите под отдельным аккаунтом.
5. Выберите одну комнату, введите псевдонимы, войдите и отправьте сообщение. Оно должно появиться в обоих окнах.

### Проверить, что сообщения действительно в контейнерной MongoDB

```powershell
docker compose exec mongo mongosh crosswords --quiet --eval "db.puzzleroommessages.find().sort({createdAt:-1}).limit(5).forEach(printjson)"
```

Проверить документы головоломок:

```powershell
docker compose exec mongo mongosh crosswords --quiet --eval "db.puzzles.find().limit(5).forEach(printjson)"
```

Поскольку MongoDB-порт не выставлен наружу, для доступа используется `docker compose exec` внутри контейнера. Другой вариант для разработки — временно опубликовать `127.0.0.1:27017:27017` в Compose и подключить Compass, но в этой версии такой порт специально не опубликован.

### Сохраняются ли данные после перезапуска

1. Создайте головоломку и пару сообщений.
2. Остановите Compose:
   ```powershell
   docker compose down
   ```
3. Запустите снова:
   ```powershell
   docker compose up -d
   ```
4. Откройте комнату снова. Документы должны остаться в `mongo_data`.

`docker compose down` останавливает и удаляет контейнеры/сеть, но оставляет named volume.

---

## 10. Основные команды Docker

Все команды выполняются из папки с `docker-compose.yml`.

| Команда | Что делает |
|---|---|
| `docker compose config --quiet` | Проверяет синтаксис Compose |
| `docker compose build` | Собирает images, не запуская контейнеры |
| `docker compose up --build` | Собирает и запускает приложение в текущем терминале |
| `docker compose up --build -d` | Собирает и запускает в фоне |
| `docker compose ps` | Статус сервисов этого Compose проекта |
| `docker ps` | Все запущенные Docker containers |
| `docker compose logs -f` | Смотреть поток логов всех сервисов |
| `docker compose logs -f api` | Смотреть логи Mongo REST API |
| `docker compose logs -f realtime` | Смотреть логи Socket.IO |
| `docker compose logs -f frontend` | Смотреть логи Nginx |
| `docker compose logs -f mongo` | Смотреть логи MongoDB |
| `docker compose exec mongo mongosh crosswords` | Открыть Mongo shell внутри контейнера |
| `docker compose down` | Остановить сервисы, сохранить данные volume |
| `docker compose down -v` | Остановить и удалить volume с данными MongoDB |

**Осторожно:** `docker compose down -v` удалит базу лабораторного Compose. Для обычной остановки используйте `docker compose down` без `-v`.

---

## 11. Nginx и маршрутизация запросов

Файл `client/nginx.conf` делает две работы:

1. Возвращает статические файлы React. Если путь не является файлом, используется SPA fallback `index.html`.
2. Направляет обращения к backend:
   - `/puzzles...` → контейнер `api:3001`;
   - `/socket.io/...` → контейнер `realtime:3002`;
   - `/auth...` и `/profile` → Mongo API;
   - `/healthz` → простой ответ `ok`.

Прокси для Socket.IO передаёт HTTP Upgrade заголовки и поддерживает WebSocket. Так браузер использует один адрес `http://localhost:8080`, а Docker-сеть скрыта за Nginx.

В Docker сборке переменные `VITE_API_URL` и `VITE_SOCKET_URL` не задаются, поэтому клиент использует `window.location.origin`. Это и есть адрес Nginx. Во время обычной разработки, вне Docker, значения из `client/.env.local` направляют приложения на локальные процессы портов 3001/3002.

### Регистрация и вход в контейнерной версии

Compose запускает MongoDB-вариант REST API; регистрация, вход и `/profile` реализованы именно в нём. Новая регистрация создаёт пользователя в локальной Docker MongoDB, а не в Atlas или прежней PostgreSQL базе. Старые PostgreSQL аккаунты автоматически не копируются. Пароль должен содержать не менее 10 символов, строчную и заглавную буквы, цифру и специальный символ; ограничение — 72 байта для bcrypt.

---

## 12. Healthcheck: как понять, что сервис действительно готов

Контейнер может быть запущен, но приложение внутри него ещё не готово. Статус `Up` сам по себе не гарантирует, что MongoDB приняла соединение.

- MongoDB healthcheck выполняет `db.adminCommand('ping')`.
- API healthcheck запрашивает `/health`, который проверяет `mongoose.connection.readyState`.
- Socket.IO healthcheck также проверяет `/health`.
- Frontend зависит от готовности API и Socket.IO через `depends_on: condition: service_healthy`.

Поэтому Compose сначала ждёт MongoDB, затем ждёт backend, и только после этого стартует frontend. Первичный запуск может занимать некоторое время.

Полезная команда для повторного просмотра:

```powershell
docker compose ps
```

Если сервис постоянно `unhealthy`:

```powershell
docker compose logs --tail 100 mongo
docker compose logs --tail 100 api
docker compose logs --tail 100 realtime
```

---

## 13. Docker Hub, зеркала и ограничения сети

В проекте базовые образы явно загружаются через `mirror.gcr.io`:

```text
mirror.gcr.io/library/mongo:7.0
mirror.gcr.io/library/node:22-bookworm-slim
mirror.gcr.io/library/node:22-alpine
mirror.gcr.io/library/nginx:alpine
```

Это проектная настройка адресов образов: менять системный `/etc/docker/daemon.json` или настраивать registry mirror в Docker Desktop не пришлось. Если зеркало временно недоступно и `docker compose up --build` завершается ошибкой:

1. Сначала убедитесь, что Docker Desktop запущен и интернет работает.
2. Попробуйте выполнить отдельную загрузку:
   ```powershell
   docker pull mirror.gcr.io/library/mongo:7.0
   docker pull mirror.gcr.io/library/node:22-bookworm-slim
   docker pull mirror.gcr.io/library/node:22-alpine
   docker pull mirror.gcr.io/library/nginx:alpine
   ```
3. Если `mirror.gcr.io` недоступен, можно заменить префиксы образов в Dockerfile и Compose на другой доступный реестр. Альтернативный вариант — оставить стандартные имена образов и настроить зеркало глобально в Docker Desktop.
4. Для глобальной настройки в Docker Desktop обычно откройте **Settings → Docker Engine**. В JSON-конфигурации сохраните имеющиеся параметры и добавьте `registry-mirrors`, например:
   ```json
   {
     "registry-mirrors": [
       "https://mirror.gcr.io",
       "https://dockerhub.timeweb.cloud"
     ]
   }
   ```
5. Нажмите **Apply & Restart**, дождитесь перезапуска Docker Engine, проверьте `docker info`, затем повторите `docker compose up --build`.

Доступность зеркал может меняться. Не заменяйте весь существующий Docker Engine JSON вслепую: объедините настройки, если в нём уже есть ключи. Для Docker Desktop на Windows не редактируйте Linux-файл `/etc/docker/daemon.json` хоста Windows; используйте страницу Docker Engine в Desktop. Не используйте неизвестное зеркало для отправки приватных образов.

При желании можно использовать другое доступное зеркало или реестр, заменив адрес образа в Compose/Dockerfile. При альтернативной настройке сохраняйте существующие ключи JSON Docker Engine и проверьте, что реестр доступен до пересборки.

---

## 14. Типичные ошибки

### `failed to connect to the docker API` / Docker pipe не найден

Docker CLI установлен, но Docker Engine не запущен. Запустите Docker Desktop, дождитесь состояния Running, затем проверьте:

```powershell
docker info
```

После этого повторите Compose команду.

### `env file .env.docker not found`

Создайте локальный файл из примера:

```powershell
Copy-Item .env.docker.example .env.docker
```

### Ошибка порта `address already in use`

Порт 8080, 3101 или 3102 уже используется другим процессом. Docker-вариант использует 3101/3102 на компьютере, чтобы не конфликтовать с локальными API и Socket.IO на 3001/3002. Остановите старый процесс (`Ctrl+C`) в соответствующем терминале или измените host-порт в `docker-compose.yml`. `docker compose down` остановит только Compose контейнеры, но не Node серверы, запущенные напрямую на Windows.

### `mongo` healthy, а API не подключается

Проверьте, что в `.env.docker` указано имя Docker сервиса, а не localhost и не Atlas:

```env
MONGO_URI=mongodb://mongo:27017/crosswords
```

Посмотрите:

```powershell
docker compose logs --tail 100 api
docker compose logs --tail 100 realtime
```

### Контейнер `frontend` стартовал, но сайт не открывается

- Проверьте `docker compose ps`.
- Посмотрите `docker compose logs --tail 100 frontend`.
- Убедитесь, что открываете `http://localhost:8080`, а не порт 80 или 5173.
- Проверьте `docker compose exec frontend nginx -t`.

### Frontend открывается, но не загружает список

- Убедитесь, что `api` имеет `healthy`.
- Откройте `http://localhost:8080/puzzles`.
- Посмотрите логи `api` и `frontend`.
- Если браузер держал старую сборку, сделайте hard refresh (`Ctrl+F5`) после пересборки.

### Чат не соединяется, хотя страница открыта

- Проверьте `realtime` в `docker compose ps`.
- Откройте `http://localhost:3102/health`.
- Откройте DevTools браузера → Network и найдите запросы `/socket.io/`.
- Убедитесь, что Nginx имеет актуальный образ после изменений: `docker compose up --build`.

---

## 15. Ответы на контрольные вопросы

В переданном условии ЛР8 отдельные контрольные вопросы **не перечислены**, несмотря на критерий «полнота отчёта: ответы на контрольные вопросы». Не выдумывайте их формулировки как официальный список преподавателя. Ниже — короткие ответы на типичные вопросы по Docker, пригодные для устного объяснения. Если преподаватель даст отдельный список, отвечать нужно по нему.

### 1. Что такое Docker image и container?

Image — шаблон с приложением, зависимостями и файловой системой. Container — запущенный экземпляр image со своим процессом и изоляцией.

### 2. Чем контейнер отличается от виртуальной машины?

Виртуальная машина обычно запускает отдельную гостевую ОС и виртуальное оборудование. Контейнер использует ядро операционной системы хоста через Docker Engine и изолирует процессы/файловую систему, поэтому обычно легче.

### 3. Для чего нужен Dockerfile?

Это воспроизводимый набор инструкций, по которому строится image: базовая среда, рабочая папка, копирование файлов, установка зависимостей и команда запуска.

### 4. Что делают `FROM`, `WORKDIR`, `COPY`, `RUN`, `EXPOSE`, `CMD`?

- `FROM` выбирает базовый image.
- `WORKDIR` задаёт текущую папку внутри образа.
- `COPY` копирует файлы из build context.
- `RUN` выполняет команду при сборке image.
- `EXPOSE` документирует порт контейнера; не публикует его сам.
- `CMD` задаёт команду контейнера по умолчанию.

### 5. Что такое Docker Compose?

Файл и CLI для описания и совместного запуска нескольких сервисов, их переменных, сетей, томов и зависимостей.

### 6. Для чего нужен volume?

Для хранения данных отдельно от жизненного цикла контейнера. В этой работе MongoDB хранит файлы данных в named volume `mongo_data`.

### 7. Почему backend соединяется с `mongo`, а не с `localhost`?

Потому что `mongo` — DNS-имя сервиса внутри Compose network. `localhost` внутри API контейнера указывает на сам API контейнер.

### 8. Что такое multi-stage build?

Сборка образа в нескольких этапах. React собирается в Node builder, а готовая папка `dist` копируется в небольшой Nginx image без Node toolchain.

### 9. Что делает `.dockerignore`?

Исключает ненужные/секретные файлы из Docker build context, например локальный `.env`, `node_modules` и готовый `dist`.

### 10. Зачем Nginx в этой работе?

Он отдаёт собранный React сайт и проксирует `/puzzles` к REST backend, а `/socket.io/` — к Socket.IO backend. Для браузера всё доступно с одного адреса.

### 11. Что делает `depends_on` и healthcheck?

`depends_on` задаёт порядок/условие запуска сервисов. Healthcheck периодически проверяет готовность процесса. В проекте API ждёт healthy MongoDB, а frontend ждёт healthy backend сервисы.

### 12. Что произойдёт с данными при удалении контейнера MongoDB?

При `docker compose down` volume `mongo_data` сохраняется, поэтому данные можно использовать после пересоздания контейнера. `docker compose down -v` удалит и volume.

### 13. Как проверить работу контейнеров?

`docker compose ps` показывает сервисы этого приложения; `docker ps` показывает все активные контейнеры; `docker compose logs -f` показывает логи.

### 14. Что означает `ports: "127.0.0.1:8080:80"`?

Порт 80 внутри frontend контейнера опубликован на порту 8080 хоста, привязанном к loopback. Пользователь открывает `http://localhost:8080`.

### 15. Почему для сборки требуется доступ к реестру?

Docker скачивает базовые образы Node, Nginx и Mongo из реестра. При первом запуске локального cache этих образов может ещё не быть.

### 16. Зачем использовать переменные окружения?

Чтобы передавать настройки приложению во время запуска и не встраивать секреты/окружение в исходники и образ. В Compose URI Mongo задаётся отдельно через `.env.docker`.

---

## 16. Что написать и показать в отчёте

### Обязательные разделы по условиям

- титульный лист и цель работы;
- краткая теория Docker: image, container, Dockerfile, Compose, network, volume;
- схема контейнеров и взаимодействия приложения;
- листинг корневого backend `Dockerfile`;
- листинг многоэтапного `client/Dockerfile`;
- листинг `docker-compose.yml`;
- описание `.dockerignore`, `.env.docker`, healthcheck-ов, сетей и volume;
- команды сборки/запуска и результаты проверки;
- скриншоты frontend в браузере, backend health, `docker compose ps`/`docker ps`;
- скриншот `docker compose logs` с успешным подключением API/Socket.IO к MongoDB;
- демонстрация сохранения данных после перезапуска (если выполнена);
- мера доступа к образам: указать реальное использование Docker Hub или настроенное зеркало;
- ответы на вопросы — использовать список преподавателя, если он выдан; официальный список в переданном условии отсутствует;
- выводы.

### Скриншоты, которые нужно сделать самостоятельно

1. Docker Desktop с запущенным Engine (не показывать секреты).
2. Терминал с `docker compose up --build` и успешно запущенными сервисами.
3. `docker compose ps` со статусами контейнеров.
4. React-приложение по `http://localhost:8080`.
5. `http://localhost:3101/health` с `database: connected`.
6. Чат в двух окнах, если показываете функциональность предыдущей ЛР7 в Docker.
7. Результат `docker compose exec mongo mongosh ...` с сохранённой записью, если это требуется преподавателю.
8. Volume `mongo_data` в Docker Desktop или вывод `docker volume ls`.
9. Настройки зеркала Docker Hub — только если зеркало реально настраивали и использовали.

Не вставлять картинки-заглушки как будто это реальные скриншоты. Если изображения не сделаны, оставить подпись `[ВСТАВИТЬ СКРИНШОТ ПОСЛЕ СОБСТВЕННОГО ЗАПУСКА]`.

### Что не выдумывать

- Не утверждать, что Docker build и запуск прошли успешно, до реального выполнения команд.
- Не утверждать, что данные пережили перезапуск, пока это не проверено.
- Не придумывать использование зеркала, если образы скачивались обычным Docker Hub.
- Не публиковать секреты из `.env`.
- Использовать точный URL GitHub и QR-код из титульной части этого руководства; не называть приватный репозиторий общедоступным.

---

## 17. Итоговый чек-лист

### Перед запуском

- [ ] Docker Desktop запущен; `docker info` показывает работающий Server.
- [ ] `docker compose version` работает.
- [ ] Из корня проекта существует `.env.docker`.
- [ ] В `.env.docker` указан `mongodb://mongo:27017/crosswords`.
- [ ] `docker compose config --quiet` не сообщает об ошибке.

### При проверке

- [x] Выполнена команда `docker compose up --build -d` (сборка и запуск в фоне).
- [x] `mongo`, `api`, `realtime`, `frontend` запущены; `mongo`, `api` и `realtime` healthy.
- [x] Frontend отдаётся через `http://localhost:8080` (HTTP 200).
- [x] `http://localhost:8080/puzzles` отвечает (HTTP 200).
- [x] `/health` API и Socket.IO показывают подключённую БД.
- [ ] Можно создать головоломку через UI.
- [ ] Чат подключается и работает в двух окнах (если демонстрируется ЛР7 внутри контейнеров).
- [ ] История/головоломки видны в MongoDB контейнере.
- [ ] После `docker compose down` и нового `up` данные остались.
- [x] Тестовый документ пережил перезапуск контейнера MongoDB; документ удалён после проверки.
- [ ] Сделаны настоящие скриншоты для отчёта.

---

## 18. Фактический статус проверки

Проверка выполнена в Windows с Docker Engine `29.4.0` и Docker Compose `v5.1.1`:

- Базовые образы MongoDB, Node.js и Nginx успешно скачаны с `mirror.gcr.io`. Реестр Docker Hub и глобальные настройки Docker Engine не использовались.
- `docker compose config --quiet` прошёл без ошибок.
- Команда `docker compose up --build -d` успешно собрала backend- и frontend-образы и запустила четыре сервиса.
- `docker compose ps` показал `mongo`, `api` и `realtime` в состоянии `healthy`; frontend запущен.
- Через браузерный HTTP-контур получены ответы HTTP 200: frontend (`/` и `/healthz`), список головоломок (`/puzzles`), health endpoints API и Socket.IO.
- Socket.IO polling handshake успешно прошёл как напрямую через порт 3102, так и через Nginx (`/socket.io/`).
- Проверено сохранение: тестовый документ MongoDB пережил перезапуск контейнера; документ удалён после проверки.
- `npm test`: **38 тестов пройдены, 0 ошибок**. Frontend также собрался и в обычном локальном build, и в Docker multi-stage build.
- Во время `npm ci` в обоих Docker build npm вывел предупреждения об уязвимостях зависимостей: 5 для backend и 4 для frontend. Сборку они не остановили; обновление зависимостей в рамках этой лабораторной не выполнялось.

Контейнеры оставлены запущенными для демонстрации. Откройте `http://localhost:8080`. Для остановки без удаления данных выполните `docker compose down`; volume `mongo_data` сохранится.

