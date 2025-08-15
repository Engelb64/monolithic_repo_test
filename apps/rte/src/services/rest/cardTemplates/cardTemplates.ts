import { z } from "zod";

import type { CardMerchantRules } from "@core/card-templates-sdk";
import { CardBehavior } from "@core/cards-sdk";
import { paginatedResponseSchema } from "@core/common/src/zodSchemas/PaginatedResponseSchema";

export const MccGroupDtoSchema = z.object({
  ID: z.string(),
  code: z.string(),
});

export const RestrictRuleDtoSchema = z.object({
  controlType: z.enum(["allow", "deny"]),
  mccs: z.array(z.string()),
  mccGroups: z.array(MccGroupDtoSchema),
});

export const LimitRuleDtoSchema = z.object({
  controlType: z.literal("spendingLimit"),
  cardLimit: z.number(),
  dailyLimit: z.number().optional(),
  transactionLimit: z.number().optional(),
  mccs: z.array(z.string()),
  mccGroups: z.array(MccGroupDtoSchema),
});

export const RuleDtoSchema = z.object({
  enabled: z.boolean(),
  restrict: RestrictRuleDtoSchema.optional(),
  limit: z.array(LimitRuleDtoSchema).optional(),
});

export const cardTypeSchema = z.enum([CardBehavior.customCycle, CardBehavior.singleTransaction]);

export const CardTemplateDtoSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  isDefault: z.boolean(),
  cardBehavior: cardTypeSchema,
  cadence: z.string(),
  cardLimit: z.number().optional(),
  dailyLimit: z.number().optional(),
  transactionLimit: z.number().optional(),
  rules: z.custom<CardMerchantRules>().optional(),
  ID: z.string(),
  orgID: z.string(),
  createdAt: z.string(),
  modifiedAt: z.string(),
});

export const CardTemplatesListSchema = z.array(
  z.object({
    ID: z.string(),
    name: z.string(),
    isDefault: z.boolean(),
    cardBehavior: z.string(),
  }),
);

export const PatchOperationSchema = z.object({
  op: z.enum(["add", "replace", "remove"]),
  path: z.string(),
  value: z.any().optional(),
});

export const UpdateCardTemplateDtoSchema = z.array(PatchOperationSchema);

export type UpdateCardTemplateDto = z.infer<typeof UpdateCardTemplateDtoSchema>;

export const CreateCardTemplateDtoSchema = CardTemplateDtoSchema.omit({
  ID: true,
  orgID: true,
  createdAt: true,
  modifiedAt: true,
});

export const TemplateElementListSchema = z.object({
  ID: z.string().uuid(),
  name: z.string(),
  isDefault: z.boolean(),
  cardBehavior: cardTypeSchema,
});
export const TemplateListSchema = z.array(TemplateElementListSchema);

export const ApplyTemplateDtoSchema = z.object({
  message: z.string().optional(),
  updatedCards: z.array(z.string()).optional(),
});

export const CardTemplatePaginationDtoSchema = paginatedResponseSchema(
  CardTemplateDtoSchema.optional(),
);

export const TemplateDeleteSchema = z.number();

const CardholderSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
});

const CardSchema = z.object({
  balance: z.number(),
  billingCycle: z.enum(["monthly", "weekly", "daily"]).default("monthly"),
  cardReferenceID: z.string(),
  cardBehavior: z.string(),
  cardFormat: z.string(),
  cardholder: CardholderSchema,
  cardholderID: z.string(),
  cardProgramInstanceID: z.string(),
  expirationYYMM: z
    .string()
    .regex(/^\d{4}$/, "Formato incorrecto YYMM")
    .optional(),
  firstName: z.string(),
  ID: z.string().uuid(),
  isActive: z.boolean(),
  isAdminLocked: z.boolean(),
  isLimitProfileLocked: z.boolean(),
  isPendingClose: z.boolean(),
  isProvisioning: z.boolean(),
  last4: z.string().length(4),
  lastName: z.string(),
  limit: z.number(),
  limitProfile: z.string(),
  orgID: z.string().uuid(),
  scheduledEvents: z.array(z.unknown()), // Puede ser ajustado si hay más detalles
  statusCode: z.string(),
  templateID: z.string().uuid(),
  templateName: z.string(),
  timeStamp: z.string().datetime(),
  type: z.enum(["credit", "debit"]).default("credit"),
  defaultCostCenterID: z.string().uuid().optional(),
});

export const PaginatedCardSchema = paginatedResponseSchema(CardSchema);

export type CardTemplateDtoType = z.infer<typeof CardTemplateDtoSchema>;
export type CardTemplateRuleType = z.infer<typeof RuleDtoSchema>;
export type CardTemplateListType = z.infer<typeof CardTemplatesListSchema>;
