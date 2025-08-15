import _ from "lodash";
import type { AggregationCursor, Collection, Document } from "mongodb";

import { CIDError, DateTime, type IContext } from "@core/common";
import {
  fromMongoUUID,
  stringifyMongo,
  toMongoUUID,
  type MongoInstance,
  type MongoUUID,
} from "@core/mongo";

import { bookingSourceCollection } from "../../../apps/travel/src/schema";

function toMongoIDs(IDs: string[]): MongoUUID[] {
  if (!IDs.length) {
    return [];
  }
  return IDs.map(toMongoUUID);
}

/**
 * A wrapper intended for making metrics queries (aggregations) that may return results in a variety of formats.
 * Because of the variety of queries and returned formats, this class is itself a wrapper rather than adopting
 * the more customary convention of using a separate wrapper/transformer class.
 *
 * Each query method should handle its own transformation internally.
 */
export class MongoBookingMetrics {
  private instance: MongoInstance;

  constructor(private ctx: IContext) {
    if (!ctx?.params?.MongoInstance) {
      throw new CIDError("MongoInstance instance was not initialized on ctx");
    }
    this.instance = ctx?.params?.MongoInstance;
  }

  private async sourceCollection<T extends Document>(): Promise<Collection<T>> {
    const db = await this.instance.getDb();
    return db.collection<T>(bookingSourceCollection.name);
  }

