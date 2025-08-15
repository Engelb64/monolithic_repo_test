import { API_URL, fetchWithToken, getUriWithCorsProxy, queryConstructor } from "../api";
import { defaultRequest, getJson, handleError } from "../utils";
import { spendKPISchema, type SpendKPI } from "./expenses";

const getExpensesServiceUrl = (resource?: string) =>
  getUriWithCorsProxy(`${API_URL}/expenses/v3.0/${resource}`);

export const getSpendKPI = async ({
  viewID,
  prioritizeRole,
  approvalStatus,
  filter,
}: {
  viewID: string;
  approvalStatus?: string;
  filter?: string;
  prioritizeRole?: string;
}): Promise<SpendKPI> => {
  try {
    const queryParams = queryConstructor({
      viewID,
      prioritizerole: prioritizeRole,
      approvalstatus: approvalStatus,
      filter,
    });
    const response: Response = await fetchWithToken(
      getExpensesServiceUrl(`spendkpi${queryParams}`),
      defaultRequest("GET"),
    );

    const res = await getJson(response);
    return spendKPISchema.parse(res);
  } catch (error) {
    return handleError(error);
  }
};

export const getSpendKPIQueryKey = ({
  viewID,
  prioritizeRole,
  approvalStatus,
  filter,
}: {
  viewID: string;
  approvalStatus?: string;
  filter?: string;
  prioritizeRole?: string;
}) => {
  return ["spendKPI", viewID, prioritizeRole, approvalStatus, filter];
};
