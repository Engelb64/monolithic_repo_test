import _ from "lodash";

import type { ICardInfo, ICardTransactionElement, IEventHeader } from "@core/comdata";
import type { Api, IContext } from "@core/common";
import { ApiResponse, LambdaApi } from "@core/service";

import * as packageJSON from "../package.json";
import { Service } from "./service";

const logElement = ({
  approvalCode,
  card: { token, misc1, misc2 },
  idMatchNumber,
  reversalFlag,
  type,
}: ICardTransactionElement) => ({
  idMatchNumber,
  approvalCode,
  type,
  reversalFlag,
  card: {
    cardToken: token,
    misc1,
    misc2,
  },
});

export class API extends LambdaApi {
  constructor(dependencies?: any) {
    super(packageJSON, dependencies);
    this.checkOrg = false;

    //
    // Endpoint handlers.
    //

    // these are normally invoked as webhook callbacks from our
    // issuer-processor
    this.on("POST", "/v3.0/card/transaction", API.cardTransaction.bind(this));
    this.on("POST", "/v3.0/card/status", API.cardStatus.bind(this));
    // duplicate methods to v3.1 path for migration - https://centerid.atlassian.net/browse/CV3-15326
    this.on("POST", "/v3.1/card/transaction", API.cardTransaction.bind(this));
    this.on("POST", "/v3.1/card/status", API.cardStatus.bind(this));
  }

  public static async cardTransaction(request: Api.IRequest, ctx: IContext) {
    const body: IEventHeader<ICardTransactionElement> = request.requestBody;
    const elements = body.elements || [];
    const pattern = `${ctx.env.toUpperCase()}:`;

    // ignore elements from other environments; process elements from unknown environments
    const otherElements = _.remove(
      elements,
      (e) => e.card?.misc1 && !e.card.misc1.startsWith(pattern),
    );

    if (elements.length > 0) {
      ctx.logger.set("requestid", body.id); // correlate with queue consumer
      ctx.logger.verbose(`cardTransaction v3.0 accepted ${body.id}`, {
        elements: elements.map(logElement),
      });

      const isFilteredOut = await Service.isFiltered(body, ctx);
      if (isFilteredOut) {
        ctx.logger.verbose(
          `ignoring transaction "${elements[0]?.idMatchNumber}", transactionTime: ${elements[0]?.transactionTime}`,
        );
        return ApiResponse.noContent();
      }

      try {
        await Service.enqueueRawCardTransaction(ctx, body);
        return ApiResponse.noContent();
      } catch (err) {
        return ApiResponse.serverError(err);
      }
    }

    ctx.logger.verbose(`Ignoring transaction elements in ${ctx.env}`, {
      otherElements: otherElements.map(logElement),
    });
    return ApiResponse.noContent();
  }

  getCardFromElement(element: ICardTransactionElement): ICardInfo {
    return _.get(element, "card");
  }

  public static async cardStatus(request: Api.IRequest, ctx: IContext) {
    ctx.logger.verbose(`cardChange v3.0 accepted ${request.requestBody.id}`);
    try {
      await Service.enqueueRawCardChange(ctx, request.requestBody);
      return ApiResponse.noContent();
    } catch (err) {
      return ApiResponse.serverError(err);
    }
  }
}
