import { type ICollectionCreate } from "@core/mongo";

export const notificationCollection: ICollectionCreate = {
  name: "Notification",
  schema: {
    // This collection was created without a validator
    // validationLevel: "off", // off, strict
    // validationAction: "warn", // error, warn
    // validator: {},
  },
  indexes: [
    // This collection only contains the default "_id_" index
  ],
};
