import { mongoshCreateCollection, Schema, type ICollectionCreate } from "@core/mongo";

export const authChallengesCollection: ICollectionCreate = {
  name: "AuthChallenges",
  schema: {
    // This collection was created without a validator
    // validationLevel: Schema.validationLevel.off,
    // validationAction: Schema.validationAction.warn,
    // validator: {},
  },
  indexes: [
    // This collection only contains the default "_id_" index
  ],
};

export const loginSettingsCollection: ICollectionCreate = {
  name: "UsedSSOAssertions",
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

export const usedSSOAssertionsCollection: ICollectionCreate = {
  name: "UsedSSOAssertions",
  schema: {
    // This collection was created without a validator
    // validationLevel: Schema.validationLevel.off,
    // validationAction: Schema.validationAction.warn,
    // validator: {},
  },
  indexes: [
    // This collection only contains the default "_id_" index
  ],
};

if (require.main === module) {
  mongoshCreateCollection(authChallengesCollection);
  console.log();
  mongoshCreateCollection(usedSSOAssertionsCollection);
  console.log();
  mongoshCreateCollection(loginSettingsCollection);
  console.log();
}
