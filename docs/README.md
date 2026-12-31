# База знаний Tacker

Tacker собирает данные из рабочих систем (Jira, GitLab, Slack, …) в локальную базу браузера. Пользователь собирает **Flow** — представление этих данных: слой данных фильтрует и привязывает записи к сущности, слой визуализации рисует канбан, таблицу, график или дашборд по схеме. Flow настраивается во внутреннем чате с агентом, который сохраняет пейлоад.

## Навигация

| Раздел                                                               | О чём                                                                                                                                                     |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [product/vision.md](product/vision.md)                               | Зачем продукт, для кого, принципы                                                                                                                         |
| [product/glossary.md](product/glossary.md)                           | Словарь терминов (использовать в коде и обсуждениях)                                                                                                      |
| [product/domain-model.md](product/domain-model.md)                   | Сущности и связи между ними                                                                                                                               |
| [product/flow-design.md](product/flow-design.md)                     | Бизнес-логика Flow: слой данных, слой визуализации, пейлоад, превью и действия                                                                            |
| [product/user-scenarios.md](product/user-scenarios.md)               | Как пользователь настраивает Flow с агентом                                                                                                               |
| [architecture/overview.md](architecture/overview.md)                 | Сервисы, потоки данных, границы ответственности                                                                                                           |
| [architecture/auth.md](architecture/auth.md)                         | Google OAuth, сессии, токены, доверие между сервисами                                                                                                     |
| [architecture/flow-runtime.md](architecture/flow-runtime.md)         | Как исполняется сгенерированный агентом код                                                                                                               |
| [architecture/ui-ux.md](architecture/ui-ux.md)                       | UI-кит, страница Dev, UX-компоненты со слотами для пользовательских представлений                                                                         |
| [architecture/connectors.md](architecture/connectors.md)             | Источники данных: OAuth, API, пермишены, лимиты                                                                                                           |
| [architecture/agents.md](architecture/agents.md)                     | Подключение Claude, Cursor и OpenAI по токену, чат и инструкции для черновика флоу                                                                        |
| [engineering/monorepo.md](engineering/monorepo.md)                   | Структура репозитория и соглашения                                                                                                                        |
| [engineering/local-development.md](engineering/local-development.md) | Запуск локально, переменные окружения                                                                                                                     |
| [adr/](adr/)                                                         | Архитектурные решения (ADR), включая подключения Jira, GitLab и Slack, локальные снимки, каталог людей, профили `user_matches`, UX-компоненты со слотами, пользовательские токены агентов и слои Flow |
| [roadmap.md](roadmap.md)                                             | Этапы развития                                                                                                                                            |
| [open-questions.md](open-questions.md)                               | Нерешённые вопросы                                                                                                                                        |

## Как поддерживать

- Новое архитектурное решение → новый ADR в `docs/adr/` (следующий номер, статус `Proposed` → `Accepted`).
- Изменилась сущность в `packages/shared/src/domain` → обновить `product/domain-model.md`.
- Новый термин → в `product/glossary.md`.
- Новый UI-примитив → `apps/app/src/ui` и карточка на `/dev`. Пользовательский компонент представления → `apps/app/src/ux/`.
