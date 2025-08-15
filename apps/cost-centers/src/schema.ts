import { mongoshCreateCollection, Schema, type ICollectionCreate } from "@core/mongo";

export const costCenterCollection: ICollectionCreate = {
  name: "CostCenter",
  schema: {
    // This collection was created without a validator
    // validationLevel: Schema.validationLevel.off,
    // validationAction: Schema.validationAction.warn,
    // validator: {},
  },
  indexes: [
    Schema.index("fk-orgID", {
      "_id.orgID": Schema.sort.ASC,
    }),
    Schema.index("name", {
      name: Schema.sort.ASC,
    }),
  ],
};

if (require.main === module) {
  mongoshCreateCollection(costCenterCollection);
  console.log();
}
