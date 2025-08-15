import { mongoshCreateCollection, Schema, type ICollectionCreate } from "@core/mongo";

export const organizationCollection: ICollectionCreate = {
  name: "Organization",
  schema: {
    // This collection was created without a validator
    // validationLevel: Schema.validationLevel.off,
    // validationAction: Schema.validationAction.warn,
    // validator: {},
  },
  indexes: [
    // This exists to support federating data from mongodb to S3
    Schema.index("ix-lastModified", {
      "_meta.lastModified": Schema.sort.DESC,
    }),
  ],
};

if (require.main === module) {
  mongoshCreateCollection(organizationCollection);
  console.log();
}
