import { z } from "zod";

export const linkTokenSchema = z.object({
  link_token: z.string().min(1),
});

export const linkTokenQueryKey = ({ orgId }: { orgId?: string }) => ["linkToken", orgId];
