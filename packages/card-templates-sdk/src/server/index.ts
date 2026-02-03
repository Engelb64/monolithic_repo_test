import { Utils, type IContext } from "@core/common";

import type { CardTemplate } from "../types";

export const NO_TEMPLATE = "No template";

export const getCardTemplateById = async (
  ctx: IContext,
  orgID: string,
  templateID: string,
): Promise<CardTemplate | null> => {
  try {
    const request = Utils.getLambdaApiRequest(
      "card-templates",
      3,
      0,
      "GET",
      `/v3.0/${templateID}`,
      ctx,
    );

    request.queryParams = { orgid: orgID };

    const response = (await request.send()) as CardTemplate;
    return response;
  } catch (err) {
    const error = err as { response?: { status: number } };
    if (error.response?.status === 404) {
      ctx.logger.warn(`Template not found for templateID: ${templateID}`, { error: err });
      return null;
    }
    throw err;
  }
};

export const getCardTemplatesByIds = async (
  ctx: IContext,
  orgID: string,
  templateIDs: string[],
) => {
  const request = Utils.getLambdaApiRequest(
    "card-templates",
    3,
    0,
    "POST",
    "/v3.0/search/private",
    ctx,
  );

  request.queryParams = { orgid: orgID };
  request.body = {
    templateIDs: templateIDs?.length ? templateIDs : [],
  };

  const response = await request.send();
  return response;
};

export const getCardTemplatesByOrgIDAndName = async ({
  ctx,
  orgID,
  limit,
  prefix,
}: {
  ctx: IContext;
  orgID: string;
  limit?: number;
  prefix?: string;
}): Promise<{ body: { items: CardTemplate[] } }> => {
  const request = Utils.getLambdaApiRequest("card-templates", 3, 0, "POST", "/v3.0/search", ctx);

  const body: { limit?: number; prefix?: string } = {};
  if (prefix) {
    body.prefix = prefix;
  }
  if (limit) {
    body.limit = limit;
  }
  request.body = body;
  request.queryParams = { orgid: orgID };
  const response = await request.send();
  return response;
};
