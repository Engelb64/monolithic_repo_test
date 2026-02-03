import * as _ from "lodash";

import {
  CardFormat,
  CardProgramType,
  CardStatus,
  ScheduledCardEventType,
  type ICardEntry,
  type ScheduledCardEvent,
  type ScheduledCardLimitEvent,
  type TScheduledCardEventType,
} from "@core/cards-sdk";
import type { DeepPartial } from "@core/common";

import type { CIDFaker } from ".";

export class Cards {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  /**
   * Generate a fake ICardEntry to be injected into the database
   */
  public cardEntry = (override?: DeepPartial<ICardEntry>): ICardEntry => {
    const [balance, limit] = [
      this.fake.number.int({ min: 1000, max: 100000 }),
      this.fake.number.int({ min: 1000, max: 100000 }),
    ].sort();
    // @ts-expect-error TS2322
    return {
      ID: this.fake.cid.ID(),
      cardReferenceID: this.fake.helpers.replaceSymbols("??#?????#?"),
      cardFormat: this.fake.helpers.arrayElement(Object.values(CardFormat)),
      orgID: this.fake.cid.ID(),
      cardholderID: this.fake.helpers.replaceSymbols("************************"),
      last4: this.fake.helpers.replaceSymbols("####"),
      cardProgramInstanceID: "MY_TEST_CREDIT_PROGRAM",
      type: this.fake.helpers.arrayElement(Object.values(CardProgramType)),
      statusCode: this.fake.helpers.arrayElement(Object.values(CardStatus)),
      limit: limit!,
      limitProfile: "002",
      isLimitProfileLocked: true,
      timeStamp: this.fake.date.recent().toISOString(),
      firstName: this.fake.person.firstName(),
      lastName: this.fake.person.lastName(),
      comdataID: {
        accountCode: override?.comdataID?.accountCode ?? "creditAccount",
        customerID: override?.comdataID?.customerID ?? "TEST-creditCustomer",
        employeeNumber: override?.comdataID?.employeeNumber,
      },
      balance,
      ..._.omit(override, "comdataID"),
    };
  };

  public schedule = ({
    type,
    hasEndDate,
    effectiveDateInPast,
    limit,
    originalLimit,
    status,
  }: {
    type: TScheduledCardEventType;
    effectiveDateInPast?: boolean;
    hasEndDate?: boolean;
    limit?: number;
    originalLimit?: number;
    status?: ScheduledCardEvent["status"];
  }): ScheduledCardEvent | ScheduledCardLimitEvent => {
    const schedule: Partial<ScheduledCardEvent | ScheduledCardLimitEvent> = {
      createdDate: Date.now().toString(),
      type,
      status,
      limit:
        limit ??
        (type == ScheduledCardEventType.LimitChange
          ? this.fake.number.int({ min: 1000, max: 100000 })
          : undefined),
      originalLimit,
      effectiveDate: (effectiveDateInPast ? this.fake.date.recent() : new Date())
        .toISOString()
        .slice(0, 10),
    };
    if (hasEndDate) {
      schedule.endDate = this.fake.date
        .soon({ days: 7, refDate: this.fake.date.soon({ days: 2 }) })
        .toISOString()
        .slice(0, 10);
    }

    return schedule as ScheduledCardEvent | ScheduledCardLimitEvent;
  };
}
