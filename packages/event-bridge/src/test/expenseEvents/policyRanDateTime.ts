const policyRanDateTime = {
  version: "0",
  id: "8cda4e0e-7ccb-e9c9-15b9-d887d0085194",
  "detail-type": "MongoDB Database Trigger for Center.Expense",
  source: "aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  account: "563373298995",
  time: "2023-03-19T20:01:07Z",
  region: "us-west-2",
  resources: [
    "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  ],
  detail: {
    _id: {
      _data:
        "8264176A03000000022B022C0100296E5A100492F6E010AA9C4BB6B6E4D65F1028869746465F696400465A4944005A1004B262DDDDC15F4FD8AE614A0934E804115A6F72674944005A1004D18136D951DC42388E7BAFD138737340000004",
    },
    operationType: "update",
    clusterTime: {
      T: 1679256067,
      I: 2,
    },
    fullDocumentFirstSplit: {
      costCenter: {
        ID: {
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
          ID: {
            Subtype: 4,
            Data: "/tChvMXAS82U6MmoKI+JNQ==",
          },
        },
        name: "Marvel",
      },
      expenseType: {
        ID: {
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
          ID: {
            Subtype: 4,
            Data: "e+Zqa/MfS4aNVdDkB0a3sQ==",
          },
        },
        name: "Consulting",
      },
      purpose: "0A",
      flags: [],
      form: {
        ID: {
          Subtype: 4,
          Data: "fKdy9IbZTpOzSswIpS3n8Q==",
        },
        version: "2023-02-28T04:02:00.023Z",
      },
      fields: {
        forex: {
          originatingCurrency: {
            name: "USD",
            amountRaw: 5000,
            amountTotal: 5000,
          },
          billingCurrency: {
            amountRaw: 5000,
          },
        },
      },
      ID: {
        Subtype: 4,
        Data: "mj9hv8YCRZOM1R/AOg5AKw==",
      },
      amount: 5000,
      isPersonal: false,
    },
    fullDocument: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "smLd3cFfT9iuYUoJNOgEEQ==",
        },
        orgID: {
          Subtype: 4,
          Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
        },
      },
      isOOP: true,
      isMileage: false,
      hasReceipts: false,
      requiresAttention: true,
      currencyCode: "USD",
      amount: 10000,
      events: [
        {
          timeStamp: "2023-02-28T07:19:08.604Z",
          type: "create",
          values: {
            amount: 0,
            costCenterID: "fed0a1bc-c5c0-4bcd-94e8-c9a8288f8935",
            expenseTypeID: null,
            merchant: {
              categoryCode: null,
              name: null,
              rawName: null,
              ID: null,
            },
            transactionID: null,
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-02-28T07:19:18.346Z",
          type: "update",
          values: {
            fields: {
              forex: {
                originatingCurrency: {
                  name: "USD",
                  amountRaw: 10000,
                  amountTotal: 10000,
                },
                billingCurrency: {
                  amountRaw: 10000,
                },
              },
            },
            amount: 10000,
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-02-28T07:19:24.131Z",
          type: "update",
          values: {
            expenseTypeID: "7be66a6b-f31f-4b86-8d55-d0e40746b7b1",
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-02-28T07:19:26.697Z",
          type: "update",
          values: {
            merchant: {
              ID: "79110065-0141-4e15-9a93-406869774fef",
              name: "chrome 1677568392421 - Test Expense With Split",
              rawName: "chrome 1677568392421 - Test Expense With Split",
            },
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-02-28T07:19:32.175Z",
          type: "update",
          values: {
            receiptAffidavit: {
              receiptAffidavitAvailable: true,
            },
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-02-28T07:21:17.716Z",
          type: "update",
          values: {
            hasSplits: true,
            hasPersonalSplits: false,
            lastSplitsUpdatedDateTime: "2023-02-28T07:21:18.710Z",
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-02-28T07:23:02.984Z",
          type: "update",
          values: {
            policyID: "7ca772f4-86d9-4e93-b34a-cc08a52de7f1",
            lastSplitsUpdatedDateTime: "2023-02-28T07:23:03.098Z",
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-02-28T07:23:10.069Z",
          type: "update",
          values: {
            policyID: "7ca772f4-86d9-4e93-b34a-cc08a52de7f1",
            lastSplitsUpdatedDateTime: "2023-02-28T07:23:10.176Z",
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-02-28T07:23:14.568Z",
          type: "update",
          values: {
            policyID: "7ca772f4-86d9-4e93-b34a-cc08a52de7f1",
            lastSplitsUpdatedDateTime: "2023-02-28T07:23:14.648Z",
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-02-28T07:23:19.007Z",
          type: "update",
          values: {
            policyID: "7ca772f4-86d9-4e93-b34a-cc08a52de7f1",
            lastSplitsUpdatedDateTime: "2023-02-28T07:23:19.090Z",
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-02-28T07:23:23.766Z",
          type: "update",
          values: {
            policyID: "7ca772f4-86d9-4e93-b34a-cc08a52de7f1",
            lastSplitsUpdatedDateTime: "2023-02-28T07:23:23.844Z",
            user: {
              ID: "633700376521b5fb2b2e236b",
              fullName: "Jack Sparrow",
            },
          },
        },
        {
          timeStamp: "2023-03-10T19:58:18.196Z",
          type: "addFlag",
          values: {
            ID: "b262dddd-c15f-4fd8-ae61-4a0934e80411",
            flag: [
              {
                description: "Expenses must be submitted within 10 days of settlement.",
                ID: "8bad296a-b832-4100-9947-4433dabbfa6e",
                title: "Delinquent Submission",
                type: "delinquentSubmission",
                group: {
                  name: "overdue",
                  type: "overdue",
                },
                source: "policy",
              },
            ],
          },
        },
        {
          timeStamp: "2023-03-10T19:58:18.196Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-10T19:58:18.270Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
        {
          timeStamp: "2023-03-10T19:58:18.965Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-10T19:58:19.188Z",
            user: {
              ID: "synthetic-user-id",
              fullName: "synthesized user",
            },
          },
        },
        {
          timeStamp: "2023-03-11T19:57:59.784Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-11T19:57:59.942Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
        {
          timeStamp: "2023-03-12T19:57:08.707Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-12T19:57:08.875Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
        {
          timeStamp: "2023-03-13T19:59:17.634Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-13T19:59:17.963Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
        {
          timeStamp: "2023-03-14T19:58:51.897Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-14T19:58:51.972Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
        {
          timeStamp: "2023-03-15T19:58:40.192Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-15T19:58:40.482Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
        {
          timeStamp: "2023-03-16T20:05:35.170Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-16T20:05:35.382Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
        {
          timeStamp: "2023-03-17T20:03:20.128Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-17T20:03:20.398Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
        {
          timeStamp: "2023-03-18T20:02:43.217Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-18T20:02:43.427Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
        {
          timeStamp: "2023-03-19T20:01:06.913Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-19T20:01:07.206Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
      ],
      user: {
        userID: {
          ID: "633700376521b5fb2b2e236b",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "Jack Sparrow",
      },
      areSplitsInDraft: true,
      notReadyToSubmitReason: null,
      isTransactionSettled: true,
      receiptAffidavit: true,
      costCenterID: "fed0a1bc-c5c0-4bcd-94e8-c9a8288f8935",
      expenseTypeID: "7be66a6b-f31f-4b86-8d55-d0e40746b7b1",
      _sequence: 21,
      transactionID: null,
      card: null,
      transactionData: null,
      status: "unsubmitted",
      merchantData: null,
      costCenterName: "Marvel",
      merchant: {
        ID: "79110065-0141-4e15-9a93-406869774fef",
        name: "chrome 1677568392421 - Test Expense With Split",
        rawName: "chrome 1677568392421 - Test Expense With Split",
        logoUri: null,
        categoryCode: null,
      },
      receiptMetadata: [],
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
        },
        forex: {
          originatingCurrency: {
            name: "USD",
            amountRaw: 10000,
            amountTotal: 10000,
          },
          billingCurrency: {
            amountRaw: 10000,
          },
        },
      },
      dateTime: "2023-02-28T07:19:07Z",
      postedDateTime: "2023-02-28T07:19:07Z",
      lastEventDateTime: "2023-03-19T20:01:06.913Z",
      _meta: {
        alias: "stable",
        lastModified: 1679256067260,
        skip: false,
      },
      expenseTypeName: "Consulting",
      attendees: [],
      notes: null,
      purpose: null,
      flags: [
        {
          description: "Expenses must be submitted within 10 days of settlement.",
          ID: "8bad296a-b832-4100-9947-4433dabbfa6e",
          title: "Delinquent Submission",
          type: "delinquentSubmission",
          group: {
            name: "overdue",
            type: "overdue",
          },
          source: "policy",
        },
      ],
      policyRanDateTime: "2023-03-19T20:01:06.913Z",
    },
    fullDocumentBeforeChange: {
      amount: 10000,
      merchant: {
        ID: "79110065-0141-4e15-9a93-406869774fef",
        name: "chrome 1677568392421 - Test Expense With Split",
        rawName: "chrome 1677568392421 - Test Expense With Split",
        logoUri: null,
        categoryCode: null,
      },
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
        },
        forex: {
          originatingCurrency: {
            name: "USD",
            amountRaw: 10000,
            amountTotal: 10000,
          },
          billingCurrency: {
            amountRaw: 10000,
          },
        },
      },
      dateTime: "2023-02-28T07:19:07Z",
      _meta: {
        alias: "stable",
        lastModified: 1679169763476,
        skip: false,
      },
      flags: [
        {
          description: "Expenses must be submitted within 10 days of settlement.",
          ID: "8bad296a-b832-4100-9947-4433dabbfa6e",
          title: "Delinquent Submission",
          type: "delinquentSubmission",
          group: {
            name: "overdue",
            type: "overdue",
          },
          source: "policy",
        },
      ],
      firstSplit: {
        costCenter: {
          ID: {
            orgID: {
              Subtype: 4,
              Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
            },
            ID: {
              Subtype: 4,
              Data: "/tChvMXAS82U6MmoKI+JNQ==",
            },
          },
          name: "Marvel",
        },
        expenseType: {
          ID: {
            orgID: {
              Subtype: 4,
              Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
            },
            ID: {
              Subtype: 4,
              Data: "e+Zqa/MfS4aNVdDkB0a3sQ==",
            },
          },
          name: "Consulting",
        },
        purpose: "0A",
        flags: [],
        form: {
          ID: {
            Subtype: 4,
            Data: "fKdy9IbZTpOzSswIpS3n8Q==",
          },
          version: "2023-02-28T04:02:00.023Z",
        },
        fields: {
          forex: {
            originatingCurrency: {
              name: "USD",
              amountRaw: 5000,
              amountTotal: 5000,
            },
            billingCurrency: {
              amountRaw: 5000,
            },
          },
        },
        ID: {
          Subtype: 4,
          Data: "mj9hv8YCRZOM1R/AOg5AKw==",
        },
        amount: 5000,
        isPersonal: false,
      },
    },
    ns: {
      db: "Center",
      coll: "Expense",
    },
    documentKey: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "smLd3cFfT9iuYUoJNOgEEQ==",
        },
        orgID: {
          Subtype: 4,
          Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
        },
      },
    },
    updateDescription: {
      updatedFields: {
        _meta: {
          alias: "stable",
          lastModified: 1679256067260,
          skip: false,
        },
        _sequence: 21,
        lastEventDateTime: "2023-03-19T20:01:06.913Z",
        policyRanDateTime: "2023-03-19T20:01:06.913Z",
        lastEvent: {
          timeStamp: "2023-03-19T20:01:06.913Z",
          type: "update",
          values: {
            lastSplitsUpdatedDateTime: "2023-03-19T20:01:07.206Z",
            user: {
              ID: "GLOBAL_POLICY_RUN_SERVICE",
              fullName: "undefined undefined",
            },
          },
        },
      },
    },
  },
};

export default policyRanDateTime;
