import * as fs from "fs";
import * as path from "path";

import { CIDError, getCtx, loadConfig, Services, type IContext } from "@core/common";
import { fake } from "@core/fake-data";
import { fromMongoUUID, MongoInstance } from "@core/mongo";
import {
  Pnr,
  SpotnanaPnrHandler,
  TNormalizedBookerInfo,
  TNormalizedPaymentInfos,
  TNormalizedTravelerInfo,
} from "@core/tmcs";

import { bookingSourceCollection } from "../schema";
import { identifySpenderCards } from "../SpenderMatcher";
import type { TNormalizedCard } from "../Types";
import { getNormalizedCardsForOrg } from "../Utils";

/**
 * Adjust these values as needed to different time periods, but do not commit changes to
 * this configuration unless you know what you're doing.
 */
const CONFIG = {
  bookingsCreatedAfter: "2024-01-01",
  bookingsCreatedBefore: "2024-05-01",
  /** DO NOT COMMIT changes to this variable. Enable noisy debug output. */
  debug: false,
  /**
   * Verifying small changes to the algorithm just makes more sense to human eyes with real name data.
   * DO NOT COMMIT changes to this value. It risks exposing customer PII.
   */
  obfuscateStrings: true,
};

// Make sure faker uses a truly random seed instead of our pre-set deterministic one
fake.seed();

/**
 * Relies on a simple cryptex/encoder that will consistently transpose the same characters
 * for this specific script run, but cannot be easily reversed in the future. This will
 * allow us to obfuscate any user PII so it can be used in measurements, but not interfere
 * with any string-similarity algorithms (at least until we add phonetic matching).
 */
const encodeString = (() => {
  const cryptex: Record<string, string> = {};

  // Ensure digits and letters remain digits and letters
  for (const input of ["abcdefghijklmnopqrstuvwxyz", "0123456789"]) {
    const keys = input.split("");
    const shuffled = fake.helpers.shuffle(keys);
    for (const chr of keys) {
      const encoded = shuffled.pop();
      if (!encoded) {
        throw new Error("Unexpected empty value for cryptex shuffled data!");
      }
      // Yes, this creates an unnecessary extra operation for digits. It's not worth optimizing.
      cryptex[chr.toLowerCase()] = encoded.toLowerCase();
      cryptex[chr.toUpperCase()] = encoded.toUpperCase();
    }
  }

  return <T = string | undefined | null>(input: T): T => {
    if (!input) {
      return input;
    }
    let output = "";
    for (const chr of input as string) {
      output += cryptex[chr] || chr;
    }
    return output as T;
  };
})();

type TBookingTestData = Record<
  string,
  {
    cards: TNormalizedCard[];
    bookings: TNormalizedBookingData[];
  }
>;

type TNormalizedBookingData = {
  sourceID: string;
  /** Traveler identified by existing/legacy matcher */
  userID: string;
  /** Spender identified by existing/legacy matcher */
  spenderUserID: string;
  /** Blank with existing/legacy matcher */
  bookerUserID: string;
  orgID: string;
  bookerInfo: TNormalizedBookerInfo[];
  travelerDetails: TNormalizedTravelerInfo[];
  paymentInfos: TNormalizedPaymentInfos[];
  booking:
    | {
        ID: string;
        isOOP: boolean;
        expenseID: string;
        userID: string;
        spenderUserID: string;
        bookerUserID: string;
      }
    | undefined;
};

function die(...messages: unknown[]) {
  for (const message of messages) {
    console.error(message);
  }
  process.exit(1);
}

function debug(...data: unknown[]) {
  if (!CONFIG.debug) {
    return;
  }
  for (var value of data) {
    console.debug(typeof value === "string" ? value : JSON.stringify(value, null, 2));
  }
}

function getObfuscatedBookerInfo(pnrInfo: Pnr): TNormalizedBookerInfo[] {
  const bookerInfo = SpotnanaPnrHandler.getConsolidatedBookerInfo(pnrInfo);
  for (const booker of bookerInfo) {
    booker.email = encodeString(booker.email);
    booker.names = booker.names.map(encodeString);
  }
  return bookerInfo;
}

