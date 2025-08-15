import { useFlag } from "@core/feature-flags/clients";

import { API_URL, fetchWithToken, getUriWithCorsProxy } from "../api";
import { defaultRequest, getJson, handleError } from "../utils";
import type { ViewFilter } from "../views/views";
import { travelInsights, type TravelInsights } from "./travelInsights";

const travelInsightsServiceUrl = (param = "travel-all") =>
  getUriWithCorsProxy(`${API_URL}/analytics/v3.0/insights/${param}`);

export const useHasTravelInsights = () => {
  return useFlag("release-travel-insights");
};

export const getTravelInsights = async ({
  tab = "overview",
  startDate,
  endDate,
  filterParameters = [],
}: {
  endDate: string;
  filterParameters: ViewFilter[];
  startDate: string;
  tab: string;
}): Promise<TravelInsights> => {
  try {
    const tabToPathMap = {
      overview: "travel-all",
      airfare: "travel-airfare",
      hotel: "travel-hotel",
      car: "travel-car",
    };
    const response: Response = await fetchWithToken(
      travelInsightsServiceUrl(tabToPathMap[tab]),
      defaultRequest("POST", {
        endDate,
        filterParameters,
        startDate,
      }),
    );

    const res = await getJson(response);
    return travelInsights.parse(res);
  } catch (error) {
    return handleError(error);
  }
};

export const getTravelInsightsQueryKey = ({
  orgId,
  userId,
  tab,
  startDate,
  endDate,
  filterParameters,
}: {
  endDate: string;
  orgId: string;
  startDate: string;
  tab: string;
  userId: string;
  filterParameters?: ViewFilter[];
}): string[] => {
  return [
    "travelInsights",
    orgId,
    userId,
    tab,
    startDate,
    endDate,
    ...(filterParameters ?? []).map((filter) => JSON.stringify(filter)),
  ];
};
