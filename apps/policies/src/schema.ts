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
    ID: Schema.bson.string,
    orgID: Schema.uuid,
  },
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
          type: Schema.bson.string, // airfare, vehicleRental, hotel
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
  mongoshCreateCollection(TravelPolicyCollection);
  console.log();
  mongoshUpdateCollectionValidator(TravelPolicyCollection);
  console.log();
  mongoshCreateCollection(TravelPolicyRuleGroupCollection);
  console.log();
  mongoshUpdateCollectionValidator(TravelPolicyRuleGroupCollection);
  console.log();
}
