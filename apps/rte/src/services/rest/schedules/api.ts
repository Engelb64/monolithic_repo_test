import { z } from "zod";

import apiUrl from "../../../slotConfig";
import { fetchWithToken, getUriWithCorsProxy } from "../api";
import { defaultRequest, handleNotOk } from "../utils";
import {
  cardSchedulesBulkInputSchema,
  cardScheduleSchema,
  type CardScheduleInput,
  type CardSchedulesBulkInput,
} from "./schedules";

const API_URL = apiUrl || import.meta.env.REACT_APP_BUILD_API;

const getBulkCardSchedulesServiceUrl = () =>
  getUriWithCorsProxy(`${API_URL}/cards/v3.0/schedule/bulk`);

const getCardSchedulesServiceUrlById = (cardID: string, eventId?: string) =>
  getUriWithCorsProxy(`${API_URL}/cards/v3.0/${cardID}/schedule${eventId ? `/${eventId}` : ""}`);

const handleError = (error: unknown) => {
  if (error instanceof z.ZodError) {
    return Promise.reject(
      new Error(
        `request response invalid: ${error.issues
          .map((issue) => JSON.stringify(issue))
          .join(", ")}`,
      ),
    );
  }

  if (error instanceof Error) {
    const err = `request failed with error: ${error.message}`;
    return Promise.reject(new Error(err));
  }

  window.console.error(error);
  return Promise.reject(new Error("request failed"));
};

export const createCardSchedule = async (
  cardID: string,
  schedule: CardScheduleInput,
): Promise<void> => {
  try {
    cardScheduleSchema.parse(schedule);
    const response: Response = await fetchWithToken(
      getCardSchedulesServiceUrlById(cardID),
      defaultRequest("POST", schedule),
    );

    await handleNotOk(response);

    return Promise.resolve();
  } catch (error) {
    return handleError(error);
  }
};

export const createCardSchedulesBulk = async (input: CardSchedulesBulkInput): Promise<void> => {
  try {
    cardSchedulesBulkInputSchema.parse(input);
    const response: Response = await fetchWithToken(
      getBulkCardSchedulesServiceUrl(),
      defaultRequest("POST", input),
    );

    await handleNotOk(response);

    return Promise.resolve();
  } catch (error) {
    return handleError(error);
  }
};

export const updateCardSchedule = async (
  cardID: string,
  scheduleID: string,
  schedule: CardScheduleInput,
): Promise<void> => {
  try {
    cardScheduleSchema.parse(schedule);
    const response: Response = await fetchWithToken(
      getCardSchedulesServiceUrlById(cardID, scheduleID),
      defaultRequest("PUT", schedule),
    );

    await handleNotOk(response);

    return Promise.resolve();
  } catch (error) {
    return handleError(error);
  }
};

export const deleteCardSchedule = async (cardID: string, scheduleID: string): Promise<void> => {
  try {
    const response: Response = await fetchWithToken(
      getCardSchedulesServiceUrlById(cardID, scheduleID),
      defaultRequest("DELETE"),
    );

    await handleNotOk(response);

    return Promise.resolve();
  } catch (error) {
    return handleError(error);
  }
};

export const getCardSchedulesQueryKey = ({
  orgId,
  userId,
  cardID,
}: {
  cardID: string;
  orgId: string;
  userId: string;
}): string[] => {
  return ["card-schedules", orgId, userId, cardID];
};
