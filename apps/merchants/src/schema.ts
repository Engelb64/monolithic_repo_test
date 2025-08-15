import type { Document } from "mongodb";

import {
  mongoshCreateCollection,
  mongoshUpdateCollectionValidator,
  Schema,
  type ICollectionCreate,
} from "@core/mongo";

export const merchantCollection: ICollectionCreate = {
  name: "Merchant",
  schema: {
    validationLevel: "strict", // off, strict
    validationAction: "error", // error, warn
    validator: {
      $jsonSchema: {
        bsonType: "object",
        description: "Merchant object",
        required: [
          "_id",
          "name",
          "searchable",
          "notes",
          "keywords",
          "createdDateTime",
          "updatedDateTime",
        ],
        additionalProperties: true,
        properties: {
          _id: Schema.uuid,

          name: Schema.bson.string,
          mcc: Schema.nullable(Schema.bson.string),

          logoUri: Schema.nullable(Schema.bson.string),
          bookingType: Schema.nullable(Schema.bson.string),

          searchable: Schema.bson.bool,
          notes: Schema.bson.string,
          keywords: {
            ...Schema.bson.array,
            items: Schema.bson.string,
          },

          mergedIDs: Schema.nullable({
            ...Schema.bson.array,
            items: Schema.uuid,
          }),

          // These just track the history of the db record itself, not exposed externally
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
    Schema.index(
      "ix-name",
      {
        name: Schema.sort.ASC,
      },
      {
        unique: true,
        collation: { locale: "en", strength: 1 }, // case-insensitive, ignore diacritics
      },
    ),
    // This index is an over-optimization and doesn't really provide any benefit over ix-name.
    // I've left it in here commented out as a reminder not to re-create it.
    // Schema.index(
    //   'ix-name-searchable',
    //   {
    //     searchable: Schema.sort.ASC,
    //     name: Schema.sort.ASC,
    //   },
    //   {
    //     // unique: true, (unique is redundant here because of ix-name, so let's not add additional indexing overhead to enforce it)
    //     partialFilterExpression: { searchable: true },
    //     collation: { locale: 'en', strength: 1 }, // case-insensitive, ignore diacritics
    //   },
    // ),
    Schema.index(
      "ix-merged-ids",
      {
        mergedIDs: Schema.sort.ASC,
      },
      // It would be REALLY nice if this multi-key index could be unique, however:
      {
        // This results in collisions on `undefined` if mergedIDs == []
        // unique: true,
        // And variations on this fill the index but the index is never used by queries
        // partialFilterExpression: { mergedIDs: { $type: 5 /* binData: uuid */, $exists: true } },
        // partialFilterExpression: { mergedIDs: { $type: 'string' } },
        //
        // ... So, we'll let this be a non-unique sparse index and manage the unique constraint manually
        sparse: true,
      },
    ),
  ],
  searchIndexes: [],
};

const ruleSchema: Document = Schema.nullable({
  ...Schema.bson.object,
  properties: {
    not: Schema.bson.bool,
    // documents should include one and only one operator:
    regex: Schema.nullable(Schema.bson.regex),
    eq: Schema.nullable(Schema.bson.string),
    in: {
      ...Schema.nullable(Schema.bson.array),
      items: Schema.bson.string,
    },
  },
});

export const merchantRuleCollection: ICollectionCreate = {
  name: "MerchantRule",
  schema: {
    validationLevel: "strict", // off, strict
    validationAction: "error", // error, warn
    validator: {
      $jsonSchema: {
        bsonType: "object",
        description: "MerchantRule object",
        required: ["_id", "merchantID", "enabled", "weight", "createdDateTime", "updatedDateTime"],
        additionalProperties: true,
        properties: {
          _id: Schema.uuid,
          merchantID: Schema.uuid,

          // we can add other administrative properties here
          enabled: Schema.bson.bool,
          weight: Schema.bson.number,

          // And then a list of properties the rule matches against. At least 1 of:
          name: ruleSchema,
          mcc: ruleSchema,

          // These just track the history of the db record itself, not exposed externally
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
    Schema.index("fk-merchantID", {
      merchantID: Schema.sort.ASC,
    }),
    Schema.index(
      "ix-rule-evaluation",
      /*
       * Unfortunately, I have been unable to find any additional combination of fields
       * that will enable more efficient use of an index for evaluating rules.
       */
      {
        enabled: Schema.sort.ASC,
      },
      { partialFilterExpression: { enabled: true } },
    ),
  ],
  searchIndexes: [],
};

if (require.main === module) {
  mongoshCreateCollection(merchantCollection);
  console.log();
  mongoshUpdateCollectionValidator(merchantCollection);
  console.log();
  mongoshCreateCollection(merchantRuleCollection);
  console.log();
  mongoshUpdateCollectionValidator(merchantRuleCollection);
  console.log();
}
