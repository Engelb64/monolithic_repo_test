const lastEventDateTime = {
  version: "0",
  id: "35471a65-3559-b5ab-eda3-dc0ee0ef6b92",
  "detail-type": "MongoDB Database Trigger for Center.Expense",
  source: "aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  account: "563373298995",
  time: "2023-02-26T00:53:24Z",
  region: "us-west-2",
  resources: [
    "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  ],
  detail: {
    _id: {
      _data:
        "8263FAAD84000000042B022C0100296E5A100492F6E010AA9C4BB6B6E4D65F1028869746465F696400465A4944005A100442416692894047E392DFB7D09B9F42305A6F72674944005A1004DECF542FCBDA4BE3812062FDC4CE793F000004",
    },
    operationType: "update",
    clusterTime: {
      T: 1677372804,
      I: 4,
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
            Data: "VzC5h8IxRD6/zZ2FVxSm2w==",
          },
        },
        name: "Company",
      },
      expenseType: {
        ID: {
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
          ID: {
            Subtype: 4,
            Data: "c7nGIOLFSCKAocKolxGTRQ==",
          },
        },
        name: "Dining & Meals",
      },
      purpose: null,
      notes: null,
      form: {
        ID: {
          Subtype: 4,
          Data: "9ovlE8vySqmHCmj8xFAwfg==",
        },
        version: "2022-11-16T23:35:32.028Z",
      },
      fields: {
        forex: {
          originatingCurrency: {
            name: "USD",
            amountRaw: 0,
            crossBorderFee: 0,
            amountTotal: 0,
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            thousandsSeparator: null,
          },
          exchangeRate: 1,
          billingCurrency: {
            name: "USD",
            amountRaw: 0,
            crossBorderFee: 0,
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            thousandsSeparator: null,
            amountTotal: 0,
          },
        },
      },
      ID: {
        Subtype: 4,
        Data: "QkFmkolAR+OS37fQm59CMA==",
      },
      amount: 0,
      isPersonal: false,
    },
    fullDocument: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "QkFmkolAR+OS37fQm59CMA==",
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
          timeStamp: "2023-02-26T00:53:22.763Z",
          type: "create",
          values: {
            amount: 7600,
            costCenterID: "5730b987-c231-443e-bfcd-9d855714a6db",
            expenseTypeID: "73b9c620-e2c5-4822-80a1-c2a897119345",
            merchant: {
              categoryCode: null,
              name: "Datacenter Pub and Grill",
              rawName: "Datacenter Pub and Grill",
              ID: null,
            },
            transactionID: null,
            user: {
              ID: "5bbe5d8f824acf48d70e6f1d",
              fullName: "SP 01 iOS Team",
            },
          },
        },
        {
          timeStamp: "2023-02-26T00:53:23.979Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 2"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                originatingCurrency: {
                  name: "USD",
                  amountRaw: 0,
                  crossBorderFee: 0,
                  amountTotal: 0,
                  symbol: "$",
                  namePlural: "US Dollars",
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  amountRaw: 0,
                  crossBorderFee: 0,
                  symbol: "$",
                  namePlural: "US Dollars",
                  decimalSeparator: null,
                  thousandsSeparator: null,
                  amountTotal: 0,
                },
              },
            },
            user: {
              ID: "5bbe5d8f824acf48d70e6f1d",
              fullName: "SP 01 iOS Team",
            },
          },
        },
        {
          timeStamp: "2023-02-26T00:53:24.564Z",
          type: "update",
          values: {
            amount: 0,
            fields: {
              forex: {
                originatingCurrency: {
                  name: "USD",
                  amountRaw: 0,
                  crossBorderFee: 0,
                  amountTotal: 0,
                  symbol: "$",
                  namePlural: "US Dollars",
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  amountRaw: 0,
                  crossBorderFee: 0,
                  symbol: "$",
                  namePlural: "US Dollars",
                  decimalSeparator: null,
                  thousandsSeparator: null,
                  amountTotal: 0,
                },
              },
            },
            user: {
              ID: "5bbe5d8f824acf48d70e6f1d",
              fullName: "SP 01 iOS Team",
            },
          },
        },
      ],
      user: {
        userID: {
          ID: "5bbe5d8f824acf48d70e6f1d",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "SP 01 iOS Team",
      },
      areSplitsInDraft: false,
      notReadyToSubmitReason:
        "purpose is required but has NOT been provided., receipt is required but has NOT been provided., hasReceiptAffidavit is required but has NOT been provided.",
      isTransactionSettled: true,
      receiptAffidavit: false,
      costCenterID: "5730b987-c231-443e-bfcd-9d855714a6db",
      expenseTypeID: "73b9c620-e2c5-4822-80a1-c2a897119345",
      _sequence: 2,
      transactionID: null,
      card: null,
      transactionData: null,
      status: "unsubmitted",
      merchantData: null,
      costCenterName: "Company",
      expenseTypeName: "Dining & Meals",
      merchant: {
        ID: null,
        name: "Datacenter Pub and Grill",
        rawName: "Datacenter Pub and Grill",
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
            amountRaw: 0,
            crossBorderFee: 0,
            amountTotal: 0,
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            thousandsSeparator: null,
          },
          exchangeRate: 1,
          billingCurrency: {
            name: "USD",
            amountRaw: 0,
            crossBorderFee: 0,
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            thousandsSeparator: null,
            amountTotal: 0,
          },
        },
      },
      dateTime: "2023-02-26T00:53:22.254Z",
      postedDateTime: "2023-02-26T00:53:22.254Z",
      lastEventDateTime: "2023-02-26T00:53:24.564Z",
      _meta: {
        alias: "stable",
        lastModified: 1677372804669,
        skip: false,
      },
      exportInfo: {
        errors: ["Test Error 2"],
        exportDateTime: "2020-05-15T18:33:14.681Z",
        status: "error",
      },
    },
    fullDocumentBeforeChange: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "QkFmkolAR+OS37fQm59CMA==",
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
          timeStamp: "2023-02-26T00:53:22.763Z",
          type: "create",
          values: {
            amount: 7600,
            costCenterID: "5730b987-c231-443e-bfcd-9d855714a6db",
            expenseTypeID: "73b9c620-e2c5-4822-80a1-c2a897119345",
            merchant: {
              categoryCode: null,
              name: "Datacenter Pub and Grill",
              rawName: "Datacenter Pub and Grill",
              ID: null,
            },
            transactionID: null,
            user: {
              ID: "5bbe5d8f824acf48d70e6f1d",
              fullName: "SP 01 iOS Team",
            },
          },
        },
        {
          timeStamp: "2023-02-26T00:53:23.979Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 2"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                originatingCurrency: {
                  name: "USD",
                  amountRaw: 0,
                  crossBorderFee: 0,
                  amountTotal: 0,
                  symbol: "$",
                  namePlural: "US Dollars",
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  amountRaw: 0,
                  crossBorderFee: 0,
                  symbol: "$",
                  namePlural: "US Dollars",
                  decimalSeparator: null,
                  thousandsSeparator: null,
                  amountTotal: 0,
                },
              },
            },
            user: {
              ID: "5bbe5d8f824acf48d70e6f1d",
              fullName: "SP 01 iOS Team",
            },
          },
        },
      ],
      user: {
        userID: {
          ID: "5bbe5d8f824acf48d70e6f1d",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "SP 01 iOS Team",
      },
      areSplitsInDraft: false,
      notReadyToSubmitReason:
        "purpose is required but has NOT been provided., receipt is required but has NOT been provided., hasReceiptAffidavit is required but has NOT been provided.",
      isTransactionSettled: true,
      receiptAffidavit: false,
      costCenterID: "5730b987-c231-443e-bfcd-9d855714a6db",
      expenseTypeID: "73b9c620-e2c5-4822-80a1-c2a897119345",
      _sequence: 1,
      transactionID: null,
      card: null,
      transactionData: null,
      status: "unsubmitted",
      merchantData: null,
      costCenterName: "Company",
      expenseTypeName: "Dining & Meals",
      merchant: {
        ID: null,
        name: "Datacenter Pub and Grill",
        rawName: "Datacenter Pub and Grill",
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
            amountRaw: 0,
            crossBorderFee: 0,
            amountTotal: 0,
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            thousandsSeparator: null,
          },
          exchangeRate: 1,
          billingCurrency: {
            name: "USD",
            amountRaw: 0,
            crossBorderFee: 0,
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            thousandsSeparator: null,
            amountTotal: 0,
          },
        },
      },
      dateTime: "2023-02-26T00:53:22.254Z",
      postedDateTime: "2023-02-26T00:53:22.254Z",
      lastEventDateTime: "2023-02-26T00:53:23.979Z",
      splits: [
        {
          costCenter: {
            ID: {
              orgID: {
                Subtype: 4,
                Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
              },
              ID: {
                Subtype: 4,
                Data: "VzC5h8IxRD6/zZ2FVxSm2w==",
              },
            },
            name: "Company",
          },
          expenseType: {
            ID: {
              orgID: {
                Subtype: 4,
                Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
              },
              ID: {
                Subtype: 4,
                Data: "c7nGIOLFSCKAocKolxGTRQ==",
              },
            },
            name: "Dining & Meals",
          },
          purpose: null,
          notes: null,
          form: {
            ID: {
              Subtype: 4,
              Data: "9ovlE8vySqmHCmj8xFAwfg==",
            },
            version: "2022-11-16T23:35:32.028Z",
          },
          fields: {
            forex: {
              originatingCurrency: {
                name: "USD",
                amountRaw: 0,
                crossBorderFee: 0,
                amountTotal: 0,
                symbol: "$",
                namePlural: "US Dollars",
                decimalSeparator: null,
                thousandsSeparator: null,
              },
              exchangeRate: 1,
              billingCurrency: {
                name: "USD",
                amountRaw: 0,
                crossBorderFee: 0,
                symbol: "$",
                namePlural: "US Dollars",
                decimalSeparator: null,
                thousandsSeparator: null,
                amountTotal: 0,
              },
            },
          },
          ID: {
            Subtype: 4,
            Data: "QkFmkolAR+OS37fQm59CMA==",
          },
          amount: 0,
          isPersonal: false,
        },
      ],
      _meta: {
        alias: "stable",
        lastModified: 1677372804077,
        skip: false,
      },
      exportInfo: {
        errors: ["Test Error 2"],
        exportDateTime: "2020-05-15T18:33:14.681Z",
        status: "error",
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
          Data: "QkFmkolAR+OS37fQm59CMA==",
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
          lastModified: 1677372804669,
          skip: false,
        },
        _sequence: 2,
        events: [
          {
            timeStamp: "2023-02-26T00:53:22.763Z",
            type: "create",
            values: {
              amount: 7600,
              costCenterID: "5730b987-c231-443e-bfcd-9d855714a6db",
              expenseTypeID: "73b9c620-e2c5-4822-80a1-c2a897119345",
              merchant: {
                categoryCode: null,
                name: "Datacenter Pub and Grill",
                rawName: "Datacenter Pub and Grill",
                ID: null,
              },
              transactionID: null,
              user: {
                ID: "5bbe5d8f824acf48d70e6f1d",
                fullName: "SP 01 iOS Team",
              },
            },
          },
          {
            timeStamp: "2023-02-26T00:53:23.979Z",
            type: "update",
            values: {
              exportInfo: {
                errors: ["Test Error 2"],
                exportDateTime: "2020-05-15T18:33:14.681Z",
                status: "error",
              },
              amount: 0,
              fields: {
                forex: {
                  originatingCurrency: {
                    name: "USD",
                    amountRaw: 0,
                    crossBorderFee: 0,
                    amountTotal: 0,
                    symbol: "$",
                    namePlural: "US Dollars",
                    decimalSeparator: null,
                    thousandsSeparator: null,
                  },
                  exchangeRate: 1,
                  billingCurrency: {
                    name: "USD",
                    amountRaw: 0,
                    crossBorderFee: 0,
                    symbol: "$",
                    namePlural: "US Dollars",
                    decimalSeparator: null,
                    thousandsSeparator: null,
                    amountTotal: 0,
                  },
                },
              },
              user: {
                ID: "5bbe5d8f824acf48d70e6f1d",
                fullName: "SP 01 iOS Team",
              },
            },
          },
          {
            timeStamp: "2023-02-26T00:53:24.564Z",
            type: "update",
            values: {
              amount: 0,
              fields: {
                forex: {
                  originatingCurrency: {
                    name: "USD",
                    amountRaw: 0,
                    crossBorderFee: 0,
                    amountTotal: 0,
                    symbol: "$",
                    namePlural: "US Dollars",
                    decimalSeparator: null,
                    thousandsSeparator: null,
                  },
                  exchangeRate: 1,
                  billingCurrency: {
                    name: "USD",
                    amountRaw: 0,
                    crossBorderFee: 0,
                    symbol: "$",
                    namePlural: "US Dollars",
                    decimalSeparator: null,
                    thousandsSeparator: null,
                    amountTotal: 0,
                  },
                },
              },
              user: {
                ID: "5bbe5d8f824acf48d70e6f1d",
                fullName: "SP 01 iOS Team",
              },
            },
          },
        ],
        lastEventDateTime: "2023-02-26T00:53:24.564Z",
      },
      removedFields: [],
      truncatedArrays: [],
    },
  },
};

export default lastEventDateTime;
