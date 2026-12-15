# Начало работы

Living Software Organism (LSO) хранит непрерывность у самого проекта и даёт read-only свидетельства здоровья и восстановления, которые переживают смену AI-агента.

Для Windows и Linux достаточно **Node.js 26 или новее**. На странице [GitHub Releases](https://github.com/darksleep1983/living-software-organism/releases) откройте нужный выпуск и скачайте **Source code (zip)**. Распакуйте архив или клонируйте репозиторий.

Откройте терминал в папке с `AGENTS.md`. Замените `YOUR_PROJECT_PATH` на путь к своему проекту. Если в пути есть пробелы, заключите его в кавычки. Первая команда только показывает план изменений.

```sh
node components/organism/cli.js init YOUR_PROJECT_PATH --dry-run
```

Если план подходит, создайте файлы и проверьте результат.

```sh
node components/organism/cli.js init YOUR_PROJECT_PATH --yes
node components/organism/cli.js doctor YOUR_PROJECT_PATH
```

Для запуска CLI не нужны Python и учётная запись npm. Project Corpus можно использовать отдельно. Для нескольких проектов см. [обзор Workspace](../components/organism/docs/workspace.ru.md).

Команды ниже сокращены. Вместо `lso` можно писать `node components/organism/cli.js` из корня исходников и передавать путь к своему проекту. Инициализация не устанавливает зависимости приложения, не запускает его скрипты и не перезаписывает существующие совместимые файлы проекта.

## Что добавляется в проект

Если Project Corpus V2 ещё нет, `init` создаёт минимальную основу непрерывности:

```text
AGENTS.md
.project-corpus/state/PROJECT.md
.project-corpus/state/STATUS.md
.project-corpus/policy.toml
.project-corpus/tasks/
.project-corpus/reports/
.project-corpus/history/
lso.config.json
```

Три основных человекочитаемых файла: `AGENTS.md`, `PROJECT.md`, `STATUS.md`.

Policy и config безопасно связывают инструменты с проектом. Пустые Tasks/Reports/history - это места для непрерывности, а не обязанность производить бюрократию.

## Повседневная работа

Для обычных мелких изменений:

1. Поддерживайте актуальными `AGENTS.md`, `PROJECT.md` и `STATUS.md`.
2. Перед работой агент читает эти файлы.
3. Task/Report нужен только когда этого требует локальный протокол или работа существенная, делегированная, рискованная, продолжается между сессиями либо требует долговечных доказательств.
4. Для свежей проверки запускайте `node components/organism/cli.js doctor YOUR_PROJECT_PATH` или `node components/organism/cli.js status YOUR_PROJECT_PATH`.

LSO не требует Task/Report для каждой мелкой правки.

## Основные команды

### Повседневные

- `lso doctor [path] [--json]` проверяет идентичность, непрерывность, здоровье и готовность восстановления. Ничего не записывает.
- `lso status [path] [--json]` показывает короткий read-only снимок.
- `lso context [path] --json` даёт агенту ограниченные указатели и evidence. Настоящие authority-файлы всё равно читаются напрямую.
- `lso findings [path] [--json]` показывает текущие findings, только предложения.

### Свидетельства восстановления

- `lso recover plan [path] [--json]` показывает проверенные локальные inputs, пропуски и недоказанные предпосылки, ничего не исполняя.
- `lso recover deps [path] [--json]` показывает объявленные зависимости восстановления.
- `lso recover rehearse [path] [--json]` выполняет изолированную репетицию и сохраняет `restore_authorized: false`.
- `lso origin verify [path] --remote <https-or-ssh-git-url> --commit <40-hex> --file <tracked-path>` выполняет явный ограниченный Git fetch во временное хранилище и проверяет точные объявленные байты исходников.

Успешный origin check доказывает reacquisition только для объявленных файлов данного URL/commit на момент проверки. Он не доказывает секреты, toolchain, сервисы, данные, deployment или полную реконструкцию приложения.

## Сначала обычные термины

LSO можно использовать, вообще не изучая биологический словарь.

- Идентичность проекта: что это за проект и какие правила действуют.
- Текущее состояние: что верно сейчас и какая работа активна.
- Здоровье: согласуются ли эти утверждения со свежими evidence.
- Свидетельства восстановления: что реально проверено об объявленной основе проекта.

Продвинутые термины Homeostasis, Immune Memory, Metabolism, Autophagy и Rebirth Capsule описаны в [архитектуре](architecture.md). Стабильные JSON/API имена не меняются.

## Существующий Project Corpus

Если проект уже использует совместимый Project Corpus V2, `lso init` добавляет только недостающую конфигурацию LSO. Частичное или несовместимое состояние отвергается без перезаписи.

Если вам нужен только долговечный handoff идентичности и текущего состояния, Project Corpus можно использовать отдельно. LSO необязателен.

## Необязательная локальная установка

Скачайте архив CLI `.tgz` и файл `SHA256SUMS` из раздела **Assets** одного [выпуска на GitHub](https://github.com/darksleep1983/living-software-organism/releases/tag/v0.1.0-rc.7). Сохраните оба файла в отдельной пустой папке и откройте в ней терминал. Следующая команда проверяет целостность архива средствами Node.js.

```sh
node -e "const fs=require('node:fs'),f='living-software-organism-0.1.0-rc.7.tgz',h=require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');require('node:assert/strict').equal(fs.readFileSync('SHA256SUMS','utf8').trim(),h+'  '+f);console.log('OK')"
```

Продолжайте только при результате `OK`. Установка в отдельную папку оставляет зависимости вашего приложения без изменений. Замените `YOUR_PROJECT_PATH` абсолютным путём к проекту.

```sh
npm install --offline --ignore-scripts --no-audit --no-fund --no-save ./living-software-organism-0.1.0-rc.7.tgz
npx --offline --no-install lso init YOUR_PROJECT_PATH --dry-run
```

Если вы собираете пакет самостоятельно, выполните в корне исходников `npm pack ./components/organism --offline --ignore-scripts`. Перенесите полученный архив в отдельную папку и используйте его имя в команде установки. Контрольная сумма из выпуска относится только к загруженному архиву. Параметр `private` защищает пакет от случайной публикации в реестре npm.

## Проверки репозитория

```sh
npm test
npm run check
npm run demo
npm run pack:organism
```

## Версии и границы безопасности

Версия пакета: `0.1.0-rc.7`. Принятая архитектура LSO остаётся v0.1-v0.7. Экспериментальные Organ Systems остаются без версии. Project Corpus сохраняет Protocol 2.0 и optional Runtime 2.2.0.

LSO не чинит автономно, не запускает произвольный shell, не опрашивает в фоне, не удаляет файлы проекта, не выполняет live restore, не переключает провайдеров, не списывает деньги и не публикует. `doctor` не делает сетевой fetch.

См. [CLI и работу агентов](productization.ru.md), [архитектуру](architecture.md), [API](../components/organism/docs/api.md) и [безопасность](../components/organism/docs/safety.md).
