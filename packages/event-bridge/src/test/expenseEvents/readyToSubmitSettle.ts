const readyToSubmitSettle = {
  version: "0",
  id: "dc57fa47-9004-44ba-e8a5-f77a60f9ba2e",
  "detail-type": "MongoDB Database Trigger for Center.Expense",
  source: "aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  account: "563373298995",
  time: "2023-03-20T09:49:09Z",
  region: "us-west-2",
  resources: [
    "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  ],
  detail: {
    _id: {
      _data:
        "8264182C15000000022B022C0100296E5A100492F6E010AA9C4BB6B6E4D65F1028869746465F696400465A4944005A100457FE83C943B34537B0CF1D470F9496F45A6F72674944005A10041DDE52A22C2649A0BF8109D6AA541F12000004",
    },
    operationType: "update",
    clusterTime: {
      T: 1679305749,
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
            Data: "ShBdIkSUToSHKRCILiW9lA==",
          },
        },
        name: "Sage-Marketing",
      },
      expenseType: {
        ID: {
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
          ID: {
            Subtype: 4,
            Data: "3e0GuBeUR4+KFcfeSSr3NA==",
          },
        },
        name: "Checking",
      },
      form: {
        ID: {
          Subtype: 4,
          Data: "9pjVXU2PTHCp4lRoFTZrEg==",
        },
        version: "2023-03-01T06:03:54.575Z",
      },
      ID: {
        Subtype: 4,
        Data: "V/6DyUOzRTewzx1HD5SW9A==",
      },
      amount: 102,
      isPersonal: false,
    },
    fullDocument: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "V/6DyUOzRTewzx1HD5SW9A==",
        },
        orgID: {
          Subtype: 4,
          Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
        },
      },
      isOOP: false,
      isMileage: false,
      hasReceipts: false,
      requiresAttention: false,
      currencyCode: "USD",
      amount: 102,
      events: [
        {
          timeStamp: "2023-03-18T22:09:52.406Z",
          type: "create",
          values: {
            merchant: {
              name: "CENTER ID",
              categoryCode: "5734",
              ID: "08f0219c-88dc-4ae2-b975-ceaa5d4f84d7",
              rawName: "CENTER ID              +14254548520  WA",
            },
            amount: 102,
            expenseTypeID: "dded06b8-1794-478f-8a15-c7de492af734",
            costCenterID: "4a105d22-4494-4e84-8729-10882e25bd94",
            user: {
              fullName: "Vadim Spender O'Six Android Only",
              ID: "5f033c660f9b7b00138749c0",
            },
            transactionID: "04HHXLV646",
          },
        },
        {
          timeStamp: "2023-03-18T22:09:54.566Z",
          type: "update",
          values: {
            approvers: [
              {
                userFullName: "undefined undefined",
                dateTime: "2023-03-18T22:09:54.560Z",
                userID: "5f6e2da2263df60075d111cd",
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
          timeStamp: "2023-03-20T09:49:07.027Z",
          type: "settle",
          values: {
            ID: "57fe83c9-43b3-4537-b0cf-1d470f9496f4",
            postedDateTime: "2023-03-20T09:06:29.000Z",
            merchantRawName: "CENTER ID              +14254548520  WA",
            transactionInfo: {
              id: "326L43G4V6|04HHXLV646|596954|POST|N|2023-03-20|04:06:29|102",
              type: 3,
              amount: 102,
              responseCode: "00",
              fingerprint:
                "UE9TVHw1OTY5NTR8MS4wMnwxLjAyfDA0SEhYTFY2NDZ8TnwyMDIzLTAzLTIwIDA0OjA2OjI5LjM1MDk0OHwyMDIzLTAzLTE4IDE3OjA5OjQ1LjMwMDA4MXwzMjZMNDNHNFY2fE5ISVhFMkhNVUM4TVZLSA==",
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
          ID: "5f033c660f9b7b00138749c0",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "Vadim Spender O'Six Android Only",
      },
      areSplitsInDraft: false,
      notReadyToSubmitReason: null,
      isTransactionSettled: true,
      receiptAffidavit: false,
      costCenterID: "4a105d22-4494-4e84-8729-10882e25bd94",
      expenseTypeID: "dded06b8-1794-478f-8a15-c7de492af734",
      _sequence: 2,
      transactionID: "04HHXLV646",
      card: {
        type: "credit",
        last4: "5587",
        referenceID: "326L43G4V6",
      },
      transactionData: {
        entryDescription: "UNKNOWN",
        deviceType: "10",
        acquirerID: "019517",
        cardPresence: "Card not Present",
      },
      status: "readyToSubmit",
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
      costCenterName: "Sage-Marketing",
      expenseTypeName: "Checking",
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
          id: "326L43G4V6|04HHXLV646|596954|AUTHORIZATION|N|2023-03-18|17:09:45|102",
          fingerprint:
            "QVVUSE9SSVpBVElPTnw1OTY5NTR8MS4wMnwwfDA0SEhYTFY2NDZ8TnwyMDIzLTAzLTE4IDE3OjA5OjQ1LjMzNDE2OHwyMDIzLTAzLTE4IDE3OjA5OjQ1LjMwMDA4MXwzMjZMNDNHNFY2fE5ISVhFMkhNVUM4TVZLSA==",
          approvalCode: 596954,
          dateTime: "2023-03-18T17:09:45Z",
          idMatchNumber: "04HHXLV646",
        },
        {
          amount: 102,
          type: "Posted",
          id: "326L43G4V6|04HHXLV646|596954|POST|N|2023-03-20|04:06:29|102",
          fingerprint:
            "UE9TVHw1OTY5NTR8MS4wMnwxLjAyfDA0SEhYTFY2NDZ8TnwyMDIzLTAzLTIwIDA0OjA2OjI5LjM1MDk0OHwyMDIzLTAzLTE4IDE3OjA5OjQ1LjMwMDA4MXwzMjZMNDNHNFY2fE5ISVhFMkhNVUM4TVZLSA==",
          approvalCode: 596954,
          dateTime: "2023-03-20T04:06:29Z",
          idMatchNumber: "04HHXLV646",
        },
      ],
      receiptMetadata: [],
      dateTime: "2023-03-18T22:09:45Z",
      postedDateTime: "2023-03-20T09:06:29Z",
      lastEventDateTime: "2023-03-20T09:49:07.027Z",
      _meta: {
        alias: "stable",
        lastModified: 1679305749464,
        skip: false,
      },
      approvers: [
        {
          dateTime: "2023-03-18T22:09:54.56Z",
          status: "conditional",
          fromPolicy: false,
          user: {
            userID: {
              ID: "5f6e2da2263df60075d111cd",
              orgID: {
                Subtype: 4,
                Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
              },
            },
            name: "A One User",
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
      dateTime: "2023-03-18T22:09:45Z",
      _meta: {
        alias: "stable",
        lastModified: 1679177395644,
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
              Data: "ShBdIkSUToSHKRCILiW9lA==",
            },
          },
          name: "Sage-Marketing",
        },
        expenseType: {
          ID: {
            orgID: {
              Subtype: 4,
              Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
            },
            ID: {
              Subtype: 4,
              Data: "3e0GuBeUR4+KFcfeSSr3NA==",
            },
          },
          name: "Checking",
        },
        form: {
          ID: {
            Subtype: 4,
            Data: "9pjVXU2PTHCp4lRoFTZrEg==",
          },
          version: "2023-03-01T06:03:54.575Z",
        },
        ID: {
          Subtype: 4,
          Data: "V/6DyUOzRTewzx1HD5SW9A==",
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
          Data: "V/6DyUOzRTewzx1HD5SW9A==",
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
          lastModified: 1679305749464,
          skip: false,
        },
        _sequence: 2,
        lastEventDateTime: "2023-03-20T09:49:07.027Z",
        status: "readyToSubmit",
        events: [
          {
            timeStamp: "2023-03-20T09:49:07.027Z",
            type: "settle",
            values: {
              ID: "57fe83c9-43b3-4537-b0cf-1d470f9496f4",
              postedDateTime: "2023-03-20T09:06:29.000Z",
              merchantRawName: "CENTER ID              +14254548520  WA",
              transactionInfo: {
                id: "326L43G4V6|04HHXLV646|596954|POST|N|2023-03-20|04:06:29|102",
                type: 3,
                amount: 102,
                responseCode: "00",
                fingerprint:
                  "UE9TVHw1OTY5NTR8MS4wMnwxLjAyfDA0SEhYTFY2NDZ8TnwyMDIzLTAzLTIwIDA0OjA2OjI5LjM1MDk0OHwyMDIzLTAzLTE4IDE3OjA5OjQ1LjMwMDA4MXwzMjZMNDNHNFY2fE5ISVhFMkhNVUM4TVZLSA==",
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

export default readyToSubmitSettle;
