export default {
  expenseTypes: {
    AIRFARE: { ID: "1", name: "Airfare" },
    BUSINESS_MEALS: { ID: "2", name: "Business Meals" },
    CAR_RENTAL: { ID: "3", name: "Car Rental" },
    HOTEL: { ID: "4", name: "Hotel" },
    OFFICE_SUPPLIES: { ID: "5", name: "Office Supplies" },
    PERSONAL_MEALS: { ID: "6", name: "Personal Meals" },
    RIDESHARE: { ID: "7", name: "Rideshare & Taxi" },
    TEAM_MEALS: { ID: "8", name: "Team Meals" },
    UNCATEGORIZED: { ID: "0", name: "Uncategorized" },
  },
  expenseTypesWithMCC: {
    AIRFARE: { ID: "1", name: "Airfare", mccs: ["3000", "3009"] },
    BUSINESS_MEALS: { ID: "2", name: "Business Meals", mccs: ["5814"] },
    CAR_RENTAL: { ID: "3", name: "Car Rental", mccs: ["3357", "3366", "3370"] },
    HOTEL: { ID: "4", name: "Hotel", mccs: ["3523", "3716", "7011"] },
    OFFICE_SUPPLIES: { ID: "5", name: "Office Supplies", mccs: ["5045"] },
    PERSONAL_MEALS: { ID: "6", name: "Personal Meals", mccs: ["5814"] },
    TEAM_MEALS: { ID: "7", name: "Team Meals", mccs: ["5814"] },
  },
  merchants: {
    BurgerKing: {
      mcc: "5812",
      friendlyName: "Burger King",
      ID: "0b09490c-bb70-4f1c-ae8b-88e158c3c39a",
    },
    Delta: {
      mcc: "3009",
      friendlyName: "Delta Airlines",
      ID: "a2be0630-afbb-4745-999c-fa01a3f83129",
    },
    Hilton: {
      mcc: "3333",
      friendlyName: "Hilton Hotels",
      ID: "33a552ab-f39b-405a-93bd-9d5210e66a55",
    },
    Hyatt: {
      mcc: "3333",
      friendlyName: "Hyatt Hotels",
      ID: "40dceac5-ee0b-462e-9efa-d2df1adda093",
    },
    JetBlue: { mcc: "3009", friendlyName: "Jet Blue", ID: "f4895783-d86b-48db-93f6-c4f47b5cdd7c" },
    Lyft: { mcc: "4444", friendlyName: "Lyft", ID: "fdb0bb3e-2839-47ec-a7f9-7c32321fd42e" },
    McDonalds: {
      mcc: "5812",
      friendlyName: "McDonalds",
      ID: "6ef7216c-6a5d-4ac5-a913-702b5a3c4fe7",
    },
    Mariott: {
      mcc: "3333",
      friendlyName: "Mariott Hotels",
      ID: "8f70696e-c15d-43d1-a515-65b0ba97f950",
    },
    Southwest: {
      mcc: "3009",
      friendlyName: "Southwest Airlines",
      ID: "d6b4c250-1a18-4be9-af72-a9ab604aa12a",
    },
    TopPot: {
      mcc: "5812",
      friendlyName: "Top Pot Doughnuts",
      ID: "a8601b10-9023-4ce0-a871-e00e8f716be7",
    },
    Uber: { mcc: "4444", friendlyName: "Uber", ID: "fa57d935-ab9c-48c4-b07d-aeb341fe7b4f" },
    Wendys: { mcc: "5814", friendlyName: "Wendy's", ID: "7c98a7b5-4f09-4fad-9d00-6e27b7decda1" },
  },

  users: {
    JANE_DOE: {
      ID: "1",
      firstName: "Jane",
      lastName: "Doe",
      orgID: "ORG_1",
      roles: ["SP"],
      hasRole: (role) => role === "SP",
    },
    JOHN_DOE: {
      ID: "2",
      firstName: "John",
      lastName: "Doe",
      orgID: "ORG_1",
      roles: ["SP"],
      hasRole: (role) => role === "SP",
    },
  },
};
