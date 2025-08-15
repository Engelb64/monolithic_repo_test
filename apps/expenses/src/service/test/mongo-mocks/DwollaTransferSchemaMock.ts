import { Schema, type ICollectionCreate } from "@core/mongo";

export const dwollaTransferSchemaMock: ICollectionCreate = {
  name: "DwollaTransfer",
  schema: {
    validationLevel: "strict",
    validationAction: "error",
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: [
          "_id",
          "status",
          "expenses",
          "totalAmount",
          "spender",
          "createdDateTime",
          "updatedDateTime",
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
              bsonType: "object",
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
          expiresOn: {
            ...Schema.bson.date,
            description: "TTL datetime for retry attempt",
          },
          retriedByTransferID: Schema.entityKey,
          retryOf: {
            bsonType: "object",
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
            bsonType: "object",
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
          _meta: Schema.entityMeta,
        },
        description: "Transfer Object",
        additionalProperties: false,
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
    {
      columns: {
        "expenses.ID": 1,
      },
      options: {
        name: "fk-expenseID",
      },
    },
    {
      columns: {
        batchID: 1,
      },
      options: {
        name: "ix-BatchID",
      },
    },
    {
      columns: {
        expiresOn: 1,
      },
      options: {
        name: "ttlExpiresOn",
        expireAfterSeconds: 3600,
      },
    },
  ],
};
