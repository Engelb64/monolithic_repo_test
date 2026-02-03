import type { ICostCenter } from "@core/center-sdk";
import { ITravelArrangerScope, ITravelArrangerUserTypes, RoleCode, type IUser } from "@core/common";

export const testToken = "test-token";
export const userID = "fbd0b04e-00a9-471a-8850-6b8fbfa553f9";
export const tmcUserID = "tmcUserID1";
export const spotnanaExistingOrgID = "existingOrgID";
export const companyRoles = ["ORG", "SOMETHING_SILLY"];
export const spotnanaFullOrgResponse = {
  organizationNode: {
    organization: {
      id: {
        id: "bda5d382-a599-412e-9350-71a5c48d2bee",
      },
      name: "checkDevSpotnana",
      phoneNumbers: [],
      legalEntities: [],
      designationTree: {
        name: "",
        children: [],
      },
      departments: [],
      costCenters: [],
      emailDomains: ["example-dev1.com"],
      billingCurrency: "USD",
      emergencyContactInfos: [],
      employeeCount: 3,
      agencyId: {
        id: "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
      },
      authConfig: {
        authProviders: [],
      },
      isSelfSignUpEnabled: false,
      announcements: [],
      isActive: true,
      organizationLogo: {
        url: "",
        data: "",
      },
      isNonCorporate: false,
      ccEmails: [],
      contractedByTmcId: {
        id: "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
      },
      bccEmails: [],
      connectors: [],
      postalAddress: {
        revision: 0,
        regionCode: "",
        languageCode: "",
        postalCode: "",
        sortingCode: "",
        administrativeArea: "",
        locality: "",
        sublocality: "",
        addressLines: [],
        recipients: [],
        organization: "",
        isDefault: false,
        description: "",
        locationCode: "",
        timezone: "",
        continentCode: "",
        regionName: "",
      },
      supportConfig: {
        contactNumbers: [],
        emailAddresses: [],
        tier: 0,
      },
      redirectUrl: "",
      expensePartnerConfig: {
        partner: 0,
        travelType: [],
        isExpensePartnerEnabled: false,
      },
      mobileRedirectUrl: "",
      features: [],
      isFake: false,
    },
    legalEntityNodes: [
      {
        legalEntity: {
          id: {
            id: "05dd5176-7724-4397-9f64-37d3910dcfbe",
          },
          name: "test_auto_org_792",
          dba: "",
          ein: "",
          address: {
            revision: 0,
            regionCode: "US",
            languageCode: "",
            postalCode: "98004",
            sortingCode: "",
            administrativeArea: "WA",
            locality: "Bellevue",
            sublocality: "",
            addressLines: ["855 106th Ave NE, #200"],
            recipients: [],
            organization: "",
            isDefault: true,
            description: "",
            locationCode: "",
            timezone: "America/Los_Angeles",
            continentCode: "",
            regionName: "Bellevue",
          },
          phoneNumbers: [],
          offices: [],
          billingCurrency: "USD",
          employeeCount: 3,
          customerAccountNumber: "05dd517677",
          isDelayedInvoicingEnabled: false,
          bookingTmcId: {
            id: "ecc5b835-8001-430c-98f8-fedeccebe4cf",
          },
          emailAddress: {
            ccEmails: [],
            bccEmails: [],
          },
          externalId: "",
        },
        offices: [
          {
            id: {
              id: "1266adc2-c944-4b6d-ab88-e6f9d06b64d6",
            },
            name: "test_auto_org_792",
            address: {
              revision: 0,
              regionCode: "US",
              languageCode: "",
              postalCode: "98004",
              sortingCode: "",
              administrativeArea: "WA",
              locality: "Bellevue",
              sublocality: "",
              addressLines: [],
              recipients: [],
              organization: "",
              isDefault: true,
              description: "",
              locationCode: "",
              timezone: "America/Los_Angeles",
              continentCode: "",
              regionName: "Bellevue",
            },
            employeeCount: 0,
            isActive: true,
            legalEntityRef: {
              id: "05dd5176-7724-4397-9f64-37d3910dcfbe",
              name: "",
            },
            externalId: "",
          },
        ],
      },
    ],
    departments: [],
    costCenters: [],
    grades: [],
    designations: [],
  },
};

export const companyResponse = {
  id: {
    id: spotnanaExistingOrgID,
  },
  name: "checkDevSpotnana",
  companyRoles,
};

export const defaultPolicyDetails = {
  id: "ID0",
  name: "DEFAULT",
  type: "DEFAULT",
  userGroups: [
    {
      userIds: [],
    },
  ],
};

