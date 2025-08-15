import { readFileSync } from "fs";
import path from "path";
import { getCtxMock } from "@scripts/mock";

import { BookingType, Organizations } from "@core/center-sdk";
import { Services, type IContext, type IUser } from "@core/common";

import {
  createBookingExpense,
  testOrgList,
  updateExpensePurpose,
  type BookingExpenseBody,
} from "./helper";

type DataType = {
  bookingType: BookingType;
  cardReferenceID: string;
  isOOP: boolean;
  isUnmanaged: boolean;
  orgID: string;
  userID: string;
  operations?: string[];
  scenario?: string;
};

type InclusionType = {
  bookingTypes: BookingType[];
  isExternalBookingsIncluded: boolean;
  isManagedBookingsIncluded: boolean;
  isOOPincluded: boolean;
  externalBookingScenarios?: string[][];
  managedBookingScenarios?: string[];
};

type ConfigType = {
  env: string;
  inclusions: InclusionType;
  orgID: string;
  region: string;
  user: {
    ID: string;
    orgID: string;
    roles: string[];
  };
};

type TargetOrgType = {
  cardReferenceID: string;
  name: string;
  orgID: string;
  spenderUserID: string;
  hasTMC?: boolean;
};

const generateBookingExpenseBody = async (ctx: IContext, data: DataType) => {
  const { scenario, bookingType, userID, cardReferenceID, operations, isOOP, orgID, isUnmanaged } =
    data;
  let paymentTypeTxt = "";

  if (scenario) paymentTypeTxt = isOOP ? "Managed OOP" : "Managed Card";
  if (operations?.length) paymentTypeTxt = "Externally Booked Card";
  const scenarioTxt = scenario ? "".concat(" - ", scenario, " match") : "";
  const operationTxt = operations ? "".concat("-", operations?.join("-")) : "";
  const purpose = `${paymentTypeTxt} - ${bookingType} ${scenarioTxt} ${operationTxt}`;
  const body: BookingExpenseBody = {
    userID,
    cardReferenceID,
    isOOP,
    bookingType,
  };
  if (isUnmanaged) {
    body.operations = operations;
  } else {
    body.scenario = scenario;
  }

  const res = await createBookingExpense(ctx, orgID, body);

  const { expenseID, synthExpense } = res;

  if (isOOP) {
    console.log(
      `Booking data created for ${bookingType}-${scenario} scenario.
      You can manually create OOP expense for matching using the following body: ${JSON.stringify(
        synthExpense,
      )}`,
    );
  } else {
    // OOP bookings do not have expenses created automatically
    await updateExpensePurpose({ ctx, orgID, expenseID, body: { purpose } });
  }
  return;
};

const triggerBookingScenarios = async (
  ctx: IContext,
  config: ConfigType,
  targetOrg: TargetOrgType,
) => {
  const {
    bookingTypes,
    isExternalBookingsIncluded,
    isManagedBookingsIncluded,
    managedBookingScenarios,
    externalBookingScenarios,
    isOOPincluded,
  } = config.inclusions;

  const { spenderUserID, cardReferenceID, orgID, hasTMC } = targetOrg;

  const isOOPs = [false]; // array of bool; maps to isOOP, creates card expenses by default
  if (isOOPincluded) isOOPs.push(true);
  for (const bookingType of bookingTypes) {
    if (isManagedBookingsIncluded && hasTMC) {
      console.log(
        `Feeding ${bookingType} managed booking expenses. Generating card expenses ${
          isOOPincluded ? "and OOPs" : "only"
        }`,
      );
      // iterate over card vs OOP
      for (const isOOP of isOOPs) {
        for (const scenario of managedBookingScenarios || []) {
          // if booking type is hotel and scenario is perfect, SKIP
          if (bookingType === BookingType.hotel && scenario === "perfect") {
            continue;
          }
          await generateBookingExpenseBody(ctx, {
            userID: spenderUserID,
            cardReferenceID,
            isOOP,
            bookingType,
            scenario,
            orgID,
            isUnmanaged: false,
          });
        }
      }
    } else {
      console.log("Skipping managed scenarios");
      if (!hasTMC) console.log("The org does not have TMC integration");
      if (!isManagedBookingsIncluded) console.log("Managed Booking scenarios are excluded");
    }

    if (isExternalBookingsIncluded) {
      console.log(`Feeding  ${bookingType} external booking expenses. Card expenses only.`);
      const isOOP = false;
      for (const operations of externalBookingScenarios || []) {
        await generateBookingExpenseBody(ctx, {
          userID: spenderUserID,
          cardReferenceID,
          isOOP,
          bookingType,
          operations,
          orgID,
          isUnmanaged: true,
        });
      }
    } else {
      console.log("Skipping external scenarios");
    }
  }
};

const main = async function () {
  let config: ConfigType;
  const filePath = path.resolve("./batch-create-booking-expenses/input.json");

  try {
    config = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error("Please provide input/input.json file with configuration.");
    throw err;
  }
  const ctx = getCtxMock(true);
  const { user, env, orgID } = config;
  ctx.user = user as IUser;
  ctx.env = env;
  ctx.params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };

  const targetOrg = testOrgList[orgID];

  const org = await Organizations.getOrganization(orgID, ctx);
  if (org.partnerFields?.spotnana?.orgID) {
    targetOrg.hasTMC = true;
  } else {
    console.log(
      `org doesn't have spotnana integration ${orgID} ${org.name}. Ignoring managed scenarios.`,
    );
  }
  console.log(`Triggering booking expenses for the org ${org.name} - ${org.ID}`);
  await triggerBookingScenarios(ctx, config, targetOrg);

  console.log("*:・ﾟ ₍ᐢ•ﻌ•ᐢ₎    Done!   ₍ᐢ•ﻌ•ᐢ₎   *:・ﾟ");
  return;
};

void main();
