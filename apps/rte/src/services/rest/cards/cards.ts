import { z } from "zod";

import { CadenceCycleMonthDays, CadenceCycleWeekdays, CadenceFrequency } from "@core/cards-sdk";

import { cardBehaviorEnum } from "../../../utils";

export const cardBehaviorSchema = z.enum([cardBehaviorEnum.NEVER_RESET, cardBehaviorEnum.STANDARD]);

export const cardCadenceSchema = z.enum([
  CadenceFrequency.daily,
  CadenceFrequency.never,
  ...Object.values(CadenceCycleWeekdays),
  ...Object.values(CadenceCycleMonthDays),
]);

export type CardBehaviorInput = z.infer<typeof cardBehaviorSchema>;
