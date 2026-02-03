const reimbursementPaymentDate = {
  version: "0",
  id: "4831cb8b-a02a-07eb-d0ec-cfdc7368681c",
  "detail-type": "MongoDB Database Trigger for Center.Expense",
  source: "aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  account: "563373298995",
  time: "2023-03-21T14:43:16Z",
  region: "us-west-2",
  resources: [
    "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  ],
  detail: {
    _id: {
      _data:
        "826419C284000000022B022C0100296E5A100492F6E010AA9C4BB6B6E4D65F1028869746465F696400465A4944005A10042F2CB8B52A404526B9FFB379F8B25C915A6F72674944005A1004C4E97EB565044E77A341BF1B9FD3D0CC000004",
    },
    operationType: "update",
    clusterTime: {
      T: 1679409796,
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
            Data: "TmRG3FCqQ7SxdAHg+SJPDQ==",
          },
        },
        name: "JerryMaguire",
      },
      expenseType: {
        ID: {
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
          ID: {
            Subtype: 4,
            Data: "8a2dX3/LQfKdNMlc5h1xsg==",
          },
        },
        name: "Expense Type Test",
      },
      purpose: "test",
      notes: null,
      flags: [],
      form: {
        ID: {
          Subtype: 4,
          Data: "ASX7GUb5Tce/KXohl4g1PQ==",
        },
        version: "2023-02-15T17:23:46.299Z",
      },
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
      ID: {
        Subtype: 4,
        Data: "Lyy4tSpARSa5/7N5+LJckQ==",
      },
      amount: 10000,
      isPersonal: false,
    },
    fullDocument: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "Lyy4tSpARSa5/7N5+LJckQ==",
        },
        orgID: {
          Subtype: 4,
          Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
        },
      },
      isOOP: true,
      isMileage: false,
      hasReceipts: false,
      requiresAttention: false,
      currencyCode: "USD",
      amount: 10000,
      events: [
        {
          timeStamp: "2023-03-21T14:42:23.792Z",
          type: "create",
          values: {
            amount: 0,
            costCenterID: "4e6446dc-50aa-43b4-b174-01e0f9224f0d",
            expenseTypeID: null,
            merchant: {
              categoryCode: null,
              name: null,
              rawName: null,
              ID: null,
            },
            transactionID: null,
            user: {
              ID: "62880163157537006e1484f6",
              fullName: "JM FM",
            },
          },
        },
        {
          timeStamp: "2023-03-21T14:42:31.308Z",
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
              ID: "62880163157537006e1484f6",
              fullName: "JM FM",
            },
          },
        },
        {
          timeStamp: "2023-03-21T14:42:34.110Z",
          type: "update",
          values: {
            expenseTypeID: "f1ad9d5f-7fcb-41f2-9d34-c95ce61d71b2",
            user: {
              ID: "62880163157537006e1484f6",
              fullName: "JM FM",
            },
          },
        },
        {
          timeStamp: "2023-03-21T14:42:37.386Z",
          type: "update",
          values: {
            merchant: {
              ID: "bb8bdb08-58a1-4c7f-a253-97b940c536bc",
              name: "chrome 1679409713388 - check defaultApprover",
              rawName: "chrome 1679409713388 - check defaultApprover",
            },
            requiresAttention: false,
            status: "readyToSubmit",
            user: {
              ID: "62880163157537006e1484f6",
              fullName: "JM FM",
            },
          },
        },
        {
          timeStamp: "2023-03-21T14:42:40.532Z",
          type: "update",
          values: {
            purpose: "test",
            user: {
              ID: "62880163157537006e1484f6",
              fullName: "JM FM",
            },
          },
        },
        {
          timeStamp: "2023-03-21T14:42:43.614Z",
          type: "update",
          values: {
            receiptAffidavit: {
              receiptAffidavitAvailable: true,
            },
            user: {
              ID: "62880163157537006e1484f6",
              fullName: "JM FM",
            },
          },
        },
        {
          timeStamp: "2023-03-21T14:42:46.640Z",
          type: "update",
          values: {
            fields: {
              reimbursement: {
                isOrgDirectPolicy: true,
              },
            },
            user: {
              ID: "62880163157537006e1484f6",
              fullName: "JM FM",
            },
          },
        },
        {
          timeStamp: "2023-03-21T14:42:46.641Z",
          type: "submit",
          values: {
            user: {
              ID: "62880163157537006e1484f6",
              fullName: "JM FM",
            },
          },
        },
        {
          timeStamp: "2023-03-21T14:42:47.969Z",
          type: "addFlag",
          values: {
            ID: "2f2cb8b5-2a40-4526-b9ff-b379f8b25c91",
            flag: [
              {
                description: "Expenses must be reviewed 0 days after submission.",
                ID: "f194f211-577f-4e89-bf36-9987c2365654",
                title: "Delinquent Approval",
                type: "delinquentApproval",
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
          timeStamp: "2023-03-21T14:43:14.889Z",
          type: "approve",
          values: {
            user: {
              ID: "62880163157537006e1484f6",
              fullName: "JM FM",
            },
          },
        },
        {
          timeStamp: "2023-03-21T14:43:16.091Z",
          type: "update",
          values: {
            fields: {
              reimbursement: {
                scheduledPaymentDateTime: "2023-03-21T14:43:14.889Z",
              },
            },
            user: {
              ID: "synthetic-user-id",
              fullName: "synthesized user",
            },
          },
        },
      ],
      user: {
        userID: {
          ID: "62880163157537006e1484f6",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "JM FM",
      },
      areSplitsInDraft: false,
      notReadyToSubmitReason: null,
      isTransactionSettled: true,
      receiptAffidavit: true,
      costCenterID: "4e6446dc-50aa-43b4-b174-01e0f9224f0d",
      expenseTypeID: "f1ad9d5f-7fcb-41f2-9d34-c95ce61d71b2",
      _sequence: 9,
      transactionID: null,
      card: null,
      transactionData: null,
      status: "approved",
      merchantData: null,
      costCenterName: "JerryMaguire",
      merchant: {
        ID: "bb8bdb08-58a1-4c7f-a253-97b940c536bc",
        name: "chrome 1679409713388 - check defaultApprover",
        rawName: "chrome 1679409713388 - check defaultApprover",
        logoUri: null,
        categoryCode: null,
      },
      receiptMetadata: [],
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
          isOrgDirectPolicy: true,
          scheduledPaymentDateTime: "2023-03-21T14:43:14.889Z",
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
      dateTime: "2023-03-21T14:42:23Z",
      postedDateTime: "2023-03-21T14:42:23Z",
      lastEventDateTime: "2023-03-21T14:43:16.091Z",
      _meta: {
        alias: "stable",
        lastModified: 1679409796164,
        skip: false,
      },
      expenseTypeName: "Expense Type Test",
      submittedDateTime: "2023-03-21T14:42:46.641Z",
      flags: [
        {
          description: "Expenses must be reviewed 0 days after submission.",
          ID: "f194f211-577f-4e89-bf36-9987c2365654",
          title: "Delinquent Approval",
          type: "delinquentApproval",
          group: {
            name: "overdue",
            type: "overdue",
          },
          source: "policy",
        },
      ],
      approvedBy: {
        userID: {
          ID: "62880163157537006e1484f6",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "JM FM",
      },
      approvedDateTime: "2023-03-21T14:43:14.889Z",
    },
    fullDocumentBeforeChange: {
      amount: 10000,
      merchant: {
        ID: "bb8bdb08-58a1-4c7f-a253-97b940c536bc",
        name: "chrome 1679409713388 - check defaultApprover",
        rawName: "chrome 1679409713388 - check defaultApprover",
        logoUri: null,
        categoryCode: null,
      },
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
          isOrgDirectPolicy: true,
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
      dateTime: "2023-03-21T14:42:23Z",
      _meta: {
        alias: "stable",
        lastModified: 1679409795621,
        skip: false,
      },
      flags: [
        {
          description: "Expenses must be reviewed 0 days after submission.",
          ID: "f194f211-577f-4e89-bf36-9987c2365654",
          title: "Delinquent Approval",
          type: "delinquentApproval",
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
              Data: "TmRG3FCqQ7SxdAHg+SJPDQ==",
            },
          },
          name: "JerryMaguire",
        },
        expenseType: {
          ID: {
            orgID: {
              Subtype: 4,
              Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
            },
            ID: {
              Subtype: 4,
              Data: "8a2dX3/LQfKdNMlc5h1xsg==",
            },
          },
          name: "Expense Type Test",
        },
        purpose: "test",
        notes: null,
        flags: [],
        form: {
          ID: {
            Subtype: 4,
            Data: "ASX7GUb5Tce/KXohl4g1PQ==",
          },
          version: "2023-02-15T17:23:46.299Z",
        },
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
        ID: {
          Subtype: 4,
          Data: "Lyy4tSpARSa5/7N5+LJckQ==",
        },
        amount: 10000,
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
          Data: "Lyy4tSpARSa5/7N5+LJckQ==",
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
          lastModified: 1679409796164,
          skip: false,
        },
        _sequence: 9,
        fields: {
          reimbursement: {
            isReimbursable: true,
            status: "Unpaid",
            isOrgDirectPolicy: true,
            scheduledPaymentDateTime: "2023-03-21T14:43:14.889Z",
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
        lastEventDateTime: "2023-03-21T14:43:16.091Z",
        lastEvent: {
          timeStamp: "2023-03-21T14:43:16.091Z",
          type: "update",
          values: {
            fields: {
              reimbursement: {
                scheduledPaymentDateTime: "2023-03-21T14:43:14.889Z",
              },
            },
            user: {
              ID: "synthetic-user-id",
              fullName: "synthesized user",
            },
          },
        },
      },
    },
  },
};

export default reimbursementPaymentDate;
