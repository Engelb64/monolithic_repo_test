import { Time, Utils, type IUser } from "@core/common";
import { toDate, transformToMongoID } from "@core/mongo";

export const getDwollaTransfersMock = (user) => [
  {
    _id: {
      ID: transformToMongoID("ee493ff9-155a-4bc5-ab0e-99d3fc3ca4f9"),
      orgID: transformToMongoID("00000000-0000-0000-0000-000000000000"),
    },
    _meta: {
      alias: "stable",
      lastModified: 1676422560210,
      skip: null,
    },
    createdDateTime: toDate("2023-02-11T02:23:30.631Z"),
    currencyCode: "USD",
    destinationFundingSourceId: transformToMongoID("dfcf8595-3991-42ab-a0fa-d3416cafa590"),
    transactionID: transformToMongoID("00000000-0000-0000-0000-000000000000"),
    expenses: [
      {
        ID: {
          ID: transformToMongoID("fc36d67a-c657-42ff-a2f1-5c4853cc366f"),
          orgID: transformToMongoID("00000000-0000-0000-0000-000000000000"),
        },
        amount: 990,
      },
    ],
    paymentDateTime: toDate("2023-02-15T00:56:00.207Z"),
    sourceFundingSourceId: transformToMongoID("1092059f-dd09-402b-8c1f-c9a77045ad25"),
    status: "Paid - Indirect",
    totalAmount: 990,
    type: "fullyPaid",
    updatedDateTime: toDate("2023-02-15T00:56:00.210Z"),
    spender: {
      firstName: user.firstName ?? "",
      lastName: user.lastName ?? "",
      prefix: "",
      userID: {
        ID: user.ID,
        orgID: transformToMongoID("00000000-0000-0000-0000-000000000000"),
      },
      avatar: {
        color: "",
        uri: "",
      },
    },
  },
  {
    _id: {
      ID: transformToMongoID("5d0f581a-f82b-4fa8-89ee-7de5e694fe06"),
      orgID: transformToMongoID("00000000-0000-0000-0000-000000000000"),
    },
    _meta: {
      alias: "stable",
      lastModified: 1676422560210,
      skip: null,
    },
    createdDateTime: toDate("2023-02-11T02:23:30.631Z"),
    currencyCode: "USD",
    destinationFundingSourceId: transformToMongoID("1e74b485-a5b3-43d9-93f0-e55cd436a855"),
    transactionID: transformToMongoID("00000000-0000-0000-0000-000000000000"),
    expenses: [
      {
        ID: {
          ID: transformToMongoID("0cab7326-0643-40a9-b84b-d4cb2a8f3b07"),
          orgID: transformToMongoID("00000000-0000-0000-0000-000000000000"),
        },
        amount: 9900,
      },
    ],
    paymentDateTime: toDate("2023-02-15T00:56:00.207Z"),
    sourceFundingSourceId: transformToMongoID("54afb010-bedc-47d9-8b98-6a778526cd04"),
    status: "Paid - Indirect",
    totalAmount: 9900,
    type: "fullyPaid",
    updatedDateTime: toDate("2023-02-15T00:56:00.210Z"),
    spender: {
      firstName: user.firstName ?? "",
      lastName: user.lastName ?? "",
      prefix: "",
      userID: {
        ID: user.ID,
        orgID: transformToMongoID("00000000-0000-0000-0000-000000000000"),
      },
      avatar: {
        color: "",
        uri: "",
      },
    },
  },
];

export const getDwollaTransfersWithStatusFromExpenseID = ({
  user,
  expenses,
  status = "Paid - Indirect",
  errorDetails = null,
}: {
  expenses: { ID: string; amount: number }[];
  user: IUser;
  errorDetails?: { code: string; description: string; explanation: string } | null;
  status?: string;
}) => {
  const transfer: any = {
    _id: {
      ID: transformToMongoID(Utils.newID()),
      orgID: transformToMongoID(user.orgID),
    },
    _meta: {
      alias: "stable",
      lastModified: Math.floor(Date.now() / 1000),
      skip: null,
    },
    createdDateTime: toDate(Time.now()),
    currencyCode: "USD",
    destinationFundingSourceId: transformToMongoID(Utils.newID()),
    transactionID: transformToMongoID(Utils.newID()),
    expenses: expenses.map(({ ID, amount }) => ({
      ID: {
        ID: transformToMongoID(ID),
        orgID: transformToMongoID(user.orgID),
      },
      amount,
    })),
    paymentDateTime: toDate(Time.now()),
    sourceFundingSourceId: transformToMongoID("1092059f-dd09-402b-8c1f-c9a77045ad25"),
    status,
    totalAmount: expenses.reduce((acc, { amount }) => acc + amount, 0),
    type: "fullyPaid",
    updatedDateTime: toDate(Time.now()),
    spender: {
      firstName: user.firstName ?? "",
      lastName: user.lastName ?? "",
      prefix: "",
      userID: {
        ID: user.ID,
        orgID: transformToMongoID(user.orgID),
      },
      avatar: {
        color: "",
        uri: "",
      },
    },
  };

  if (errorDetails) transfer.errorDetails = errorDetails;

  return [transfer];
};