function getObfuscatedTravelerInfo(pnrInfo: Pnr): TNormalizedTravelerInfo[] {
  const travelerInfo = SpotnanaPnrHandler.getConsolidatedTravelerInfo(pnrInfo);
  for (const traveler of travelerInfo) {
    traveler.email = encodeString(traveler.email);
    for (const name of traveler.names) {
      name.family1 = encodeString(name.family1);
      name.family2 = encodeString(name.family2);
      (name.given = encodeString(name.given)), (name.middle = encodeString(name.middle));
      name.suffix = encodeString(name.suffix);
      name.preferred = encodeString(name.preferred);
    }
  }
  return travelerInfo;
}

function getObfuscatedPaymentInfos(pnrInfo: Pnr): TNormalizedPaymentInfos[] {
  const paymentInfos = SpotnanaPnrHandler.getConsolidatedPaymentInfos(pnrInfo);
  for (const paymentInfo of paymentInfos) {
    paymentInfo.last4 = encodeString(paymentInfo.last4);
    paymentInfo.expirationYYMM = encodeString(paymentInfo.expirationYYMM);
    paymentInfo.addressLines = paymentInfo.addressLines.map(encodeString);
    paymentInfo.names = paymentInfo.names.map(encodeString);
    paymentInfo.labels = paymentInfo.labels.map(encodeString);
  }
  return paymentInfos;
}

async function getObfuscatedCardsForOrg(ctx: IContext, orgID: string): Promise<TNormalizedCard[]> {
  const cards = await getNormalizedCardsForOrg(ctx, orgID);
  for (const card of cards) {
    card.cardholderFirstName = encodeString(card.cardholderFirstName);
    card.cardholderLastName = encodeString(card.cardholderLastName);
    card.cardFirstName = encodeString(card.cardFirstName);
    card.cardLastName = encodeString(card.cardLastName);
    card.last4 = encodeString(card.last4);
    card.expirationYYMM = encodeString(card.expirationYYMM);
  }
  return cards;
}

async function getRecentBookingData({
  ctx,
  createdAfter,
  createdBefore,
}: {
  ctx: IContext;
  createdAfter: Date;
  createdBefore: Date;
}): Promise<TBookingTestData> {
  const query = [
    {
      $match: {
        sourceName: "spotnana",
        createdDateTime: {
          $gte: createdAfter,
          $lte: createdBefore,
        },
      },
    },
    {
      $lookup: {
        from: "Booking",
        localField: "_id",
        foreignField: "sourceIDs.sourceID",
        as: "booking",
      },
    },
    {
      $project: {
        ID: "$_id.ID",
        orgID: "$_id.orgID",
        userID: {
          $ifNull: ["$userID", ""],
        },
        spenderUserID: {
          $ifNull: ["$spenderUserID", ""],
        },
        bookerUserID: {
          $ifNull: ["$bookerUserID", ""],
        },
        booking: { $first: "$booking" },
        pnrInfo: "$spotnana.pnrInfo",
      },
    },
    {
      $replaceRoot: {
        newRoot: {
          sourceID: "$ID",
          orgID: "$orgID",
          userID: "$userID",
          spenderUserID: "$spenderUserID",
          bookerUserID: "$bookerUserID",
          booking: {
            ID: "$booking._id.ID",
            isOOP: "$booking.isOOP",
            expenseID: "$booking.expenseID",
            userID: {
              $ifNull: ["$booking.userID", ""],
            },
            spenderUserID: {
              $ifNull: ["$booking.spenderUserID", ""],
            },
            bookerUserID: {
              $ifNull: ["$booking.bookerUserID", ""],
            },
          },
          pnrInfo: "$pnrInfo",
        },
      },
    },
  ];

  if (!ctx?.params?.MongoInstance) {
    throw new CIDError("MongoInstance instance was not initialized on ctx");
  }
  const instance = ctx.params.MongoInstance as MongoInstance;

  const db = await instance.getDb();
  const collection = db.collection(bookingSourceCollection.name);

  const cursor = await collection.aggregate(query);
  try {
    const bookingsByOrg: TBookingTestData = {};

    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      if (!doc) {
        continue;
      }

      const orgID = doc["orgID"] ? fromMongoUUID(doc["orgID"]) : "";

      if (!bookingsByOrg[orgID]) {
        bookingsByOrg[orgID] = { cards: [], bookings: [] };
      }

      const nestedBooking = doc["booking"];
      if (nestedBooking) {
        nestedBooking.ID = nestedBooking.ID ? fromMongoUUID(nestedBooking.ID) : "";
        nestedBooking.expenseID = nestedBooking.expenseID
          ? fromMongoUUID(nestedBooking.expenseID)
          : "";
      }

      bookingsByOrg[orgID]!.bookings.push({
        sourceID: doc["sourceID"] ? fromMongoUUID(doc["sourceID"]) : "",
        userID: doc["userID"] || "",
        spenderUserID: doc["spenderUserID"] || "",
        bookerUserID: doc["bookerUserID"] || "",
        orgID,
        bookerInfo: getObfuscatedBookerInfo(doc["pnrInfo"]),
        travelerDetails: getObfuscatedTravelerInfo(doc["pnrInfo"]),
        paymentInfos: getObfuscatedPaymentInfos(doc["pnrInfo"]),
        booking: nestedBooking,
      });
    }

    return bookingsByOrg;
  } finally {
    await cursor.close();
  }
}

