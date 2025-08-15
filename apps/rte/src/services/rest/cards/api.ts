import { API_URL, fetchWithToken, getUriWithCorsProxy } from "../api";
import { defaultRequest, handleError } from "../utils";
import { cardBehaviorSchema, type CardBehaviorInput } from "./cards";

const getCardsServiceUrl = (resource?: string) =>
  getUriWithCorsProxy(`${API_URL}/cards/v3.0/${resource}`);

const errorMessage = (err: string, status: number) => ({
  errorMessage: err,
  status,
});

export const updateCardBehavior = async ({
  cardID,
  cardBehavior,
}: {
  cardBehavior: CardBehaviorInput;
  cardID: string;
}): Promise<void> => {
  try {
    cardBehaviorSchema.parse(cardBehavior);
    const response: Response = await fetchWithToken(
      getCardsServiceUrl(`${cardID}/behavior`),
      defaultRequest("PUT", { cardBehavior }),
    );

    if (!response.ok) {
      const { error }: { error: string } = await response.json();
      return Promise.reject(errorMessage(error, response.status));
    }
    return Promise.resolve();
  } catch (error) {
    return handleError(error);
  }
};
