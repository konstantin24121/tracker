import { z } from 'zod';

export const User = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string(),
  avatarUrl: z.url().nullable(),
  createdAt: z.iso.datetime(),
});
export type User = z.infer<typeof User>;
