import { BookingType } from "@core/center-sdk";
import {
  mongoshCreateCollection,
  mongoshUpdateCollectionValidator,
  Schema,
  type ICollectionCreate,
} from "@core/mongo";

const userKeySchema = {
  bsonType: "object",
  additionalProperties: false,
  properties: {
    ID: Schema.uuid,
    orgID: Schema.uuid,
  },
};

export const tripCollection: ICollectionCreate = {
  name: "Trip",
  schema: {
    validationLevel: "strict", // off, strict
    validationAction: "error", // error, warn
    validator: {
      $jsonSchema: {
        bsonType: "object",
        description: "Trip object",
        required: ["_id", "name", "startDateTime", "endDateTime", "userID"],
        additionalProperties: true,
        properties: {
          _id: Schema.entityKey, // contains embedded orgID

          name: Schema.bson.string,
          description: Schema.bson.string,

          startDateTime: Schema.bson.date,
          endDateTime: Schema.bson.date,

          createdDateTime: {
            ...Schema.bson.date,
            description: "document creation datetime",
          },
          updatedDateTime: {
            ...Schema.bson.date,
            description: "document last update datetime",
          },

          userID: Schema.bson.string,
          groupEventID: Schema.nullable(Schema.bson.string),
          isAutoCreated: Schema.bson.bool,
        },
      },
    },
  },
  indexes: [
    Schema.index("fk-orgID", {
      "_id.orgID": Schema.sort.ASC,
    }),
    Schema.index("ix-userIDByDate", {
      userID: Schema.sort.ASC,
      startDateTime: Schema.sort.ASC,
      endDateTime: Schema.sort.ASC,
    }),
    Schema.index("fk-groupEventID", {
      groupEventID: Schema.sort.ASC,
    }),
  ],
  searchIndexes: [
    {
      name: "test-search-index",
      mappings: {
        dynamic: false,
        fields: {
          endDateTime: [
            {
              dynamic: false,
              type: "document",
            },
            {
              type: "date",
            },
          ],
          name: [
            {
              dynamic: false,
              type: "document",
            },
            {
              type: "string",
            },
            {
              type: "autocomplete",
            },
          ],
          startDateTime: [
            {
              dynamic: false,
              type: "document",
            },
            {
              type: "dateFacet",
            },
          ],
          userID: [
            {
              dynamic: false,
              type: "document",
            },
            {
              type: "string",
            },
          ],
        },
      },
    },
  ],
};

export const groupEventCollection: ICollectionCreate = {
  name: "GroupEvent",
  schema: {
    validationLevel: "strict", // off, strict
    validationAction: "error", // error, warn
    validator: {
      $jsonSchema: {
        bsonType: "object",
        description: "groupEvent object",
        required: ["_id", "name", "type", "creatorUserID", "public"],
        additionalProperties: true,
        properties: {
          _id: Schema.entityKey, // contains embedded orgID
          name: Schema.bson.string,
          type: Schema.bson.string,
          creatorUserID: Schema.bson.string,
          public: Schema.bson.bool,
          sharedWithUsers: Schema.nullable({
            ...Schema.bson.array,
            items: {
              ...Schema.bson.string,
            },
          }),
          startDateTime: Schema.bson.date,
          endDateTime: Schema.bson.date,
          createdDateTime: {
            ...Schema.bson.date,
            description: "document creation datetime",
          },
          updatedDateTime: {
            ...Schema.bson.date,
            description: "document last update datetime",
          },
        },
      },
    },
  },
  indexes: [
    Schema.index("fk-orgID", {
      "_id.orgID": Schema.sort.ASC,
    }),
    Schema.index("ix-creatorUserIDbyDate", {
      creatorUserID: Schema.sort.ASC,
      startDateTime: Schema.sort.ASC,
      endDateTime: Schema.sort.ASC,
    }),
    Schema.index("fk-sharedWithUsersByDate", {
      sharedWithUsers: Schema.sort.ASC,
      startDateTime: Schema.sort.ASC,
      endDateTime: Schema.sort.ASC,
    }),
  ],
};

