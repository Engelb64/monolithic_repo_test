import _ from "lodash";

import {
  CardFormat,
  CardProgramReissuanceScenarios,
  type CardApprovalRequestStatus,
  type CardProgramReissuanceScenariosType,
  type CardStatus,
  type IAccountBalance,
  type ICard,
  type ICardRequest,
  type TCardBehavior,
} from "@core/cards-sdk";
import { Time, Utils, type IContext, type IPaginatedResponse } from "@core/common";

type SearchInput = {
  cardIDs?: [];
  limit?: number;
  offset?: string;
  orgID?: string;
  status?: string;
  userIDs?: string[];
};

type SearchRequestsInput = {
  statuses: CardApprovalRequestStatus[];
  userIDs: string[];
  orgID?: string;
};

type GetCardsInput = {
  limit: number;
  orgID: string;
  statuses: CardStatus[];
  /** If searching for CardStatus.Closed, exclude any cards closed before the specified ISO-formatted datetime  */
  excludeClosedBefore?: string;
  offset?: string;
};

export class Card {
  static getMessageType(messageType: string): string {
    return messageType.slice(0, 2); // these can vary in last digits but we aren't interested to that level
  }

  static getMessageTypeString(messageType: string): string {
    const differentiator: string = Card.getMessageType(messageType);
    const typeMap: Record<string, string> = {
      "01": "authorize",
      "02": "settle",
      "04": "reverse",
      "07": "servicefee",
    };
    // @ts-expect-error TS2322
    return typeMap[differentiator];
  }

  public static async getByReferenceID(
    ctx: IContext,
    cardReferenceID: string,
    includeProfileLimits = false,
  ): Promise<ICard | undefined> {
    const request = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "GET",
      "/v3.0/{cardReferenceID}/private",
      ctx,
    );
    request.pathParams = {
      cardReferenceID,
    };

    if (includeProfileLimits) {
      request.queryParams = { includeprofilelimits: true };
    }
    try {
      return request.send();
    } catch (err) {
      // @ts-expect-error TS18046
      if (err?.statusCode === 404) {
        return undefined;
      }
      ctx.logger.error("Error getting card", { error: err, cardReferenceID });
      throw err;
    }
  }

  public static async getAccountInfo(ctx: IContext): Promise<IAccountBalance> {
    const request = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "GET",
      "/v3.0/account/private",
      ctx,
    );
    request.timeout = 20000;
    return request.send();
  }

  /** This is basically an alias of getCards() with fewer options. */
  public static async search(
    ctx: IContext,
    { userIDs, cardIDs, orgID, status, offset, limit }: SearchInput,
  ): Promise<IPaginatedResponse<ICard>> {
    const request = Utils.getLambdaServiceRequest("cards", 3, 0, "POST", "/v3.0/search", ctx);
    request.queryParams = {
      status,
      orgid: orgID,
      offset,
      limit,
    };

    request.body = { userids: userIDs, cardids: cardIDs };

    return await request.send();
  }

  public static async searchRequests(
    ctx: IContext,
    { userIDs, statuses, orgID }: SearchRequestsInput,
  ): Promise<ICardRequest[]> {
    const request = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "POST",
      "/v3.0/requests/search",
      ctx,
    );
    request.body = {
      requestedForIDs: userIDs,
      statuses,
    };

    if (orgID) {
      _.set(request, "queryParams.orgid", orgID);
    }

    return await request.send();
  }

  static async getCards(
    ctx: IContext,
    { orgID, limit, statuses, offset, excludeClosedBefore }: GetCardsInput,
  ): Promise<IPaginatedResponse<ICard>> {
    const request = Utils.getLambdaServiceRequest("cards", 3, 0, "GET", "/v3.0", ctx);

    request.queryParams = {
      orgid: orgID,
      limit,
      status: statuses.join(","),
      offset,
      excludeclosedbefore: excludeClosedBefore,
    };

    return await request.send();
  }

  static async updateCardBehavior(
    ctx,
    { cardBehavior, cardID, orgID }: { cardBehavior: TCardBehavior; cardID: string; orgID: string },
  ): Promise<void> {
    const request = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "PUT",
      "/v3.0/{cardID}/behavior",
      ctx,
    );
    request.pathParams = {
      cardID,
    };
    request.queryParams.orgid = orgID;
    request.body = {
      cardBehavior,
    };
    await request.send();
  }

  static shouldUpdateCardExpiration(
    centerVal: number,
    cardProviderVal: number,
    cardFormat?: CardFormat,
  ): boolean {
    const hasNoExpiry = !!(!centerVal && cardProviderVal);
    const cardHasBeenReissuedButUnused = centerVal > cardProviderVal;

    // We should keep center card expiration only if PC has expired and reissued one hasn't been used
    if (cardFormat === CardFormat.physical) {
      const currentYYMM = Time.parseDateTime(Time.now())?.toFormat("yyMM");
      const isNotExpired = Number(currentYYMM) <= cardProviderVal;
      return isNotExpired || hasNoExpiry || !cardHasBeenReissuedButUnused;
    }
    return hasNoExpiry || !cardHasBeenReissuedButUnused;
  }

  // should be used only for testing card-reissuance to set fake expiration date
  static getNewExpiry({
    scenario,
    monthsToExpiry,
    cardFormat,
  }: {
    cardFormat?: "physical" | "virtual";
    monthsToExpiry?: number;
    scenario?: CardProgramReissuanceScenariosType;
  }): [string, string | undefined] {
    let monthsBeforeExpiry = monthsToExpiry;
    const monthsUntilReissueExpiry = 2; // expirationYYMM on VC is replaced
    let expirationYYMM, previousExpirationYYMM;
    const sysTime = Time.now();
    const today = Time.parseDateTime(sysTime)!;

    if (!scenario && Number.isNaN(monthsBeforeExpiry)) {
      throw new Error("Either scenario or monthsBeforeExpiry must be provided");
    }

    if (scenario) {
      monthsBeforeExpiry = CardProgramReissuanceScenarios[scenario];
    }

    if (typeof monthsBeforeExpiry === "number" && monthsBeforeExpiry > 0) {
      let expiration = today.plus({ months: monthsBeforeExpiry - 1 });
      if (monthsBeforeExpiry <= monthsUntilReissueExpiry && cardFormat === "virtual") {
        expiration = expiration.plus({ years: 4 });
      }
      expirationYYMM = expiration.toFormat("yyMM");
      previousExpirationYYMM = expiration.minus({ years: 4 }).toFormat("yyMM");

      return [expirationYYMM, previousExpirationYYMM];
    }

    return [expirationYYMM, previousExpirationYYMM];
  }
}
