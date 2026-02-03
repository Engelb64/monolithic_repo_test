const exportInfo = {
  version: "0",
  id: "f28a6add-c2d8-1f1a-2df2-b1e24eeb772c",
  "detail-type": "MongoDB Database Trigger for Center.Expense",
  source: "aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  account: "563373298995",
  time: "2023-03-20T12:56:11Z",
  region: "us-west-2",
  resources: [
    "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  ],
  detail: {
    _id: {
      _data:
        "82641857EB000000022B022C0100296E5A100492F6E010AA9C4BB6B6E4D65F1028869746465F696400465A4944005A1004814EE560C4BD43B1970D09B0B2A7F3415A6F72674944005A1004DECF542FCBDA4BE3812062FDC4CE793F000004",
    },
    operationType: "update",
    clusterTime: {
      T: 1679316971,
      I: 2,
    },
    fullDocumentFirstSplit: {
      attendees: [
        {
          firstName: "Joe",
          lastName: "",
        },
        {
          firstName: "Jane",
          lastName: " ",
        },
        {
          firstName: "",
          lastName: "X",
        },
      ],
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
      purpose: "I updated the business purpose!",
      notes:
        "https://www.google.com/maps/dir/H-MART+USA+Bellevue,+North+Gibson+Road,+Bell,+NV/H-MART+of+Belleveue,+261+Auto+Mall+Dr,+Henderson,+NV+89014/@36.0516654,-115.0307872,16z/data=!3m1!4b1!4m14!4m13!1m5!1m1!1s0x80c8d0e1899bda75:0x8851c2d7a51966c1!2m2!1d-115.0282875!2d36.0547733!1m5!1m1!1s0x80c8d118f41ac8d7:0x67c986afbd2e0f05!2m2!1d-115.0345788!2d36.0468732!3e0?hl=en&authuser=0",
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
        Data: "gU7lYMS9Q7GXDQmwsqfzQQ==",
      },
      amount: 0,
      isPersonal: false,
    },
    fullDocument: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "gU7lYMS9Q7GXDQmwsqfzQQ==",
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
          timeStamp: "2023-03-20T12:56:00.671Z",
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
          timeStamp: "2023-03-20T12:56:02.282Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 8"],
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
          timeStamp: "2023-03-20T12:56:02.840Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 4"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
          timeStamp: "2023-03-20T12:56:03.526Z",
          type: "update",
          values: {
            notes:
              "https://www.google.com/maps/dir/H-MART+USA+Bellevue,+North+Gibson+Road,+Bell,+NV/H-MART+of+Belleveue,+261+Auto+Mall+Dr,+Henderson,+NV+89014/@36.0516654,-115.0307872,16z/data=!3m1!4b1!4m14!4m13!1m5!1m1!1s0x80c8d0e1899bda75:0x8851c2d7a51966c1!2m2!1d-115.0282875!2d36.0547733!1m5!1m1!1s0x80c8d118f41ac8d7:0x67c986afbd2e0f05!2m2!1d-115.0345788!2d36.0468732!3e0?hl=en&authuser=0",
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
          timeStamp: "2023-03-20T12:56:04.050Z",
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
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
          timeStamp: "2023-03-20T12:56:04.494Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 0"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
          timeStamp: "2023-03-20T12:56:04.915Z",
          type: "update",
          values: {
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
          timeStamp: "2023-03-20T12:56:07.945Z",
          type: "update",
          values: {
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
              },
            },
            purpose: "I updated the business purpose!",
            user: {
              ID: "5bbe5d8f824acf48d70e6f1d",
              fullName: "SP 01 iOS Team",
            },
          },
        },
        {
          timeStamp: "2023-03-20T12:56:08.380Z",
          type: "update",
          values: {
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
              },
            },
            attendees: [
              {
                firstName: "Joe",
                lastName: "",
              },
              {
                firstName: "Jane",
                lastName: " ",
              },
              {
                firstName: "",
                lastName: "X",
              },
            ],
            user: {
              ID: "5bbe5d8f824acf48d70e6f1d",
              fullName: "SP 01 iOS Team",
            },
          },
        },
        {
          timeStamp: "2023-03-20T12:56:08.784Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 1"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
          timeStamp: "2023-03-20T12:56:09.306Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 3"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
          timeStamp: "2023-03-20T12:56:09.705Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 7"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
          timeStamp: "2023-03-20T12:56:10.301Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 6"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
          timeStamp: "2023-03-20T12:56:10.749Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 9"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
          timeStamp: "2023-03-20T12:56:11.241Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 5"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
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
      _sequence: 14,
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
      dateTime: "2023-03-20T12:56:00.199Z",
      postedDateTime: "2023-03-20T12:56:00.199Z",
      lastEventDateTime: "2023-03-20T12:56:11.241Z",
      _meta: {
        alias: "stable",
        lastModified: 1679316971483,
        skip: false,
      },
      exportInfo: {
        errors: ["Test Error 5"],
        exportDateTime: "2020-05-15T18:33:14.681Z",
        status: "error",
      },
    },
    fullDocumentBeforeChange: {
      amount: 0,
      merchant: {
        ID: null,
        name: "Datacenter Pub and Grill",
        rawName: "Datacenter Pub and Grill",
        logoUri: null,
        categoryCode: null,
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
      dateTime: "2023-03-20T12:56:00.199Z",
      _meta: {
        alias: "stable",
        lastModified: 1679316970932,
        skip: false,
      },
      firstSplit: {
        attendees: [
          {
            firstName: "Joe",
            lastName: "",
          },
          {
            firstName: "Jane",
            lastName: " ",
          },
          {
            firstName: "",
            lastName: "X",
          },
        ],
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
        purpose: "I updated the business purpose!",
        notes:
          "https://www.google.com/maps/dir/H-MART+USA+Bellevue,+North+Gibson+Road,+Bell,+NV/H-MART+of+Belleveue,+261+Auto+Mall+Dr,+Henderson,+NV+89014/@36.0516654,-115.0307872,16z/data=!3m1!4b1!4m14!4m13!1m5!1m1!1s0x80c8d0e1899bda75:0x8851c2d7a51966c1!2m2!1d-115.0282875!2d36.0547733!1m5!1m1!1s0x80c8d118f41ac8d7:0x67c986afbd2e0f05!2m2!1d-115.0345788!2d36.0468732!3e0?hl=en&authuser=0",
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
          Data: "gU7lYMS9Q7GXDQmwsqfzQQ==",
        },
        amount: 0,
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
          Data: "gU7lYMS9Q7GXDQmwsqfzQQ==",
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
          lastModified: 1679316971483,
          skip: false,
        },
        _sequence: 14,
        exportInfo: {
          errors: ["Test Error 5"],
          exportDateTime: "2020-05-15T18:33:14.681Z",
          status: "error",
        },
        lastEventDateTime: "2023-03-20T12:56:11.241Z",
        lastEvent: {
          timeStamp: "2023-03-20T12:56:11.241Z",
          type: "update",
          values: {
            exportInfo: {
              errors: ["Test Error 5"],
              exportDateTime: "2020-05-15T18:33:14.681Z",
              status: "error",
            },
            amount: 0,
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
              },
            },
            user: {
              ID: "5bbe5d8f824acf48d70e6f1d",
              fullName: "SP 01 iOS Team",
            },
          },
        },
      },
    },
  },
};

export default exportInfo;
