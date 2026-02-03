const addSplit = {
  version: "0",
  id: "cbabbce8-ac91-b7af-f954-76c474c0ddb0",
  "detail-type": "MongoDB Database Trigger for Center.Expense",
  source: "aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  account: "563373298995",
  time: "2023-03-16T13:49:25Z",
  region: "us-west-2",
  resources: [
    "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/63232f553f559b8f5cec82ff",
  ],
  detail: {
    _id: {
      _data:
        "8264131E65000000022B022C0100296E5A100492F6E010AA9C4BB6B6E4D65F1028869746465F696400465A4944005A1004B08AE8295E454613A2069D713AEAC5B45A6F72674944005A1004B6135AE6216E43E885EE75978F765F0E000004",
    },
    operationType: "update",
    clusterTime: {
      T: 1678974565,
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
            Data: "Bj/tOGzcQbCW6AmA2yphhw==",
          },
        },
        name: "109 Harrison Supportive IRA",
      },
      expenseType: {
        ID: {
          orgID: {
            Subtype: 4,
            Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
          },
          ID: {
            Subtype: 4,
            Data: "Aa+0SJSPQImZHqBtaft0FQ==",
          },
        },
        name: "7 New Expense Type",
      },
      purpose: "test",
      notes: "test notes",
      form: {
        ID: {
          Subtype: 4,
          Data: "MSf5ffxpQF6NHvQn89JlqQ==",
        },
        version: "2023-03-16T11:17:21.922Z",
      },
      customFields: [
        {
          fieldID: "45142ec3-2858-47d9-9e00-186e3346916e",
          valueID: "3b4b5ad5-fdec-4347-a66f-f5a321b45616",
          value: "C",
          property: "myField_45142ec3-2858-47d9-9e00-186e3346916e",
        },
        {
          fieldID: "cf869bc3-9c60-4dc3-b7d1-a8b61bfe1524",
          valueID: "560b95d1-1c6e-479e-9890-dd987ad2ac83",
          value: "New York",
          property: "city_cf869bc3-9c60-4dc3-b7d1-a8b61bfe1524",
        },
        {
          fieldID: "bbb926f5-3d2b-4752-b3a2-6a8a6e8159e5",
          valueID: "2bfa5559-c2df-4dd4-ae65-dc250e4d0cb7",
          value: "dk 1",
          property: "dkTest_bbb926f5-3d2b-4752-b3a2-6a8a6e8159e5",
        },
        {
          fieldID: "b78f467e-18b6-4a12-9423-77a8bd007b9b",
          valueID: "56f9ea0a-5620-4332-8f33-85d4b885fdf1",
          value: "DB",
          property: "dbCr_b78f467e-18b6-4a12-9423-77a8bd007b9b",
        },
        {
          fieldID: "80f317a2-aaec-462b-98a1-24c651a1d704",
          valueID: "49e42db7-da3c-42c5-9b88-23dfc85c56be",
          value: "this",
          property: "trav4792_80f317a2-aaec-462b-98a1-24c651a1d704",
        },
        {
          fieldID: "de438610-da9c-45a5-a757-db26e9226751",
          valueID: "bb9da7a7-6f45-4089-8206-8ab1a5adbab3",
          value: "test222",
          property: "test10068_de438610-da9c-45a5-a757-db26e9226751",
        },
        {
          fieldID: "596f826b-c875-479b-8576-eb78f39ed82b",
          valueID: "094acaef-7b3c-4fba-8d8c-36410e4be37d",
          value: "List item 0",
          property: "cv311799_596f826b-c875-479b-8576-eb78f39ed82b",
        },
        {
          fieldID: "bc7b21d1-7072-49fd-a0f3-fcd26f8675fd",
          valueID: "152f8cfb-65a7-41e3-9174-1ce6988cec2d",
          value: "Donetsk",
          property: "bugBash0316_bc7b21d1-7072-49fd-a0f3-fcd26f8675fd",
        },
        {
          fieldID: "384def41-8637-4ddf-8ccf-00fa38e52e2a",
          valueID: "88ba7787-9cd4-41e6-87ff-e71351a30e03",
          value: "cumpleaño",
          property: "u_384def41-8637-4ddf-8ccf-00fa38e52e2a",
        },
        {
          fieldID: "3920b62b-706a-4185-abf2-6ae6abc4b1f5",
          valueID: "1ab99d9d-fcfa-404d-a87e-11fa5975f03b",
          value: "1",
          property: "testmapprule_3920b62b-706a-4185-abf2-6ae6abc4b1f5",
        },
        {
          fieldID: "a147ea34-7b43-43e4-8eeb-fb384f515944",
          valueID: "a21a073c-9a95-447b-a3da-f4efab91e17c",
          value: "item8",
          property: "cv311672_a147ea34-7b43-43e4-8eeb-fb384f515944",
        },
        {
          fieldID: "802d8b70-9dd5-4158-a088-b8c85010cb2f",
          valueID: "05d9866b-db34-4790-a408-52627f67e586",
          value: "Animals",
          property: "bugbash10262021Mapping_802d8b70-9dd5-4158-a088-b8c85010cb2f",
        },
        {
          fieldID: "d75d36f4-7856-4500-b87f-814af6a91901",
          valueID: "683dd6de-8bb9-4bad-9834-5714a026160b",
          value: "one",
          property: "terry25_d75d36f4-7856-4500-b87f-814af6a91901",
        },
        {
          fieldID: "99b2e3f8-a5e9-4c22-8838-478c2f54474e",
          valueID: "71445a5e-5047-481a-b9aa-ce0092d7f0c7",
          value: "item 4",
          property: "bugBash8122021_99b2e3f8-a5e9-4c22-8838-478c2f54474e",
        },
        {
          fieldID: "066071ee-e8cc-46ca-89fd-03a337a9464c",
          valueID: "ce952bf1-44da-44aa-bbdf-2c27b74a684a",
          value: "CV3-11130 Item 2",
          property: "cv311130_066071ee-e8cc-46ca-89fd-03a337a9464c",
        },
        {
          fieldID: "09370762-8d21-41a4-a2c4-d63a0bf82126",
          valueID: "d0677d82-e057-4598-a9db-0dcb5ff68c83",
          value: "111",
          property: "13847_09370762-8d21-41a4-a2c4-d63a0bf82126",
        },
        {
          fieldID: "62948a1c-ad8b-4956-aa44-923c78dccbb0",
          valueID: "fa489d4a-ff23-4b10-b42e-5b300e052497",
          value: "Boeing",
          property: "billableCustomerExpenses",
        },
        {
          fieldID: "8af2bc1e-e13e-44fa-91a2-29d16f21f441",
          valueID: "ef4be1d5-f63f-467f-a483-4fc5340fe82b",
          value: "DK TEST 123",
          property: "billable_8af2bc1e-e13e-44fa-91a2-29d16f21f441",
        },
        {
          fieldID: "b800354b-b544-4ad5-944f-3bb63cd5bccc",
          valueID: "07ce2a20-f48f-44e4-8aa9-667bb029bde9",
          value: "036",
          property: "countryIso_b800354b-b544-4ad5-944f-3bb63cd5bccc",
        },
        {
          fieldID: "e87d2ba9-c105-4d85-a4aa-03745cdffb91",
          valueID: "6096bfa1-652a-495f-aacd-c0887a7eb908",
          value: "friday",
          property: "dn1000002_e87d2ba9-c105-4d85-a4aa-03745cdffb91",
        },
        {
          fieldID: "13a03edb-6ad7-4024-b631-806ef35650b7",
          valueID: "4e035a54-4953-472f-870b-792853cbac40",
          value: "2",
          property: "testDdd_13a03edb-6ad7-4024-b631-806ef35650b7",
        },
        {
          fieldID: "5960173f-3095-466b-a3f4-e7944ff0d7f3",
          valueID: "7e589157-4740-4b52-bb8f-02013e935f59",
          value: "3",
          property: "testCv313211_5960173f-3095-466b-a3f4-e7944ff0d7f3",
        },
        {
          fieldID: "36cc57eb-323b-462b-97c7-46495696523d",
          valueID: "684bfaf1-4ab3-4664-b20f-3a3314b7ebe4",
          value: "COBRA Administration",
          property: "class_36cc57eb-323b-462b-97c7-46495696523d",
        },
      ],
      fields: {
        forex: {
          originatingCurrency: {
            amountRaw: 0,
            name: "USD",
            amountTotal: 0,
            crossBorderFee: 0,
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            thousandsSeparator: null,
          },
          billingCurrency: {
            amountTotal: 0,
            amountRaw: 0,
            name: "USD",
            crossBorderFee: 0,
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            thousandsSeparator: null,
          },
          exchangeRate: 1,
        },
      },
      ID: {
        Subtype: 4,
        Data: "nCjvG31oRsCeCAblW6VL/A==",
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
      amount: 44400,
      events: [
        {
          timeStamp: "2023-03-15T10:31:02.718Z",
          type: "create",
          values: {
            merchant: {
              name: null,
              categoryCode: null,
              ID: null,
              rawName: null,
            },
            amount: 0,
            expenseTypeID: null,
            costCenterID: "49afa4f0-a736-4358-9de5-195bff9e891a",
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
            transactionID: null,
          },
        },
        {
          timeStamp: "2023-03-15T10:31:05.053Z",
          type: "update",
          values: {
            user: {
              fullName: "synthesized user",
              ID: "synthetic-user-id",
            },
            customFields: {
              "myField_45142ec3-2858-47d9-9e00-186e3346916e": "C",
              "city_cf869bc3-9c60-4dc3-b7d1-a8b61bfe1524": "New York",
              "dkTest_bbb926f5-3d2b-4752-b3a2-6a8a6e8159e5": "dk 1",
              "dbCr_b78f467e-18b6-4a12-9423-77a8bd007b9b": "DB",
              "trav4792_80f317a2-aaec-462b-98a1-24c651a1d704": "this",
              "test10068_de438610-da9c-45a5-a757-db26e9226751": "test111",
              "cv311799_596f826b-c875-479b-8576-eb78f39ed82b": "List item 0",
              "bugBash0316_bc7b21d1-7072-49fd-a0f3-fcd26f8675fd": "Donetsk",
              "u_384def41-8637-4ddf-8ccf-00fa38e52e2a": "friday, april 1, 2022",
              "cv311672_a147ea34-7b43-43e4-8eeb-fb384f515944": "item8",
              "bugbash10262021Mapping_802d8b70-9dd5-4158-a088-b8c85010cb2f": "Animals",
              "terry25_d75d36f4-7856-4500-b87f-814af6a91901": "four",
              "bugBash8122021_99b2e3f8-a5e9-4c22-8838-478c2f54474e": "item 4",
              "cv311130_066071ee-e8cc-46ca-89fd-03a337a9464c": "CV3-11130 Default value",
              "13847_09370762-8d21-41a4-a2c4-d63a0bf82126": "111",
              billableCustomerExpenses: "Boeing",
              "billable_8af2bc1e-e13e-44fa-91a2-29d16f21f441": "DK TEST 123",
              "countryIso_b800354b-b544-4ad5-944f-3bb63cd5bccc": "036",
              "dn1000002_e87d2ba9-c105-4d85-a4aa-03745cdffb91": "friday",
              "testDdd_13a03edb-6ad7-4024-b631-806ef35650b7": "2",
              "testCv313211_5960173f-3095-466b-a3f4-e7944ff0d7f3": "3",
            },
          },
        },
        {
          timeStamp: "2023-03-15T10:31:07.111Z",
          type: "update",
          values: {
            user: {
              fullName: "synthesized user",
              ID: "synthetic-user-id",
            },
            customFields: {
              "test10068_de438610-da9c-45a5-a757-db26e9226751": "test222",
            },
          },
        },
        {
          timeStamp: "2023-03-15T11:04:59.726Z",
          type: "update",
          values: {
            merchant: {
              name: "ANY LAB TEST NOW",
              ID: "806d76e9-3bda-4eca-811e-056b8635064a",
              logoUri: null,
              categoryCode: "8071",
              rawName: "ANY LAB TEST NOW",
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
                },
                originatingCurrency: {
                  name: "USD",
                  symbol: "$",
                  namePlural: "US Dollars",
                  amountTotal: 0,
                  amountRaw: 0,
                  crossBorderFee: 0,
                },
              },
            },
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
          },
        },
        {
          timeStamp: "2023-03-15T11:13:55.071Z",
          type: "update",
          values: {
            fields: {
              forex: {
                exchangeRate: 1,
                billingCurrency: {
                  name: "USD",
                  amountRaw: 44400,
                  crossBorderFee: 0,
                },
                originatingCurrency: {
                  name: "USD",
                  amountTotal: 44400,
                  amountRaw: 44400,
                  crossBorderFee: 0,
                },
              },
            },
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
            amount: 44400,
          },
        },
        {
          timeStamp: "2023-03-15T11:14:00.426Z",
          type: "update",
          values: {
            approvers: [
              {
                userFullName: "AAadefault AAApprover",
                dateTime: "2023-03-15T11:14:00.306Z",
                userID: "6351afcc6a09ca835ae5e043",
                status: "conditional",
              },
            ],
            user: {
              fullName: "synthesized user",
              ID: "synthetic-user-id",
            },
            customFields: {
              "terry25_d75d36f4-7856-4500-b87f-814af6a91901": "one",
              "u_384def41-8637-4ddf-8ccf-00fa38e52e2a": "cumpleaño",
              "testmapprule_3920b62b-706a-4185-abf2-6ae6abc4b1f5": "1",
              "cv311130_066071ee-e8cc-46ca-89fd-03a337a9464c": "CV3-11130 Item 2",
            },
          },
        },
        {
          timeStamp: "2023-03-15T12:06:38.829Z",
          type: "update",
          values: {
            dateTime: "2023-03-01T11:31:01.000Z",
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
          },
        },
        {
          timeStamp: "2023-03-15T12:06:40.597Z",
          type: "addFlag",
          values: {
            ID: "b08ae829-5e45-4613-a206-9d713aeac5b4",
            flag: [
              {
                description: "Expense must be reviewed 2 days after submission",
                ID: "ac7c729c-55f0-452d-80b8-1a9437ec5cfe",
                source: "policy",
                title: "Delinquent submission",
                type: "delinquentSubmission",
                group: {
                  name: "Overdue",
                  type: "overdue",
                },
              },
            ],
          },
        },
        {
          timeStamp: "2023-03-15T12:21:04.054Z",
          type: "update",
          values: {
            costCenterID: "063fed38-6cdc-41b0-96e8-0980db2a6187",
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
          },
        },
        {
          timeStamp: "2023-03-15T12:34:36.131Z",
          type: "update",
          values: {
            expenseTypeID: "a641714f-d246-403e-a8a4-0e6d2dad25a5",
            requiresAttention: false,
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
            status: "readyToSubmit",
          },
        },
        {
          timeStamp: "2023-03-15T12:34:36.131Z",
          type: "removeFlag",
          values: {
            flagID: ["ac7c729c-55f0-452d-80b8-1a9437ec5cfe"],
            ID: "b08ae829-5e45-4613-a206-9d713aeac5b4",
          },
        },
        {
          timeStamp: "2023-03-15T12:34:38.079Z",
          type: "addFlag",
          values: {
            ID: "b08ae829-5e45-4613-a206-9d713aeac5b4",
            flag: [
              {
                description: "Expense must be reviewed 2 days after submission",
                ID: "ac7c729c-55f0-452d-80b8-1a9437ec5cfe",
                source: "policy",
                title: "Delinquent submission",
                type: "delinquentSubmission",
                group: {
                  name: "Overdue",
                  type: "overdue",
                },
              },
            ],
          },
        },
        {
          timeStamp: "2023-03-15T12:46:34.733Z",
          type: "update",
          values: {
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
            expenseTypeID: "01afb448-948f-4089-991e-a06d69fb7415",
          },
        },
        {
          timeStamp: "2023-03-15T12:46:34.733Z",
          type: "removeFlag",
          values: {
            flagID: ["ac7c729c-55f0-452d-80b8-1a9437ec5cfe"],
            ID: "b08ae829-5e45-4613-a206-9d713aeac5b4",
          },
        },
        {
          timeStamp: "2023-03-15T12:46:36.557Z",
          type: "addFlag",
          values: {
            ID: "b08ae829-5e45-4613-a206-9d713aeac5b4",
            flag: [
              {
                description: "Expense must be reviewed 2 days after submission",
                ID: "ac7c729c-55f0-452d-80b8-1a9437ec5cfe",
                source: "policy",
                title: "Delinquent submission",
                type: "delinquentSubmission",
                group: {
                  name: "Overdue",
                  type: "overdue",
                },
              },
            ],
          },
        },
        {
          timeStamp: "2023-03-16T11:18:26.982Z",
          type: "update",
          values: {
            purpose: "test",
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
          },
        },
        {
          timeStamp: "2023-03-16T11:42:25.542Z",
          type: "update",
          values: {
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
            notes: "test notes",
          },
        },
        {
          timeStamp: "2023-03-16T11:49:01.052Z",
          type: "update",
          values: {
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
            customFields: {
              "class_36cc57eb-323b-462b-97c7-46495696523d": "COBRA Administration",
            },
          },
        },
        {
          timeStamp: "2023-03-16T12:05:10.952Z",
          type: "update",
          values: {
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
            receiptAffidavit: {
              receiptAffidavitAvailable: true,
            },
          },
        },
        {
          timeStamp: "2023-03-16T12:16:59.017Z",
          type: "update",
          values: {
            typesOfReceipts: ["image/png"],
            receiptAffidavit: {
              receiptAffidavitAvailable: false,
            },
            hasReceipts: true,
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
          },
        },
        {
          timeStamp: "2023-03-16T12:43:23.883Z",
          type: "update",
          values: {
            typesOfReceipts: [],
            hasReceipts: false,
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
          },
        },
        {
          timeStamp: "2023-03-16T12:51:44.441Z",
          type: "addComment",
          values: {
            user: {
              fullName: "FM Forms",
              ID: "6034dca8096fe500686545ce",
            },
            comment: "add Comment for test",
          },
        },
        {
          timeStamp: "2023-03-16T13:49:24.691Z",
          type: "update",
          values: {
            hasSplits: true,
            hasPersonalSplits: false,
            requiresAttention: true,
            status: "unsubmitted",
            lastSplitsUpdatedDateTime: "2023-03-16T13:49:25.698Z",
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
      areSplitsInDraft: true,
      notReadyToSubmitReason: "Splits are not ready to submit",
      isTransactionSettled: true,
      receiptAffidavit: false,
      costCenterID: "063fed38-6cdc-41b0-96e8-0980db2a6187",
      expenseTypeID: "01afb448-948f-4089-991e-a06d69fb7415",
      _sequence: 20,
      transactionID: null,
      card: null,
      transactionData: null,
      status: "unsubmitted",
      merchantData: null,
      costCenterName: "109 Harrison Supportive IRA",
      merchant: {
        ID: "806d76e9-3bda-4eca-811e-056b8635064a",
        name: "ANY LAB TEST NOW",
        rawName: "ANY LAB TEST NOW",
        logoUri: null,
        categoryCode: "8071",
      },
      receiptMetadata: [],
      fields: {
        forex: {
          exchangeRate: 1,
          billingCurrency: {
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            name: "USD",
            amountTotal: 44400,
            amountRaw: 44400,
            crossBorderFee: 0,
            thousandsSeparator: null,
          },
          originatingCurrency: {
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            name: "USD",
            amountTotal: 44400,
            amountRaw: 44400,
            crossBorderFee: 0,
            thousandsSeparator: null,
          },
        },
      },
      dateTime: "2023-03-01T11:31:01Z",
      postedDateTime: "2023-03-01T11:31:01Z",
      lastEventDateTime: "2023-03-16T13:49:24.691Z",
      _meta: {
        alias: "stable",
        lastModified: 1678974565879,
        skip: false,
      },
      expenseTypeName: "7 New Expense Type",
      approvers: [
        {
          dateTime: "2023-03-15T11:14:00.306Z",
          status: "conditional",
          fromPolicy: false,
          user: {
            userID: {
              ID: "6351afcc6a09ca835ae5e043",
              orgID: {
                Subtype: 4,
                Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
              },
            },
            name: "AAadefault AAApprover",
          },
        },
      ],
      flags: [
        {
          description: "Expense must be reviewed 2 days after submission",
          ID: "ac7c729c-55f0-452d-80b8-1a9437ec5cfe",
          source: "policy",
          title: "Delinquent submission",
          type: "delinquentSubmission",
          group: {
            name: "Overdue",
            type: "overdue",
          },
        },
      ],
      comments: [
        {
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
          message: "add Comment for test",
          dateTime: "2023-03-16T12:51:44.441Z",
        },
      ],
      attendees: [],
      customFields: [
        {
          fieldID: "45142ec3-2858-47d9-9e00-186e3346916e",
          valueID: "3b4b5ad5-fdec-4347-a66f-f5a321b45616",
          value: "C",
          property: "myField_45142ec3-2858-47d9-9e00-186e3346916e",
        },
        {
          fieldID: "cf869bc3-9c60-4dc3-b7d1-a8b61bfe1524",
          valueID: "560b95d1-1c6e-479e-9890-dd987ad2ac83",
          value: "New York",
          property: "city_cf869bc3-9c60-4dc3-b7d1-a8b61bfe1524",
        },
        {
          fieldID: "bbb926f5-3d2b-4752-b3a2-6a8a6e8159e5",
          valueID: "2bfa5559-c2df-4dd4-ae65-dc250e4d0cb7",
          value: "dk 1",
          property: "dkTest_bbb926f5-3d2b-4752-b3a2-6a8a6e8159e5",
        },
        {
          fieldID: "b78f467e-18b6-4a12-9423-77a8bd007b9b",
          valueID: "56f9ea0a-5620-4332-8f33-85d4b885fdf1",
          value: "DB",
          property: "dbCr_b78f467e-18b6-4a12-9423-77a8bd007b9b",
        },
        {
          fieldID: "80f317a2-aaec-462b-98a1-24c651a1d704",
          valueID: "49e42db7-da3c-42c5-9b88-23dfc85c56be",
          value: "this",
          property: "trav4792_80f317a2-aaec-462b-98a1-24c651a1d704",
        },
        {
          fieldID: "de438610-da9c-45a5-a757-db26e9226751",
          valueID: "bb9da7a7-6f45-4089-8206-8ab1a5adbab3",
          value: "test222",
          property: "test10068_de438610-da9c-45a5-a757-db26e9226751",
        },
        {
          fieldID: "596f826b-c875-479b-8576-eb78f39ed82b",
          valueID: "094acaef-7b3c-4fba-8d8c-36410e4be37d",
          value: "List item 0",
          property: "cv311799_596f826b-c875-479b-8576-eb78f39ed82b",
        },
        {
          fieldID: "bc7b21d1-7072-49fd-a0f3-fcd26f8675fd",
          valueID: "152f8cfb-65a7-41e3-9174-1ce6988cec2d",
          value: "Donetsk",
          property: "bugBash0316_bc7b21d1-7072-49fd-a0f3-fcd26f8675fd",
        },
        {
          fieldID: "384def41-8637-4ddf-8ccf-00fa38e52e2a",
          valueID: "88ba7787-9cd4-41e6-87ff-e71351a30e03",
          value: "cumpleaño",
          property: "u_384def41-8637-4ddf-8ccf-00fa38e52e2a",
        },
        {
          fieldID: "3920b62b-706a-4185-abf2-6ae6abc4b1f5",
          valueID: "1ab99d9d-fcfa-404d-a87e-11fa5975f03b",
          value: "1",
          property: "testmapprule_3920b62b-706a-4185-abf2-6ae6abc4b1f5",
        },
        {
          fieldID: "a147ea34-7b43-43e4-8eeb-fb384f515944",
          valueID: "a21a073c-9a95-447b-a3da-f4efab91e17c",
          value: "item8",
          property: "cv311672_a147ea34-7b43-43e4-8eeb-fb384f515944",
        },
        {
          fieldID: "802d8b70-9dd5-4158-a088-b8c85010cb2f",
          valueID: "05d9866b-db34-4790-a408-52627f67e586",
          value: "Animals",
          property: "bugbash10262021Mapping_802d8b70-9dd5-4158-a088-b8c85010cb2f",
        },
        {
          fieldID: "d75d36f4-7856-4500-b87f-814af6a91901",
          valueID: "683dd6de-8bb9-4bad-9834-5714a026160b",
          value: "one",
          property: "terry25_d75d36f4-7856-4500-b87f-814af6a91901",
        },
        {
          fieldID: "99b2e3f8-a5e9-4c22-8838-478c2f54474e",
          valueID: "71445a5e-5047-481a-b9aa-ce0092d7f0c7",
          value: "item 4",
          property: "bugBash8122021_99b2e3f8-a5e9-4c22-8838-478c2f54474e",
        },
        {
          fieldID: "066071ee-e8cc-46ca-89fd-03a337a9464c",
          valueID: "ce952bf1-44da-44aa-bbdf-2c27b74a684a",
          value: "CV3-11130 Item 2",
          property: "cv311130_066071ee-e8cc-46ca-89fd-03a337a9464c",
        },
        {
          fieldID: "09370762-8d21-41a4-a2c4-d63a0bf82126",
          valueID: "d0677d82-e057-4598-a9db-0dcb5ff68c83",
          value: "111",
          property: "13847_09370762-8d21-41a4-a2c4-d63a0bf82126",
        },
        {
          fieldID: "62948a1c-ad8b-4956-aa44-923c78dccbb0",
          valueID: "fa489d4a-ff23-4b10-b42e-5b300e052497",
          value: "Boeing",
          property: "billableCustomerExpenses",
        },
        {
          fieldID: "8af2bc1e-e13e-44fa-91a2-29d16f21f441",
          valueID: "ef4be1d5-f63f-467f-a483-4fc5340fe82b",
          value: "DK TEST 123",
          property: "billable_8af2bc1e-e13e-44fa-91a2-29d16f21f441",
        },
        {
          fieldID: "b800354b-b544-4ad5-944f-3bb63cd5bccc",
          valueID: "07ce2a20-f48f-44e4-8aa9-667bb029bde9",
          value: "036",
          property: "countryIso_b800354b-b544-4ad5-944f-3bb63cd5bccc",
        },
        {
          fieldID: "e87d2ba9-c105-4d85-a4aa-03745cdffb91",
          valueID: "6096bfa1-652a-495f-aacd-c0887a7eb908",
          value: "friday",
          property: "dn1000002_e87d2ba9-c105-4d85-a4aa-03745cdffb91",
        },
        {
          fieldID: "13a03edb-6ad7-4024-b631-806ef35650b7",
          valueID: "4e035a54-4953-472f-870b-792853cbac40",
          value: "2",
          property: "testDdd_13a03edb-6ad7-4024-b631-806ef35650b7",
        },
        {
          fieldID: "5960173f-3095-466b-a3f4-e7944ff0d7f3",
          valueID: "7e589157-4740-4b52-bb8f-02013e935f59",
          value: "3",
          property: "testCv313211_5960173f-3095-466b-a3f4-e7944ff0d7f3",
        },
        {
          fieldID: "36cc57eb-323b-462b-97c7-46495696523d",
          valueID: "684bfaf1-4ab3-4664-b20f-3a3314b7ebe4",
          value: "COBRA Administration",
          property: "class_36cc57eb-323b-462b-97c7-46495696523d",
        },
      ],
      notes: "test notes",
      purpose: "test",
    },
    fullDocumentBeforeChange: {
      amount: 44400,
      merchant: {
        ID: "806d76e9-3bda-4eca-811e-056b8635064a",
        name: "ANY LAB TEST NOW",
        rawName: "ANY LAB TEST NOW",
        logoUri: null,
        categoryCode: "8071",
      },
      fields: {
        forex: {
          exchangeRate: 1,
          billingCurrency: {
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            name: "USD",
            amountTotal: 44400,
            amountRaw: 44400,
            crossBorderFee: 0,
            thousandsSeparator: null,
          },
          originatingCurrency: {
            symbol: "$",
            namePlural: "US Dollars",
            decimalSeparator: null,
            name: "USD",
            amountTotal: 44400,
            amountRaw: 44400,
            crossBorderFee: 0,
            thousandsSeparator: null,
          },
        },
      },
      dateTime: "2023-03-01T11:31:01Z",
      _meta: {
        alias: "stable",
        lastModified: 1678971106110,
        skip: false,
      },
      flags: [
        {
          description: "Expense must be reviewed 2 days after submission",
          ID: "ac7c729c-55f0-452d-80b8-1a9437ec5cfe",
          source: "policy",
          title: "Delinquent submission",
          type: "delinquentSubmission",
          group: {
            name: "Overdue",
            type: "overdue",
          },
        },
      ],
      comments: [
        {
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
          message: "add Comment for test",
          dateTime: "2023-03-16T12:51:44.441Z",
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
              Data: "Bj/tOGzcQbCW6AmA2yphhw==",
            },
          },
          name: "109 Harrison Supportive IRA",
        },
        expenseType: {
          ID: {
            orgID: {
              Subtype: 4,
              Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
            },
            ID: {
              Subtype: 4,
              Data: "Aa+0SJSPQImZHqBtaft0FQ==",
            },
          },
          name: "7 New Expense Type",
        },
        purpose: "test",
        notes: "test notes",
        flags: [],
        form: {
          ID: {
            Subtype: 4,
            Data: "MSf5ffxpQF6NHvQn89JlqQ==",
          },
          version: "2023-03-16T11:17:21.922Z",
        },
        customFields: [
          {
            fieldID: "45142ec3-2858-47d9-9e00-186e3346916e",
            valueID: "3b4b5ad5-fdec-4347-a66f-f5a321b45616",
            value: "C",
            property: "myField_45142ec3-2858-47d9-9e00-186e3346916e",
          },
          {
            fieldID: "cf869bc3-9c60-4dc3-b7d1-a8b61bfe1524",
            valueID: "560b95d1-1c6e-479e-9890-dd987ad2ac83",
            value: "New York",
            property: "city_cf869bc3-9c60-4dc3-b7d1-a8b61bfe1524",
          },
          {
            fieldID: "bbb926f5-3d2b-4752-b3a2-6a8a6e8159e5",
            valueID: "2bfa5559-c2df-4dd4-ae65-dc250e4d0cb7",
            value: "dk 1",
            property: "dkTest_bbb926f5-3d2b-4752-b3a2-6a8a6e8159e5",
          },
          {
            fieldID: "b78f467e-18b6-4a12-9423-77a8bd007b9b",
            valueID: "56f9ea0a-5620-4332-8f33-85d4b885fdf1",
            value: "DB",
            property: "dbCr_b78f467e-18b6-4a12-9423-77a8bd007b9b",
          },
          {
            fieldID: "80f317a2-aaec-462b-98a1-24c651a1d704",
            valueID: "49e42db7-da3c-42c5-9b88-23dfc85c56be",
            value: "this",
            property: "trav4792_80f317a2-aaec-462b-98a1-24c651a1d704",
          },
          {
            fieldID: "de438610-da9c-45a5-a757-db26e9226751",
            valueID: "bb9da7a7-6f45-4089-8206-8ab1a5adbab3",
            value: "test222",
            property: "test10068_de438610-da9c-45a5-a757-db26e9226751",
          },
          {
            fieldID: "596f826b-c875-479b-8576-eb78f39ed82b",
            valueID: "094acaef-7b3c-4fba-8d8c-36410e4be37d",
            value: "List item 0",
            property: "cv311799_596f826b-c875-479b-8576-eb78f39ed82b",
          },
          {
            fieldID: "bc7b21d1-7072-49fd-a0f3-fcd26f8675fd",
            valueID: "152f8cfb-65a7-41e3-9174-1ce6988cec2d",
            value: "Donetsk",
            property: "bugBash0316_bc7b21d1-7072-49fd-a0f3-fcd26f8675fd",
          },
          {
            fieldID: "384def41-8637-4ddf-8ccf-00fa38e52e2a",
            valueID: "88ba7787-9cd4-41e6-87ff-e71351a30e03",
            value: "cumpleaño",
            property: "u_384def41-8637-4ddf-8ccf-00fa38e52e2a",
          },
          {
            fieldID: "3920b62b-706a-4185-abf2-6ae6abc4b1f5",
            valueID: "1ab99d9d-fcfa-404d-a87e-11fa5975f03b",
            value: "1",
            property: "testmapprule_3920b62b-706a-4185-abf2-6ae6abc4b1f5",
          },
          {
            fieldID: "a147ea34-7b43-43e4-8eeb-fb384f515944",
            valueID: "a21a073c-9a95-447b-a3da-f4efab91e17c",
            value: "item8",
            property: "cv311672_a147ea34-7b43-43e4-8eeb-fb384f515944",
          },
          {
            fieldID: "802d8b70-9dd5-4158-a088-b8c85010cb2f",
            valueID: "05d9866b-db34-4790-a408-52627f67e586",
            value: "Animals",
            property: "bugbash10262021Mapping_802d8b70-9dd5-4158-a088-b8c85010cb2f",
          },
          {
            fieldID: "d75d36f4-7856-4500-b87f-814af6a91901",
            valueID: "683dd6de-8bb9-4bad-9834-5714a026160b",
            value: "one",
            property: "terry25_d75d36f4-7856-4500-b87f-814af6a91901",
          },
          {
            fieldID: "36cc57eb-323b-462b-97c7-46495696523d",
            valueID: "684bfaf1-4ab3-4664-b20f-3a3314b7ebe4",
            value: "COBRA Administration",
            property: "class_36cc57eb-323b-462b-97c7-46495696523d",
          },
          {
            fieldID: "99b2e3f8-a5e9-4c22-8838-478c2f54474e",
            valueID: "71445a5e-5047-481a-b9aa-ce0092d7f0c7",
            value: "item 4",
            property: "bugBash8122021_99b2e3f8-a5e9-4c22-8838-478c2f54474e",
          },
          {
            fieldID: "066071ee-e8cc-46ca-89fd-03a337a9464c",
            valueID: "ce952bf1-44da-44aa-bbdf-2c27b74a684a",
            value: "CV3-11130 Item 2",
            property: "cv311130_066071ee-e8cc-46ca-89fd-03a337a9464c",
          },
          {
            fieldID: "09370762-8d21-41a4-a2c4-d63a0bf82126",
            valueID: "d0677d82-e057-4598-a9db-0dcb5ff68c83",
            value: "111",
            property: "13847_09370762-8d21-41a4-a2c4-d63a0bf82126",
          },
          {
            fieldID: "62948a1c-ad8b-4956-aa44-923c78dccbb0",
            valueID: "fa489d4a-ff23-4b10-b42e-5b300e052497",
            value: "Boeing",
            property: "billableCustomerExpenses",
          },
          {
            fieldID: "8af2bc1e-e13e-44fa-91a2-29d16f21f441",
            valueID: "ef4be1d5-f63f-467f-a483-4fc5340fe82b",
            value: "DK TEST 123",
            property: "billable_8af2bc1e-e13e-44fa-91a2-29d16f21f441",
          },
          {
            fieldID: "b800354b-b544-4ad5-944f-3bb63cd5bccc",
            valueID: "07ce2a20-f48f-44e4-8aa9-667bb029bde9",
            value: "036",
            property: "countryIso_b800354b-b544-4ad5-944f-3bb63cd5bccc",
          },
          {
            fieldID: "e87d2ba9-c105-4d85-a4aa-03745cdffb91",
            valueID: "6096bfa1-652a-495f-aacd-c0887a7eb908",
            value: "friday",
            property: "dn1000002_e87d2ba9-c105-4d85-a4aa-03745cdffb91",
          },
          {
            fieldID: "13a03edb-6ad7-4024-b631-806ef35650b7",
            valueID: "4e035a54-4953-472f-870b-792853cbac40",
            value: "2",
            property: "testDdd_13a03edb-6ad7-4024-b631-806ef35650b7",
          },
          {
            fieldID: "5960173f-3095-466b-a3f4-e7944ff0d7f3",
            valueID: "7e589157-4740-4b52-bb8f-02013e935f59",
            value: "3",
            property: "testCv313211_5960173f-3095-466b-a3f4-e7944ff0d7f3",
          },
        ],
        fields: {
          forex: {
            exchangeRate: 1,
            billingCurrency: {
              symbol: "$",
              namePlural: "US Dollars",
              decimalSeparator: null,
              name: "USD",
              amountTotal: 44400,
              amountRaw: 44400,
              crossBorderFee: 0,
              thousandsSeparator: null,
            },
            originatingCurrency: {
              symbol: "$",
              namePlural: "US Dollars",
              decimalSeparator: null,
              name: "USD",
              amountTotal: 44400,
              amountRaw: 44400,
              crossBorderFee: 0,
              thousandsSeparator: null,
            },
          },
        },
        ID: {
          Subtype: 4,
          Data: "sIroKV5FRhOiBp1xOurFtA==",
        },
        amount: 44400,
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
        _meta: {
          alias: "stable",
          lastModified: 1678974565879,
          skip: false,
        },
        _sequence: 20,
        areSplitsInDraft: true,
        lastEventDateTime: "2023-03-16T13:49:24.691Z",
        notReadyToSubmitReason: "Splits are not ready to submit",
        requiresAttention: true,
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
                  Data: "Bj/tOGzcQbCW6AmA2yphhw==",
                },
              },
              name: "109 Harrison Supportive IRA",
            },
            expenseType: {
              ID: {
                orgID: {
                  Subtype: 4,
                  Data: "thNa5iFuQ+iF7nWXj3ZfDg==",
                },
                ID: {
                  Subtype: 4,
                  Data: "Aa+0SJSPQImZHqBtaft0FQ==",
                },
              },
              name: "7 New Expense Type",
            },
            purpose: "test",
            notes: "test notes",
            form: {
              ID: {
                Subtype: 4,
                Data: "MSf5ffxpQF6NHvQn89JlqQ==",
              },
              version: "2023-03-16T11:17:21.922Z",
            },
            customFields: [
              {
                fieldID: "45142ec3-2858-47d9-9e00-186e3346916e",
                valueID: "3b4b5ad5-fdec-4347-a66f-f5a321b45616",
                value: "C",
                property: "myField_45142ec3-2858-47d9-9e00-186e3346916e",
              },
              {
                fieldID: "cf869bc3-9c60-4dc3-b7d1-a8b61bfe1524",
                valueID: "560b95d1-1c6e-479e-9890-dd987ad2ac83",
                value: "New York",
                property: "city_cf869bc3-9c60-4dc3-b7d1-a8b61bfe1524",
              },
              {
                fieldID: "bbb926f5-3d2b-4752-b3a2-6a8a6e8159e5",
                valueID: "2bfa5559-c2df-4dd4-ae65-dc250e4d0cb7",
                value: "dk 1",
                property: "dkTest_bbb926f5-3d2b-4752-b3a2-6a8a6e8159e5",
              },
              {
                fieldID: "b78f467e-18b6-4a12-9423-77a8bd007b9b",
                valueID: "56f9ea0a-5620-4332-8f33-85d4b885fdf1",
                value: "DB",
                property: "dbCr_b78f467e-18b6-4a12-9423-77a8bd007b9b",
              },
              {
                fieldID: "80f317a2-aaec-462b-98a1-24c651a1d704",
                valueID: "49e42db7-da3c-42c5-9b88-23dfc85c56be",
                value: "this",
                property: "trav4792_80f317a2-aaec-462b-98a1-24c651a1d704",
              },
              {
                fieldID: "de438610-da9c-45a5-a757-db26e9226751",
                valueID: "bb9da7a7-6f45-4089-8206-8ab1a5adbab3",
                value: "test222",
                property: "test10068_de438610-da9c-45a5-a757-db26e9226751",
              },
              {
                fieldID: "596f826b-c875-479b-8576-eb78f39ed82b",
                valueID: "094acaef-7b3c-4fba-8d8c-36410e4be37d",
                value: "List item 0",
                property: "cv311799_596f826b-c875-479b-8576-eb78f39ed82b",
              },
              {
                fieldID: "bc7b21d1-7072-49fd-a0f3-fcd26f8675fd",
                valueID: "152f8cfb-65a7-41e3-9174-1ce6988cec2d",
                value: "Donetsk",
                property: "bugBash0316_bc7b21d1-7072-49fd-a0f3-fcd26f8675fd",
              },
              {
                fieldID: "384def41-8637-4ddf-8ccf-00fa38e52e2a",
                valueID: "88ba7787-9cd4-41e6-87ff-e71351a30e03",
                value: "cumpleaño",
                property: "u_384def41-8637-4ddf-8ccf-00fa38e52e2a",
              },
              {
                fieldID: "3920b62b-706a-4185-abf2-6ae6abc4b1f5",
                valueID: "1ab99d9d-fcfa-404d-a87e-11fa5975f03b",
                value: "1",
                property: "testmapprule_3920b62b-706a-4185-abf2-6ae6abc4b1f5",
              },
              {
                fieldID: "a147ea34-7b43-43e4-8eeb-fb384f515944",
                valueID: "a21a073c-9a95-447b-a3da-f4efab91e17c",
                value: "item8",
                property: "cv311672_a147ea34-7b43-43e4-8eeb-fb384f515944",
              },
              {
                fieldID: "802d8b70-9dd5-4158-a088-b8c85010cb2f",
                valueID: "05d9866b-db34-4790-a408-52627f67e586",
                value: "Animals",
                property: "bugbash10262021Mapping_802d8b70-9dd5-4158-a088-b8c85010cb2f",
              },
              {
                fieldID: "d75d36f4-7856-4500-b87f-814af6a91901",
                valueID: "683dd6de-8bb9-4bad-9834-5714a026160b",
                value: "one",
                property: "terry25_d75d36f4-7856-4500-b87f-814af6a91901",
              },
              {
                fieldID: "99b2e3f8-a5e9-4c22-8838-478c2f54474e",
                valueID: "71445a5e-5047-481a-b9aa-ce0092d7f0c7",
                value: "item 4",
                property: "bugBash8122021_99b2e3f8-a5e9-4c22-8838-478c2f54474e",
              },
              {
                fieldID: "066071ee-e8cc-46ca-89fd-03a337a9464c",
                valueID: "ce952bf1-44da-44aa-bbdf-2c27b74a684a",
                value: "CV3-11130 Item 2",
                property: "cv311130_066071ee-e8cc-46ca-89fd-03a337a9464c",
              },
              {
                fieldID: "09370762-8d21-41a4-a2c4-d63a0bf82126",
                valueID: "d0677d82-e057-4598-a9db-0dcb5ff68c83",
                value: "111",
                property: "13847_09370762-8d21-41a4-a2c4-d63a0bf82126",
              },
              {
                fieldID: "62948a1c-ad8b-4956-aa44-923c78dccbb0",
                valueID: "fa489d4a-ff23-4b10-b42e-5b300e052497",
                value: "Boeing",
                property: "billableCustomerExpenses",
              },
              {
                fieldID: "8af2bc1e-e13e-44fa-91a2-29d16f21f441",
                valueID: "ef4be1d5-f63f-467f-a483-4fc5340fe82b",
                value: "DK TEST 123",
                property: "billable_8af2bc1e-e13e-44fa-91a2-29d16f21f441",
              },
              {
                fieldID: "b800354b-b544-4ad5-944f-3bb63cd5bccc",
                valueID: "07ce2a20-f48f-44e4-8aa9-667bb029bde9",
                value: "036",
                property: "countryIso_b800354b-b544-4ad5-944f-3bb63cd5bccc",
              },
              {
                fieldID: "e87d2ba9-c105-4d85-a4aa-03745cdffb91",
                valueID: "6096bfa1-652a-495f-aacd-c0887a7eb908",
                value: "friday",
                property: "dn1000002_e87d2ba9-c105-4d85-a4aa-03745cdffb91",
              },
              {
                fieldID: "13a03edb-6ad7-4024-b631-806ef35650b7",
                valueID: "4e035a54-4953-472f-870b-792853cbac40",
                value: "2",
                property: "testDdd_13a03edb-6ad7-4024-b631-806ef35650b7",
              },
              {
                fieldID: "5960173f-3095-466b-a3f4-e7944ff0d7f3",
                valueID: "7e589157-4740-4b52-bb8f-02013e935f59",
                value: "3",
                property: "testCv313211_5960173f-3095-466b-a3f4-e7944ff0d7f3",
              },
              {
                fieldID: "36cc57eb-323b-462b-97c7-46495696523d",
                valueID: "684bfaf1-4ab3-4664-b20f-3a3314b7ebe4",
                value: "COBRA Administration",
                property: "class_36cc57eb-323b-462b-97c7-46495696523d",
              },
            ],
            fields: {
              forex: {
                originatingCurrency: {
                  amountRaw: 0,
                  name: "USD",
                  amountTotal: 0,
                  crossBorderFee: 0,
                  symbol: "$",
                  namePlural: "US Dollars",
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                billingCurrency: {
                  amountTotal: 0,
                  amountRaw: 0,
                  name: "USD",
                  crossBorderFee: 0,
                  symbol: "$",
                  namePlural: "US Dollars",
                  decimalSeparator: null,
                  thousandsSeparator: null,
                },
                exchangeRate: 1,
              },
            },
            ID: {
              Subtype: 4,
              Data: "nCjvG31oRsCeCAblW6VL/A==",
            },
            amount: 0,
            isPersonal: false,
          },
        ],
        status: "unsubmitted",
        lastEvent: {
          timeStamp: "2023-03-16T13:49:24.691Z",
          type: "update",
          values: {
            hasSplits: true,
            hasPersonalSplits: false,
            requiresAttention: true,
            status: "unsubmitted",
            lastSplitsUpdatedDateTime: "2023-03-16T13:49:25.698Z",
            user: {
              ID: "6034dca8096fe500686545ce",
              fullName: "FM Forms",
            },
          },
        },
      },
    },
  },
};

export default addSplit;
