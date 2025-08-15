import {
  GET_DWOLLA_BALANCE,
  GET_DWOLLA_TRANSFERS,
  GET_ORG_DWOLLA_CUSTOMER_INFO,
} from "../../../services/graphql/queries";

// GET_ORG_DWOLLA_CUSTOMER_INFO
export const withOrgDwollaCustomerMock = [
  {
    request: {
      query: GET_ORG_DWOLLA_CUSTOMER_INFO,
      variables: {
        orgID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
      },
    },
    result: {
      data: {
        orgDwollaCustomerInfo: {
          customerID: "076a9dc4-7423-4a9d-9a45-71ecacddf9c2",
          isDirectReimbursable: false,
          __typename: "DwollaCustomerID",
        },
      },
    },
  },
];

// GET_DWOLLA_TRANSFERS
export const getDwollaTransfers = [
  {
    request: {
      query: GET_DWOLLA_TRANSFERS,
      variables: {
        customerID: "076a9dc4-7423-4a9d-9a45-71ecacddf9c2",
      },
    },
    result: {
      data: {
        dwollaTransfers: {
          transfers: [
            {
              id: "1782f44c-874a-ed11-8148-9c3379551350",
              amount: {
                value: "234.00",
                currency: "USD",
                __typename: "DwollaAmount",
              },
              status: "processed",
              individualAchId: "IEWXMWE7",
              dateTime: "2022-10-12T23:40:50.017Z",
              source: {
                first: "J",
                last: "M",
                email: "jmfm20+123456789@center.domain",
                businessName: "JM",
                bankName: "SANDBOX TEST BANK",
                accountName: "test dup incomplete",
                accountType: "checking",
                __typename: "DwollaTransferSource",
              },
              destination: {
                first: "Center",
                last: "Support",
                email: "jmfm1@center.domain",
                bankName: "SANDBOX TEST BANK",
                accountName: "Your Account #1 - CHECKING",
                accountType: "checking",
                __typename: "DwollaTransferDestination",
              },
              __typename: "DwollaTransfer",
            },
            {
              id: "98427547-744a-ed11-8148-9c3379551350",
              amount: {
                value: "222.00",
                currency: "USD",
                __typename: "DwollaAmount",
              },
              status: "processed",
              individualAchId: "I682447J",
              dateTime: "2022-10-12T21:24:44.037Z",
              source: {
                first: "J",
                last: "M",
                email: "jmfm20+123456789@center.domain",
                businessName: "JM",
                bankName: "SANDBOX TEST BANK",
                accountName: "test dup incomplete",
                accountType: "checking",
                __typename: "DwollaTransferSource",
              },
              destination: {
                first: "Center",
                last: "Support",
                email: "jmfm1@center.domain",
                bankName: "SANDBOX TEST BANK",
                accountName: "Your Account #1 - CHECKING",
                accountType: "checking",
                __typename: "DwollaTransferDestination",
              },
              __typename: "DwollaTransfer",
            },
            {
              id: "cc627bc6-e339-ed11-8148-9c3379551350",
              amount: {
                value: "-1234.00",
                currency: "USD",
                __typename: "DwollaAmount",
              },
              status: "pending",
              individualAchId: "IWK582ZB",
              dateTime: "2022-09-21T19:29:57.820Z",
              source: {
                first: "J",
                last: "M",
                email: "jmfm20+123456789@center.domain",
                businessName: "JM",
                bankName: "SANDBOX TEST BANK",
                accountName: "Your Account #1 - CHECKING",
                accountType: "checking",
                __typename: "DwollaTransferSource",
              },
              destination: {
                first: "Center",
                last: "Support",
                email: "jmfm1@center.domain",
                bankName: "SANDBOX TEST BANK",
                accountName: "Your Account #1 - CHECKING",
                accountType: "checking",
                __typename: "DwollaTransferDestination",
              },
              __typename: "DwollaTransfer",
            },
          ],
          total: 3,
          __typename: "DwollaTransfers",
        },
      },
    },
  },
];

export const getDwollaCustomerBalance = [
  {
    request: {
      query: GET_DWOLLA_BALANCE,
      variables: {
        customerID: "076a9dc4-7423-4a9d-9a45-71ecacddf9c2",
      },
    },
    result: {
      data: {
        dwollaCustomerBalance: {
          value: "57.03",
          currency: "USD",
          __typename: "DwollaAmount",
        },
      },
    },
  },
];

export const getDwollaCustomerZeroBalance = [
  {
    request: {
      query: GET_DWOLLA_BALANCE,
      variables: {
        customerID: "076a9dc4-7423-4a9d-9a45-71ecacddf9c2",
      },
    },
    result: {
      data: {
        dwollaCustomerBalance: {
          value: "0.00",
          currency: "USD",
          __typename: "DwollaAmount",
        },
      },
    },
  },
];