  /**
   *
   * @param orgIDs List or orgIDs to restrict/optimize the query. If empty, all spotnana orgs will be used.
   * @param startDate Start of metrics date range (defaults to "one week before yesterday")
   * @param endDate End of metrics date range (defaults to "before the start of day yesterday")
   * @returns
   */
  public async getTMCMatchingMetrics(
    orgIDs?: string[],
    startDateInput?: Date,
    endDateInput?: Date,
  ): Promise<AggregationCursor<Document>> {
    const today = DateTime.now().setZone("America/Los_Angeles").startOf("day");
    // start of day one week before yesterday
    const startDate = startDateInput ?? today.plus({ days: -8 }).toJSDate();
    // start of day for yesterday
    const endDate = endDateInput ?? today.plus({ days: -1 }).toJSDate();

    const query = [
      {
        $match: {
          // We will automatically restrict to TMC orgs by using sourceName=spotnana below, but this
          // this query can be made even more efficient by restricting orgs to a specific list queried
          // in advance. Read comment below about convertedIDs for why this is commented out here.
          // '_id.orgID': {
          // 	$in: [ /* Center Prod */ UUID('12bd1b78-c3fc-4b9c-a416-b1547f7a2cd4') ],
          // },
          // For this report, we only care about TMC bookings matching (or not) to expenses
          sourceName: "spotnana",
          // But only specific booking types that are relevant for the booking-matching stats
          type: { $in: ["airfare", "hotel", "vehicleRental"] },
          // Legacy records with no events will just pollute calculations with inaccurate data, so let's filter
          // for events we care about so we can assume certain properties exist further along in the aggregation.
          "events.type": { $in: ["attach", "detach", "create"] },
          // This queries for the rolling window for the 7 days before (but not including) yesterday.
          // See https://stackoverflow.com/questions/62435853/how-to-use-now-in-match-block-of-aggregation-pipeline for why $expr is needed.
          $expr: {
            $and: [
              {
                $lt: [
                  "$updatedDateTime",
                  endDate,
                  // For posterity: less than "start of day" for yesterday
                  // {
                  // 	$dateSubtract: {
                  // 		startDate: {
                  // 			$dateTrunc: {
                  // 				date: '$$NOW',
                  // 				unit: 'day',
                  // 			},
                  // 		},
                  // 		unit: 'day',
                  // 		amount: 1,
                  // 	},
                  // },
                ],
              },
              {
                $gte: [
                  "$updatedDateTime",
                  startDate,
                  // For posterity: greater than or equal to 8 days before today
                  // {
                  // 	$dateSubtract: {
                  // 		startDate: {
                  // 			$dateTrunc: {
                  // 				date: '$$NOW',
                  // 				unit: 'day',
                  // 			},
                  // 		},
                  // 		unit: 'day',
                  // 		amount: 8,
                  // 	},
                  // },
                ],
              },
            ],
          },
          // Ignore soft-deleted entries
          _deleted: null,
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
        $addFields: {
          // We want to reverse the events so we only run stats the most recent event(s)
          events: { $reverseArray: "$events" },
        },
      },
      {
        $addFields: {
          // Find the index (if it exists) of the most recent "detach" event, so we can later exclude everythig before that.
          detachIndex: {
            $indexOfArray: [
              { $map: { input: "$events", as: "event", in: "$$event.type" } },
              "detach",
            ],
          },

          // Was detached manually?
          manualDetach: {
            $first: {
              $filter: {
                input: "$events",
                as: "event",
                cond: {
                  $and: [
                    { $eq: ["$$event.type", "detach"] },
                    { $eq: ["$$event.values.detachType", "delete"] },
                  ],
                },
              },
            },
          },
        },
      },
      {
        // Truncate events so anything that happened before a detach is ignored for metrics
        $addFields: {
          events: {
            $slice: [
              "$events",
              { $cond: { if: { $gte: ["$detachIndex", 0] }, then: "$detachIndex", else: 0 } },
            ],
          },
        },
      },
      {
        $project: {
          _id: "$_id.ID",
          orgID: "$_id.orgID",
          expenseStatus: { $first: "$booking.transaction.expenseStatus" },
          updatedDateTime: 1,
          createdDateTime: 1,
          type: 1,
          sourceName: 1,
          isOOP: 1,
          bookingID: { $first: "$booking._id.ID" },
          matchResults: { $first: "$booking.matchResults" },
          expenseID: { $first: "$booking.expenseID" },
          pnrID: { $first: "$booking.tmc.bookingID" },
          amount: {
            $ifNull: [{ $first: "$booking.transaction.amount" }, { $first: "$booking.amount" }],
          },
          manualDetach: 1,
          numPossibleMatches: {
            $cond: {
              if: { $isArray: "$matchResults.matches" },
              then: { $size: "$matchResults.matches" },
              else: null,
            },
          },
          matchUser: {
            $first: {
              $filter: {
                input: "$events",
                as: "event",
                cond: {
                  $and: [
                    { $eq: ["$$event.type", "attach"] },
                    { $eq: ["$$event.values.attachType", "user"] },
                  ],
                },
              },
            },
          },
          matchPerfect: {
            $first: {
              $filter: {
                input: "$events",
                as: "event",
                cond: {
                  $and: [
                    { $eq: ["$$event.type", "attach"] },
                    { $eq: ["$$event.values.attachType", "perfect"] },
                  ],
                },
              },
            },
          },
          matchGood: {
            $first: {
              $filter: {
                input: "$events",
                as: "event",
                cond: {
                  $and: [
                    { $eq: ["$$event.type", "attach"] },
                    { $eq: ["$$event.values.attachType", "good"] },
                  ],
                },
              },
            },
          },
          matchPromoted: {
            $first: {
              $filter: {
                input: "$events",
                as: "event",
                // really should include note /^match-promoted:/
                cond: {
                  $and: [
                    { $eq: ["$$event.type", "update"] },
                    { $eq: ["$$event.expenseState", "level2"] },
                    { $eq: ["$$event.values.attachType", "perfect"] },
                  ],
                },
              },
            },
          },
        },
      },
      {
        $sort: {
          type: 1,
          updatedDateTime: -1,
        },
      },
      {
        // Instead of $project, use $replaceRoot along with $ifNull...null to ensure columns stay in the requested order
        $replaceRoot: {
          newRoot: {
            sourceName: { $ifNull: ["$sourceName", ""] }, // query filters should ensure this is always 'spotnana'
            type: { $ifNull: ["$type", ""] },
            orgID: { $ifNull: ["$orgID", ""] },
            amount: { $ifNull: ["$amount", ""] },
            pnrID: { $ifNull: ["$pnrID", ""] },
            bookingID: { $ifNull: ["$bookingID", ""] },
            expenseID: { $ifNull: ["$expenseID", ""] },
            expenseStatus: { $ifNull: ["$expenseStatus", ""] },
            bookingSourceID: "$_id",
            updatedDateTime: { $ifNull: ["$updatedDateTime", ""] },
            createdDateTime: { $ifNull: ["$createdDateTime", ""] },
            isOOP: { $ifNull: ["$isOOP", false] },
            "conflicting: # possible matches": { $ifNull: ["$numPossibleMatches", ""] },

            "user un-matched": { $ne: [{ $ifNull: ["$manualDetach", null] }, null] },
            "user un-matched, expense state": {
              $ifNull: ["$manualDetach.values.expenseState", ""],
            },

            "match:good": { $ne: [{ $ifNull: ["$matchGood", null] }, null] },
            "match:good, expense state": { $ifNull: ["$matchGood.values.expenseState", ""] },
            "match:good, changed expense?": { $ifNull: ["$matchGood.values.changeExpense", ""] },
            "match:good, changed spender?": { $ifNull: ["$matchGood.values.changeSpender", ""] },

            "match:perfect": { $ne: [{ $ifNull: ["$matchPerfect", null] }, null] },
            "match:perfect, expense state": { $ifNull: ["$matchPerfect.values.expenseState", ""] },
            "match:perfect, changed expense?": {
              $ifNull: ["$matchPerfect.values.changeExpense", ""],
            },
            "match:perfect, changed spender?": {
              $ifNull: ["$matchPerfect.values.changeSpender", ""],
            },

            "match:promoted": { $ne: [{ $ifNull: ["$matchPromoted", null] }, null] },
            "match:promoted, expense state": {
              $ifNull: ["$matchPromoted.values.expenseState", ""],
            },
            "match:promoted, changed expense?": {
              $ifNull: ["$matchPromoted.values.changeExpense", ""],
            },
            "match:promoted, changed spender?": {
              $ifNull: ["$matchPromoted.values.changeSpender", ""],
            },
          },
        },
      },
    ];

    // We add the orgIDs restriction separately in order to support passing an empty list of orgIDs as "all TMC orgs",
    // which also makes the query above a lot easier to copy/paste into Compass.
    if (orgIDs && orgIDs.length > 0) {
      const convertedIDs = toMongoIDs(orgIDs);
      // @ts-expect-error TS2532
      query[0]["$match"]["_id.orgID"] = { $in: convertedIDs };
    }

    this.ctx.logger.verbose("getTMCMatchingMetrics query", { query: stringifyMongo(query) });

    const collection = await this.sourceCollection();
    // eslint-disable-next-line @typescript-eslint/await-thenable
    const cursor = await collection.aggregate(query);

    // Transform the results.
    return cursor.map((doc: Document): Document => {
      // ID properties
      doc["bookingSourceID"] = _.isEmpty(doc["bookingSourceID"])
        ? ""
        : fromMongoUUID(doc["bookingSourceID"]);
      doc["orgID"] = _.isEmpty(doc["orgID"]) ? "" : fromMongoUUID(doc["orgID"]);
      doc["bookingID"] = _.isEmpty(doc["bookingID"]) ? "" : fromMongoUUID(doc["bookingID"]);
      // Date properties (would like to use isEmpty but that seems to be true even for valid dates)
      // Leave these as dates. Excel handles them properly.
      // doc['updatedDateTime'] = doc['updatedDateTime'] === '' ? '' : fromDate(doc['updatedDateTime']);
      // doc['createdDateTime'] = doc['createdDateTime'] === '' ? '' : fromDate(doc['createdDateTime']);
      return doc;
    });
  }
}
