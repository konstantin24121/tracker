import { z } from 'zod';
import { ExternalRef } from './source.js';

export const CheckOutcome = z.enum(['met', 'unmet', 'unknown', 'error']);
export type CheckOutcome = z.infer<typeof CheckOutcome>;

export const RequirementState = z.object({
  requirementKey: z.string(),
  outcome: CheckOutcome,
  details: z.string().nullable(),
  checkedAt: z.iso.datetime(),
});
export type RequirementState = z.infer<typeof RequirementState>;

/** Задача пользователя, движущаяся по его флоу. */
export const WorkItem = z.object({
  id: z.string(),
  flowId: z.string(),
  ownerId: z.string(),
  title: z.string(),
  refs: z.array(ExternalRef),
  stageKey: z.string().nullable(),
  requirements: z.array(RequirementState),
  lastSyncedAt: z.iso.datetime().nullable(),
});
export type WorkItem = z.infer<typeof WorkItem>;
