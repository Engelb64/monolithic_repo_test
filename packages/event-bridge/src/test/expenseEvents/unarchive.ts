export default {
  version: "0",
  id: "fb7f3064-aa17-200b-2a1f-b48c3d58383f",
  "detail-type": "MongoDB Database Trigger for Center.Expense",
  source: "aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  account: "563373298995",
  time: "2023-03-30T19:27:43Z",
  region: "us-west-2",
  resources: [
    "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  ],
  detail: {
    _id: {
      _data:
        "826425E2AF000000022B022C0100296E5A100492F6E010AA9C4BB6B6E4D65F1028869746465F696400465A4944005A1004D4FE5810BFB347F1B4DF4B159D0A630B5A6F72674944005A100451C7464B25FA4D6D8DE2BB99F538AD03000004",
    },
    operationType: "update",
    clusterTime: {
      T: 1680204463,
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
            Data: "T40J3p+MQqSCMdbTC5Fqmw==",
          },
        },
        name: "Reimbursement Integration",
      },
      expenseType: {
        ID: {
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
          ID: {
            Subtype: 4,
            Data: "spjOK/EgQXCDJEQS4NytYQ==",
          },
        },
        name: "Food & Beverages",
      },
      purpose: null,
      form: {
        ID: {
          Subtype: 4,
          Data: "fKdy9IbZTpOzSswIpS3n8Q==",
        },
        version: "2023-03-29T19:03:30.079Z",
      },
      fields: {
        forex: {
          originatingCurrency: {
            name: "USD",
            amountRaw: 90,
            amountTotal: 90,
          },
          billingCurrency: {
            amountRaw: 90,
          },
        },
      },
      ID: {
        Subtype: 4,
        Data: "1P5YEL+zR/G030sVnQpjCw==",
      },
      amount: 90,
      isPersonal: false,
    },
    fullDocument: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "1P5YEL+zR/G030sVnQpjCw==",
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
      amount: 90,
      events: [
        {
          timeStamp: "2023-03-30T19:27:11.828Z",
          type: "create",
          values: {
            amount: 90,
            costCenterID: "4f8d09de-9f8c-42a4-8231-d6d30b916a9b",
            expenseTypeID: "b298ce2b-f120-4170-8324-4412e0dcad61",
            merchant: {
              categoryCode: null,
              name: '"Z" TAMHSC PARKING F',
              rawName: '"Z" TAMHSC PARKING F',
              ID: "af844953-4d2d-4fac-92e8-d3d4851ee894",
            },
            transactionID: null,
            user: {
              ID: "64246ace0c4efe6ce41ebadd",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T19:27:13.499Z",
          type: "submit",
          values: {
            user: {
              ID: "64246ace0c4efe6ce41ebadd",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T19:27:15.237Z",
          type: "approve",
          values: {
            user: {
              ID: "64246aa20c4efe6ce41ebadc",
              fullName: "Finance Manager",
            },
          },
        },
        {
          timeStamp: "2023-03-30T19:27:16.379Z",
          type: "update",
          values: {
            fields: {
              reimbursement: {
                scheduledPaymentDateTime: "2023-03-29T19:27:16.196Z",
              },
            },
            user: {
              ID: "64246aa20c4efe6ce41ebadc",
              fullName: "Finance Manager",
            },
          },
        },
        {
          timeStamp: "2023-03-30T19:27:41.671Z",
          type: "lock",
          values: {
            user: {
              ID: "64246aa20c4efe6ce41ebadc",
              fullName: "Finance Manager",
            },
          },
        },
      ],
      user: {
        userID: {
          ID: "64246ace0c4efe6ce41ebadd",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "Spender One",
      },
      areSplitsInDraft: false,
      notReadyToSubmitReason: null,
      isTransactionSettled: true,
      receiptAffidavit: false,
      costCenterID: "4f8d09de-9f8c-42a4-8231-d6d30b916a9b",
      expenseTypeID: "b298ce2b-f120-4170-8324-4412e0dcad61",
      _sequence: 5,
      transactionID: null,
      card: null,
      transactionData: null,
      status: "approved",
      merchantData: null,
      costCenterName: "Reimbursement Integration",
      expenseTypeName: "Food & Beverages",
      merchant: {
        ID: "af844953-4d2d-4fac-92e8-d3d4851ee894",
        name: '"Z" TAMHSC PARKING F',
        rawName: '"Z" TAMHSC PARKING F',
        logoUri: null,
        categoryCode: null,
      },
      receiptMetadata: [],
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
          isOrgDirectPolicy: true,
          scheduledPaymentDateTime: "2023-03-29T19:27:16.196Z",
        },
        forex: {
          originatingCurrency: {
            name: "USD",
            amountRaw: 90,
            amountTotal: 90,
          },
          billingCurrency: {
            amountRaw: 90,
          },
        },
      },
      dateTime: "2023-03-30T19:27:11.196Z",
      postedDateTime: "2023-03-30T19:27:11.196Z",
      lastEventDateTime: "2023-03-30T19:27:42.804Z",
      _meta: {
        alias: "stable",
        lastModified: 1680204463565,
        skip: false,
      },
      submittedDateTime: "2023-03-30T19:27:13.499Z",
      approvedBy: {
        userID: {
          ID: "64246aa20c4efe6ce41ebadc",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "Finance Manager",
      },
      approvedDateTime: "2023-03-30T19:27:15.237Z",
    },
    fullDocumentBeforeChange: {
      amount: 90,
      merchant: {
        ID: "af844953-4d2d-4fac-92e8-d3d4851ee894",
        name: '"Z" TAMHSC PARKING F',
        rawName: '"Z" TAMHSC PARKING F',
        logoUri: null,
        categoryCode: null,
      },
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
          isOrgDirectPolicy: true,
          scheduledPaymentDateTime: "2023-03-29T19:27:16.196Z",
        },
        forex: {
          originatingCurrency: {
            name: "USD",
            amountRaw: 90,
            amountTotal: 90,
          },
          billingCurrency: {
            amountRaw: 90,
          },
        },
      },
      dateTime: "2023-03-30T19:27:11.196Z",
      _meta: {
        alias: "stable",
        lastModified: 1680204462560,
        skip: false,
      },
      firstSplit: {
        costCenter: {
          ID: {
            orgID: {
              Subtype: 4,
              Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
            },
            ID: {
              Subtype: 4,
              Data: "T40J3p+MQqSCMdbTC5Fqmw==",
            },
          },
          name: "Reimbursement Integration",
        },
        expenseType: {
          ID: {
            orgID: {
              Subtype: 4,
              Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
            },
            ID: {
              Subtype: 4,
              Data: "spjOK/EgQXCDJEQS4NytYQ==",
            },
          },
          name: "Food & Beverages",
        },
        purpose: null,
        form: {
          ID: {
            Subtype: 4,
            Data: "fKdy9IbZTpOzSswIpS3n8Q==",
          },
          version: "2023-03-29T19:03:30.079Z",
        },
        fields: {
          forex: {
            originatingCurrency: {
              name: "USD",
              amountRaw: 90,
              amountTotal: 90,
            },
            billingCurrency: {
              amountRaw: 90,
            },
          },
        },
        ID: {
          Subtype: 4,
          Data: "1P5YEL+zR/G030sVnQpjCw==",
        },
        amount: 90,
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
          Data: "1P5YEL+zR/G030sVnQpjCw==",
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
          lastModified: 1680204463565,
          skip: false,
        },
        _sequence: 5,
        lastEventDateTime: "2023-03-30T19:27:42.804Z",
        status: "approved",
        lastEvent: null,
      },
    },
  },
};
