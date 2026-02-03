import { DateTime } from "luxon";

import type {
  ICardStatusElement,
  ICardTransactionElement,
  IEventEnvelope,
  IMerchant,
} from "@core/comdata";

import type { CIDFaker } from ".";

export const TransactionType = {
  PRE_AUTHORIZATION: "PRE_AUTHORIZATION",
  AUTHORIZATION: "AUTHORIZATION",
  POST: "POST",
  FORCE_POST: "FORCE POST",
  CREDIT: "CREDIT",
  REVERSAL: "REVERSAL",
  DECLINE: "DECLINE",
} as const;

export type CorPayEventOverride = {
  accountName?: string;
  approvalCode?: number;
  authAmount?: number;
  cardExpirationDate?: string;
  cardLast4?: string;
  cardReferenceID?: string;
  controlNumber?: number;
  idMatchNumber?: string;
  settleAmount?: number;
  userID?: string;
};

export class CorPay {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  public eventEnvelope = <T = ICardTransactionElement | ICardStatusElement>(
    content: T,
    override?: CorPayEventOverride,
  ): IEventEnvelope<T> => {
    const accountName =
      override?.accountName || this.fake.company.name().slice(0, 30).toUpperCase();
    return {
      cardToken:
        override?.cardReferenceID ||
        (content as ICardStatusElement).token ||
        (content as ICardTransactionElement).card?.token ||
        this.cardToken(),
      content,
      contentType: (content as ICardStatusElement).token
        ? "card-status-events"
        : "card-transaction-events",
      customer: {
        accountName,
        accountNumber: this.fake.helpers.replaceSymbols("?-##?"),
        id: this.fake.helpers.replaceSymbols("?????"),
        name: accountName.slice(0, 25), // why 25? That's what prod data shows
      },
      env: "dev",
      userID: override?.userID || this.fake.cid.ID(),
      // Not sure what this is ... can ignore it for now
      // partitionHash?: "number;",
    };
  };

  expirationDate = (): string => {
    return DateTime.fromJSDate(this.fake.date.future({ years: 1 })).toFormat("YYMM");
  };

  cardToken = (): string => {
    return this.fake.helpers.replaceSymbols("???#??#?#?");
  };

  public cardTransactionEnvelope = (override?: CorPayEventOverride): ICardTransactionElement => {
    const merchant = this.merchant();
    const [authDate, settleDate] = [
      this.fake.cid.comdataTime(this.fake.date.recent({ days: 3 })),
      this.fake.cid.comdataTime(this.fake.date.recent({ days: 1 })),
    ].sort();
    // TODO: make this configurable
    const transactionType = TransactionType.POST;
    const isAuth = false; // TODO: transactionType == TransactionType.AUTHORIZATION || transactionType == TransactionType.PRE_AUTHORIZATION;
    // if (isAuth) {
    //   settleDate = undefined;
    // }
    const cardReferenceID = override?.cardReferenceID || this.cardToken();
    return {
      acquirerId: this.fake.helpers.replaceSymbols("??????"),
      approvalCode: override?.approvalCode ?? 0,
      authorizationTime: authDate!,
      bin: "12345",
      card: {
        cardHolderFirstName: this.fake.person.firstName(),
        cardHolderLastName: this.fake.person.lastName(),
        cardLastFour: override?.cardLast4 || this.fake.helpers.replaceSymbols("????"),
        employeeNumber: cardReferenceID,
        misc1: this.fake.helpers.replaceSymbols("PROD:??#?#??##?"),
        misc2: this.fake.helpers.replaceSymbols("???######?##?#"),
        token: cardReferenceID,
        bin: this.fake.helpers.replaceSymbols("??????"),
      },
      expirationDate: override?.cardExpirationDate || this.expirationDate(),
      idMatchNumber: override?.idMatchNumber || this.fake.helpers.replaceSymbols("##??#####?"),
      merchant,
      pos: {
        // TODO: make this comply with https://en.wikipedia.org/wiki/ISO_8583
        acceptLocation: merchant.name || this.fake.company.name(),
        acceptorId: this.fake.helpers.replaceSymbols("?????????????"),
        entryDescription: "ECOMMERCE",
        entryType: 81,
      },
      postControlNumber: override?.controlNumber ?? this.fake.number.int({ min: 0, max: 999999 }),
      postedAmount: isAuth ? 0 : (override?.settleAmount ?? 1000),
      preAuthAmount: override?.authAmount ?? 1000,
      reversalFlag: /* TODO: transactionType == TransactionType.REVERSAL ? 'Y' : */ "N",
      transactionTime: settleDate!,
      type: transactionType,
      // TODO: support these (commented out for now because prod data doesn't seem to use them)
      // cardProfile: {
      //   companyStandardId: "000",
      // },
      // declineCode?: "string;",
      // declineMessage?: "string;",
      // requestedAmountCurrency?: "string;",
      // transactionCurrency?: "USD",
    };
  };

  public merchant = ({
    includeName,
    includeAddress,
  }: { includeAddress?: boolean; includeName?: boolean } = {}): IMerchant => {
    const merchant: IMerchant = { mcc: this.fake.merchant.mcc() };
    if (includeName || this.fake.datatype.boolean()) {
      merchant.name = this.fake.company.name();
    }
    if (includeAddress || this.fake.datatype.boolean()) {
      merchant.address = {
        addressLine1: this.fake.location.streetAddress(false),
        // Second address line ignored for now
        // addressLine2: this.fake.location.secondaryAddress(),
        city: this.fake.location.city(),
        country: "USA", // Or: this.fake.location.countryCode(),
        state: this.fake.location.state({ abbreviated: true }),
        zip: this.fake.location.zipCode(),
      };
    }
    return merchant;
  };
}
