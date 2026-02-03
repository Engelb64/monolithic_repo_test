const create = {
  version: "0",
  id: "bbe97464-517d-f0c2-d827-a7a9fa047f19",
  "detail-type": "MongoDB Database Trigger for Center.Expense",
  source: "aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  account: "563373298995",
  time: "2023-03-15T10:31:03Z",
  region: "us-west-2",
  resources: [
    "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  ],
  detail: {
    _id: {
      _data:
        "8264119E67000000012B022C0100296E5A100492F6E010AA9C4BB6B6E4D65F1028869746465F696400465A4944005A1004B08AE8295E454613A2069D713AEAC5B45A6F72674944005A1004B6135AE6216E43E885EE75978F765F0E000004",
    },
    operationType: "insert",
    clusterTime: {
      T: 1678876263,
      I: 1,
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
            Data: "Sa+k8Kc2Q1id5Rlb/56JGg==",
          },
        },
        name: "N/A",
      },
      form: {
        ID: {
          Subtype: 4,
          Data: "MSf5ffxpQF6NHvQn89JlqQ==",
        },
        version: "2023-02-23T23:44:20.17Z",
      },
      fields: {
        forex: {
          originatingCurrency: {
            name: "USD",
            amountRaw: 0,
          },
        },
      },
      ID: {
        Subtype: 4,
        Data: "sIroKV5FRhOiBp1xOurFtA==",
      },
      amount: 0,
      isPersonal: false,
    },
    fullDocument: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "sIroKV5FRhOiBp1xOurFtA==",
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
      amount: 0,
      events: [
        {
          timeStamp: "2023-03-15T10:31:02.718Z",
          type: "create",
          values: {
            amount: 0,
            costCenterID: "49afa4f0-a736-4358-9de5-195bff9e891a",
            expenseTypeID: null,
            merchant: {
              categoryCode: null,
              name: null,
              rawName: null,
              ID: null,
            },
            transactionID: null,
            user: {
              ID: "6034dca8096fe500686545ce",
              fullName: "FM Forms",
            },
          },
        },
      ],
      user: {
        userID: {
          ID: "6034dca8096fe500686545ce",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "FM Forms",
      },
      areSplitsInDraft: false,
      notReadyToSubmitReason:
        "merchant.name is required but has NOT been provided., expenseTypeID is required but has NOT been provided.",
      isTransactionSettled: true,
      receiptAffidavit: false,
      costCenterID: "49afa4f0-a736-4358-9de5-195bff9e891a",
      expenseTypeID: null,
      _sequence: 0,
      transactionID: null,
      card: null,
      transactionData: null,
      status: "unsubmitted",
      merchantData: null,
      costCenterName: null,
      merchant: {
        ID: null,
        name: null,
        rawName: null,
        logoUri: null,
        categoryCode: null,
      },
      receiptMetadata: [],
      fields: {
        forex: {
          originatingCurrency: {
            name: "USD",
            amountRaw: 0,
          },
        },
      },
      dateTime: "2023-03-15T10:31:01Z",
      postedDateTime: "2023-03-15T10:31:01Z",
      lastEventDateTime: "2023-03-15T10:31:02.718Z",
      _meta: {
        alias: "stable",
        lastModified: 1678876263595,
        skip: false,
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
          Data: "sIroKV5FRhOiBp1xOurFtA==",
        },
        orgID: {
          Subtype: 4,
          Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
        },
      },
    },
    updateDescription: {
      updatedFields: {
        lastEvent: null,
      },
    },
    fullDocumentBeforeChange: {
      firstSplit: null,
    },
  },
};

export default create;
