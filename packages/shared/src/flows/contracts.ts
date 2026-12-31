import { z } from 'zod';
import { Flow, FlowSettings } from '../domain/flow.js';

export const FlowsListResponse = z.object({
  items: z.array(Flow),
});
export type FlowsListResponse = z.infer<typeof FlowsListResponse>;

export const FlowResponse = z.object({
  flow: Flow,
});
export type FlowResponse = z.infer<typeof FlowResponse>;

export const CreateFlowBody = z.object({
  title: z.string().trim().min(1).max(120),
});
export type CreateFlowBody = z.infer<typeof CreateFlowBody>;

export const UpdateFlowBody = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    settings: FlowSettings.optional(),
    instructions: z.string().max(32_000).optional(),
  })
  .refine(
    (body) =>
      body.title !== undefined || body.settings !== undefined || body.instructions !== undefined,
    {
      message: 'Нужно передать title, settings или instructions',
    },
  );
export type UpdateFlowBody = z.infer<typeof UpdateFlowBody>;
