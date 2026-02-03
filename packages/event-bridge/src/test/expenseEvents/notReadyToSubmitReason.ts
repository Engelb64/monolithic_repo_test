export default {
  version: "0",
  id: "4c27837a-f602-14fe-02f3-74bb2c4ce811",
  "detail-type": "MongoDB Database Trigger for Center.Expense",
  source: "aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  account: "563373298995",
  time: "2023-03-30T10:41:57Z",
  region: "us-west-2",
  resources: [
    "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  ],
  detail: {
    _id: {
      _data:
        "8264256775000000022B022C0100296E5A100492F6E010AA9C4BB6B6E4D65F1028869746465F696400465A4944005A1004E2E58FB7E78A4CF69116DE58566C04605A6F72674944005A10040914BA5D397448158942BF1074B60C6D000004",
    },
    operationType: "update",
    clusterTime: {
      T: 1680172917,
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
            Data: "YNaMkPNxTk2Q9PpoSHsuZQ==",
          },
        },
        name: "Demo Org",
      },
      purpose: "",
      notes: "",
      flags: [],
      form: {
        ID: {
          Subtype: 4,
          Data: "8ksCsPSkQCq71Foq3SkV7g==",
        },
        version: "2023-03-13T20:29:46.964Z",
      },
      ID: {
        Subtype: 4,
        Data: "4uWPt+eKTPaRFt5YVmwEYA==",
      },
      amount: 30000,
      isPersonal: true,
    },
    fullDocument: {
      _id: {
        ID: {
          Subtype: 4,
          Data: "4uWPt+eKTPaRFt5YVmwEYA==",
        },
        orgID: {
          Subtype: 4,
          Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
        },
      },
      isOOP: false,
      isMileage: false,
      hasReceipts: true,
      requiresAttention: true,
      currencyCode: "USD",
      amount: 30000,
      events: [
        {
          timeStamp: "2023-03-30T10:19:10.636Z",
          type: "create",
          values: {
            amount: 30000,
            costCenterID: "60d68c90-f371-4e4d-90f4-fa68487b2e65",
            expenseTypeID: null,
            merchant: {
              categoryCode: "101",
              name: "30 MAR 2",
              rawName: "30 Mar 2",
              ID: "be048e0b-73e6-486f-bcd7-bd2d64290ba0",
            },
            transactionID: "UTL1B0FGSNR",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:19:12.514Z",
          type: "addFlag",
          values: {
            ID: "e2e58fb7-e78a-4cf6-9116-de58566c0460",
            flag: [
              {
                description: "This expense is missing a receipt",
                ID: "422cc162-6778-402f-b96f-be09b88464ef",
                title: "Receipt Missing",
                type: "amountExceedsPolicy",
                group: {
                  name: "Policy Violation",
                  type: "policyViolation",
                },
                source: "policy",
              },
            ],
          },
        },
        {
          timeStamp: "2023-03-30T10:19:12.514Z",
          type: "update",
          values: {
            approvers: [
              {
                userID: "60ec6ef0766be60069f84891",
                userFullName: "Approver Two",
                status: "conditional",
                dateTime: "2023-03-30T10:19:12.504Z",
              },
              {
                userID: "60db2f776cd4810069d0b4e0",
                userFullName: "Finance Manager",
                status: "conditional",
                dateTime: "2023-03-30T10:19:12.504Z",
              },
              {
                userID: "60ed8f9b885a9700717ae79a",
                userFullName: "Approver Three",
                status: "conditional",
                dateTime: "2023-03-30T10:19:12.504Z",
              },
            ],
            user: {
              ID: "synthetic-user-id",
              fullName: "synthesized user",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:20:39.471Z",
          type: "update",
          values: {
            hasReceipts: true,
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:20:40.043Z",
          type: "removeFlag",
          values: {
            ID: "e2e58fb7-e78a-4cf6-9116-de58566c0460",
            flagID: ["422cc162-6778-402f-b96f-be09b88464ef"],
          },
        },
        {
          timeStamp: "2023-03-30T10:39:29.432Z",
          type: "update",
          values: {
            policyID: "f24b02b0-f4a4-402a-bbd4-5a2add2915ee",
            isPersonal: true,
            paymentType: "Personal",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:39:54.113Z",
          type: "update",
          values: {
            policyID: "83a14e88-0009-49dd-a542-5cb7c4aa824b",
            isPersonal: false,
            paymentType: "Card",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:40:06.464Z",
          type: "update",
          values: {
            policyID: "f24b02b0-f4a4-402a-bbd4-5a2add2915ee",
            isPersonal: true,
            paymentType: "Personal",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:40:11.760Z",
          type: "update",
          values: {
            hasSplits: true,
            hasPersonalSplits: false,
            isPersonal: false,
            lastSplitsUpdatedDateTime: "2023-03-30T10:40:12.835Z",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:40:40.071Z",
          type: "update",
          values: {
            hasPersonalSplits: true,
            policyID: "83a14e88-0009-49dd-a542-5cb7c4aa824b",
            lastSplitsUpdatedDateTime: "2023-03-30T10:40:40.153Z",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:40:46.006Z",
          type: "update",
          values: {
            hasPersonalSplits: false,
            policyID: "83a14e88-0009-49dd-a542-5cb7c4aa824b",
            lastSplitsUpdatedDateTime: "2023-03-30T10:40:46.088Z",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:40:51.894Z",
          type: "update",
          values: {
            hasSplits: false,
            policyID: "83a14e88-0009-49dd-a542-5cb7c4aa824b",
            lastSplitsUpdatedDateTime: "2023-03-30T10:40:52.916Z",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:41:29.230Z",
          type: "update",
          values: {
            policyID: "f24b02b0-f4a4-402a-bbd4-5a2add2915ee",
            isPersonal: true,
            paymentType: "Personal",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:41:36.341Z",
          type: "update",
          values: {
            policyID: "83a14e88-0009-49dd-a542-5cb7c4aa824b",
            isPersonal: false,
            paymentType: "Card",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
        {
          timeStamp: "2023-03-30T10:41:57.854Z",
          type: "update",
          values: {
            policyID: "f24b02b0-f4a4-402a-bbd4-5a2add2915ee",
            isPersonal: true,
            paymentType: "Personal",
            user: {
              ID: "60e85c44f090cb00683eb7a0",
              fullName: "Spender One",
            },
          },
        },
      ],
      user: {
        userID: {
          ID: "60e85c44f090cb00683eb7a0",
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
        },
        name: "Spender One",
      },
      areSplitsInDraft: true,
      notReadyToSubmitReason:
        "expenseTypeID is required but has NOT been provided., attendees is required but has NOT been provided., notes is required but has NOT been provided.",
      isTransactionSettled: true,
      receiptAffidavit: false,
      costCenterID: "60d68c90-f371-4e4d-90f4-fa68487b2e65",
      expenseTypeID: null,
      _sequence: 13,
      transactionID: "UTL1B0FGSNR",
      card: {
        type: "credit",
        referenceID: "349C77Y3K2",
        last4: "2963",
      },
      transactionData: {
        cardPresence: "Card Present",
        entryDescription: "SYNTHETIC",
        deviceType: "80",
        acquirerID: "SYNTHETIC",
      },
      status: "unsubmitted",
      merchantData: {
        name: "30 Mar 2",
        location: "",
        code: "670238131",
        addressLine1: "address line 1",
        addressLine2: "address line 2",
        city: "SEATTLE",
        state: "WA",
        zip: "85034-3802",
      },
      costCenterName: "Demo Org",
      merchant: {
        ID: "be048e0b-73e6-486f-bcd7-bd2d64290ba0",
        name: "30 MAR 2",
        rawName: "30 Mar 2",
        logoUri: null,
        categoryCode: "101",
      },
      relatedTransactions: [
        {
          amount: 30000,
          type: "Posted",
          id: "349C77Y3K2|UTL1B0FGSNR|123456|POST|N|2023-03-30|5:19:7|30000",
          fingerprint:
            "UE9TVHwxMjM0NTZ8MzAwfDMwMHxVVEwxQjBGR1NOUnxOfDIwMjMtMDMtMzAgNToxOTo3fDIwMjMtMDMtMzAgNToxOTo3fDM0OUM3N1kzSzJ8NjcwMjM4MTMx",
          approvalCode: 123456,
          dateTime: "2023-03-30T05:19:07Z",
          idMatchNumber: "UTL1B0FGSNR",
        },
      ],
      receiptMetadata: [],
      dateTime: "2023-03-30T10:19:07Z",
      postedDateTime: "2023-03-30T10:19:07Z",
      lastEventDateTime: "2023-03-30T10:41:57.854Z",
      _meta: {
        alias: "stable",
        lastModified: 1680172917970,
        skip: false,
      },
      approvers: [
        {
          dateTime: "2023-03-30T10:19:12.504Z",
          status: "conditional",
          fromPolicy: false,
          user: {
            userID: {
              ID: "60ec6ef0766be60069f84891",
              orgID: {
                Subtype: 4,
                Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
              },
            },
            name: "Approver Two",
          },
        },
        {
          dateTime: "2023-03-30T10:19:12.504Z",
          status: "conditional",
          fromPolicy: false,
          user: {
            userID: {
              ID: "60db2f776cd4810069d0b4e0",
              orgID: {
                Subtype: 4,
                Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
              },
            },
            name: "Finance Manager",
          },
        },
        {
          dateTime: "2023-03-30T10:19:12.504Z",
          status: "conditional",
          fromPolicy: false,
          user: {
            userID: {
              ID: "60ed8f9b885a9700717ae79a",
              orgID: {
                Subtype: 4,
                Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
              },
            },
            name: "Approver Three",
          },
        },
      ],
      expenseTypeName: null,
      flags: [],
      attendees: null,
      notes: "",
      purpose: "",
    },
    fullDocumentBeforeChange: {
      amount: 30000,
      merchant: {
        ID: "be048e0b-73e6-486f-bcd7-bd2d64290ba0",
        name: "30 MAR 2",
        rawName: "30 Mar 2",
        logoUri: null,
        categoryCode: "101",
      },
      dateTime: "2023-03-30T10:19:07Z",
      _meta: {
        alias: "stable",
        lastModified: 1680172896472,
        skip: false,
      },
      flags: [],
      firstSplit: {
        costCenter: {
          ID: {
            orgID: {
              Subtype: 4,
              Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
            },
            ID: {
              Subtype: 4,
              Data: "YNaMkPNxTk2Q9PpoSHsuZQ==",
            },
          },
          name: "Demo Org",
        },
        purpose: "",
        notes: "",
        flags: [],
        form: {
          ID: {
            Subtype: 4,
            Data: "g6FOiAAJSd2lQly3xKqCSw==",
          },
          version: "2023-03-28T16:37:04.215Z",
        },
        ID: {
          Subtype: 4,
          Data: "4uWPt+eKTPaRFt5YVmwEYA==",
        },
        amount: 30000,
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
          Data: "4uWPt+eKTPaRFt5YVmwEYA==",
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
          lastModified: 1680172917970,
          skip: false,
        },
        _sequence: 13,
        lastEventDateTime: "2023-03-30T10:41:57.854Z",
        notReadyToSubmitReason:
          "expenseTypeID is required but has NOT been provided., attendees is required but has NOT been provided., notes is required but has NOT been provided.",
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
                  Data: "YNaMkPNxTk2Q9PpoSHsuZQ==",
                },
              },
              name: "Demo Org",
            },
            purpose: "",
            notes: "",
            flags: [],
            form: {
              ID: {
                Subtype: 4,
                Data: "8ksCsPSkQCq71Foq3SkV7g==",
              },
              version: "2023-03-13T20:29:46.964Z",
            },
            ID: {
              Subtype: 4,
              Data: "4uWPt+eKTPaRFt5YVmwEYA==",
            },
            amount: 30000,
            isPersonal: true,
          },
        ],
        events: [
          {
            timeStamp: "2023-03-30T10:41:57.854Z",
            type: "update",
            values: {
              policyID: "f24b02b0-f4a4-402a-bbd4-5a2add2915ee",
              isPersonal: true,
              paymentType: "Personal",
              user: {
                ID: "60e85c44f090cb00683eb7a0",
                fullName: "Spender One",
              },
            },
          },
        ],
      },
    },
  },
};