export const bookingSourceCollection: ICollectionCreate = {
  name: "BookingSource",
  schema: {
    validationLevel: "strict", // off, strict
    validationAction: "error", // error, warn
    validator: {
      $jsonSchema: {
        bsonType: "object",
        description: "BookingSource object",
        required: ["_id", "type", "sourceName"],
        // We had additionalProperties set to `false` for awhile but it
        // created a lot of hassle during development Probably best to
        // just let the source code control which properties are set.
        additionalProperties: true,
        properties: {
          _id: Schema.entityKey, // contains embedded orgID
          type: Schema.bson.string,
          sourceName: Schema.bson.string,

          expenseID: Schema.nullable(Schema.uuid),
          spenderUserID: Schema.nullable(Schema.bson.string),
          userID: Schema.nullable(Schema.bson.string),

          createdDateTime: {
            ...Schema.bson.date,
            description: "document creation datetime",
          },
          updatedDateTime: {
            ...Schema.bson.date,
            description: "document last update datetime",
          },

          amadeus: Schema.nullable({
            ...Schema.bson.object,
            description: "Schema matches IAmadeusSourceData but we don't need mongodb validation",
            additionalProperties: true,
          }),
          center: Schema.nullable({
            ...Schema.bson.object,
            description: "Schema matches Partial<IBooking> but we don't need mongodb validation",
            additionalProperties: true,
          }),
          level2: Schema.nullable({
            ...Schema.bson.object,
            description: "Schema matches IExpenseSummary but we don't need mongodb validation",
            additionalProperties: true,
          }),
          merchant: Schema.nullable({
            ...Schema.bson.object,
            additionalProperties: true,
          }),
          spotnana: Schema.nullable({
            ...Schema.bson.object,
            description: "Schema matches ISpotnanaSourceData but we don't need mongodb validation",
          }),
          user: Schema.nullable({
            ...Schema.bson.object,
            description: "Schema matches Partial<IBooking> but we don't need mongodb validation",
            additionalProperties: true,
          }),
          transaction: Schema.nullable({
            ...Schema.bson.object,
            description:
              "Schema matches IBookingSourceTransaction but we don't need mongodb validation",
          }),
        },
      },
    },
  },
  indexes: [
    Schema.index(
      "ix-id.ID",
      {
        "_id.ID": Schema.sort.ASC,
      },
      {
        unique: true,
      },
    ),
    Schema.index(
      "fk-expenseID",
      {
        expenseID: Schema.sort.ASC,
        sourceName: Schema.sort.ASC,
      },
      {
        unique: true,
        partialFilterExpression: { expenseID: { $exists: true } },
      },
    ),
    Schema.index(
      "fk-spenderUserID",
      {
        spenderUserID: Schema.sort.ASC,
      },
      {
        partialFilterExpression: { spenderUserID: { $exists: true } },
      },
    ),
    Schema.index(
      "fk-userID",
      {
        userID: Schema.sort.ASC,
      },
      {
        partialFilterExpression: { userID: { $exists: true } },
      },
    ),
    Schema.index(
      "ix-spotnana-pnr",
      {
        "spotnana.pnrInfo.pnrId": Schema.sort.ASC,
      },
      { sparse: true },
    ),
    Schema.index("ix-metrics-updatedDateTime", {
      updatedDateTime: Schema.sort.DESC,
      type: Schema.sort.ASC,
    }),
    Schema.index("ix-metrics-createdDateTime-and-source", {
      createdDateTime: Schema.sort.DESC,
      sourceName: Schema.sort.ASC,
      type: Schema.sort.ASC,
    }),
    /*
      Indexes for manual query / research
     */
    Schema.index(
      "fk-bookerUserID",
      {
        bookerUserID: Schema.sort.ASC,
      },
      {
        partialFilterExpression: { bookerUserID: { $exists: true } },
      },
    ),
    Schema.index(
      "ix-spotnana-confirmationNumber",
      {
        confirmationNumber: Schema.sort.ASC,
      },
      {
        partialFilterExpression: { confirmationNumber: { $exists: true } },
      },
    ),
  ],
};