async function loadTestData(): Promise<TBookingTestData> {
  const dirPath = path.join(__dirname, "data");
  const filePath = path.join(
    dirPath,
    // The data directory should be in .gitignore so none of this data will get committed
    `spenderIdentificationData-${CONFIG.bookingsCreatedAfter}-${CONFIG.bookingsCreatedBefore}${
      CONFIG.obfuscateStrings ? "" : "-NO_OBFUSCATION"
    }.json`,
  );

  if (fs.existsSync(filePath)) {
    try {
      return JSON.parse(fs.readFileSync(filePath, "utf8")) as TBookingTestData;
    } catch (e) {
      // This script isn't important enough to do full validation.
      // If the JSON fails to parse, you can just remove the file and rerun.
      die(
        `Error loading ${filePath} JSON. Please delete the file and re-run this script to regenerate it.`,
        { error: e },
      );
    }
  }

  try {
    if (!fs.lstatSync(dirPath).isDirectory()) {
      throw new Error(`${dirPath} is not a directory`);
    }
  } catch (e) {
    die(`Can't find output directory path ${dirPath} relative to ${__dirname}`);
  }

  const env = "prod";
  const ctx = getCtx(undefined, undefined, loadConfig(env), {
    LambdaServiceRequest: Services.LambdaServiceRequest,
    MongoInstance: new MongoInstance(undefined, "Center"),
  });
  ctx.env = env;
  try {
    const bookingsByOrg = await getRecentBookingData({
      ctx,
      // These dates are unimportant other than they represent a good chunk of time before FS-206 was implemented
      createdAfter: new Date(CONFIG.bookingsCreatedAfter),
      createdBefore: new Date(CONFIG.bookingsCreatedBefore),
    });

    for (const orgID of Object.keys(bookingsByOrg)) {
      bookingsByOrg[orgID]!.cards = await getObfuscatedCardsForOrg(ctx, orgID);
    }

    fs.writeFileSync(filePath, JSON.stringify(bookingsByOrg, null, 2) + "\n");
    return bookingsByOrg;
  } finally {
    // Close mongodb connection or it often won't let the process exit.
    await MongoInstance.close();
  }
}

/**
 * This method performs reports on some basic measurements for the spender identification algorithm,
 * and also provides a way to test changes to it as we identify possibilities.
 * The importance of specific metrics are documented below where the results are printed out.
 */
