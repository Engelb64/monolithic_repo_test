import { CadenceCycleMonthDays, CadenceFrequency, CardStatus } from "@core/cards-sdk";
import { fake } from "@core/fake-data";

import type {
  ICardDetailsRequest,
  ICardDetailsResponse,
  ICardReplacementRequest,
  ICorpayCardsApiRestClient,
  ICreateCardRequest,
  IListOfCardsFilter,
  IListOfCardsResponse,
} from "../interfaces/ICorpayCardsApiRestClient";

/**
 * Do not mix with classes used to generate fake data for unit/integration tests.
 * Those are actually stored in @core/fake-data
 *
 * Sandbox organizations in stage and production environments
 * use fake card program, with accountNo and customerID prefixed with "TEST-"
 * to denote that card program and cards do not exist with CorPay
 * and any calls to CorPay APIs should be avoided.
 */
export class FakeCorpayCardsApiRestClient implements ICorpayCardsApiRestClient {
  constructor(_options: unknown) {
    // do nothing.
  }

  createCard(_card: ICreateCardRequest): Promise<ICardDetailsResponse> {
    return Promise.resolve(this.getCardDetails(fake.helpers.replaceSymbols("??#?????#?")));
  }

  getCards(filter: IListOfCardsFilter): Promise<IListOfCardsResponse> {
    return Promise.resolve({
      cards: [],
      cardsPerPage: filter?.cardsPerPage ?? "20",
      page: filter?.page ?? "1",
      totalPages: "1",
    });
  }

  getCardDetails(cardReferenceID: string): Promise<ICardDetailsResponse> {
    const amount = fake.number.int({ min: 100, max: 999999999 });
    const transactionCount = 999;
    const card: ICardDetailsResponse = {
      amount,
      billingAddress: {
        addressLine1: fake.location.streetAddress(),
        addressLine2: "",
        city: fake.location.city(),
        state: fake.location.state({ abbreviated: true }),
        zipCode: fake.location.zipCode(),
      },
      cvc2: fake.finance.creditCardCVV(),
      emailAddress: fake.internet.email(),
      expirationDate: fake.date
        .future({ years: 5 })
        .toLocaleDateString("en-US", { month: "2-digit", year: "2-digit" })
        .replace("/", ""),
      firstName: fake.person.firstName(),
      individualControls: {
        amountBalance: amount,
        amountHold: 0,
        amountUsed: 0,
        billingCycle: CadenceFrequency.monthly,
        billingCycleDay: CadenceCycleMonthDays[1],
        cycleTransactionCount: transactionCount,
        cycleTransactionCountBalance: transactionCount,
        cycleTransactionCountHold: 0,
        cycleTransactionCountUsed: 0,
        dailyAmountLimit: amount,
        dailyAmountLimitBalance: amount,
        dailyAmountLimitHold: 0,
        dailyAmountLimitUsed: 0,
        dailyTransactionCount: transactionCount,
        dailyTransactionCountBalance: transactionCount,
        dailyTransactionCountHold: 0,
        dailyTransactionCountUsed: 0,
        transactionAmountLimit: amount,
      },
      individualMccControls: [],
      lastName: fake.person.lastName(),
      mccGroupControls: [],
      mobilePhoneNumber: fake.phone.number(),
      number: fake.finance.creditCardNumber("mastercard").replace("-", ""),
      setAlertServiceFlag: false,
      statusCode: CardStatus.Open,
      token: cardReferenceID,
      type: "Virtual",
    };

    return Promise.resolve(card);
  }

  replaceCard(_cardReferenceID: string, _options: ICardReplacementRequest): Promise<void> {
    return Promise.resolve();
  }

  updateCardDetails(_cardReferenceID: string, _updates: ICardDetailsRequest): Promise<void> {
    return Promise.resolve();
  }
}