export const bookingCollection: ICollectionCreate = {
  name: "Booking",
  schema: {
    validationLevel: "strict", // off, strict
    validationAction: "error", // error, warn
    validator: {
      $jsonSchema: {
        bsonType: "object",
        description: "Booking object",
        required: ["_id", "type"],
        // We had this set to `false` for awhile but it created a lot of hassle during development
        // Probably best to just let the source code control which properties are set.
        additionalProperties: true,
        properties: {
          _id: Schema.entityKey, // contains embedded orgID
          type: Schema.bson.string,
          mcc: Schema.nullable(Schema.bson.string),
          expenseID: Schema.nullable(Schema.uuid),
          spenderUserID: Schema.nullable(Schema.bson.string),
          userID: Schema.nullable(Schema.bson.string),
          isUnmanaged: Schema.nullable(Schema.bson.bool),
          platform: Schema.nullable(Schema.bson.string),
          createdDateTime: {
            ...Schema.bson.date,
            description: "document creation datetime",
          },
          updatedDateTime: {
            ...Schema.bson.date,
            description: "document last update datetime",
          },
          // some tests create create bookings without these, I should prob investigate more, for now allow nullable
          transaction: {
            ...Schema.bson.object,
            description: "Transactions details related to this booking",
            additionalProperties: true,
            properties: {
              createdDateTime: Schema.nullable(Schema.bson.date),
              hasLevel2: Schema.nullable(Schema.bson.bool),
              cardLast4: Schema.nullable(Schema.bson.string),
              amount: Schema.nullable(Schema.bson.number),
            },
          },
          sourceIDs: {
            ...Schema.nullable(Schema.bson.array),
            items: {
              ...Schema.bson.object,
              properties: {
                sourceName: Schema.bson.string,
                sourceID: Schema.entityKey,
                locked: Schema.bson.bool,
              },
            },
          },
        },
      },
    },
  },
  indexes: [
    Schema.index(
      "ix-id.ID",
      {
        "_id.ID": Schema.sort.ASC,
      },
      {
        unique: true,
      },
    ),
    Schema.index("fk-orgID", {
      "_id.orgID": Schema.sort.ASC,
    }),
    Schema.index(
      "fk-expenseID",
      {
        expenseID: Schema.sort.ASC,
      },
      {
        unique: true,
        sparse: true,
      },
    ),
    Schema.index(
      "fk-sourceIDs",
      {
        "sourceIDs.sourceID": Schema.sort.ASC,
      },
      {
        unique: true,
        sparse: true,
      },
    ),
    // booker
    Schema.index(
      "ix-bookerID",
      {
        bookerUserID: Schema.sort.ASC,
      },
      {
        partialFilterExpression: { bookerUserID: { $exists: true } },
      },
    ),
    // spender
    Schema.index(
      "ix-spenderTransactions",
      {
        spenderUserID: Schema.sort.ASC,
        type: Schema.sort.ASC,
        "sourceIDs.sourceName": Schema.sort.ASC,
        "transaction.createdDateTime": Schema.sort.ASC,
        "transaction.cardLast4": Schema.sort.ASC,
        "transaction.amount": Schema.sort.ASC, // last because it's rarely used for hotel/vehicle
      },
      {
        partialFilterExpression: {
          spenderUserID: { $exists: true },
          isUnmanaged: { $in: [null, false] },
        },
      },
    ),
    // traveler
    Schema.index(
      "ix-travelerTransactions",
      {
        userID: Schema.sort.ASC,
        type: Schema.sort.ASC,
        "sourceIDs.sourceName": Schema.sort.ASC,
        "transaction.createdDateTime": Schema.sort.ASC,
        "transaction.cardLast4": Schema.sort.ASC,
        "transaction.amount": Schema.sort.ASC, // last because it's rarely used for hotel/vehicle
      },
      {
        partialFilterExpression: {
          userID: { $exists: true },
          isUnmanaged: { $in: [null, false] },
        },
      },
    ),
    // Some unique values that can speed up "perfect" booking matches
    Schema.index(
      "ix-airfareTicketNumber",
      {
        "airfare.ticketNumber": Schema.sort.ASC,
      },
      {
        // only index for type=airfare and field exists (i.e. sparse)
        partialFilterExpression: {
          "airfare.ticketNumber": { $exists: true },
        },
      },
    ),
    Schema.index(
      "ix-rentalAgreementNumber",
      {
        "vehicleRental.rentalAgreementNumber": Schema.sort.ASC,
      },
      {
        // only index for type=vehicleRental and field exists (i.e. sparse)
        partialFilterExpression: {
          "vehicleRental.rentalAgreementNumber": { $exists: true },
        },
      },
    ),
    Schema.index(
      "ix-spotnana-confirmationNumber",
      {
        confirmationNumber: Schema.sort.ASC,
      },
      {
        partialFilterExpression: {
          confirmationNumber: { $exists: true },
        },
      },
    ),
    // Metrics/analysis (manually-run queries)
    Schema.index(
      // This index exists to support queries in `booking_match_tuning_stats.mongodb`
      // and MongoBooking#getUnmatchedExpenseBookingIDs
      "ix-bookingMatchTuningStats",
      {
        createdDateTime: Schema.sort.ASC,
        "sourceIDs.sourceName": Schema.sort.ASC,
        type: Schema.sort.ASC,
      },
      {
        unique: false,
        sparse: true,
      },
    ),
    // This exists to support federating data from mongodb to S3
    Schema.index("ix-lastModified", {
      "_meta.lastModified": Schema.sort.DESC,
    }),
  ],
};

