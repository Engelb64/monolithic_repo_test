import { HttpException, HttpStatus } from "@nestjs/common";

import { ApiResponse, IApiResponse, IContext } from "@core/common";

import { ContextDto } from "./context";

export const mapApiResponseToNestResponse = <T>(
  response: IApiResponse<T>,
): T | string | null | undefined => {
  const { statusCode, body, isBase64Encoded } = response;

  if (statusCode >= 400) {
    const errorMessage =
      typeof body === "string"
        ? body
        : (body as { message?: string })?.message || "API request failed";

    throw new HttpException(
      {
        statusCode,
        message: errorMessage,
        details: body,
      },
      statusCode as HttpStatus,
    );
  }

  if (isBase64Encoded && typeof body === "string") {
    try {
      const decoded = Buffer.from(body, "base64").toString();

      try {
        return JSON.parse(decoded);
      } catch {
        return decoded;
      }
    } catch {
      throw new HttpException("Failed to decode base64 response", HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  return body;
};

export const pagedCollection = ({
  ctx,
  requestURI,
  items,
  logger,
  limit,
}: {
  ctx: ContextDto;
  items: unknown[];
  requestURI: string;
  limit?: number;
  logger?: unknown;
}) => {
  return mapApiResponseToNestResponse(
    ApiResponse.pagedCollection(requestURI, items, limit!, {
      ...ctx,
      logger,
    } as unknown as IContext),
  );
};
