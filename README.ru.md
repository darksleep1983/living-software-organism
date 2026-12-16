![Living Software Organism](docs/assets/banner.svg)

# ИИ-агенты меняются. Твой проект помнит.

[English](README.md) · [Быстрый старт](docs/getting-started.ru.md) · [Знакомство за пять минут](docs/handoff-walkthrough.ru.md) · [Пример Workspace](components/organism/docs/workspace.ru.md) · [Архитектура](docs/architecture.md) · [История изменений](CHANGELOG.ru.md)

**Living Software Organism (LSO)** помогает продолжить работу с другим ИИ-агентом без долгого пересказа прошлой беседы. Правила проекта, принятые решения и следующий шаг хранятся рядом с кодом в обычных файлах Markdown. Одной командой можно проверить, согласуются ли эти записи между собой.

## Один проект, два агента

Допустим, вы делаете приложение для чтения книг с поиском без интернета. Сегодня работаете с Codex, завтра откроете новый чат в Claude.

**В конце первой сессии** вы или ваш агент обновляете `.project-corpus/state/STATUS.md`. Иногда достаточно трёх строк.

> **Решили** — Поиск должен работать без интернета. Используем локальный индекс.
>
> **Проверили** — Если индекс уже заполнен, поиск работает даже при отключённой сети.
>
> **Дальше** — Проверить первый запуск с пустым индексом.

**В новой сессии** дайте агенту доступ к тому же проекту и попросите прочитать `AGENTS.md`, `PROJECT.md` и `STATUS.md`, сверить записи с кодом и проверить запуск с пустым индексом. У агента сразу есть конкретная задача и понятная причина для проверки.

Вы выбираете, что сохранить. LSO не читает переписку и не заполняет эти записи автоматически.

Пошаговый сценарий с командами и готовым запросом для второго агента — в [знакомстве за пять минут](docs/handoff-walkthrough.ru.md).

## Как попробовать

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

Заполните описание проекта и укажите, на чём остановились. Команда `doctor` проверяет согласованность записей. Само приложение нужно тестировать отдельно.

[Как запустить CLI из архива GitHub](docs/getting-started.ru.md)

## Что зависит от сервиса catalog?

В [учебном примере](components/organism/examples/workspace/lso.workspace.json) есть читалка, индексатор, каталог книг, предпросмотр и заметки. Стрелка ведёт от потребителя к ресурсу, который он использует.

![Читалка может обращаться к индексатору и запускать предпросмотр. Индексатору нужен каталог. Для предпросмотра каталог служит запасным источником. Заметки работают отдельно.](docs/assets/workspace.svg)

<details>
<summary><strong>Что проверить, если каталог недоступен?</strong></summary>

Индексатору нужен каталог. Читалка использует индексатор для одной из дополнительных функций. Проверьте эту функцию в первую очередь. Для предпросмотра каталог служит запасным источником. У заметок связей с каталогом нет.

На карте видны связи, которые вы описали. Доступность сервисов нужно проверять отдельно.

</details>

Запустите из корня репозитория с Node.js 26 или новее. Устанавливать пакет для примера не нужно.

```sh
node components/organism/cli.js workspace impact catalog components/organism/examples/workspace
node components/organism/cli.js workspace map components/organism/examples/workspace > workspace-map.html
```

Откройте `workspace-map.html` в браузере. Выберите **catalog**, затем в разделе **Used by** перейдите к **indexer**, а от него к **reader**. Так вы проследите связь от сервиса до приложения. Карта работает без интернета. Если хотите сохранить старую карту, укажите другое имя файла.

В предварительной версии [Workspace](components/organism/docs/workspace.ru.md) также можно заметить пересечения правок, которые разработчики или агенты указали в общем файле. Утилита не блокирует файлы и не подключается к другим компьютерам.

## Как это устроено

![LSO получает записи Project Corpus через адаптер. Workspace читает отдельный файл с описанием связей.](docs/assets/architecture.ru.svg)

[Project Corpus](components/project-corpus/README.ru.md) хранит память проекта. Его можно использовать самостоятельно. В стандартной конфигурации LSO читает эти записи через адаптер. Для карты Workspace нужен отдельный файл с описанием связей.

| Что хочется узнать | Где посмотреть |
| --- | --- |
| Какие правила действуют в проекте? | `AGENTS.md` |
| Что строим и какие ограничения нужно сохранить? | `.project-corpus/state/PROJECT.md` |
| Что проверили и с чего продолжить? | `.project-corpus/state/STATUS.md` |
| Какие файлы стоит прочитать агенту? | `node components/organism/cli.js context YOUR_PROJECT_PATH --json` |
| Согласуются ли записи между собой? | `node components/organism/cli.js doctor YOUR_PROJECT_PATH` |
| Чего не хватает для восстановления? | `node components/organism/cli.js recover plan YOUR_PROJECT_PATH` |

Для длительной работы можно отдельно хранить задания и отчёты о проверках. Когда они нужны и как устроены настройки, описано в [руководстве по работе с агентами](docs/productization.ru.md).

## Границы проверки

Команда `node components/organism/cli.js recover rehearse YOUR_PROJECT_PATH` проверяет указанные материалы для восстановления в изолированном каталоге. Рабочая копия остаётся на месте. Результат относится только к тем материалам, которые вы указали.

LSO не запускает фоновую службу, не исправляет код самостоятельно, не переключает провайдеров и ничего не публикует. Команда `lso origin verify` по явному запросу обращается к настроенному источнику Git. Подробнее о [безопасности](components/organism/docs/safety.md) и [восстановлении](components/organism/docs/recovery.md).

<details>
<summary><strong>Проверить репозиторий</strong></summary>

Запуск из архива описан в [быстром старте](docs/getting-started.ru.md).

Проверки запускаются из корня репозитория. В полный набор входят тесты Project Corpus на Python, поэтому нужен Python 3.11 или новее. `node tools/verify.js` сам выбирает совместимый `PYTHON`, `python3`, `python` или, в Windows, `py -3`.

```sh
node tools/verify.js
node tools/check.js
node components/organism/examples/productization-demo.js
```

[Руководство по архитектуре](docs/architecture.md) описывает версии LSO v0.1–v0.7 и экспериментальные функции. [Project Corpus](components/project-corpus/README.ru.md) использует протокол 2.0. При необходимости можно подключить Project Corpus Runtime 2.2.0 на Python. Для интеграции с кодом есть [справочник API](components/organism/docs/api.md).

</details>

## Лицензия

Living Software Organism распространяется по [лицензии MIT](LICENSE). У Project Corpus сохраняются собственная лицензия MIT и сведения об авторстве. [Подробности](LICENSING.md).

[Структурированные решения](docs/decisions.ru.md) · [HANDOFF](components/project-corpus/docs/handoff.ru.md)