export const lastSyncCollection: ICollectionCreate = {
  name: "LastSyncDateTime",
  schema: {
    validationLevel: "strict", // off, strict
    validationAction: "error", // error, warn
    validator: {
      $jsonSchema: {
        bsonType: "object",
        description: "Last-sync time object",
        required: ["_id", "tmcName", "entityType", "lastSyncDateTime"],
        additionalProperties: true,
        properties: {
          _id: Schema.entityKey, // contains embedded orgID
          lastSyncDateTime: Schema.nullable(Schema.bson.date),
          tmcName: Schema.bson.string,
          entityType: Schema.bson.string,
        },
      },
    },
  },
  indexes: [
    Schema.index("ix-lastSync", {
      "_id.orgID": Schema.sort.ASC,
      tmcName: Schema.sort.ASC,
      entityType: Schema.sort.ASC,
    }),
  ],
};

export const TravelPolicyCollection: ICollectionCreate = {
  name: "TravelPolicy",
  schema: {
    validationLevel: "strict", // off, strict
    validationAction: "error", // error, warn
    validator: {
      $jsonSchema: {
        ...Schema.bson.object,
        description: "TravelPolicy object",
        required: ["_id", "name", "tmcType"],
        // We had additionalProperties set to `false` for a while, but it
        // created a lot of hassle during development Probably best to
        // just let the source code control which properties are set.
        additionalProperties: true,
        properties: {
          _id: Schema.entityKey, // contains embedded orgID
          name: Schema.bson.string,
          description: Schema.bson.string,
          type: Schema.bson.string, // DEFAULT┃GROUP┃INTERNAL
          tmcType: Schema.bson.string, // center, spotnana
          conditions: Schema.nullable({
            ...Schema.bson.array,
            items: {
              ...Schema.bson.object,
              additionalProperties: true,
              properties: {
                operator: Schema.bson.string,
                property: Schema.bson.string,
                value: Schema.nullable({
                  ...Schema.bson.array,
                  items: {
                    ...Schema.bson.string,
                    ...Schema.bson.bool,
                    ...Schema.bson.number,
                    ...Schema.bson.date,
                    ...Schema.bson.array,
                  },
                }),
              },
            },
          }),
          sourceIDs: {
            ...Schema.bson.array,
            items: {
              ...Schema.bson.object,
              additionalProperties: true,
              properties: {
                sourceName: Schema.bson.string,
                sourceID: userKeySchema,
              },
            },
          },
          createdDateTime: {
            ...Schema.bson.date,
            description: "document creation datetime",
          },
          updatedDateTime: {
            ...Schema.bson.date,
            description: "document last update datetime",
          },
        },
      },
    },
  },
  indexes: [
    {
      columns: {
        "_id.orgID": 1,
      },
      options: {
        name: "fk-orgID",
      },
    },
  ],
};

