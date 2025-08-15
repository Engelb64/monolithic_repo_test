import {
  CardBehavior,
  CardFormat,
  ScheduledCardEventType,
  ShippingMethod,
  type ICardInfo,
  type ScheduledCardLimitEvent,
} from "@core/cards-sdk";
import { ApiResponse, type IContext } from "@core/common";
import { Validators } from "@core/service";

import swagger from "./swagger.json";
import { isAdvancedCardControlsEnabled } from "./Utils";

function validateAddressDetails(addressDetails: (string | undefined)[] = []) {
  const invalidAddresses = addressDetails.filter((address) => address && address.includes("\n"));

  if (invalidAddresses.length) {
    throw ApiResponse.invalidRequest(
      `Address contains invalid character(s). Invalid address values ${invalidAddresses.join(
        ", ",
      )}`,
    );
  }
}

function validateCardSchedule(schedule: Omit<ScheduledCardLimitEvent, "id" | "status">) {
  const { effectiveDate, endDate, type: scheduleType, limit } = schedule;
  const dateRegex = new RegExp(/^\d{4}-\d{2}-\d{2}$/);

  if (!dateRegex.test(effectiveDate)) {
    throw ApiResponse.invalidRequest("Date must be in format yyyy-MM-dd");
  }

  if (endDate) {
    if (!dateRegex.test(endDate)) {
      throw ApiResponse.invalidRequest("Date must be in format yyyy-MM-dd");
    }
    if (endDate <= effectiveDate) {
      throw ApiResponse.invalidRequest("endDate must be greater than effectiveDate");
    }
  }

  if (scheduleType === ScheduledCardEventType.LimitChange) {
    if (!endDate)
      throw ApiResponse.invalidRequest(
        "End date is required for the temporary limit change schedule.",
      );
    if (!limit) throw ApiResponse.invalidRequest("Invalid limit value.");
  }
}

export function isValidShippingAddress(
  address: ICardInfo["address"],
  shippingMethod?: ShippingMethod,
) {
  if (address && shippingMethod === ShippingMethod.Priority) {
    const poBoxesAddress = /^P\.?O\.? ?BOX\.?/i;
    const address1 = address.address || "";
    const address2 = address.address2 || "";
    const isNotValidAddress =
      poBoxesAddress.test(address1.trim()) || poBoxesAddress.test(address2.trim());
    if (isNotValidAddress) {
      return false;
    }
  }
  return true;
}

export class CardResponseValidator extends Validators.RequestValidator<typeof swagger.definitions> {
  constructor() {
    // share swagger definition with validation to prevent drift
    super(swagger.definitions, "Card");
  }
}
export class PostCardScheduleBulkRequestValidator extends Validators.RequestValidator {
  constructor() {
    // share swagger definition with validation to prevent drift
    super(swagger.definitions.PostCardScheduleBulkRequest);
  }

  async validateRequest(requestBody) {
    await this.validate(requestBody);

    requestBody.forEach(({ schedules }) => {
      schedules.forEach(validateCardSchedule);
    });
  }
}

export class PostCardScheduleRequestValidator extends Validators.RequestValidator {
  constructor() {
    // share swagger definition with validation to prevent drift
    super(swagger.definitions.PostCardScheduleRequest);
  }

  async validateRequest(requestBody) {
    await this.validate(requestBody);

    validateCardSchedule(requestBody);
  }
}

export class PutCardScheduleRequestValidator extends Validators.RequestValidator {
  constructor() {
    // share swagger definition with validation to prevent drift
    super(swagger.definitions.PutCardScheduleRequest);
  }

  async validateRequest(requestBody) {
    await this.validate(requestBody);

    validateCardSchedule(requestBody);
  }
}
export class NewCardRequestValidator extends Validators.RequestValidator<
  typeof swagger.definitions