export const firstPolicyDetails = {
  id: "ID1",
  name: "Policy 1",
  type: "GROUP",
  userGroups: [
    {
      userIds: [],
    },
  ],
};

export const secondPolicyDetails = {
  id: "ID2",
  name: "Policy 2",
  type: "GROUP",
  userGroups: [
    {
      userIds: [],
    },
  ],
};

export const companyPolicies = [
  {
    id: defaultPolicyDetails.id,
    name: defaultPolicyDetails.name,
  },
  {
    id: firstPolicyDetails.id,
    name: firstPolicyDetails.name,
  },
  {
    id: secondPolicyDetails.id,
    name: secondPolicyDetails.name,
  },
];

export const usersForTravelArrangerTests = [
  {
    ID: "ta_company_all",
    integrationInfo: { spotnana: { externalID: "ta_company_all" } },
    roles: [RoleCode.travelArranger],
    costCenters: [{ ID: "costcenter1" }],
    travelArrangerOfInfo: {
      scope: ITravelArrangerScope.Company,
      userType: ITravelArrangerUserTypes.All,
    },
  } as unknown as IUser,
  {
    ID: "ta_company_employees",
    integrationInfo: { spotnana: { externalID: "ta_company_employees" } },
    roles: [RoleCode.travelArranger],
    costCenters: [{ ID: "costcenter1" }],
    travelArrangerOfInfo: {
      scope: ITravelArrangerScope.Company,
      userType: ITravelArrangerUserTypes.Employees,
    },
  } as unknown as IUser,
  {
    ID: "ta_company_guests",
    integrationInfo: { spotnana: { externalID: "ta_company_guests" } },
    roles: [RoleCode.travelArranger],
    costCenters: [{ ID: "costcenter1" }],
    travelArrangerOfInfo: {
      scope: ITravelArrangerScope.Company,
      userType: ITravelArrangerUserTypes.GuestTravelers,
    },
  } as unknown as IUser,
  {
    ID: "ta_costcenters_all",
    integrationInfo: { spotnana: { externalID: "ta_costcenters_all" } },
    roles: [RoleCode.travelArranger],
    costCenters: [{ ID: "costcenter1" }],
    travelArrangerOfInfo: {
      scope: ITravelArrangerScope.CostCenters,
      userType: ITravelArrangerUserTypes.All,
      costCenters: [{ ID: "costcenter1" }],
    },
  } as unknown as IUser,
  {
    ID: "ta_costcenters_guests",
    integrationInfo: { spotnana: { externalID: "ta_costcenters_guests" } },
    roles: [RoleCode.travelArranger],
    costCenters: [{ ID: "costcenter1" }],
    travelArrangerOfInfo: {
      scope: ITravelArrangerScope.CostCenters,
      userType: ITravelArrangerUserTypes.GuestTravelers,
      costCenters: [{ ID: "costcenter1" }],
    },
  } as unknown as IUser,
  {
    ID: "ta_costcenters_employees",
    integrationInfo: { spotnana: { externalID: "ta_costcenters_employees" } },
    roles: [RoleCode.travelArranger],
    costCenters: [{ ID: "costcenter1" }],
    travelArrangerOfInfo: {
      scope: ITravelArrangerScope.CostCenters,
      userType: ITravelArrangerUserTypes.Employees,
      costCenters: [{ ID: "costcenter1" }],
    },
  } as unknown as IUser,
  {
    ID: "guest",
    integrationInfo: { spotnana: { externalID: "guest" } },
    roles: [RoleCode.guestTraveler, RoleCode.SP],
    costCenters: [{ ID: "costcenter1" }],
  } as unknown as IUser,
  {
    ID: "employee",
    integrationInfo: { spotnana: { externalID: "employee" } },
    roles: [RoleCode.SP],
    costCenters: [{ ID: "costcenter1" }],
  } as unknown as IUser,
];

export const costCentersForTravelArrangerTests = [
  {
    ID: "costcenter1",
    spenders: [
      "ta_company_all",
      "ta_company_employees",
      "ta_company_guests",
      "ta_costcenters_all",
      "ta_costcenters_employees",
      "ta_costcenters_guests",
      "guest",
      "employee",
    ],
  } as unknown as ICostCenter,
];

