import { z } from "zod";

import { API_URL, fetchWithToken, getUriWithCorsProxy } from "../api";
import { defaultRequest, getJson, handleError } from "../utils";
import {
  ExpenseFieldValueListSchema,
  ListItemsFilterSchema,
  type FieldsArraySchema,
} from "./forms";

const getFieldsServiceUrl = () => getUriWithCorsProxy(`${API_URL}/forms/v3.0/fields`);

const getFieldValuesListServiceUrl = (fieldId: string) =>
  getUriWithCorsProxy(`${API_URL}/forms/v3.0/fields/${fieldId}/values/list`);

export const getFields = async (): Promise<z.infer<typeof FieldsArraySchema>> => {
  try {
    const response: Response = await fetchWithToken(getFieldsServiceUrl(), defaultRequest("GET"));

    const res = await getJson(response);

    return z.array(z.any()).parse(res);
  } catch (error) {
    return handleError(error);
  }
};

export const getFieldValuesList = async (
  fieldId: string,
  data: Record<string, unknown>,
): Promise<z.infer<typeof ExpenseFieldValueListSchema>> => {
  try {
    ListItemsFilterSchema.parse(data);
    const response: Response = await fetchWithToken(
      getFieldValuesListServiceUrl(fieldId),
      defaultRequest("POST", data),
    );

    const res = await getJson(response);
    return ExpenseFieldValueListSchema.parse(res);
  } catch (error) {
    return handleError(error);
  }
};

export const getFieldsQueryKey = ({
  orgId,
  userId,
}: {
  orgId: string;
  userId: string;
}): string[] => {
  return ["fields", orgId, userId];
};

export const getFieldValuesListQueryKey = ({
  orgId,
  userId,
  fieldId,
}: {
  fieldId: string;
  orgId: string;
  userId: string;
}): string[] => {
  return ["fieldValuesList", orgId, userId, fieldId];
};
