import { z } from "zod";

const FieldSchema = z.object({
  ID: z.string(),
  canBeUsedOn: z.array(z.string()),
  createdDateTime: z.string(),
  creatorID: z.string(),
  description: z.string().optional(),
  isDeleted: z.boolean(),
  isUserDefined: z.boolean(),
  name: z.string(),
  property: z.string(),
  status: z.enum(["active", "inactive"]),
  uiType: z.string(),
  characterLimit: z.number().optional(),
  checkParent: z.boolean().optional(),
  connectorDimension: z.string().optional(),
  connectorID: z.string().optional(),
  connectorTypeCode: z.string().optional(),
  defaultValue: z.any().optional(),
  delimiter: z.string().optional(),
  fieldIDs: z.array(z.string()).optional(),
  importStartedDateTime: z.string().optional(),
  importedDateTime: z.string().optional(),
  isCenterManaged: z.boolean().optional(),
  mappingRuleID: z.string().optional(),
  offset: z.string().optional(),
  parentOnly: z.boolean().optional(),
  referenceID: z.string().optional(),
  rules: z.array(z.any()).optional(),
  totalValuesSize: z.number().optional(),
  updatedDateTime: z.string().optional(),
  useMultiSetMap: z.boolean().optional(),
  valueType: z.string().optional(),
  values: z.array(z.any()).optional(),
  valuesDataSource: z.any().optional(),
  visibilityRules: z.array(z.any()).optional(),
});

export const FieldsArraySchema = z.array(FieldSchema);

export type Field = z.infer<typeof FieldSchema>;

const ExpenseFieldValueSchema = z.object({
  ID: z.string(),
  name: z.string(),
  archived: z.boolean().optional(),
  isDeleted: z.boolean().optional(),
});

export const ListItemsFilterSchema = z.object({
  contains: z.string().optional(),
  limit: z.union([z.number(), z.string()]).optional(),
  offset: z.string().optional(),
  property: z.string().optional(),
  ruleIDs: z.array(z.string()).optional(),
  showCenterManagedFields: z.boolean().optional(),
  showDeleted: z.boolean().optional(),
  showHidden: z.boolean().optional(),
});

const PaginationSchema = z.object({
  first: z.string().nullable(),
  next: z.string().nullable(),
  offset: z.string().nullable(),
  pages: z.number(),
  previous: z.string().nullable(),
  previousOffset: z.string().nullable(),
  limit: z.number(),
  totalItems: z.number(),
});

export const ExpenseFieldValueListSchema = z.object({
  items: z.array(ExpenseFieldValueSchema),
  pagination: PaginationSchema,
});

export type ExpenseFieldValueList = z.infer<typeof ExpenseFieldValueListSchema>;
