import { z } from "zod";

import { MIME_TYPES } from "../../utils/constants";
import { API_URL, fetchWithToken, getUriWithCorsProxy } from "./api";
import type { Method } from "./types";

export const handleZodError = (error: unknown) => {
  if (error instanceof z.ZodError) {
    throw new Error(
      `request response invalid: ${error.issues.map((issue) => JSON.stringify(issue)).join(", ")}`,
    );
  }
};

export const handleError = (error: unknown) => {
  window.console.error(error);

  handleZodError(error);

  if (error instanceof Error) {
    const err = `request failed with error: ${error.message}`;

    throw new Error(err);
  }

  throw new Error("request failed");
};

export const defaultRequest = <T extends object = Record<string, unknown>>(
  method: Method,
  data?: T,
  headers: Partial<Record<string, string>> = {},
) => ({
  method,
  headers: { "Content-Type": MIME_TYPES.json, ...headers },
  body: data && JSON.stringify(data),
});

export const wrapRequest = async <T extends z.ZodTypeAny>({
  data,
  url,
  method,
  schema,
}: {
  method: Method;
  schema: T;
  url: string;
  data?: Record<string, unknown> | Record<string, unknown>[];
}) => {
  try {
    const response: Response = await fetchWithToken(
      getUriWithCorsProxy(`${API_URL}${url}`),
      defaultRequest(method, data),
    );

    const streamedRes = await response.json();

    return response.ok
      ? (schema.parse(streamedRes) as z.infer<T>)
      : Promise.reject(new Error(`errorMessage: ${streamedRes.error}, status: ${response.status}`));
  } catch (error) {
    return handleError(error);
  }
};

export const handleNotOk = async (response: Response): Promise<void> => {
  if (!response.ok) {
    const { error }: { error: string } = await response.json();

    throw new Error(`errorMessage: ${error}, status: ${response.status}`);
  }
};

export const getJson = async (response: Response): Promise<unknown> => {
  await handleNotOk(response);

  return await response.json();
};