export const TravelPolicyRuleGroupCollection: ICollectionCreate = {
  name: "TravelPolicyRuleGroup",
  schema: {
    validationLevel: "strict", // off, strict
    validationAction: "error", // error, warn
    validator: {
      $jsonSchema: {
        ...Schema.bson.object,
        description: "TravelPolicyRule object",
        required: ["_id", "name", "type", "tmcType"],
        // We had additionalProperties set to `false` for awhile but it
        // created a lot of hassle during development Probably best to
        // just let the source code control which properties are set.
        additionalProperties: true,
        properties: {
          _id: Schema.entityKey, // contains embedded orgID
          name: Schema.bson.string,
          tmcType: Schema.bson.string, // center, spotnana
          type: Schema.bson.string, // airfare, carRental, hotel
          rules: Schema.nullable({
            ...Schema.bson.array,
            items: {
              ...Schema.bson.object,
              additionalProperties: true,
              properties: {
                ID: Schema.bson.string,
                description: Schema.bson.string,
                if: Schema.bson.string, // all, any
                conditions: {
                  ...Schema.bson.array,
                  items: {
                    ...Schema.bson.object,
                    additionalProperties: true,
                    properties: {
                      operator: Schema.bson.string,
                      property: Schema.bson.string,
                      value: Schema.nullable({
                        ...Schema.bson.array,
                        items: {
                          ...Schema.bson.string,
                          ...Schema.bson.bool,
                          ...Schema.bson.number,
                          ...Schema.bson.date,
                          ...Schema.bson.array,
                        },
                      }),
                    },
                  },
                },
                actions: {
                  ...Schema.bson.array,
                  items: {
                    ...Schema.bson.object,
                    additionalProperties: true,
                    properties: {
                      ID: Schema.bson.string,
                      description: Schema.bson.string,
                      title: Schema.bson.string,
                      type: Schema.bson.string,
                      operator: Schema.bson.string,
                      text: Schema.bson.string,
                      group: {
                        ...Schema.bson.object,
                        properties: {
                          name: Schema.bson.string,
                          type: Schema.bson.string,
                        },
                      },
                    },
                  },
                },
              },
            },
          }),
          createdDateTime: {
            ...Schema.bson.date,
            description: "document creation datetime",
          },
          updatedDateTime: {
            ...Schema.bson.date,
            description: "document last update datetime",
          },
        },
      },
    },
  },
  indexes: [
    {
      columns: {
        "_id.orgID": 1,
      },
      options: {
        name: "fk-orgID",
      },
    },
  ],
};

if (require.main === module) {
  mongoshCreateCollection(tripCollection);
  console.log();
  mongoshUpdateCollectionValidator(tripCollection);
  console.log();
  mongoshCreateCollection(groupEventCollection);
  console.log();
  mongoshUpdateCollectionValidator(groupEventCollection);
  console.log();
  mongoshCreateCollection(bookingSourceCollection);
  console.log();
  mongoshUpdateCollectionValidator(bookingSourceCollection);
  console.log();
  mongoshCreateCollection(bookingCollection);
  console.log();
  mongoshUpdateCollectionValidator(bookingCollection);
  console.log();
  mongoshCreateCollection(lastSyncCollection);
  console.log();
  mongoshUpdateCollectionValidator(lastSyncCollection);
  console.log();
  mongoshCreateCollection(TravelPolicyCollection);
  console.log();
  mongoshUpdateCollectionValidator(TravelPolicyCollection);
  console.log();
  mongoshCreateCollection(TravelPolicyRuleGroupCollection);
  console.log();
  mongoshUpdateCollectionValidator(TravelPolicyRuleGroupCollection);
  console.log();
}
