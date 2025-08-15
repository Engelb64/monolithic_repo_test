import {
  mongoshCreateCollection,
  mongoshUpdateCollectionValidator,
  Schema,
  type ICollectionCreate,
} from "@core/mongo";

export const sftpCollection: ICollectionCreate = {
  name: "Sftp",
  schema: {
    validationLevel: Schema.validationLevel.strict,
    validationAction: Schema.validationAction.error,
    validator: {
      $jsonSchema: {
        ...Schema.bson.object,
        description: "Sftp object",
        required: ["_id", "fileName"],
        allowAdditionalProperties: true,
        properties: {
          _id: Schema.entityKey, // contains embedded orgID
          fileName: Schema.bson.string,
          date: Schema.multiple(Schema.bson.date, Schema.bson.string),
          type: Schema.bson.string,
          status: Schema.bson.string,
          originalFilePath: Schema.bson.string,
          errorFilePath: Schema.nullable(Schema.bson.string),
          hasError: Schema.bson.binData,
          importLogicType: Schema.bson.string,
        },
      },
    },
  },
  indexes: [
    Schema.index("fk-orgID", {
      "_id.orgID": Schema.sort.ASC,
    }),
  ],
  searchIndexes: [],
};

if (require.main === module) {
  mongoshCreateCollection(sftpCollection);
  console.log();
  mongoshUpdateCollectionValidator(sftpCollection);
  console.log();
}
