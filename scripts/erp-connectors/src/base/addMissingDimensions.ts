import { Forms } from "@core/center-sdk";
import { arrayToChunks, type IContext } from "@core/common";
import type { IDimensionValue } from "@core/erp-connectors/src/lib/connectors/base/CenterDataFormat";

import input from "../inputs/missingDimensions.json";
import { withConnector } from "../utils";

const main = async (ctx: IContext) => {
  const { missingDimensions, fieldID } = input;

  if (!fieldID) {
    throw "Missing fieldID";
  }

  if (!missingDimensions?.length) {
    throw "missingDimensions list is empty";
  }

  const chunks = arrayToChunks<IDimensionValue>(missingDimensions, 1000);

  for await (const chunk of chunks) {
    try {
      const res = await Forms.createListItems(ctx, { fieldID, values: chunk });
      if (res?.errorMessage) {
        ctx.logger.error("error when creating form field values", {
          error: res.errorMessage,
        });
      }
    } catch (error) {
      ctx.logger.error("error when creating form field values", {
        error,
      });
    }
  }
};

void withConnector(main, { logLevel: "verbose" });
