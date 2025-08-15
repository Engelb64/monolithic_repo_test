import { z } from "zod";

import { API_URL, fetchWithToken, getUriWithCorsProxy } from "../api";
import { defaultRequest, getJson, handleError, handleNotOk } from "../utils";
import { viewSchema, type View } from "./views";

const getViewsServiceUrl = () =>
  getUriWithCorsProxy(`${API_URL}/insightsviewconfigurator/v3.0/views`);

const getViewServiceUrlById = (viewId: string) =>
  getUriWithCorsProxy(`${API_URL}/insightsviewconfigurator/v3.0/views/${viewId}`);

export const getViews = async (): Promise<View[]> => {
  try {
    const response: Response = await fetchWithToken(getViewsServiceUrl(), defaultRequest("GET"));

    const res = await getJson(response);
    return z.array(viewSchema).parse(res);
  } catch (error) {
    return handleError(error);
  }
};

export const addView = async (view: View): Promise<void> => {
  try {
    const response: Response = await fetchWithToken(
      getViewsServiceUrl(),
      defaultRequest("POST", view),
    );

    await handleNotOk(response);

    return Promise.resolve();
  } catch (error) {
    return handleError(error);
  }
};

export const updateView = async (viewId: string, view: View): Promise<void> => {
  try {
    const response: Response = await fetchWithToken(
      getViewServiceUrlById(viewId),
      defaultRequest("PUT", view),
    );

    await handleNotOk(response);

    return Promise.resolve();
  } catch (error) {
    return handleError(error);
  }
};

export const deleteView = async (viewId: string): Promise<void> => {
  try {
    const response: Response = await fetchWithToken(
      getViewServiceUrlById(viewId),
      defaultRequest("DELETE"),
    );

    await handleNotOk(response);

    return Promise.resolve();
  } catch (error) {
    return handleError(error);
  }
};

export const getViewQueryKey = ({ orgId, userId }: { orgId: string; userId: string }): string[] => {
  return ["views", orgId, userId];
};
