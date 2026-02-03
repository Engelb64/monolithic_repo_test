export const organization = {
  createSNS: {
    version: "0",
    id: "05940f9d-2848-ef6a-8084-4939dd2699c9",
    "detail-type": "MongoDB Database Trigger for common.organization",
    source: "aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    account: "563373298995",
    time: "2022-02-08T10:54:01Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    ],
    detail: {
      _id: {
        _data:
          "8262024BC9000000012B022C0100296E5A100477E98506F1F8458D95DBD7D78C496ACC465A5F6964005A10046D3EEA140E214BF0BA206C717C60FD9A0004",
      },
      operationType: "insert",
      clusterTime: {
        T: 1644317641,
        I: 1,
      },
      fullDocument: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "no",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T10:54:01.219Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
        },
      },
      ns: {
        db: "common",
        coll: "organization",
      },
      documentKey: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
      },
    },
  },
  create: {
    version: "0",
    id: "05940f9d-2848-ef6a-8084-4939dd2699c9",
    "detail-type": "MongoDB Database Trigger for common.organization",
    source: "aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    account: "563373298995",
    time: "2022-02-08T10:54:01Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    ],
    detail: {
      _id: {
        _data:
          "8262024BC9000000012B022C0100296E5A100477E98506F1F8458D95DBD7D78C496ACC465A5F6964005A10046D3EEA140E214BF0BA206C717C60FD9A0004",
      },
      operationType: "insert",
      clusterTime: {
        T: 1644317641,
        I: 1,
      },
      fullDocument: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "no",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T10:54:01.219Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
        },
      },
      ns: {
        db: "common",
        coll: "organization",
      },
      documentKey: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
      },
    },
  },
  update: {
    version: "0",
    id: "ebc05ddf-6f0e-64c4-dec1-8f4ae7b4a7db",
    "detail-type": "MongoDB Database Trigger for common.organization",
    source: "aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    account: "563373298995",
    time: "2022-02-08T10:54:14Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    ],
    detail: {
      _id: {
        _data:
          "8262024BD6000000012B022C0100296E5A100477E98506F1F8458D95DBD7D78C496ACC465A5F6964005A10046D3EEA140E214BF0BA206C717C60FD9A0004",
      },
      operationType: "update",
      clusterTime: {
        T: 1644317654,
        I: 1,
      },
      fullDocument: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "yes",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T10:54:01.219Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
        },
      },
      fullDocumentBeforeChange: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "no",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T10:54:01.219Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
        },
      },
      ns: {
        db: "common",
        coll: "organization",
      },
      documentKey: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
      },
      updateDescription: {
        updatedFields: {
          shippingAddress: {
            address1: "no",
            city: "yes",
            state: "no",
            postalCode: "no",
            country: "aws",
          },
        },
        removedFields: [],
        truncatedArrays: [],
      },
    },
  },
  delete: {
    version: "0",
    id: "ebc05ddf-6f0e-64c4-dec1-8f4ae7b4a7db",
    "detail-type": "MongoDB Database Trigger for common.organization",
    source: "aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    account: "563373298995",
    time: "2022-02-08T10:54:14Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    ],
    detail: {
      _id: {
        _data:
          "8262024BD6000000012B022C0100296E5A100477E98506F1F8458D95DBD7D78C496ACC465A5F6964005A10046D3EEA140E214BF0BA206C717C60FD9A0004",
      },
      operationType: "delete",
      clusterTime: {
        T: 1644317654,
        I: 1,
      },
      fullDocument: {},
      fullDocumentBeforeChange: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "no",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T10:54:01.219Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
        },
      },
      ns: {
        db: "common",
        coll: "organization",
      },
      documentKey: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
      },
      updateDescription: {
        updatedFields: {},
        removedFields: [],
        truncatedArrays: [],
      },
    },
  },
  setStatus: {
    version: "0",
    id: "ebc05ddf-6f0e-64c4-dec1-8f4ae7b4a7db",
    "detail-type": "MongoDB Database Trigger for common.organization",
    source: "aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    account: "563373298995",
    time: "2022-02-08T10:54:14Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    ],
    detail: {
      _id: {
        _data:
          "8262024BD6000000012B022C0100296E5A100477E98506F1F8458D95DBD7D78C496ACC465A5F6964005A10046D3EEA140E214BF0BA206C717C60FD9A0004",
      },
      operationType: "update",
      clusterTime: {
        T: 1644317654,
        I: 1,
      },
      fullDocument: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "yes",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "archived",
        createdOn: "2022-02-08T10:54:01.219Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
        },
      },
      fullDocumentBeforeChange: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "no",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T10:54:01.219Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
        },
      },
      ns: {
        db: "common",
        coll: "organization",
      },
      documentKey: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
      },
      updateDescription: {
        updatedFields: {
          status: "archived",
        },
        removedFields: [],
        truncatedArrays: [],
      },
    },
  },
  kycComplete: {
    version: "0",
    id: "ebc05ddf-6f0e-64c4-dec1-8f4ae7b4a7db",
    "detail-type": "MongoDB Database Trigger for common.organization",
    source: "aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    account: "563373298995",
    time: "2022-02-08T10:54:14Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/61cc4eb345b57849788c2f24",
    ],
    detail: {
      _id: {
        _data:
          "8262024BD6000000012B022C0100296E5A100477E98506F1F8458D95DBD7D78C496ACC465A5F6964005A10046D3EEA140E214BF0BA206C717C60FD9A0004",
      },
      operationType: "update",
      clusterTime: {
        T: 1644317654,
        I: 1,
      },
      fullDocument: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "yes",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T10:54:01.219Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: true,
        _meta: {
          alias: "stable",
        },
      },
      fullDocumentBeforeChange: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "no",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "archived",
        createdOn: "2022-02-08T10:54:01.219Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
        },
      },
      ns: {
        db: "common",
        coll: "organization",
      },
      documentKey: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
      },
      updateDescription: {
        updatedFields: {
          kycAMLComplete: true,
        },
        removedFields: [],
        truncatedArrays: [],
      },
    },
  },
  addCardProgram: {
    version: "0",
    id: "79963511-7208-af71-d279-7ff0bafe2fdd",
    "detail-type": "MongoDB Database Trigger for common.organization",
    source: "aws.partner/mongodb.com/stitch.trigger/620b897fbdfc5caac1400a62",
    account: "563373298995",
    time: "2022-02-15T14:47:52Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/620b897fbdfc5caac1400a62",
    ],
    detail: {
      _id: {
        _data:
          "82620BBD18000000022B022C0100296E5A1004C689136ADDBF44F4A9DC46A765C23DE0465A5F6964005A1004B823AA5298CB4F1DB2B507A755A7D0E60004",
      },
      operationType: "update",
      clusterTime: {
        T: 1644936472,
        I: 2,
      },
      fullDocument: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "no",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T09:45:40.538Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
          lastModified: 1644313540787,
        },
        cardPrograms: [
          {
            ID: "M-001|TM001",
            name: "Comdata Credit",
            programID: "Comdata Credit",
            bankSetup: {
              error: null,
              infoEntered: false,
              name: null,
              pennyTransfersVerified: false,
            },
            active: true,
            issueCards: true,
            comdataID: {
              accountCode: "M-001",
              customerID: "TM001",
            },
          },
        ],
      },
      fullDocumentBeforeChange: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "no",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T09:45:40.538Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
          lastModified: 1644313540787,
        },
        cardPrograms: [],
      },
      ns: {
        db: "common",
        coll: "organization",
      },
      documentKey: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
      },
      updateDescription: {
        updatedFields: {
          cardPrograms: [
            {
              ID: "M-001|TM001",
              name: "Comdata Credit",
              programID: "Comdata Credit",
              bankSetup: {
                error: null,
                infoEntered: false,
                name: null,
                pennyTransfersVerified: false,
              },
              active: true,
              issueCards: true,
              comdataID: {
                accountCode: "M-001",
                customerID: "TM001",
              },
            },
          ],
        },
        removedFields: [],
        truncatedArrays: [],
      },
    },
  },
  deleteCardProgram: {
    version: "0",
    id: "79963511-7208-af71-d279-7ff0bafe2fdd",
    "detail-type": "MongoDB Database Trigger for common.organization",
    source: "aws.partner/mongodb.com/stitch.trigger/620b897fbdfc5caac1400a62",
    account: "563373298995",
    time: "2022-02-15T14:47:52Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/620b897fbdfc5caac1400a62",
    ],
    detail: {
      _id: {
        _data:
          "82620BBD18000000022B022C0100296E5A1004C689136ADDBF44F4A9DC46A765C23DE0465A5F6964005A1004B823AA5298CB4F1DB2B507A755A7D0E60004",
      },
      operationType: "update",
      clusterTime: {
        T: 1644936472,
        I: 2,
      },
      fullDocument: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "no",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T09:45:40.538Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
          lastModified: 1644313540787,
        },
        cardPrograms: [],
      },
      fullDocumentBeforeChange: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
        name: "Test-Org-Name",
        currencyCode: "USD",
        fiscalYearStartDate: "",
        shippingAddress: {
          address1: "no",
          city: "no",
          state: "no",
          postalCode: "no",
          country: "aws",
        },
        status: "active",
        createdOn: "2022-02-08T09:45:40.538Z",
        timeZone: "America/Chicago",
        travelPartnersIDs: [],
        kycAMLComplete: false,
        _meta: {
          alias: "stable",
          lastModified: 1644313540787,
        },
        cardPrograms: [
          {
            ID: "M-001|TM001",
            name: "Comdata Credit",
            programID: "Comdata Credit",
            bankSetup: {
              error: null,
              infoEntered: false,
              name: null,
              pennyTransfersVerified: false,
            },
            active: true,
            issueCards: true,
            comdataID: {
              accountCode: "M-001",
              customerID: "TM001",
            },
          },
        ],
      },
      ns: {
        db: "common",
        coll: "organization",
      },
      documentKey: {
        _id: {
          Subtype: 4,
          Data: "uCOqUpjLTx2ytQenVafQ5g==",
        },
      },
      updateDescription: {
        updatedFields: {
          cardPrograms: [],
        },
        removedFields: [],
        truncatedArrays: [],
      },
    },
  },
};