> {
  constructor() {
    // share swagger definition with validation to prevent drift
    super(swagger.definitions, "NewCardRequest");
  }

  async validateRequest(requestBody: ICardInfo & { billingAddress1?: string }, ctx: IContext) {
    await this.validate(requestBody);
    const {
      billingAddress1,
      billingCity,
      billingState,
      billingCountry,
      billingZipOrPostalCode,
      cadence,
      cardFormat,
      cardBehavior,
      templateID,
    } = requestBody;

    const formats = [CardFormat.physical, CardFormat.virtual];
    if (cardFormat && !formats.includes(cardFormat)) {
      throw ApiResponse.invalidRequest(
        `Card format must be one of the following: ${formats.join(", ")}`,
      );
    }

    if (cardBehavior) {
      const validCardBehaviors = Object.values(CardBehavior).sort();
      if (!validCardBehaviors.includes(cardBehavior)) {
        throw ApiResponse.invalidRequest(
          `Card behavior must be one of the following: ${validCardBehaviors.join(", ")}`,
        );
      }
    }

    if (cadence && cardBehavior !== CardBehavior.customCycle) {
      throw ApiResponse.invalidRequest(
        `Cadence can only be provided with card behavior '${CardBehavior.customCycle}'`,
      );
    }

    if (
      templateID &&
      cardBehavior !== CardBehavior.customCycle &&
      cardBehavior !== CardBehavior.singleTransaction
    ) {
      throw ApiResponse.invalidRequest(
        `Template ID can only be provided with card behavior '${CardBehavior.customCycle}' or '${CardBehavior.singleTransaction}'`,
      );
    }

    const addressDetails = [
      billingAddress1,
      billingCity,
      billingState,
      billingCountry,
      billingZipOrPostalCode,
    ];
    validateAddressDetails(addressDetails);

    // validate feature flags
    if (cardFormat === CardFormat.virtual) {
      const allowVC = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID, email: ctx.user.emailAddress },
        },
        "release-manage-virtual-cards",
      );
      if (!allowVC) {
        throw ApiResponse.invalidRequest("Virtual cards are not allowed");
      }
    }

    if (cardBehavior === CardBehavior.singleTransaction) {
      if (cardFormat && cardFormat !== CardFormat.virtual) {
        throw ApiResponse.invalidRequest(
          `Card behavior '${cardBehavior}' is only compatible with cardFormat '${CardFormat.virtual}'`,
        );
      }

      const allowOneTimeCards = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID, email: ctx.user.emailAddress },
        },
        "release-one-time-card",
      );
      if (!allowOneTimeCards) {
        throw ApiResponse.invalidRequest("Single transaction cards are not allowed");
      }
    }

    if (templateID || cardBehavior === CardBehavior.customCycle) {
      // Do not pass second parameter into isAdvancedCardControlsEnabled here
      // If caller tries to set customCycle behavior on new card
      // when feature is not enabled for the organization we don't want to allow that
      const allowAdvancedCardControls = await isAdvancedCardControlsEnabled(ctx);
      if (!allowAdvancedCardControls) {
        throw ApiResponse.invalidRequest(
          templateID
            ? "Cards with custom template are not allowed"
            : "Cards with custom billing cycle are not allowed",
        );
      }
    }
  }
}

export class BulkCardRequestValidator extends Validators.RequestValidator {
  constructor() {
    // share swagger definition with validation to prevent drift
    super(swagger.definitions.BulkCardRequest);
  }

  async validateRequest(requestBody) {
    await this.validate(requestBody);
    const invalidCards = requestBody.reduce((acc, user) => {
      const address = user?.billingAddress;
      const notRequiredFields = new Set(["address2"]);
      for (const addressDetail in address) {
        const value = address[addressDetail];
        if (!notRequiredFields.has(addressDetail) && (!value || value.includes("\n"))) {
          !acc.includes(user.ID) && acc.push(user.ID);
        }
      }
      return acc;
    }, []);

    if (invalidCards.length) {
      throw `Invalid address values for users with IDs: ${invalidCards.join(", ")}`;
    }
  }
}

export class SetCardBehaviorValidator extends Validators.RequestValidator {
  constructor() {
    super({
      type: "object",
      properties: {
        cardBehavior: {
          type: "string",
          enum: Object.values(CardBehavior),
        },
      },
      required: ["cardBehavior"],
    });
  }
}

export class SetCardTemplateValidator extends Validators.RequestValidator {
  constructor() {
    super({
      type: "object",
      properties: {
        templateID: {
          type: ["string", "null"],
        },
      },
      required: ["templateID"],
    });
  }
}

export class BulkCardTemplateValidator extends Validators.RequestValidator {
  constructor() {
    super({
      type: "object",
      properties: {
        templateID: { type: ["string", "null"] },
        cardIds: { type: "array", items: { type: "string" } },
      },
      required: ["templateID", "cardIds"],
    });
  }
}

export class SetCardStatusRequestValidator extends Validators.RequestValidator {
  constructor() {
    super({
      type: "object",
      properties: {
        statusCode: {
          type: "string",
          enum: [
            "IssuedInactive",
            "Open",
            "Lost",
            "Stolen",
            "NoWithdrawals",
            "Closed",
            "LostCardNotCaptured",
            "StolenCardNotCaptured",
            "Inactive",
            "Reissued",
            "FraudBlocked",
          ],
        },
      },
      required: ["statusCode"],
    });
  }
}

export class CardActivationRequestValidator extends Validators.RequestValidator {
  constructor(type: string) {
    const required: string[] = type === "credit" ? ["last4"] : ["last4", "pin"];
    super({
      type: "object",
      properties: {
        last4: { type: "string", pattern: "^[0-9]{4}" },
        pin: { type: "string", pattern: "^[0-9]{4}" },
        userID: { type: "string" },
      },
      required,
    });
  }
}

export class SetCardProfileRequestValidator extends Validators.RequestValidator<
  typeof swagger.definitions
> {
  constructor() {
    super(swagger.definitions, "CardProfile");
  }

  async validateRequest(requestBody) {
    await this.validate(requestBody);
    const { address1, address2, address3, city, state, country, postalCode } =
      requestBody.billingAddress;

    const addressDetails = [address1, address2, address3, city, state, country, postalCode];
    validateAddressDetails(addressDetails);
  }
}

export class SetCardLimitRequestValidator extends Validators.RequestValidator {
  constructor() {
    super(swagger.definitions.CardLimitUpdate);
  }
}