export function setupAPIMocks(mock: any) {
  mock.onPost("https://apis.spotnana.com/get-auth-token").reply(200, {
    token: testToken,
  });

  mock.onPost("https://apis.spotnana.com/v2/employee/create").reply(200, {
    userOrgId: {
      userId: {
        id: tmcUserID,
      },
      organizationId: {
        id: "tmcOrgID1",
      },
      agencyId: "",
      organizationAgencyId: {
        id: "tmcAgID1",
      },
      tmcInfo: {
        id: {
          id: "tmcAgID1",
        },
        primaryServiceProviderTmc: {
          tmcId: {
            id: "tmcAgID1",
          },
        },
        secondaryServiceProviderTmcs: [],
      },
    },
  });

  mock.onPost("https://apis.spotnana.com/v2/employee/update").reply(200, {});

  mock.onGet(`https://apis.spotnana.com/v2/users/${userID}`).reply(200, {
    id: userID,
    personalInfo: {
      addresses: [
        {
          addressLines: ["string"],
          administrativeArea: "CA",
          description: "San Francisco Home",
          isDefault: true,
          languageCode: "string",
          locality: "San Francisco",
          locationCode: "string",
          organization: "string",
          postalCode: "94130",
          continentCode: "AF",
          recipients: ["string"],
          regionCode: "US",
          regionName: "America",
          revision: 1,
          sortingCode: "string",
          sublocality: "string",
          timezone: "string",
        },
      ],
      dob: {
        iso8601: "2017-07-21",
      },
      email: "example@email.com",
      emergencyContactInfo: {
        address: {
          addressLines: ["string"],
          administrativeArea: "CA",
          description: "San Francisco Home",
          isDefault: true,
          languageCode: "string",
          locality: "San Francisco",
          locationCode: "string",
          organization: "string",
          postalCode: "94130",
          continentCode: "AF",
          recipients: ["string"],
          regionCode: "US",
          regionName: "America",
          revision: 1,
          sortingCode: "string",
          sublocality: "string",
          timezone: "string",
        },
        designation: "MANAGER",
        email: "emergency-contact@email.com",
        name: {
          family1: "Gandas",
          family2: "FamilyTwo",
          given: "Vichitr",
          middle: "Kumar",
          suffix: "NAME_SUFFIX_UNKNOWN",
        },
        phoneNumber: {
          countryCode: 91,
          countryCodeSource: "FROM_NUMBER_WITH_PLUS_SIGN",
          extension: "222",
          isoCountryCode: "IND",
          italianLeadingZero: true,
          nationalNumber: 8150,
          numberOfLeadingZeros: 1,
          preferredDomesticCarrierCode: "7",
          rawInput: "77777",
          type: "MOBILE",
        },
        userOrgId: {
          organizationId: {
            id: "string",
          },
          userId: {
            id: userID,
          },
          tmcInfo: {
            id: {
              id: "187818ef-96c0-4000-8374-8fee6fd5dd01",
            },
            primaryServiceProviderTmc: {
              tmcId: {
                id: "187818ef-96c0-4000-8539-c251d69c2501",
              },
            },
            secondaryServiceProviderTmcs: [
              {
                tmcId: {
                  id: "187818ef-96c0-4000-8b78-c83a6b0d4401",
                },
                supplier: "SABRE",
                travelType: "AIR",
              },
            ],
            partnerTmcId: {
              id: "187818ef-96c0-4000-8dc0-6a8702cf9d01",
            },
          },
          tmcBasicInfo: {
            contractingTmc: {
              id: {
                id: "187818ef-96c0-4000-80a7-694c3f915c01",
              },
              name: "string",
              logo: {
                data: [""],
                dimensions: {
                  height: 120,
                  width: 240,
                },
                url: "https://static.wixstatic.com/media/73f2e2_6935813e12584abda0e43d71cd2ea260~mv2.png/v1/fill/w_630,h_94,al_c,q_85,usm_0.66_1.00_0.01/Spotnana%403x.webp",
              },
            },
            bookingTmc: {
              id: {
                id: "187818ef-96c0-4000-8554-31c52634fe01",
              },
              name: "string",
              logo: {
                data: [""],
                dimensions: {
                  height: 120,
                  width: 240,
                },
                url: "https://static.wixstatic.com/media/73f2e2_6935813e12584abda0e43d71cd2ea260~mv2.png/v1/fill/w_630,h_94,al_c,q_85,usm_0.66_1.00_0.01/Spotnana%403x.webp",
              },
            },
          },
        },
      },
      gender: "FEMALE",
      identityDocs: [
        {
          passport: {
            docId: "firstDocId",
            expiryDate: {
              iso8601: "2017-07-21",
            },
            issueCountry: "INDIA",
            issuedDate: {
              iso8601: "2017-07-21",
            },
            nationalityCountry: "INDIA",
            type: "REGULAR",
          },
          immigrationDoc: {
            authorizedStayDuration: {
              iso8601: "PT19H55M",
            },
            docId: "firstDocId",
            expiryDate: {
              iso8601: "2017-07-21",
            },
            issueCountry: "INDIA",
            issuedDate: {
              iso8601: "2017-07-21",
            },
            nationalityCountry: "INDIA",
            reentryRequirementDuration: {
              iso8601: "PT19H55M",
            },
            type: "VISA",
          },
          redress: {
            number: "12345",
            issueCountry: "US",
          },
          ktn: {
            number: "12345",
            issueCountry: "US",
          },
        },
      ],
      name: {
        family1: "Gandas",
        family2: "FamilyTwo",
        given: "Vichitr",
        middle: "Kumar",
        suffix: "NAME_SUFFIX_UNKNOWN",
      },
      phoneNumbers: [
        {
          countryCode: 91,
          countryCodeSource: "FROM_NUMBER_WITH_PLUS_SIGN",
          extension: "222",
          isoCountryCode: "IND",
          italianLeadingZero: true,
          nationalNumber: 8150,
          numberOfLeadingZeros: 1,
          preferredDomesticCarrierCode: "7",
          rawInput: "77777",
          type: "MOBILE",
        },
      ],
      profilePicture: {
        data: [""],
        dimensions: {
          height: 120,
          width: 240,
        },
        url: "https://static.wixstatic.com/media/73f2e2_6935813e12584abda0e43d71cd2ea260~mv2.png/v1/fill/w_630,h_94,al_c,q_85,usm_0.66_1.00_0.01/Spotnana%403x.webp",
      },
      nationality: "Indian",
      status: "VERIFIED",
      title: "MR",
    },
    businessInfo: {
      departmentRef: {
        id: "187818ef-96c0-4000-83fa-2d0996fa8d01",
        name: "string",
      },
      designation: "MANAGER",
      email: "user@business.com",
      employeeId: "101",
      gradeRef: {
        id: "187818ef-96c0-4000-858e-7076946d7201",
        name: "string",
      },
      legalEntityRef: {
        id: "187818ef-96c0-4000-8513-66a6ce71c501",
        name: "string",
      },
      managerRef: {
        id: "187818ef-96c0-4000-8a40-9bf5bb1ad401",
        name: "string",
      },
      officeRef: {
        id: "187818ef-96c0-4000-8b55-0a080de1e018",
        name: "string",
      },
      organizationRef: {
        id: "187818ef-96c0-4000-8abc-348c7a003f01",
        name: "string",
      },
      phoneNumbers: [
        {
          countryCode: 91,
          countryCodeSource: "FROM_NUMBER_WITH_PLUS_SIGN",
          extension: "222",
          isoCountryCode: "IND",
          italianLeadingZero: true,
          nationalNumber: 8150,
          numberOfLeadingZeros: 1,
          preferredDomesticCarrierCode: "7",
          rawInput: "77777",
          type: "MOBILE",
        },
      ],
      costCenterRef: {
        id: "187818ef-96c0-4000-8b4e-64ac69547501",
        name: "string",
      },
    },
    persona: "UNKNOWN_PERSONA",
    isActive: true,
    tier: "BASIC",
    relativeOf: {
      userRef: {
        id: "187818ef-96c0-4000-8957-f4914b489501",
        name: "string",
      },
      relation: "SPOUSE",
    },
    travelPreferences: {
      preferences: {
        airPref: {
          airlinePrefs: [
            {
              airlines: ["string"],
              flightType: "DOMESTIC",
            },
          ],
          alliancePref: {
            alliances: ["UNKNOWN_ALLIANCE"],
          },
          farePref: {
            fareTypes: ["UNKNOWN_TYPE"],
          },
          homeAirport: "NEW YORK",
          mealPref: {
            exclMealPrefs: ["UNKNOWN_MEAL"],
            inclMealPrefs: ["UNKNOWN_MEAL"],
            specialMealDescription: "Veg only meal",
          },
          numStopPref: {
            numOfStops: 34,
          },
          seatAmenityPref: {
            seatAmenityTypes: ["UNKNOWN_AIR_SEAT_AMENITY_TYPE"],
          },
          seatLocationPrefs: [
            {
              cabins: ["UNKNOWN_CABIN"],
              isBulkHeadPref: false,
              maxFlightDurationInHours: 3,
              position: "WINDOW",
            },
          ],
        },
        preferredCurrency: "USD",
        railCards: [
          {
            cardNumber: "string",
            name: "Veterans Railcard",
            spotnanaCode: "VET",
            vendor: "ATOC",
          },
        ],
      },
    },
    membershipInfo: {
      membershipInfos: [
        {
          appliedTo: ["string"],
          id: "firstId",
          issuedBy: "firstIssuedBy",
          type: "AIR",
        },
      ],
    },
    travelArrangers: {
      travelArrangers: [
        {
          name: {
            family1: "Gandas",
            family2: "FamilyTwo",
            given: "Vichitr",
            middle: "Kumar",
            suffix: "NAME_SUFFIX_UNKNOWN",
          },
          email: "example@email.com",
          phoneNumbers: [
            {
              countryCode: 91,
              countryCodeSource: "FROM_NUMBER_WITH_PLUS_SIGN",
              extension: "222",
              isoCountryCode: "IND",
              italianLeadingZero: true,
              nationalNumber: 8150,
              numberOfLeadingZeros: 1,
              preferredDomesticCarrierCode: "7",
              rawInput: "77777",
              type: "MOBILE",
            },
          ],
          userId: {
            id: "187818ef-96c0-4000-8d04-893e3a301b01",
          },
        },
      ],
    },
    adhocUserInfo: {
      profileOwner: {
        userId: {
          id: "187818ef-96d0-4000-8717-438688780601",
        },
      },
      isSaved: false,
    },
    externalId: "string",
  });

  mock.onGet(`https://apis.spotnana.com/v2/users/${userID}/roles`).reply(200, {
    roles: [
      {
        roleType: "TMC_ADMIN",
      },
    ],
  });

  mock.onPost("https://apis.spotnana.com/v2/users").reply(200, {
    id: tmcUserID,
  });

  mock
    .onPut("https://apis.spotnana.com/v2/users/fbd0b04e-00a9-471a-8850-6b8fbfa553f9/personal-info")
    .reply(200, {});
  mock
    .onPut("https://apis.spotnana.com/v2/users/fbd0b04e-00a9-471a-8850-6b8fbfa553f9/business-info")
    .reply(200, {});
  mock
    .onGet(`https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}`)
    .reply(200, companyResponse);
  mock.onPut(`https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}`).reply(204);

  mock
    .onGet(`https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/legal-entities`)
    .reply(200, {
      length: 2,
      elements: [
        {
          id: "c886348d-42d0-4f34-93d3-3bc0592a4b99",
          name: "Demo Spotnana Org Creation eef",
        },
        {
          id: "612b826a-ffaa-47f4-9f66-c42ee61ef229",
          name: "Demo Spotnana Org existing 2",
        },
      ],
    });

  mock
    .onPost(
      `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/legal-entities/c886348d-42d0-4f34-93d3-3bc0592a4b99/offices`,
    )
    .reply(200, {
      id: {
        id: "someOfficeID",
      },
    });

  mock.onPost(`https://apis.spotnana.com/v1/organization/read`).reply(200, spotnanaFullOrgResponse);

  mock
    .onGet(`https://apis.spotnana.com/v2/company/${spotnanaExistingOrgID}/list-office`)
    .reply(200, {
      offices: [
        {
          address: {
            addressLines: ["555 Nowhere Ave"],
            administrativeArea: "WA",
            isDefault: true,
            locality: "Milky Way",
            postalCode: "98146",
            regionCode: "WA",
            regionName: "Milky Way",
            timezone: "America/Chicago",
          },
          employeeCount: 0,
          id: {
            id: "66082859-d24c-4d57-a3e1-40e652d4af6f",
          },
          name: "Spot User Sync",
        },
      ],
    });

  mock.onPut(`https://apis.spotnana.com/v2/users/${userID}/roles`).reply(200, {});

  mock.onPut(`https://apis.spotnana.com/v2/users/${tmcUserID}/roles`).reply(200, {});

  mock
    .onGet(`https://apis.spotnana.com/v2/company/${spotnanaExistingOrgID}/list-office`)
    .reply(200, {
      elements: companyPolicies,
    });

  mock
    .onGet(
      `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${defaultPolicyDetails.id}`,
    )
    .reply(200, defaultPolicyDetails);

  mock
    .onGet(
      `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${firstPolicyDetails.id}`,
    )
    .reply(200, firstPolicyDetails);

  mock
    .onGet(
      `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${secondPolicyDetails.id}`,
    )
    .reply(200, secondPolicyDetails);

  mock
    .onPut(
      `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${defaultPolicyDetails.id}`,
    )
    .reply(200, {});

  mock
    .onPut(
      `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${firstPolicyDetails.id}`,
    )
    .reply(200, {});

  mock
    .onPut(
      `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${secondPolicyDetails.id}`,
    )
    .reply(200, {});
}
