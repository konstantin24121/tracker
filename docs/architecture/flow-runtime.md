# Исполнение флоу (сгенерированный агентом код)

Статус: **проектирование** (этапы 2–3). Решение зафиксировано в [ADR-0004](../adr/0004-agent-generated-flow-scripts.md).

## Идея

Вместо универсального конфигурируемого движка правил пользователь описывает процесс агенту, а агент пишет **TypeScript-модуль флоу** по фиксированному контракту. Платформа отвечает за безопасность исполнения, доступ к данным, расписание и хранение результатов; модуль — за предметную логику конкретного пользователя.

## Контракт модуля флоу (черновик)

```ts
import type { FlowContext } from '@tacker/flow-sdk';

/** 1. Сбор: какие данные нужны из источников. */
export async function collect(ctx: FlowContext): Promise<Snapshot> {
  const issues = await ctx.jira('jira-main').search('project = QG AND assignee = currentUser()');
  const mrs = await ctx.gitlab('gitlab-main').mergeRequests({ group: 'qg-platform', state: 'opened' });
  const messages = await ctx.slack('slack-main').history({ channel: '#review', since: ctx.since });
  return { issues, mrs, messages };
}

/** 2. Сопоставление: из снимка — задачи пользователя и их внешние ссылки. */
export function items(snapshot: Snapshot): DraftWorkItem[] { /* ... */ }

/** 3. Этапы: условие нахождения задачи на этапе. */
export const stages = {
  in_progress: (item, s) => item.issue.status === 'In Progress',
  review:      (item, s) => item.issue.status === 'Code Review',
};

/** 4. Проверки требований: met | unmet | unknown (+ пояснение). */
export const checks = {
  'review.has_mr':        (item, s) => (item.mrs.length > 0 ? met() : unmet('Нет MR')),
  'review.posted_slack':  (item, s) => /* ссылка на MR в #review */,
  'review.two_approvals': (item, s) => /* approvals >= 2 */,
};
```

`FlowContext` — единственный доступ к внешнему миру: типизированные клиенты коннекторов **только на чтение**, без сетевого доступа, файловой системы и env.

## Жизненный цикл версии скрипта

1. **Генерация** агентом → `FlowScript(draft)`, код хранится неизменяемо, `codeHash`.
2. **Статическая валидация**: компиляция TS, проверка экспорта по контракту, запрет импортов кроме `@tacker/flow-sdk`, лимит размера.
3. **Пробный прогон** в `runner` на реальных данных → предпросмотр пользователю (какие задачи, на каких этапах, какие требования).
4. **Подтверждение** пользователем → `active`; предыдущая → `superseded`.
5. **Синхронизация** по расписанию использует только `active`.

## Песочница (`runner`)

Требования:

- изоляция от процесса сервиса и от других пользователей;
- лимиты CPU-времени, памяти, количества вызовов коннекторов;
- никакого прямого сетевого/FS доступа — только RPC-мост к `FlowContext`;
- детерминированный результат при одинаковом снимке (кэшируем снимок для пробных прогонов и отладки).

Кандидаты (выбор — open-questions): `isolated-vm` (V8 isolate в процессе), отдельный процесс Node с `--permission` + `worker_threads`, контейнер/Firecracker на задачу, Deno с ограниченными правами.

## Что хранится после прогона

- `work_items` — upsert по ключу корневой внешней ссылки (`connectionId + entity + externalId`).
- `RequirementState[]` и `stageKey` пересчитываются целиком.
- `sync_runs` — статус, длительность, ошибка, версия скрипта.
- (опционально) снимок — для отладки и воспроизведения, с TTL.