function measureSpenderIdentification(bookerData: TBookingTestData) {
  if (!bookerData) die("bookerData is empty");

  const stats = {
    total: 0,
    changePositive: 0,
    new: {
      truePositive: 0,
      trueNegative: 0,
      isOOP: 0,
    },
    orig: {
      hasMatch: 0,
      noMatch: 0,
      isOOP: 0,
      noBooking: 0,
    },
  };

  for (const [orgID, data] of Object.entries(bookerData)) {
    // This orgID has centralised payment cards
    // if (orgID != "bf00606f-1443-4d86-aa68-097ddc304988") {
    //   continue;
    // }

    const { cards, bookings } = data;
    if (!bookings) die("list of bookings in tests data is empty");
    if (!cards) die("list of cards in tests data is empty");

    debug({ orgID, numCards: cards.length, numBookings: bookings.length });

    for (const booking of bookings) {
      if (!booking) die("empty booking in test data");

      stats.total++;

      if (booking.booking) {
        /*
          Note: We don't (yet) check the bookingSource events to see how something was attached
          so we can't be 100% certain we're comparing algorithm performance vs user manual matching.
          However, it doesn't really matter for this case of identifying spenders because the code
          only allows a limited case for cross-spender matching.
        */
        if (booking.booking.isOOP) {
          stats.orig.isOOP++;
        }
        if (booking.booking.expenseID) {
          stats.orig.hasMatch++;
        } else {
          // not actually true negative … just not matched
          stats.orig.noMatch++;
        }
      } else {
        // Bad data!
        stats.orig.noBooking++;
      }

      // Fix legacy records that don't have booker ID
      if (!booking.bookerUserID) {
        booking.bookerUserID = booking.spenderUserID;
        if (booking.booking && !booking.booking.bookerUserID) {
          booking.booking.bookerUserID = booking.booking.spenderUserID;
        }
      }

      const spenderCards = identifySpenderCards({
        bookerUserID: booking.bookerUserID,
        bookerInfo: booking.bookerInfo,
        orgCards: cards,
        paymentInfos: booking.paymentInfos,
        travelerInfo: booking.travelerDetails,
      });

      let matchedCard: TNormalizedCard | undefined = undefined;

      if (!spenderCards) {
        stats.new.isOOP++;
        continue;
      } else if (spenderCards.length) {
        if (spenderCards.length > 1) {
          debug(
            // Call out complex scenarios that are worth looking at manually check algorithm match performance
            `Multiple matches in booking sourceID ${booking.sourceID}`,
            JSON.stringify({ booking, matches: spenderCards }, null, 2),
          );
        }
        [matchedCard] = spenderCards;

        stats.new.truePositive++;
        if (matchedCard?.cardholderID == booking.spenderUserID) {
          // we can't trust original spenderUserID, so … 🤷‍♂️
        } else {
          stats.changePositive++;
        }
      } else {
        stats.new.trueNegative++;
        continue;
      }
    }
  }
  /**
   * The baseline and algorithm comparisons don't line up because we don't actually have a way to
   * measure truly-true positives/negatives. The most interesting stats here are:
   * - change in spender userID (we assume the new algorithm is better than before)
   * - OOP match improvement (we know the old algorithm falsely assigns OOP when spender isn't found)
   */
  console.log("Results:");
  console.log(`  Total bookings examined: ${stats.total}`);
  console.log("Baseline:");
  console.log(`  isOOP: ${stats.orig.isOOP}`);
  console.log(`  Has expenseID: ${stats.orig.hasMatch} (rough correlation to true positive)`);
  console.log(`  No expenseID: ${stats.orig.noMatch} (VERY rough correlation to false negative)`);
  console.log(`  No Booking / bad data: ${stats.orig.noBooking} (should be zero)`);
  console.log("Current algorithm:");
  console.log(
    `  Changed spender userID matches: ${stats.changePositive} (${Math.round(
      100 * (stats.changePositive / (stats.total - stats.orig.isOOP)),
    )}%)`,
  );
  console.log(
    `  false-OOP improvement: ${Math.round(
      100 * (1 - (stats.new.isOOP + stats.new.trueNegative) / stats.orig.isOOP),
    )}%`,
  );
  console.log(`  isOOP: ${stats.new.isOOP} (no Mastercard payments)`);
  console.log(`  True Negative: ${stats.new.trueNegative} (also likely OOP)`);
  console.log(`  True Positive: ${stats.new.truePositive} (payment user identified)`);
}

if (require.main === module) {
  const main = async () => {
    const testData = await loadTestData();
    measureSpenderIdentification(testData);
  };

  void main();
}
