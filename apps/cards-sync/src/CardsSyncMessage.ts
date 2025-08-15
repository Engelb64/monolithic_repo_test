import type { SQS } from "aws-sdk";
import { z } from "zod";

export const ComdataCardStatus = z.enum(["A", "B", "C", "F", "L", "S", "X"]);

export const CardsSyncRequest = z.object({
  orgs: z
    .array(z.string().uuid())
    .nonempty()
    .nullish()
    .transform((value) => (value ? new Set(value) : "all")),
  cardStatuses: z
    .array(ComdataCardStatus)
    .nonempty()
    .nullish()
    .transform((value) => (value ? new Set(value) : "all")),
});

const parse = (message: SQS.Message) => {
  return z
    .string()
    .transform((str, ctx): unknown => {
      try {
        return JSON.parse(str);
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid JSON",
        });

        return z.NEVER;
      }
    })
    .pipe(CardsSyncRequest)
    .safeParse(message.Body);
};

export default {
  parse,
};
