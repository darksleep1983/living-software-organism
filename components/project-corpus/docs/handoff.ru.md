# Явные снимки HANDOFF

Необязательный Runtime предоставляет `project-corpus handoff start|checkpoint|close|verify`. START читает указанные источники и возвращает проверенные хэши и режим HANDOFF; checkpoint сохраняет возобновляемый HANDOFF с тем же архивом, что CLOSE; закрытие чата не отслеживается, authority не меняется. Укажите корень проекта и `--project-id ID`. Для каждого источника передайте `--source ОТНОСИТЕЛЬНЫЙ_ПУТЬ=SHA256`. CLOSE требует внешний grant владельца через `--trust ПУТЬ`: policy должна явно разрешать право выбранной операции (`handoff.close` для CLOSE или `handoff.checkpoint` для checkpoint), grant должен включать это право и transport CLI. Нужны read scopes для каждого источника, HANDOFF и архива, а также write scopes для `HANDOFF.md`, `.project-corpus/handoff-archive/**` и `.project-corpus/audit/**`. Существующие профили не включают новое право автоматически. Создавайте grant только после согласования policy и scopes. CLOSE также требует `--expected-sha256 ХЭШ` (или `ABSENT` для первого файла), `--authorize-project ID --authorize-operation close`. Он собирает HANDOFF из точных байтов выбранных UTF-8 источников, поэтому выбирайте только подходящие для копирования материалы. Предыдущие байты сохраняются в `.project-corpus/handoff-archive` с проектом, датой UTC, размером и хэшем; копия проверяется до атомарной замены HANDOFF. VERIFY только читает и требует корень, ID проекта и grant. Повреждённый или неполный архив блокирует следующий CLOSE и требует ручной проверки.

Блокировка координирует только участников этого механизма. Сторонний процесс, не соблюдающий блокировку, может изменить файл после последней проверки. После аварии неполный архив или временный файл требуют проверки владельцем. Архив содержит только HANDOFF и не заменяет резервную копию проекта. На восстановление, удаление и публикацию нужно отдельное разрешение. Использование в существующих проектах необязательно.

Для компактного списка действующих решений укажите `--decision-source ОТНОСИТЕЛЬНЫЙ_ПУТЬ` для каждого структурированного решения; тот же файл должен быть в `--source` с ожидаемым хэшем. Допустимы не более 32 записей и 8 КиБ проекции. Некорректные данные или конфликт останавливают CLOSE до решения владельца. Предложения и явно заменённые решения исключены из проекции. Для файлов решений копируются только проекция и ссылки на источники; остальные выбранные источники копируются целиком.

До замены HANDOFF создаётся и перечитывается запись намерения в `.project-corpus/audit/`. Она содержит ожидаемые хэши старого и нового файла и источников, но не утверждает, что замена состоялась. После прерывания сравните хэш файла с записью. Аудит и архив не разрешают восстановление.

После согласования владельцем выберите профиль `SAFE_EDIT` и явно добавьте в policy возможности `corpus.read`, `handoff.checkpoint`, `handoff.close`. Например, scopes и требования могут быть такими:

```toml
[scopes]
read = [".project-corpus/state/**", "HANDOFF.md", ".project-corpus/handoff-archive/**"]
write = ["HANDOFF.md", ".project-corpus/handoff-archive/**", ".project-corpus/audit/**"]

[requirements]
expected_hash = true
verified_readback = true
audit_receipt = true
```

Для V2-проекта `example-project` создайте grant вне проекта и подставьте реальный SHA-256:

```sh
project-corpus trust create /projects/example --trust /owner/example.toml --allow corpus.read --allow handoff.checkpoint --allow handoff.close --transport cli
project-corpus handoff start /projects/example --project-id example-project --trust /owner/example.toml --source .project-corpus/state/STATUS.md=SHA256
project-corpus handoff checkpoint /projects/example --project-id example-project --trust /owner/example.toml --source .project-corpus/state/STATUS.md=SHA256 --expected-sha256 ABSENT --authorize-project example-project --authorize-operation checkpoint
project-corpus handoff verify /projects/example --project-id example-project --trust /owner/example.toml
```

Замените `SHA256` на 64 строчные шестнадцатеричные цифры. Для CLOSE используйте свежий хэш HANDOFF из START и замените `checkpoint` на `close` в команде и в `--authorize-operation close`; остальные параметры сохраняются. Для каждой операции нужны отдельные право в policy и grant; checkpoint не требует права close. Свободный текст не анализируется по смыслу: структурированные значения сравниваются буквально, а переданный список не доказывает полноту всех решений проекта.
