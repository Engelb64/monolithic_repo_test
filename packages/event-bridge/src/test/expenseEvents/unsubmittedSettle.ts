const unsubmittedSettle = {
  version: "0",
  id: "ba7a1fbf-cf01-fa76-96ab-ed8ad5f33c8b",
  "detail-type": "MongoDB Database Trigger for Center.Expense",
  source: "aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  account: "563373298995",
  time: "2023-03-20T11:11:41Z",
  region: "us-west-2",
  resources: [
    "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  ],
  detail: {
    _id: {
      _data:
        "8264183F6D000000022B022C0100296E5A100492F6E010AA9C4BB6B6E4D65F1028869746465F696400465A4944005A10048E3ED2BE05AA469FBB7E70DDADFA2C445A6F72674944005A1004A0A151E443B64C7EAF104F9A31A5F874000004",
    },
    operationType: "update",
    clusterTime: {
      T: 1679310701,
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
            Data: "bBTj0DSASmC7BvyuQy1FtA==",
          },
        },
        name: "iOS",
      },
      expenseType: {
        ID: {
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
          ID: {
            Subtype: 4,
            Data: "8xcM33yiQdSiboQC8wCPsA==",
          },
        },
        name: "Supplies & Materials",
      },
      form: {
        ID: {
          Subtype: 4,
          Data: "zT4j5hqgQXKPOd87por7tA==",
        },
        version: "2022-11-16T23:35:29.756Z",
      },
      customFields: [
        {
          fieldID: "2630f092-12bf-4021-9c3f-75eb1134246c",
          valueID: "8b4982ff-df8d-43db-b185-886ceaadd809",
          value: "Sonics",
          property: "generalFormCustomListField_2630f092-12bf-4021-9c3f-75eb1134246c",
        },
      ],
      ID: {
        Subtype: 4,
        Data: "jj7SvgWqRp+7fnDdrfosRA==",
      },
      amount: 102,
      isPersonal: false,
    },
    fullDocument: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "jj7SvgWqRp+7fnDdrfosRA==",
        },
        orgID: {
          Subtype: 4,
          Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
        },
      },
      isOOP: false,
      isMileage: false,
      hasReceipts: false,
      requiresAttention: true,
      currencyCode: "USD",
      amount: 102,
      events: [
        {
          timeStamp: "2023-03-19T17:34:34.147Z",
          type: "create",
          values: {
            merchant: {
              name: "CENTER ID",
              categoryCode: "5734",
              ID: "08f0219c-88dc-4ae2-b975-ceaa5d4f84d7",
              rawName: "CENTER ID              +14254548520  WA",
            },
            amount: 102,
            expenseTypeID: "f3170cdf-7ca2-41d4-a26e-8402f3008fb0",
            costCenterID: "6c14e3d0-3480-4a60-bb06-fcae432d45b4",
            user: {
              fullName: "Vadim Spender",
              ID: "5fd00c359adce7006acbec2f",
            },
            transactionID: "04HHXM1LL2",
          },
        },
        {
          timeStamp: "2023-03-19T17:34:35.052Z",
          type: "update",
          values: {
            approvers: [
              {
                userFullName: "undefined undefined",
                dateTime: "2023-03-19T17:34:35.045Z",
                userID: "5fff33e9d65ef60069e407d5",
                status: "conditional",
              },
              {
                userFullName: "Eugene Approver",
                dateTime: "2023-03-19T17:34:35.045Z",
                userID: "5fbdacfde2e04d006e78e1d2",
                status: "conditional",
              },
            ],
            user: {
              fullName: "synthesized user",
              ID: "synthetic-user-id",
            },
          },
        },
        {
          timeStamp: "2023-03-20T11:11:40.715Z",
          type: "settle",
          values: {
            ID: "8e3ed2be-05aa-469f-bb7e-70ddadfa2c44",
            postedDateTime: "2023-03-20T09:39:43.000Z",
            merchantRawName: "CENTER ID              +14254548520  WA",
            transactionInfo: {
              id: "332M22G6T7|04HHXM1LL2|700016|POST|N|2023-03-20|04:39:43|102",
              type: 3,
              amount: 102,
              responseCode: "00",
              fingerprint:
                "UE9TVHw3MDAwMTZ8MS4wMnwxLjAyfDA0SEhYTTFMTDJ8TnwyMDIzLTAzLTIwIDA0OjM5OjQzLjgyMDM3OXwyMDIzLTAzLTE5IDEyOjM0OjIzLjEwNjM4M3wzMzJNMjJHNlQ3fE5ISVhFMkhNVUM4TVZLSA==",
            },
            transactionData: {
              cardPresence: "Card not Present",
              entryDescription: "UNKNOWN",
              deviceType: "10",
              acquirerID: "019517",
            },
            merchant: null,
            merchantData: {
              name: "CENTER ID",
              location: "+14254548520  WA",
              code: "NHIXE2HMUC8MVKH",
              addressLine1: "500 108TH AVE NESUITE 2150",
              addressLine2: null,
              city: "BELLEVUE",
              state: "WA",
              zip: "98004",
            },
          },
        },
      ],
      user: {
        userID: {
          ID: "5fd00c359adce7006acbec2f",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "Vadim Spender",
      },
      areSplitsInDraft: false,
      notReadyToSubmitReason:
        "notes is required but has NOT been provided., attendees is required but has NOT been provided.",
      isTransactionSettled: true,
      receiptAffidavit: false,
      costCenterID: "6c14e3d0-3480-4a60-bb06-fcae432d45b4",
      expenseTypeID: "f3170cdf-7ca2-41d4-a26e-8402f3008fb0",
      _sequence: 2,
      transactionID: "04HHXM1LL2",
      card: {
        type: "credit",
        last4: "5554",
        referenceID: "332M22G6T7",
      },
      transactionData: {
        entryDescription: "UNKNOWN",
        deviceType: "10",
        acquirerID: "019517",
        cardPresence: "Card not Present",
      },
      status: "unsubmitted",
      merchantData: {
        zip: "98004",
        code: "NHIXE2HMUC8MVKH",
        city: "BELLEVUE",
        name: "CENTER ID",
        addressLine1: "500 108TH AVE NESUITE 2150",
        location: "+14254548520  WA",
        addressLine2: null,
        state: "WA",
      },
      costCenterName: "iOS",
      expenseTypeName: "Supplies & Materials",
      merchant: {
        ID: "08f0219c-88dc-4ae2-b975-ceaa5d4f84d7",
        name: "CENTER ID",
        rawName: "CENTER ID              +14254548520  WA",
        logoUri: null,
        categoryCode: "5734",
      },
      relatedTransactions: [
        {
          amount: 102,
          type: "Authorized",
          id: "332M22G6T7|04HHXM1LL2|700016|AUTHORIZATION|N|2023-03-19|12:34:23|102",
          fingerprint:
            "QVVUSE9SSVpBVElPTnw3MDAwMTZ8MS4wMnwwfDA0SEhYTTFMTDJ8TnwyMDIzLTAzLTE5IDEyOjM0OjIzLjEzNzg4N3wyMDIzLTAzLTE5IDEyOjM0OjIzLjEwNjM4M3wzMzJNMjJHNlQ3fE5ISVhFMkhNVUM4TVZLSA==",
          approvalCode: 700016,
          dateTime: "2023-03-19T12:34:23Z",
          idMatchNumber: "04HHXM1LL2",
        },
        {
          amount: 102,
          type: "Posted",
          id: "332M22G6T7|04HHXM1LL2|700016|POST|N|2023-03-20|04:39:43|102",
          fingerprint:
            "UE9TVHw3MDAwMTZ8MS4wMnwxLjAyfDA0SEhYTTFMTDJ8TnwyMDIzLTAzLTIwIDA0OjM5OjQzLjgyMDM3OXwyMDIzLTAzLTE5IDEyOjM0OjIzLjEwNjM4M3wzMzJNMjJHNlQ3fE5ISVhFMkhNVUM4TVZLSA==",
          approvalCode: 700016,
          dateTime: "2023-03-20T04:39:43Z",
          idMatchNumber: "04HHXM1LL2",
        },
      ],
      receiptMetadata: [],
      dateTime: "2023-03-19T17:34:23Z",
      postedDateTime: "2023-03-20T09:39:43Z",
      lastEventDateTime: "2023-03-20T11:11:40.715Z",
      _meta: {
        alias: "stable",
        lastModified: 1679310701567,
        skip: false,
      },
      approvers: [
        {
          dateTime: "2023-03-19T17:34:35.045Z",
          status: "conditional",
          fromPolicy: false,
          user: {
            userID: {
              ID: "5fff33e9d65ef60069e407d5",
              orgID: {
                Subtype: 4,
                Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
              },
            },
            name: "Arjug dfgfdsgfffg",
          },
        },
        {
          dateTime: "2023-03-19T17:34:35.045Z",
          status: "conditional",
          fromPolicy: false,
          user: {
            userID: {
              ID: "5fbdacfde2e04d006e78e1d2",
              orgID: {
                Subtype: 4,
                Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
              },
            },
            name: "Eugene Approver",
          },
        },
      ],
    },
    fullDocumentBeforeChange: {
      amount: 102,
      merchant: {
        ID: "08f0219c-88dc-4ae2-b975-ceaa5d4f84d7",
        name: "CENTER ID",
        rawName: "CENTER ID              +14254548520  WA",
        logoUri: null,
        categoryCode: "5734",
      },
      dateTime: "2023-03-19T17:34:23Z",
      _meta: {
        alias: "stable",
        lastModified: 1679247275376,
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
              Data: "bBTj0DSASmC7BvyuQy1FtA==",
            },
          },
          name: "iOS",
        },
        expenseType: {
          ID: {
            orgID: {
              Subtype: 4,
              Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
            },
            ID: {
              Subtype: 4,
              Data: "8xcM33yiQdSiboQC8wCPsA==",
            },
          },
          name: "Supplies & Materials",
        },
        form: {
          ID: {
            Subtype: 4,
            Data: "zT4j5hqgQXKPOd87por7tA==",
          },
          version: "2022-11-16T23:35:29.756Z",
        },
        customFields: [
          {
            fieldID: "2630f092-12bf-4021-9c3f-75eb1134246c",
            valueID: "8b4982ff-df8d-43db-b185-886ceaadd809",
            value: "Sonics",
            property: "generalFormCustomListField_2630f092-12bf-4021-9c3f-75eb1134246c",
          },
        ],
        ID: {
          Subtype: 4,
          Data: "jj7SvgWqRp+7fnDdrfosRA==",
        },
        amount: 102,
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
          Data: "jj7SvgWqRp+7fnDdrfosRA==",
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
          lastModified: 1679310701567,
          skip: false,
        },
        _sequence: 2,
        lastEventDateTime: "2023-03-20T11:11:40.715Z",
        status: "unsubmitted",
        events: [
          {
            timeStamp: "2023-03-20T11:11:40.715Z",
            type: "settle",
            values: {
              ID: "8e3ed2be-05aa-469f-bb7e-70ddadfa2c44",
              postedDateTime: "2023-03-20T09:39:43.000Z",
              merchantRawName: "CENTER ID              +14254548520  WA",
              transactionInfo: {
                id: "332M22G6T7|04HHXM1LL2|700016|POST|N|2023-03-20|04:39:43|102",
                type: 3,
                amount: 102,
                responseCode: "00",
                fingerprint:
                  "UE9TVHw3MDAwMTZ8MS4wMnwxLjAyfDA0SEhYTTFMTDJ8TnwyMDIzLTAzLTIwIDA0OjM5OjQzLjgyMDM3OXwyMDIzLTAzLTE5IDEyOjM0OjIzLjEwNjM4M3wzMzJNMjJHNlQ3fE5ISVhFMkhNVUM4TVZLSA==",
              },
              transactionData: {
                cardPresence: "Card not Present",
                entryDescription: "UNKNOWN",
                deviceType: "10",
                acquirerID: "019517",
              },
              merchant: null,
              merchantData: {
                name: "CENTER ID",
                location: "+14254548520  WA",
                code: "NHIXE2HMUC8MVKH",
                addressLine1: "500 108TH AVE NESUITE 2150",
                addressLine2: null,
                city: "BELLEVUE",
                state: "WA",
                zip: "98004",
              },
            },
          },
        ],
      },
    },
  },
};

export default unsubmittedSettle;
