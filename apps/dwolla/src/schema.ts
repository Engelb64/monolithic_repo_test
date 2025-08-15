import { mongoshCreateCollection, Schema, type ICollectionCreate } from "@core/mongo";

export const dwollaTransferCollection: ICollectionCreate = {
  name: "DwollaTransfer",
  schema: {
    validationLevel: "strict",
    validationAction: "error",
    validator: {
      $jsonSchema: {
        ...Schema.bson.object,
        description: "Transfer Object",
        additionalProperties: false,
        required: [
          "_id",
          "status",
          "expenses",
          "totalAmount",
          "spender",
          "createdDateTime",
          "updatedDateTime",
          "retriedByTransferID",
          "expiresOn",
        ],
        properties: {
          _id: Schema.entityKey,
          type: {
            ...Schema.bson.string,
            enum: ["fullyPaid", "partialPaid"],
          },
          sourceFundingSourceId: Schema.nullable(Schema.uuid),
          destinationFundingSourceId: Schema.nullable(Schema.uuid),
          transactionID: Schema.nullable(Schema.uuid),
          batchID: Schema.uuid,
          expenses: {
            ...Schema.bson.array,
            items: {
              ...Schema.bson.object,
              required: ["ID", "amount"],
              properties: {
                ID: Schema.entityKey,
                amount: Schema.bson.number,
              },
            },
          },
          currencyCode: {
            ...Schema.bson.string,
            enum: ["USD", "CAD"],
            description: "currency code is required and limited to given",
          },
          status: {
            ...Schema.bson.string,
            enum: [
              "Paid - Direct",
              "Paid - Indirect",
              "Pending Payment",
              "Payment Cancelled",
              "Payment Error",
              "Payment Requested",
            ],
            description: "transfer payment status",
          },
          totalAmount: Schema.bson.number,
          spender: {
            ...Schema.bson.object,
            properties: {
              firstName: Schema.bson.string,
              lastName: Schema.bson.string,
              prefix: Schema.bson.string,
              userID: Schema.entityKeyString,
              avatar: {
                ...Schema.bson.object,
                properties: {
                  color: Schema.bson.string,
                  uri: Schema.bson.string,
                },
              },
            },
          },
          createdDateTime: {
            ...Schema.bson.date,
            description: "document creation date & time",
          },
          updatedDateTime: {
            ...Schema.bson.date,
            description: "document last update date & time",
          },
          paymentDateTime: {
            ...Schema.bson.date,
            description:
              "date & time when document status set to 'Paid - Direct' OR 'Paid - Indirect",
          },
          lastStatusEventDateTime: {
            ...Schema.nullable(Schema.bson.date),
            description: "Timestamp of the last webhook event that updated the expense status",
          },
          expiresOn: Schema.nullable({
            ...Schema.bson.date,
            description: "TTL datetime for retry attempt",
          }),
          retriedByTransferID: Schema.nullable(Schema.entityKey),
          createdBy: {
            ...Schema.bson.object,
            required: ["userID"],
            properties: {
              firstName: Schema.bson.string,
              lastName: Schema.bson.string,
              prefix: Schema.bson.string,
              userID: Schema.entityKeyString,
            },
          },
          retryOf: {
            ...Schema.bson.object,
            properties: {
              transferID: Schema.entityKey,
              createdDateTime: {
                ...Schema.bson.date,
                description: "The date and time the original transfer was created",
              },
              retryCount: Schema.bson.number,
            },
          },
          errorDetails: {
            ...Schema.bson.object,
            properties: {
              code: Schema.bson.string,
              description: Schema.bson.string,
              explanation: Schema.bson.string,
              errorDateTime: {
                ...Schema.bson.date,
                description: "date & time when document status set to 'Payment Error'",
              },
            },
          },
          isStandardClearing: Schema.bson.bool,
          _meta: Schema.entityMeta,
          _search: {
            ...Schema.bson.object,
            properties: {
              lastEventOrCreatedDate: Schema.bson.date,
            },
          },
        },
      },
    },
  },
  indexes: [
    // TTL Index
    Schema.index(
      "ttlExpiresOn",
      {
        expiresOn: Schema.sort.ASC,
      },
      {
        expireAfterSeconds: 3600,
      },
    ),
    // Regular indexes
    Schema.index("fk-orgID", {
      "_id.orgID": Schema.sort.ASC,
    }),
    Schema.index("fk-expenseID", {
      "expenses.ID": Schema.sort.ASC,
    }),
    // Indexes built for specific queries
    Schema.index(
      "ix-sumTransfersRange-batchID",
      {
        "_id.orgID": Schema.sort.ASC,
        batchID: Schema.sort.ASC,
      },
      {
        partialFilterExpression: {
          expiresOn: null,
        },
      },
    ),
    Schema.index(
      "ix-sumTransfersRange-date",
      {
        "_id.orgID": Schema.sort.ASC,
        "_search.lastEventOrCreatedDate": Schema.sort.ASC,
      },
      {
        // It would be nice if we could filter this to only include recent
        // dates, but the $gt filter doesn't support variable dates.
        partialFilterExpression: {
          expiresOn: null,
        },
      },
    ),
    Schema.index(
      "ix-finalized-expenses",
      {
        "expenses.ID": Schema.sort.ASC,
        status: Schema.sort.ASC,
      },
      {
        partialFilterExpression: {
          expiresOn: null,
          retriedByTransferID: null,
        },
      },
    ),
    Schema.index(
      "ix-pipelineForExpenses",
      {
        "_id.orgID": Schema.sort.ASC,
        updatedDateTime: Schema.sort.DESC,
      },
      {
        partialFilterExpression: {
          expiresOn: null,
          retriedByTransferID: null,
        },
      },
    ),
  ],
};

if (require.main === module) {
  mongoshCreateCollection(dwollaTransferCollection);
  console.log();
}
