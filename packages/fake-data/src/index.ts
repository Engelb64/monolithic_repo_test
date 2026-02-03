import { base, en, en_US, Faker, type FakerOptions } from "@faker-js/faker";

import { CardPrograms } from "./CardPrograms";
import { Cards } from "./Cards";
import { CDC } from "./CDC";
import { CID } from "./CID";
import { CorPay } from "./CorPay";
import { Expenses } from "./Expense";
import { Level2Data } from "./Level2Data";
import { Merchant } from "./Merchant";
import { Organizations } from "./Organizations";
import { Spotnana } from "./Spotnana";
import { SQS } from "./SQS";
import { Travel } from "./Travel";
import { Users } from "./Users";

export { type PnrOverride } from "./Spotnana";
export {
  airfareMultiReceiptDataMock,
  airfareReceiptDataMock,
  chevronFuelItems,
  expediaItems,
  forexReceiptDataMock,
  fuelReceiptDataMock,
  homeDepotItems,
  generalReceiptDataMock,
  rentalReceiptDataMock,
  uspsItems,
} from "./ReceiptMocks";

/**
 * This extends Faker's main class so we will have access to all of its built-in
 * methods while also providing custom Center-specific data fakers.
 */
export class CIDFaker extends Faker {
  constructor(options: FakerOptions) {
    super(options);
  }

  readonly cardPrograms = new CardPrograms(this);
  readonly cards = new Cards(this);
  readonly cdc = new CDC(this);
  readonly cid = new CID(this);
  readonly corpay = new CorPay(this);
  readonly expenses = new Expenses(this);
  readonly level2data = new Level2Data(this);
  readonly merchant = new Merchant(this);
  readonly organizations = new Organizations(this);
  readonly spotnana = new Spotnana(this);
  readonly sqs = new SQS(this);
  readonly travel = new Travel(this);
  readonly users = new Users(this);
}

/**
 * Singleton instance of CIDFaker that can share a single random seed.
 */
export const fake = new CIDFaker({ locale: [en_US, en, base] });

// We want our unit tests to be semi-consistent across runs, so use a fixed seed.
// Tests that need complete randomness can always create their own Fake() instance.
fake.seed(31337);
