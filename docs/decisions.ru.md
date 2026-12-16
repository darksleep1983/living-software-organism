# Структурированные решения

Владелец явно выбирает источники. Статус `approved` относится к выбранному владельцем источнику и сам по себе не доказывает согласование или полноту списка. Команда только читает указанные файлы, сверяет SHA-256, буквально сравнивает структурированные значения и передаёт конфликт владельцу. Свободный текст по смыслу не анализируется. В пропущенных источниках могут быть более новые решения; результат относится только к выбранному набору. Архив и история не допускаются как источники действующих решений.

Пример утверждённого `decisions/database.md`:

```md
# Решение о базе
- ID: db-v1
- Key: database
- Scope: application
- Value: SQLite
- Status: approved
- Rationale: Владелец утвердил локальное развёртывание.
```

Предложение может ссылаться на текущее утверждённое решение, не заменяя его:

```md
# Предложение
- ID: db-proposal
- Key: database
- Scope: application
- Value: PostgreSQL
- Status: proposal
- Rationale: Проверить конкурентные записи.
- Supersedes: db-v1
```

Когда владелец утвердит замену, создайте новое `approved` решение с теми же Key и Scope и `Supersedes: db-v1`; передайте оба файла, чтобы показать историю. Предложение само ничего не заменяет.

Хэш получают командой `sha256sum decisions/database.md` в Linux или `(Get-FileHash decisions/database.md -Algorithm SHA256).Hash.ToLower()` в PowerShell. Подставьте настоящие строчные хэши:

```sh
node components/organism/cli.js decisions /absolute/project decisions/database.md=SHA256 decisions/proposal.md=SHA256
```

Порядок использования в checkpoint и CLOSE описан в [HANDOFF](../components/project-corpus/docs/handoff.ru.md).

[Дополнительные проверки START](start-checks.ru.md)
