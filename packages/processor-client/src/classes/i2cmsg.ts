/**
 * i2c Messages
 */

/* eslint-disable typescript-sort-keys/interface */
import * as fs from "fs";
import * as path from "path";
import * as JsonSchema from "jsonschema";
import _ from "lodash";

import { CardStatus } from "@core/cards-sdk";
import type { ICardTransactionElement, IPOSInfo } from "@core/comdata";
import { type IAddress } from "@core/common";

const loadJSON = (filePath: string): any => {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
};

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace i2cMsg {
  // region types / constants
  // some fields should not be serialized
  const nonSerializableFields = new Set(["_model", "_currencyFieldList", "_className"]);

  export type AccountType =
    | "01" // checking
    | "11"; // savings

  export type ACHType =
    | "1" // Bank To Card Transfer
    | "2"; // Card To Bank Transfer  (we'll rarely use this)

  export type TransactionTypeCodes =
    | "A" // Administrative transaction message
    | "F" // Finanncial transaction message
    | "N"; // Network transaction message

  export type CreateBankAccountResponseStatus =
    | "F" // Failed
    | "L" // Logged
    | "V" // Verified
    | "I" // In progress
    | "N"; // Not applicable

  export type TransferResultType =
    | "T" // Transfers
    | "R" // Recurring Transfers
    | "B"; // both

  export type TransferStatus =
    | "S" // Scheduled
    | "F" // Failed
    | "P" // Processed
    | "C" // Cancelled
    | "I" // In progress
    | "D" // Deferred
    | "B" // Debit Successful
    | "L"; // Logged

  export type TransferFrequency =
    | "O" // Once
    | "D" // One Date
    | "W" // Weekly
    | "F" // Fortnight (Two week)
    | "M" // Monthly
    | "Q" // Quarterly
    | "B" // Bi-annual (six month)
    | "Y"; // Yearly

  export type TransferContinuity =
    | "I" // Infinite
    | "C" // Count
    | "D" // Continue till Date
    | "A"; // Continue till Amount

  // eslint-disable-next-line @typescript-eslint/naming-convention
  export type i2cStatus = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "R" | "S";

  /*
   * i2c Messages:
   * For each implementation we expect a 'request' and an optional 'response' field.
   * Initially the request field will be filled in. The response field will be populated
   * when we get the response.
   */
  export type Ii2cRequest = {
    ARN: string; // original ARN for transaction
  };

  export type Ii2cResponse = {
    ResponseCode: string;
    ResponseDesc: string;
  };
  // endregion

  // region Helpers
  // returns NaN if non-convertible
  export function i2cAmountToPennies(val: string, _currencyFrom = "USD"): number {
    let result = Number.NaN;
    if (val && _.isString(val)) {
      // string is a dollar value: "2.51"
      // CV3-1170 Sometimes these values have many decimal places like "36.52999999999999"
      const index = val.indexOf(".");
      if (index < 0) {
        result = Math.round(Number.parseInt(val) * 100);
      } else if (val.length - index > 3) {
        // move decimal one to right and then divide by 10 with rounding
        const dollars = val.slice(0, Math.max(0, index));
        const temp = val.substr(index + 1, 3); // 3 decimals
        result = Math.round(Number.parseInt(dollars + temp) / 10);
      } else {
        if (val.length - index == 2) {
          // x.y => x.y0
          val = val + "0";
        }

        // internal value is an integer in pennies: 251
        // drop the decimal and parse as int:
        result = Number.parseInt(val.replace(".", ""));
      }
    }
    return result;
  }

  export function penniesToDollarString(val: number): string {
    if (_.isNumber(val) && _.isInteger(val)) {
      // internal value is an integer in pennies
      let amount = (val / 100).toString();

      // append zero's if even amount
      const decimalIndex = amount.indexOf(".");
      if (decimalIndex < 0) {
        amount = amount + ".00";
      } else if (amount.length - decimalIndex == 2) {
        amount = amount + "0";
      }
      return amount;
    } else {
      // @ts-expect-error this should match function definition
      return null;
    }
  }

  // inherit from this to get validation support
  export class BaseValidatableMsg {
    _className!: string;
    _model: any;
    _currencyFieldList?: string[];
    static _basePath: string = path.join(__dirname, "../models");

    set className(val: string) {
      this._className = val;
    }

    get className(): string {
      return this._className;
    }

    static get basePath(): string {
      return BaseValidatableMsg._basePath;
    }

    get modelPath(): string {
      return path.join(BaseValidatableMsg.basePath, this.className + ".json");
    }

    get model(): any {
      if (!this._model) {
        this._model = loadJSON(this.modelPath);
      }
      return this._model;
    }

    constructor(className: string, obj?: any, currencyFieldList?: string[]) {
      this.className = className;
      this._currencyFieldList = currencyFieldList ? currencyFieldList : undefined;
      if (obj) {
        _.assign(this, obj);
      }
    }

    static importSchema(validator: JsonSchema.Validator, nextSchema: string) {
      //path.resolve
      const uri = path.resolve(BaseValidatableMsg.basePath, nextSchema);
      const schema = JSON.parse(fs.readFileSync(uri, "utf8"));
      validator.addSchema(schema, uri);
    }

    static resolveSchemas(validator: JsonSchema.Validator) {
      const nextSchema = validator.unresolvedRefs.shift();
      if (!nextSchema) {
        return;
      }
      BaseValidatableMsg.importSchema(validator, nextSchema);
      BaseValidatableMsg.resolveSchemas(validator);
    }

    // convert any currency fields into integer cents from i2c "dollar.cents" strings
    // will throw on parsing errors
    convertCurrencyFieldsForImport(): any {
      // strip any _className or other fields
      const copy = _.cloneDeep(this);

      BaseValidatableMsg.visitFields(copy, (item: any, val: any, fieldPath: string) => {
        const pennies = i2cAmountToPennies(val);
        if (!_.isNaN(pennies)) {
          // discard any superfluous insignificant float digits
          _.set(item, fieldPath, pennies);
        }
      });

      return copy;
    }

    // convert any currency fields from integer cents into i2c "dollar.cents" strings
    convertCurrencyFieldsForExport(): any {
      // strip any _className or other fields
      const copy = _.cloneDeep(this);

      BaseValidatableMsg.visitFields(copy, (item: any, val: any, fieldPath: string) => {
        // internal value is an integer in pennies
        const amount: string = penniesToDollarString(val);
        if (!_.isNaN(amount)) {
          _.set(item, fieldPath, amount);
        }
      });

      return copy;
    }

    static visitFields(obj: any, visitor: (item: any, val: any, fieldPath: string) => void) {
      if (_.isArray(obj._currencyFieldList)) {
        // convert each number to its string equivalent
        _.each(obj._currencyFieldList, (fieldPath) => {
          const val = _.get(obj, fieldPath);

          // handle repeating elements
          if (val && _.isArray(val) && val.length) {
            _.each(val, (item: any) => {
              if (_.isArray(item._currencyFieldList)) {
                BaseValidatableMsg.visitFields(item, visitor);
              }
            });
          } else {
            if (val && _.isObject(val)) {
              BaseValidatableMsg.visitFields(val, visitor);
            } else {
              visitor(obj, val, fieldPath);
            }
          }
        });
      }
    }

    validate(obj?: any): JsonSchema.ValidatorResult {
      const validator = new JsonSchema.Validator();
      validator.addSchema(this.model);
      BaseValidatableMsg.resolveSchemas(validator);
      return validator.validate(obj ? obj : this, this.model, {
        base: this.modelPath,
      });
    }

    // remove temporary helper fields
    prepForStorage(): any {
      return BaseValidatableMsg.prepObjectForStorage(this);
    }

    static prepObjectForStorage(obj: any): any {
      const stripInternalFields = function (key, value) {
        if (!nonSerializableFields.has(key)) {
          return value;
        }
      };

      return JSON.parse(JSON.stringify(obj, stripInternalFields));
    }
  }
  //endregion

  // region I2C SOAP-EQUIVALENT MESSAGES and REST helpers
  // support three use cases:
  // 1. validate incoming messages from i2cMsg
  // 2. package outgoing messages to i2cMsg
  // 3. serialize/deserialize

  // region Shared
  export class Acquirer extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("Acquirer", obj);
    }

    // fields
    Id!: string;
    UserId!: string;
    Password!: string;
    ARN?: string;
  }

  export class Status extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("Status", obj);
    }

    // fields
    Code!: i2cStatus;
    Description!: string; // Strg250

    nameFromCode(): string {
      return Status.nameFromCode(this.Code);
    }

    static nameFromCode(code: i2cStatus): CardStatus {
      const key = code as string;
      return {
        A: CardStatus.IssuedInactive,
        B: CardStatus.Open,
        C: CardStatus.Lost,
        D: CardStatus.Stolen,
        E: CardStatus.NoWithdrawals,
        F: CardStatus.Closed,
        G: CardStatus.LostCardNotCaptured,
        H: CardStatus.StolenCardNotCaptured,
        I: CardStatus.Inactive,
        R: CardStatus.Reissued,
        S: CardStatus.FraudBlocked,
      }[key]!;
    }
  }

  export type ICardAcceptor = {
    NameAndLocation?: string; // if null, similar value in MerchantName
    MerchantName?: string; // if null, similar value in NameAndLocation
    MerchantCode?: IPOSInfo["acceptorId"];
    MerchantAddressLine1?: string;
    MerchantAddressLine2?: string;
    MerchantCity?: string;
    MerchantState?: string;
    MerchantZipCode?: string;
    MCC?: string;
    EntryDescription?: IPOSInfo["entryDescription"];
    // Some legacy i2c properties that we now map from comdata webhook events
    // These are null in some legacy expenses before the webhook migration.
    DeviceType?: string;
    AcquirerId?: ICardTransactionElement["acquirerId"];
    // The following legacy i2c properties are not present in comdata events, so
    // will actually be null in any Transaction events generated by credit-proxy.
    DeviceId?: string;
    LocalDateTime?: string;
  };

  export class TransferDetail extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("TransferDetail", obj, TransferDetail.CurrencyFieldList);
    }

    // fields
    AccountSrNo!: string; // source account
    Amount!: number;
    TransferFrequency!: string; // TransferFrequency enum 'O'=One
    MemberNumber!: string; // our UserID

    static CurrencyFieldList = ["Amount"];
  }

  export class UpdateTransferDetail extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("UpdateTransferDetail", obj, UpdateTransferDetail.CurrencyFieldList);
    }

    // fields
    RecurrenceId!: string; // ID of recurring transfer
    Amount!: number;

    static CurrencyFieldList = ["Amount"];
  }

  export class Card extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("Card", obj);
    }

    // fields
    ReferenceID!: string; // card reference
  }
  // endregion

  // region AddCard

  export class RESTAddCardRequestAddress extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTActivateCardRequest");

      if (obj) {
        const address: IAddress = obj;
        this.Address1 = address.address1;
        this.Address2 = address.address2 ?? "";
        this.City = address.city;
        this.PostalCode = address.postalCode;
        this.StateCode = address.state;
        this.Country = address.country;
      }
    }

    // fields
    FirstName!: string; // not in Types.IAddress - set manually
    LastName!: string; // not in Types.IAddress - set manually
    Address1!: string;
    Address2!: string;
    City!: string;
    StateCode!: string;
    PostalCode!: string;
    Country!: string;
  }

  export class RESTAddCardRequest extends BaseValidatableMsg {
    constructor(obj?: any, superClass?: string) {
      super(superClass ? superClass : "RESTAddCardRequest", obj);
    }

    // fields
    Card!: AddCardRequestCard;
    Email!: string;
    CellNumber!: string;
    DOB!: string; // Date of Birth - something parsable by moment
    OrgName!: string;
    BillingAddress!: RESTAddCardRequestAddress;
    ShippingAddress!: RESTAddCardRequestAddress;

    CardType?: string; // E - EMV, M - Magnetic Stripe
  }

  export class RESTAddSupplementaryCardRequest extends RESTAddCardRequest {
    constructor(obj?: any) {
      super(obj, "RESTAddSupplementaryCardRequest");
    }

    // Supplementary details
    PrimaryCardReferenceID!: string; // CardReferenceID of the MFA card to use for balance
    CardLinkType!: string;
  }

  export class AddCardRequestCard extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("AddCardRequestCard", obj);
    }

    // fields
    StartingNumbers!: string; // AN20
    CardProgramID!: string; // AN40
    StakeholderID!: string; // one per org
    MemberNumber!: string; // our UserID

    // additional fields for shared-balance supplementary cards
    PrimaryCardReferenceID?: string; // MFA referenceID
    CardType?: string; // E - EMV, M - Magnetic Stripe
    CardLinkType?: string; // S - own balance + own profile, D - shared balance + own profile
  }

  export class AddCardRequestProfile extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("AddCardRequestProfile", obj);
    }

    // fields
    FirstName!: string;
    LastName!: string;
    ShipToFirstName!: string;
    ShipToLastName!: string;
    DOB!: string; // Date of Birth: MM/DD/YYYY
    Address!: string;
    City!: string;
    StateCode!: string;
    PostalCode!: string;
    Country!: string;
    CellNumber!: string;
    Email!: string;
    BillingAddress1!: string;
    BillingCity!: string;
    BillingState!: string;
    BillingCountry!: string;
    BillingZipOrPostalCode!: string;
  }

  export class AddCardRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("AddCardRequest", obj);

      this.Acquirer = new Acquirer(obj.Acquirer);
      this.Card = new AddCardRequestCard(obj.Card);
      if (obj.Profile) {
        this.Profile = new AddCardRequestProfile(obj.Profile);
      }
    }

    // data
    Acquirer: Acquirer;
    Card: AddCardRequestCard;
    Profile!: AddCardRequestProfile;
    IsNewCardPreActive!: string; // A1 Y/N

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class AddCardResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("AddCardResponse", obj, AddCardResponse.CurrencyFieldList);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;
    Balance!: string;
    TransId!: string;
    ARN!: string;
    CustomerId!: string; // This is how i2c refers to this customer
    Fee!: number;
    ReferenceID!: string; // CardReferenceID - represents PAN in our system
    BatchReferenceID!: string;

    static CurrencyFieldList = ["Balance", "Fee"];
  }

  export class ReissueCardResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("ReissueCardResponse", obj, ReissueCardResponse.CurrencyFieldList);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;
    Balance!: string;
    TransId!: string;
    ARN!: string;
    CustomerId!: string; // This is how i2c refers to this customer
    Fee!: number;
    NewCardReferenceID!: string; // CardReferenceID - represents PAN in our system
    BatchReferenceID!: string;

    static CurrencyFieldList = ["Balance", "Fee"];
  }
  // endregion

  // region Profile
  export class RESTUpdateProfileRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTUpdateProfileRequest", obj);
    }

    // fields
    ReferenceID!: string;
    FirstName?: string;
    LastName?: string;
    Email?: string;
    CellNumber?: string;
    StakeholderID?: string;
    BillingAddress?: RESTAddCardRequestAddress;
  }

  export class UpdateProfileRequestCard extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("UpdateProfileRequestCard", obj);
    }

    // fields
    ReferenceID!: string;
    StakeholderID!: string;
  }

  export class UpdateProfileRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("UpdateProfileRequest", obj);

      // need to manually instantiate the sub-classes so they
      // serialize correctly
      this.Acquirer = new Acquirer(obj.Acquirer);
      this.Card = new UpdateProfileRequestCard(obj.Card);
      this.Profile = new AddCardRequestProfile(obj.Profile);
    }

    // fields
    Acquirer: Acquirer;
    Card: UpdateProfileRequestCard;
    Profile: AddCardRequestProfile;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class UpdateProfileResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("UpdateProfileResponse", obj, UpdateProfileResponse.CurrencyFieldList);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;
    Balance!: string;
    TransId!: string;
    ARN!: string;
    Fee!: string;

    static CurrencyFieldList = ["Balance", "Fee"];
  }
  // endregion

  // region Create/Verify BankAccount
  export class RESTCreateBankAccountRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTCreateBankAccountRequest");
      _.assign(this, obj);
    }

    // fields
    orgID!: string;
    StartingNumbers!: string;
    CardProgramID!: string;
    StakeholderID!: string; // -> StakeholderId
    AccountNumber!: string;
    AccountTitle!: string;
    AccountType!: string;
    AccountNickname!: string;
    BankName!: string;
    RoutingNumber!: number;
    ShippingAddress!: RESTAddCardRequestAddress;
  }

  export class CreateBankAccountRequestAccount extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("CreateBankAccountRequestAccount", obj);
    }

    // fields
    AccountNumber!: string; // AN20
    AccountTitle!: string; // AN40
    AccountType!: AccountType; // AN2
    AccountNickname!: string; // AN20
    ACHType!: ACHType; // A1
    BankName!: string; // AN60
    RoutingNumber!: number; // N9
  }

  export class CreateBankAccountRequestCard extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("CreateBankAccountRequestCard", obj);
    }

    // fields
    ReferenceID!: string; // AN20
    CustomerId?: string; // AN40
  }

  export class CreateBankAccountRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("CreateBankAccountRequest", obj);

      // need to manually instantiate the sub-classes so they
      // serialize correctly
      this.Acquirer = new Acquirer(obj.Acquirer);
      this.Card = new CreateBankAccountRequestCard(obj.Card);
      this.Account = new CreateBankAccountRequestAccount(obj.Account);
    }

    // fields
    Acquirer: Acquirer;
    Account: CreateBankAccountRequestAccount;
    Card: CreateBankAccountRequestCard;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class CreateBankAccountResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("CreateBankAccountResponse", obj, CreateBankAccountResponse.CurrencyFieldList);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;
    AccountSrNo!: string;
    Status!: i2cStatus;
    B2CMinTransferDays!: string | number;
    B2CMaxTransferDays!: string | number;
    C2BMinTransferDays!: string | number;
    C2BMaxTransferDays!: string | number;
    Balance!: string | number;
    TransId!: string;
    Fee!: string;

    static CurrencyFieldList = ["Balance", "Fee"];
  }

  export class RemoveBankAccountResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("RemoveBankAccountResponse", obj, RemoveBankAccountResponse.CurrencyFieldList);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;
    Balance!: string | number;
    TransId!: string;
    Fee!: string;

    static CurrencyFieldList = ["Balance", "Fee"];
  }

  export class VerifyBankAccountAccount extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("VerifyBankAccountAccount", obj, VerifyBankAccountAccount.CurrencyFieldList);
    }

    // fields
    AccountSrNo!: string;
    VerifyAmountOne!: number;
    VerifyAmountTwo!: number;

    static CurrencyFieldList = ["VerifyAmountOne", "VerifyAmountTwo"];
  }
  // endregion

  // region VerifyBankAccount
  export class RESTVerifyBankAccountRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTVerifyBankAccountRequest", obj);
    }

    // fields
    orgID!: string;
    ReferenceID!: string;
    AccountSrNo!: string;
    VerifyAmountOne!: number;
    VerifyAmountTwo!: number;
  }

  export class VerifyBankAccountRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("VerifyBankAccountRequest", obj, VerifyBankAccountRequest.CurrencyFieldList);
    }

    // fields
    Acquirer!: Acquirer;
    Card!: Card;
    Account!: VerifyBankAccountAccount;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }

    static CurrencyFieldList = ["Account.VerifyAmountOne", "Account.VerifyAmountTwo"];
  }

  export class VerifyBankAccountResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("VerifyBankAccountResponse", obj, VerifyBankAccountResponse.CurrencyFieldList);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;
    ARN!: string;
    CustomerId!: string;
    Balance!: number;
    TransId!: string;
    Fee!: number;

    static CurrencyFieldList = ["Balance", "Fee"];
  }
  // endregion

  // region BankToCardTransfer / FundMFA
  export class RESTFundMFARequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTFundMFARequest", obj);
    }

    // fields
    orgID!: string;
    ReferenceID!: string;
    AccountSrNo!: string;
    Amount!: number;
  }

  export class RESTBankToCardTransferListRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTBankToCardTransferListRequest", obj);
    }

    // fields
    ReferenceID!: string;
    AccountSrNo!: boolean;
    TransferResultType!: string;
    TransferStatus!: string;
  }

  // Auto deposit
  export class BankToCardRecurringTransferRequest
    extends BaseValidatableMsg
    implements Ii2cRequest
  {
    constructor(obj?: any) {
      super(
        "BankToCardRecurringTransferRequest",
        obj,
        BankToCardRecurringTransferRequest.CurrencyFieldList,
      );
    }

    // fields
    Acquirer!: Acquirer;
    Card!: Card;
    TransferDetail!: TransferDetail;
    ImpactCard!: string; // A1: Y/N

    get ARN(): string {
      return this.Acquirer.ARN!;
    }

    static CurrencyFieldList = ["TransferDetail.Amount"];
  }

  export class BankToCardRecurringTransferUpdateRequest
    extends BaseValidatableMsg
    implements Ii2cRequest
  {
    constructor(obj?: any) {
      super(
        "BankToCardRecurringTransferUpdateRequest",
        obj,
        BankToCardRecurringTransferUpdateRequest.CurrencyFieldList,
      );
    }

    // fields
    Acquirer!: Acquirer;
    Card!: Card;
    TransferDetail!: UpdateTransferDetail;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }

    static CurrencyFieldList = ["TransferDetail.Amount"];
  }

  export class BankToCardTransferCancellationRequest
    extends BaseValidatableMsg
    implements Ii2cRequest
  {
    constructor(obj?: any) {
      super("BankToCardTransferCancellationRequest", obj, undefined);
    }

    // fields
    Acquirer!: Acquirer;
    Card!: Card;
    TransferDetail!: UpdateTransferDetail;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class BankToCardTransferRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("BankToCardTransferRequest", obj, BankToCardTransferRequest.CurrencyFieldList);
    }

    // fields
    Acquirer!: Acquirer;
    Card!: Card;
    TransferDetail!: TransferDetail;
    ImpactCard!: string; // A1: Y/N

    get ARN(): string {
      return this.Acquirer.ARN!;
    }

    static CurrencyFieldList = ["TransferDetail.Amount"];
  }

  export class BankToCardTransferResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("BankToCardTransferResponse", obj, BankToCardTransferResponse.CurrencyFieldList);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;
    CustomerId!: string;
    RecurrenceId!: string;
    ReferenceID!: string;
    TransferId!: string;
    Balance!: number;
    TransId!: string;
    Fee!: number;

    static CurrencyFieldList = ["Balance", "Fee"];
  }
  // endregion

  // region ShareFunds
  export class ShareFundsRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("ShareFundsRequest", obj, ShareFundsRequest.CurrencyFieldList);
    }

    // fields
    Acquirer!: Acquirer;
    CardFrom!: Card;
    CardTo!: Card;
    Amount!: number;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }

    static CurrencyFieldList = ["Amount"];
  }

  export class ShareFundsResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("ShareFundsResponse", obj, ShareFundsResponse.CurrencyFieldList);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;
    Balance!: string;
    FromCardBalance!: string;
    ToCardBalance!: string;
    TransId!: string;
    ARN!: string;
    ClerkId!: string;
    CustomerId!: string;
    Fee!: string;

    static CurrencyFieldList = ["Balance", "FromCardBalance", "ToCardBalance", "Fee"];
  }
  // endregion

  // region CardStatus
  export class RESTGetCardStatusRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTGetCardStatusRequest", obj);
    }

    // fields
    ReferenceID!: string;
  }

  export class RESTGetCardStatusBulkRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTGetCardStatusBulkRequest", obj);
    }

    // fields
    ReferenceIDs!: string[];
  }

  export class RESTGetCardStatusSingleResponse {
    // data
    Status!: i2cStatus;
    Balance!: number;
    LedgerBalance!: number;
  }

  export class RESTGetCardStatusBulkResponse {
    // data
    Results!: RESTGetCardStatusSingleResponse[];
  }

  export class RESTSetCardStatusRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTSetCardStatusRequest", obj);
    }

    // fields
    ReferenceID!: string;
    StatusCode!: i2cStatus;
  }

  export class SetCardStatusRequestCard extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("SetCardStatusCard", obj);
    }

    // fields
    ReferenceID!: string; // AN20
    StatusCode!: i2cStatus; // A1
  }

  export class SetCardStatusRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("SetCardStatusRequest", obj);
    }

    // fields
    Acquirer!: Acquirer;
    Card!: SetCardStatusRequestCard;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class SetCardStatusResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("SetCardStatusResponse", obj, SetCardStatusResponse.CurrencyFieldList);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;
    Status!: i2cStatus;
    Balance!: string;
    LedgerBalance!: string;
    TransId!: string;
    ARN!: string;
    ClerkId!: string;
    CustomerId!: string;
    Fee!: string;

    static CurrencyFieldList = ["Balance", "LedgerBalance", "Fee"];
  }

  export class GetCardStatusRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("GetCardStatusRequest", obj);
    }

    // data
    Acquirer!: Acquirer;
    Card!: Card;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class GetCardStatusResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("GetCardStatusResponse", obj, GetCardStatusResponse.CurrencyFieldList);
      this.Status = obj.Status;
    }

    // data
    ResponseCode!: string;
    ResponseDesc!: string;
    Status: {
      Code: i2cStatus;
      Description: string;
    };

    Balance!: string | number;
    LedgerBalance!: string | number;
    ARN!: string;
    CustomerId!: string;
    Fee!: string | number;
    IsBadPINTriesExceeded!: string; // Y / N

    static CurrencyFieldList = ["Balance", "LedgerBalance", "Fee"];
  }
  // endregion

  // region CardholderRestrictions
  export class RESTSetCardLimitRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTSetCardLimitRequest", obj);
    }

    // fields
    CardProgramID!: string;
    ReferenceID!: string;
    Limit!: number;
  }

  export class RESTGetCardholderRestrictionsRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTGetCardholderRestrictionsRequest", obj);
    }

    // fields
    CardProgramID!: string;
    ReferenceID!: string;
  }

  export class SetCardholderRestrictionsResponse
    extends BaseValidatableMsg
    implements Ii2cResponse
  {
    constructor(obj?: any) {
      super("SetCardholderRestrictionsResponse", obj);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;

    // TODO: fill in if interesting

    Balance!: string;
    Fee!: string;
    TransId!: string;
    ARN!: string;

    static CurrencyFieldList = ["Balance", "Fee"];
  }

  export class CardholderRestrictionsResponseRestrictionParamTimeDetail extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("CardholderRestrictionsResponseRestrictionParamTimeDetail", obj);
    }

    // fields
    WeekDay!: string;
    StartTime!: string;
    EndTime!: string;
    Comments!: string;
    IsEnabled!: string;
  }

  export class GetCardholderRestrictionsResponseRestrictionParam extends BaseValidatableMsg {
    constructor(obj?: any) {
      super(
        "GetCardholderRestrictionsResponseRestrictionParam",
        obj,
        GetCardholderRestrictionsResponseRestrictionParam.CurrencyFieldList,
      );
    }

    // fields
    RestrictionId!: string;
    RestrictionName!: string;
    ParamValueType!: string;
    ProgramParamMaxLimit!: string;
    ProgramParamMinLimit!: string;
    ProgramParamValue!: string;
    CardParamMaxValue!: string;
    CardParamMinValue!: string;
    CardParamValue!: string;
    ConsumedValue!: string; // <-- spent amount
    SendSMSFlag!: string;
    SendEmailFlag!: string;
    Frequency!: string;
    StartDateTime!: string;
    EndDateTime!: string;
    ADSGroupsId!: string;
    AllowBlockFlag!: string;
    IsEnabled!: string;

    TimeBaseRestriction!: {
      TimeRestrictionId: string;
      AllowBlockFlag: string;
      IsEnabled: string;
      TimeDetails: {
        TimeDetail: CardholderRestrictionsResponseRestrictionParamTimeDetail[];
      };
    };

    static CurrencyFieldList = [
      "CardParamMaxValue",
      "CardParamMinValue",
      "CardParamValue",
      "ConsumedValue",
    ];
  }

  export class GetCardholderRestrictionsResponseRestriction extends BaseValidatableMsg {
    constructor(obj?: any) {
      super(
        "GetCardholderRestrictionsResponseRestriction",
        obj,
        GetCardholderRestrictionsResponseRestriction.CurrencyFieldList,
      );

      // interpret nested fields
      const restrictions = _.get(this, "RestrictionParams.RestrictionParam");
      if (_.isArray(restrictions)) {
        _.each(restrictions, (restriction: any, index: number) => {
          restrictions[index] = new GetCardholderRestrictionsResponseRestrictionParam(restriction);
        });
      }
    }

    // fields
    RestrictionType!: string;

    RestrictionParams!: {
      RestrictionParam: GetCardholderRestrictionsResponseRestrictionParam[];
    };

    static CurrencyFieldList = ["RestrictionParams.RestrictionParam"];
  }

  export class GetCardholderRestrictionsResponse
    extends BaseValidatableMsg
    implements Ii2cResponse
  {
    constructor(obj?: any) {
      super(
        "GetCardholderRestrictionsResponse",
        obj,
        GetCardholderRestrictionsResponse.CurrencyFieldList,
      );

      // interpret nested fields
      const restrictions = _.get(this, "Restrictions.Restriction");
      if (_.isArray(restrictions)) {
        _.each(restrictions, (restriction: any, index: number) => {
          restrictions[index] = new GetCardholderRestrictionsResponseRestriction(restriction);
        });
      }
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;

    Balance!: string;
    LedgerBalance!: string;
    TransId!: string;
    Fee!: string;

    Restrictions!: {
      Restriction: GetCardholderRestrictionsResponseRestriction[];
    };

    static CurrencyFieldList = ["Balance", "LedgerBalance", "Fee", "Restrictions.Restriction"];
  }
  // endregion

  // region BalanceInquiry
  export class RESTBalanceInquiryRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTBalanceInquiryRequest", obj);
    }

    // fields
    ReferenceID!: string;
    SendClearCard!: boolean;
  }

  export class BalanceInquiryRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("BalanceInquiryRequest", obj);
    }

    // fields
    Acquirer!: Acquirer;
    Card!: Card;
    SendClearCard!: string;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class BalanceInquiryResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("BalanceInquiryResponse", obj, BalanceInquiryResponse.CurrencyFieldList);
    }

    // data
    ResponseCode!: string;
    ResponseDesc!: string;
    CardNumber!: string;
    Balance!: string | number;
    LastDepositDate!: string;
    LastDepositAmount!: string | number;
    TransId!: string;
    ARN!: string;
    CustomerId!: string;
    Fee!: string | number;
    ReferenceID!: string;

    static CurrencyFieldList = ["Balance", "LastDepositAmount", "Fee"];
  }
  // endregion

  // region CardholderProfile
  export class GetCardholderProfileRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("GetCardholderProfileRequest", obj);
    }

    // data
    Acquirer!: Acquirer;
    Card!: Card;
    SendClearCard!: string; // A1 Y/N

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class GetCardholderProfileResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("GetCardholderProfileResponse", obj, GetCardholderProfileResponse.CurrencyFieldList);
    }

    // data
    ResponseCode!: string;
    ResponseDesc!: string;
    CardNumber!: string;
    Status!: string;
    PINOffset!: string;
    Balance!: string;
    TransId!: string;
    ARN!: string;
    CustomerId!: string;
    Fee!: string;
    ReferenceID!: string;
    ABARoutingNumber!: string;
    FirstName!: string;
    MiddleName!: string;
    LastName!: string;
    Address1!: string;
    Address2!: string;
    Address3!: string;
    City!: string;
    StateCode!: string;
    PostalCode!: string;
    Country!: string;
    BillingAddress1!: string;
    BillingAddress2!: string;
    BillingAddress3!: string;
    BillingCity!: string;
    BillingStateCode!: string;
    BillingPostalCode!: string;
    BillingCountry!: string;
    Phone!: string;
    DOB!: string;
    CellNumber!: string;
    Email!: string;
    ExpDate!: string;
    CardProgramID!: string;
    CardType!: string;
    StatusCode!: string;
    TransitionFlag!: string;

    static CurrencyFieldList = ["Balance", "Fee"];
  }
  // endregion

  // region ActivateCard
  export class RESTActivateCardRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTActivateCardRequest", obj);
    }

    // fields
    ReferenceID!: string;
    SendClearCard!: boolean;
  }

  export class ActivateCardRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("ActivateCardRequest", obj);
    }

    // data
    Acquirer!: Acquirer;
    Card!: Card;
    SendClearCard!: string; // A1 Y/N

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class ActivateCardResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("ActivateCardResponse", obj, ActivateCardResponse.CurrencyFieldList);
    }

    // data
    ResponseCode!: string;
    ResponseDesc!: string;
    CardNumber!: string;
    CardReferenceID!: string;
    Balance!: string;
    TransId!: string;
    ARN!: string;
    CustomerId!: string;
    Fee!: string | number;
    ExpiryDate!: string;
    FundsExpiryDate!: string;

    static CurrencyFieldList = ["Balance", "Fee"];
  }
  // endregion

  // region BankToCardTransfer
  export class TransferDetailRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("TransferDetailRequest", obj);
    }

    // fields
    TransferResultType!: string; // enum: T | R | B (Transfers, Recurring Transfers, Both)
    MemberNumber!: string; // our UserID
  }

  export class BankToCardTransferListRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("BankToCardTransferListRequest", obj);
    }

    // data
    Acquirer!: Acquirer;
    Card!: Card;
    TransferDetail!: TransferDetailRequest;
    AccountSrNo!: string;
    ApplyFee!: string;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class BankToCardTransferListResponseSingleTransfer extends BaseValidatableMsg {
    constructor(obj?: any) {
      super(
        "BankToCardTransferListResponseSingleTransfer",
        obj,
        BankToCardTransferListResponseSingleTransfer.CurrencyFieldList,
      );
    }

    // data
    TransferId!: string;
    Amount!: string;
    TransferDate!: string;
    Status!: string;
    TransferFrom!: string;
    TransferTo!: string;

    static CurrencyFieldList = ["Amount"];
  }

  export class BankToCardTransferListResponseRecurringTransfer extends BaseValidatableMsg {
    constructor(obj?: any) {
      super(
        "BankToCardTransferListResponseRecurringTransfer",
        obj,
        BankToCardTransferListResponseRecurringTransfer.CurrencyFieldList,
      );
    }

    // data
    TransferId!: string;
    Amount!: string;
    TransferDate!: string;
    Status!: string;
    TransferComments!: string;

    static CurrencyFieldList = ["Amount"];
  }

  export class BankToCardTransferListResponseRecurringTransferDefinition extends BaseValidatableMsg {
    constructor(obj?: any) {
      super(
        "BankToCardTransferListResponseRecurringTransferDefinition",
        obj,
        BankToCardTransferListResponseRecurringTransferDefinition.CurrencyFieldList,
      );

      // interpret nested fields
      const transfers = _.get(this, "Transfers.Transfer");
      if (_.isArray(transfers)) {
        _.each(transfers, (transfer: any, index: number) => {
          transfers[index] = new BankToCardTransferListResponseRecurringTransfer(transfer);
        });
      }
    }

    // data
    RecurrenceId!: string;
    Amount!: string;
    TransferDate!: string;
    Status!: string;
    TransferFrom!: string;
    TransferTo!: string;
    TransferComments!: string;
    TransferFrequency!: string;
    TransferContinuity!: string;
    TransferCount!: number;
    TransferEndDate!: string;
    TransferAmount!: string | number;
    Transfers!: {
      Transfer: BankToCardTransferListResponseRecurringTransfer[];
    };

    static CurrencyFieldList = ["Amount", "TransferAmount", "Transfers.Transfer"];
  }

  export class BankToCardTransferListResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super(
        "BankToCardTransferListResponse",
        obj,
        BankToCardTransferListResponse.CurrencyFieldList,
      );

      // interpret nested fields
      let transfers = _.get(this, "SingleTransfers.Transfer");
      if (_.isArray(transfers)) {
        _.each(transfers, (transfer: any, index: number) => {
          transfers![index] = new BankToCardTransferListResponseSingleTransfer(transfer);
        });
      }

      // @ts-expect-error signature does not match
      transfers = _.get(this, "RecurringTransfers.RecurringTransfer");
      if (_.isArray(transfers)) {
        _.each(transfers, (transfer: any, index: number) => {
          // @ts-expect-error this doesn't match signature
          transfers[index] = new BankToCardTransferListResponseRecurringTransferDefinition(
            transfer,
          );
        });
      }
    }

    // data
    ResponseCode!: string;
    ResponseDesc!: string;
    CustomerId!: string;
    ReferenceID!: string;
    SingleTransfers!: {
      Transfer: BankToCardTransferListResponseSingleTransfer[];
    };

    RecurringTransfers!: {
      RecurringTransfer: BankToCardTransferListResponseRecurringTransferDefinition[];
    };

    Balance!: string | number;
    Fee!: string | number;

    static CurrencyFieldList = [
      "Balance",
      "Fee",
      "SingleTransfers.Transfer",
      "RecurringTransfers.RecurringTransfer", // array should trigger loop
    ];
  }
  // endregion

  // region CardholderStatement
  export class RESTGetCardholderStatementRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTGetCardholderStatementRequest", obj);
    }

    // fields
    ReferenceID!: string;
    NoOfStatementMonth!: number;
    SendClearCard!: boolean;
  }

  export class GetCardholderStatementRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("GetCardholderStatementRequest", obj);
    }

    // fields
    Acquirer!: Acquirer;
    Card!: Card;
    NoOfStatementMonth!: number;
    SendClearCard!: string;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class GetCardholderStatementResponseStatement extends BaseValidatableMsg {
    constructor(obj?: any) {
      super(
        "GetCardholderStatementResponseStatement",
        obj,
        GetCardholderStatementResponseStatement.CurrencyFieldList,
      );
    }

    // data
    IsPrimaryCard!: string;
    CardNumber!: string;
    ReferenceID!: string;
    CustomerId!: string;
    StatementBalance!: number | string;
    CashAdvanceBalance!: number | string;
    MinimumPaymentAmount!: number | string;
    StatementDate!: string;
    PaymentDueDate!: string;
    AvailableCreditLimit!: number | string;
    AvailableCashAdvanceLimit!: number | string;
    StatementPaymentAmount!: number | string;
    TotalPaymentAmount!: number | string;
    RemainingMinimumPayment!: number | string;
    RemainingStatementBalance!: number | string;

    static CurrencyFieldList = [
      "StatementBalance",
      "CashAdvanceBalance",
      "MinimumPaymentAmount",
      "AvailableCreditLimit",
      "AvailableCashAdvanceLimit",
      "StatementPaymentAmount",
      "TotalPaymentAmount",
      "RemainingMinimumPayment",
      "RemainingStatementBalance",
    ];
  }

  export class GetCardholderStatementResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super(
        "GetCardholderStatementResponse",
        obj,
        GetCardholderStatementResponse.CurrencyFieldList,
      );

      // interpret nested fields
      const statements = _.get(this, "Statements.Statement");
      if (_.isArray(statements)) {
        _.each(statements, (statement: any, index: number) => {
          statements[index] = new GetCardholderStatementResponseStatement(statement);
        });
      }
    }

    // data
    ResponseCode!: string;
    ResponseDesc!: string;
    BillingCurrencyCode!: string;
    Statements!: {
      Statement: GetCardholderStatementResponseStatement[];
    };

    TransId!: string;
    ARN!: string;
    Fee!: string | number;

    static CurrencyFieldList = [
      "Fee",
      "Statements.Statement", // array should trigger loop
    ];
  }
  // endregion

  // region TransactionHistory (activity)
  export class RESTTransactionHistoryRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTTransactionHistoryRequest", obj);
    }

    // fields
    ReferenceID!: string;
    DateFrom!: string;
    DateTo!: string;
    IncludePreAuth!: boolean;
    IncludeUnbilledTransactions!: boolean;
    IncludeFeeTransactions!: boolean;
    LangId!: string;
  }

  export class TransactionHistoryRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("TransactionHistoryRequest", obj);
    }

    // fields
    Acquirer!: Acquirer;
    Card!: Card;
    DateFrom!: string;
    DateTo!: string;
    HistoryType!: string; // A-only pre-auth, P-only posted, B-both types (default)
    IncludeUnbilledTransactions!: string;
    IncludeFeeTransactions!: string;
    LangId!: string;
    ApplyFee!: string;

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export type ITransactionHistoryResponseTransaction = {
    // data
    TransId: string;
    TraceAuditNo: string;
    OriginalTraceAuditNo?: string;
    AccountNumber?: string;
    TransTypeId: string;
    TransDate: string;

    CardReferenceID: string;
    BusinessDate: string;
    AcceptorNameAndLocation?: string;
    AvailableBalance: string | number;
    RemainingBalance: string | number;
    Amount: string | number;
    Description: string;
    MessageTypeIdentifier: string;
    ARN: string;
    CardAcceptorId?: string;
    MCC: string;
    DeviceType: string;
    MerchantName?: string;
    PanSequenceNo: string;
  };

  export class TransactionHistoryResponseTransaction
    extends BaseValidatableMsg
    implements ITransactionHistoryResponseTransaction
  {
    constructor(obj?: any) {
      super(
        "TransactionHistoryResponseTransaction",
        obj,
        TransactionHistoryResponseTransaction.CurrencyFieldList,
      );
      // this.TransDate = CID.Utils.getCorrectedISODate(obj.TransDate);
    }

    // data
    TransId!: string;
    TraceAuditNo!: string;
    OriginalTraceAuditNo!: string;
    AccountNumber!: string;
    TransTypeId!: string;
    TransDate!: string;

    CardReferenceID!: string;
    BusinessDate!: string;
    AcceptorNameAndLocation!: string;
    AvailableBalance!: string | number;
    RemainingBalance!: string | number;
    Amount!: string | number;
    Description!: string;
    MessageTypeIdentifier!: string;
    ARN!: string;
    CardAcceptorId!: string;
    MCC!: string;
    DeviceType!: string;
    MerchantName!: string;
    PanSequenceNo!: string;

    static CurrencyFieldList = ["AvailableBalance", "RemainingBalance", "Amount"];
  }

  export type ITransactionHistoryResponse = {
    // data
    Statement: {
      CurrentBalance: string | number;
      Transactions: {
        Transaction: ITransactionHistoryResponseTransaction[];
      };
    };
    Balance: string | number;
  } & Ii2cResponse;

  export class TransactionHistoryResponse
    extends BaseValidatableMsg
    implements ITransactionHistoryResponse
  {
    constructor(obj?: any) {
      super("TransactionHistoryResponse", obj, TransactionHistoryResponse.CurrencyFieldList);

      // interpret nested fields
      const transactions = _.get(this, "Statement.Transactions.Transaction");
      if (_.isArray(transactions)) {
        _.each(transactions, (transaction: any, index: number) => {
          transactions[index] = new TransactionHistoryResponseTransaction(transaction);
        });
      } else {
        this.Statement = {
          CurrentBalance: "0.00",
          Transactions: {
            Transaction: [],
          },
        };
      }
    }

    // data
    ResponseCode!: string;
    ResponseDesc!: string;
    Statement!: {
      CurrentBalance: string | number;
      Transactions: {
        Transaction: TransactionHistoryResponseTransaction[];
      };
    };

    Balance!: string | number;
    TransId!: string;
    ARN!: string;
    Fee!: string | number;

    static CurrencyFieldList = [
      "Balance",
      "Fee",
      "Statement.CurrentBalance",
      "Statement.Transactions.Transaction", // array should trigger loop
    ];
  }
  // endregion

  // region Set/Get PIN
  export class RESTSetPINRequest extends BaseValidatableMsg {
    constructor(obj?: any) {
      super("RESTSetPINRequest", obj);
    }

    // fields
    ReferenceID!: string;
    NewPIN!: string; // AN 4-16
  }

  export class SetPINRequest extends BaseValidatableMsg implements Ii2cRequest {
    constructor(obj?: any) {
      super("SetPINRequest", obj);
    }

    // fields
    Acquirer!: Acquirer;
    Card!: Card;
    NewPIN!: string; // AN 4-16

    get ARN(): string {
      return this.Acquirer.ARN!;
    }
  }

  export class SetPINResponse extends BaseValidatableMsg implements Ii2cResponse {
    constructor(obj?: any) {
      super("SetPINResponse", obj, SetPINResponse.CurrencyFieldList);
    }

    // fields
    ResponseCode!: string;
    ResponseDesc!: string;
    Balance!: string;
    TransId!: string;
    ARN!: string;
    ClerkID!: string;
    CustomerId!: string;
    Fee!: string;

    static CurrencyFieldList = ["Balance", "Fee"];
  }
  // endregion

  // region Notifications

  // primary key: NotificationEventId
  export type INotifyEventAdvance = {
    Header: {
      Id: string;
      UserId: string;
      Password: string;
      MessageCreationDateTime: string;
    };
    Transaction: {
      NotificationEventId: string;
      TransactionId: string;
      MessageType: string;
      Date: string;
      Time: string;
      ARN?: string;
      Additional?: {
        Data1?: string;
        Data2?: string;
        Data3?: string;
      };
      CardAcceptor?: ICardAcceptor;
      TransactionFingerprint?: string;
      TransactionType?: string;
      Service?: string;
      RequestedAmount?: number;
      /** @deprecated (actually "not implemented yet") Do not use. CorPay does not yet provide valid data here. */
      RequestedAmountCurrency?: string;
      TransactionAmount?: number;
      /** @deprecated (actually "not implemented yet") Do not use. CorPay does not yet provide valid data here. */
      TransactionCurrency?: string;
      TransactionResponseCode?: string;
      InterchangeFee?: number;
      PANEntryMode?: string;
      AuthorizationCode?: string;
      RetrievalReferenceNo?: string;
      SystemTraceAuditNo?: string;
      NetworkId?: string;
      OriginalTransId?: string;
      TransferID?: string;
      BankAccountNumber?: string;
      TransactionDescription?: string;
      ExternalTransReference?: string;
      ExternalUserReference?: string;
      ExternalLinkedCardRefID?: string;
      ExternalLinkedCardProfileSet1?: string;
      ExternalLinkedCardProfileSet2?: string;
      TokenNo?: string;
      TokenExpirationDate?: number | string; // YYMM
      TokenRequesterNo?: number | string;
      TokenType?: number | string; // N2
      NetworkTokenServiceReasonCode?: string;
      MobileDeviceId?: string;
      MobileDeviceName?: string;
      MobileDeviceNo?: string;
      PanSequenceNo?: string;
      FraudParameter?: string;
    };
    Card?: {
      CardNo?: string;
      CardProgramID: string;
      CardReferenceID: string;
      PrimaryCardNo?: string;
      PrimaryCardReferenceID?: string;
      CustomerId?: string;
      MemberId?: string;
      AvailableBalance?: string | number;
      LedgerBalance?: string | number;
      CardStatus: string;
      FirstName?: string;
      LastName?: string;
      AddressLine1?: string;
      AddressLine2?: string;
      City?: string;
      State?: string;
      PostalCode?: string;
      CountryCode?: string;
      CellNo?: string;
      Email?: string;
    };
  };

  export type INotifyEventAdvancePersisted = {
    NotificationEventId: string; // primary key
  } & INotifyEventAdvance;

  export class NotifyEventAdvance extends BaseValidatableMsg implements INotifyEventAdvance {
    Header!: INotifyEventAdvance["Header"];
    Transaction!: INotifyEventAdvance["Transaction"];
    Card?: INotifyEventAdvance["Card"];

    constructor(obj?: any) {
      super("NotifyEventAdvance", obj, NotifyEventAdvance.CurrencyFieldList);

      // patch ARN if sent in RetrievalReferenceNo field
      const arn = obj?.Transaction?.ARN;
      const rrn = obj?.Transaction?.RetrievalReferenceNo;
      if (!arn && _.isString(rrn)) {
        this.Transaction.ARN = rrn;
      }
    }

    // promote as property
    get transactionType(): string {
      return this.Transaction.TransactionType!;
    }

    get ARN(): string {
      return this.Transaction.ARN!;
    }

    static CurrencyFieldList = [
      "Transaction.RequestedAmount",
      "Transaction.TransactionAmount",
      "Transaction.InterchangeFee",
      "Card.AvailableBalance",
      "Card.LedgerBalance",
    ];
  }
  // endregion

  // endregion
} // namespace