export const costcenter = {
  createSNS: {
    version: "0",
    id: "0296de9f-943c-b40c-a70b-0a7f45178521",
    "detail-type": "MongoDB Database Trigger for Center.CostCenter",
    source: "aws.partner/mongodb.com/stitch.trigger/6246b503cf312261d0c04125",
    account: "563373298995",
    time: "2022-04-01T10:04:37Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/6246b503cf312261d0c04125",
    ],
    detail: {
      _id: {
        _data:
          "826246CE34000000012B022C0100296E5A10042017EC7390BC466E9309882B816DDA0C46465F696400465A4944005A10049EB4C101AF774FE0B8B1B38A52A91BB25A6F72674944005A1004450FF2A2C89E4418BA97744F54CB649A000004",
      },
      operationType: "insert",
      clusterTime: {
        T: 1648807476,
        I: 1,
      },
      fullDocument: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        archived: false,
        externalID: null,
        name: "Mongo-test",
        parentID: {
          ID: {
            Subtype: 4,
            Data: "006t9Cs9QW+Ee6eoVSrnbw==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        _meta: {
          alias: "stable",
          lastModified: 1648807476622,
        },
      },
      ns: {
        db: "Center",
        coll: "CostCenter",
      },
      documentKey: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
      },
    },
  },
  create: {
    version: "0",
    id: "0296de9f-943c-b40c-a70b-0a7f45178521",
    "detail-type": "MongoDB Database Trigger for Center.CostCenter",
    source: "aws.partner/mongodb.com/stitch.trigger/6246b503cf312261d0c04125",
    account: "563373298995",
    time: "2022-04-01T10:04:37Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/6246b503cf312261d0c04125",
    ],
    detail: {
      _id: {
        _data:
          "826246CE34000000012B022C0100296E5A10042017EC7390BC466E9309882B816DDA0C46465F696400465A4944005A10049EB4C101AF774FE0B8B1B38A52A91BB25A6F72674944005A1004450FF2A2C89E4418BA97744F54CB649A000004",
      },
      operationType: "insert",
      clusterTime: {
        T: 1648807476,
        I: 1,
      },
      fullDocument: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        archived: false,
        externalID: null,
        name: "Mongo-test",
        parentID: {
          ID: {
            Subtype: 4,
            Data: "006t9Cs9QW+Ee6eoVSrnbw==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        _meta: {
          alias: "stable",
          lastModified: 1648807476622,
        },
      },
      ns: {
        db: "Center",
        coll: "CostCenter",
      },
      documentKey: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
      },
    },
  },
  update: {
    version: "0",
    id: "2f61826a-a1c3-0027-edd4-7fd2b9c52c49",
    "detail-type": "MongoDB Database Trigger for Center.CostCenter",
    source: "aws.partner/mongodb.com/stitch.trigger/6246b503cf312261d0c04125",
    account: "563373298995",
    time: "2022-04-01T10:04:54Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/6246b503cf312261d0c04125",
    ],
    detail: {
      _id: {
        _data:
          "826246CE46000000022B022C0100296E5A10042017EC7390BC466E9309882B816DDA0C46465F696400465A4944005A10049EB4C101AF774FE0B8B1B38A52A91BB25A6F72674944005A1004450FF2A2C89E4418BA97744F54CB649A000004",
      },
      operationType: "update",
      clusterTime: {
        T: 1648807494,
        I: 2,
      },
      fullDocument: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        archived: false,
        externalID: "12345",
        name: "Mongo-test",
        parentID: {
          ID: {
            Subtype: 4,
            Data: "006t9Cs9QW+Ee6eoVSrnbw==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        _meta: {
          alias: "stable",
          lastModified: 1648807494768,
        },
      },
      fullDocumentBeforeChange: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        archived: false,
        externalID: null,
        name: "Mongo-test",
        parentID: {
          ID: {
            Subtype: 4,
            Data: "006t9Cs9QW+Ee6eoVSrnbw==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        _meta: {
          alias: "stable",
          lastModified: 1648807476622,
        },
      },
      ns: {
        db: "Center",
        coll: "CostCenter",
      },
      documentKey: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
      },
      updateDescription: {
        updatedFields: {
          _meta: {
            alias: "stable",
            lastModified: 1648807494768,
          },
          externalID: "12345",
        },
        removedFields: [],
        truncatedArrays: [],
      },
    },
  },
  rename: {
    version: "0",
    id: "2f61826a-a1c3-0027-edd4-7fd2b9c52c49",
    "detail-type": "MongoDB Database Trigger for Center.CostCenter",
    source: "aws.partner/mongodb.com/stitch.trigger/6246b503cf312261d0c04125",
    account: "563373298995",
    time: "2022-04-01T10:04:54Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/6246b503cf312261d0c04125",
    ],
    detail: {
      _id: {
        _data:
          "826246CE46000000022B022C0100296E5A10042017EC7390BC466E9309882B816DDA0C46465F696400465A4944005A10049EB4C101AF774FE0B8B1B38A52A91BB25A6F72674944005A1004450FF2A2C89E4418BA97744F54CB649A000004",
      },
      operationType: "update",
      clusterTime: {
        T: 1648807494,
        I: 2,
      },
      fullDocument: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        archived: false,
        externalID: null,
        name: "Mongo-test-renamed",
        parentID: {
          ID: {
            Subtype: 4,
            Data: "006t9Cs9QW+Ee6eoVSrnbw==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        _meta: {
          alias: "stable",
          lastModified: 1648807494768,
        },
      },
      fullDocumentBeforeChange: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        archived: false,
        externalID: null,
        name: "Mongo-test",
        parentID: {
          ID: {
            Subtype: 4,
            Data: "006t9Cs9QW+Ee6eoVSrnbw==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        _meta: {
          alias: "stable",
          lastModified: 1648807476622,
        },
      },
      ns: {
        db: "Center",
        coll: "CostCenter",
      },
      documentKey: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
      },
      updateDescription: {
        updatedFields: {
          _meta: {
            alias: "stable",
            lastModified: 1648807494768,
          },
          name: "Mongo-test-renamed",
        },
        removedFields: [],
        truncatedArrays: [],
      },
    },
  },
  delete: {
    version: "0",
    id: "2f61826a-a1c3-0027-edd4-7fd2b9c52c49",
    "detail-type": "MongoDB Database Trigger for Center.CostCenter",
    source: "aws.partner/mongodb.com/stitch.trigger/6246b503cf312261d0c04125",
    account: "563373298995",
    time: "2022-04-01T10:04:54Z",
    region: "us-west-2",
    resources: [
      "arn:aws:events:us-west-2::event-source/aws.partner/mongodb.com/stitch.trigger/6246b503cf312261d0c04125",
    ],
    detail: {
      _id: {
        _data:
          "826246CE46000000022B022C0100296E5A10042017EC7390BC466E9309882B816DDA0C46465F696400465A4944005A10049EB4C101AF774FE0B8B1B38A52A91BB25A6F72674944005A1004450FF2A2C89E4418BA97744F54CB649A000004",
      },
      operationType: "delete",
      clusterTime: {
        T: 1648807494,
        I: 2,
      },
      fullDocumentBeforeChange: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        archived: false,
        externalID: null,
        name: "Mongo-test-renamed",
        parentID: {
          ID: {
            Subtype: 4,
            Data: "006t9Cs9QW+Ee6eoVSrnbw==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
        _meta: {
          alias: "stable",
          lastModified: 1648807476622,
        },
      },
      ns: {
        db: "Center",
        coll: "CostCenter",
      },
      documentKey: {
        _id: {
          ID: {
            Subtype: 4,
            Data: "nrTBAa93T+C4sbOKUqkbsg==",
          },
          orgID: {
            Subtype: 4,
            Data: "uCOqUpjLTx2ytQenVafQ5g==",
          },
        },
      },
    },
  },
};
