import { Schema, type ICollectionCreate } from "@core/mongo";

export const cardApprovalRequestsCollection: ICollectionCreate = {
  name: "CardApprovalRequests",
  schema: {
    validationLevel: "strict", // off, strict
    validationAction: "error", // error, warn
    validator: {
      $jsonSchema: {
        ...Schema.bson.object,
        required: ["_id", "requestor", "requestedDateTime", "processedAt", "status", "cardInfo"],
        properties: {
          _id: Schema.entityKey,
          requestor: Schema.bson.string,
          requestedDateTime: Schema.bson.date,
          processedAt: Schema.nullable(Schema.bson.date),
          status: Schema.bson.string,
          cardInfo: {
            ...Schema.bson.object,
            required: [
              "billingCity",
              "billingState",
              "billingCountry",
              "billingZipOrPostalCode",
              "address",
              "cardProgramInstanceID",
              "limit",
              "userID",
            ],
            properties: {
              billingCity: Schema.bson.string,
              billingState: Schema.bson.string,
              billingCountry: Schema.bson.string,
              billingZipOrPostalCode: Schema.bson.string,
              cardProgramInstanceID: Schema.bson.string,
              userID: Schema.bson.string,
              shippingMethod: Schema.nullable(Schema.bson.string),
              cardFormat: Schema.nullable(Schema.bson.string),
              firstName: Schema.nullable(Schema.bson.string),
              lastName: Schema.nullable(Schema.bson.string),
              limit: Schema.bson.number,
              address: {
                ...Schema.bson.object,
                required: ["address", "city", "country", "postalCode", "state"],
                properties: {
                  address: Schema.bson.string,
                  address2: Schema.bson.string,
                  city: Schema.bson.string,
                  country: Schema.bson.string,
                  postalCode: Schema.bson.string,
                  state: Schema.bson.string,
                },
              },
            },
          },
        },
      },
    },
  },
  indexes: [
    Schema.index("fk-orgID", {
      "_id.orgID": Schema.sort.ASC,
    }),
    Schema.index("ix-status-processedAt-requestedDateTime", {
      status: Schema.sort.ASC,
      processedAt: Schema.sort.DESC,
      requestedDateTime: Schema.sort.DESC,
    }),
    Schema.index("ix-cardInfo-userID-status", {
      "cardInfo.userID": Schema.sort.ASC,
      status: Schema.sort.ASC,
    }),
  ],
};
