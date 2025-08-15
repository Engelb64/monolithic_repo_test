import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import Index from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import {
  COUNTRIES,
  GET_AIR_PROGRAMS,
  GET_CAR_PROGRAMS,
  GET_HOTEL_PROGRAMS,
  GET_PAGE_CONTEXT,
  TRAVEL_PREFERENCES_TYPES,
  UPDATE_EMAIL_PREFERENCE,
  UPDATE_LOYALTY_PROGRAM,
  UPDATE_TRAVELER,
} from "../../../common/useTravelInfo";
import { AIRLINES } from "../../../components/Expenses/IssuingCarrierField";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";
import * as constants from "../constants";
import { countries } from "./mocks";

const authUserMock = {
  ID: "5ce46eed6b24680e065a0be2",
  organization: {
    ID: "123",
    currencyCode: "USD",
    cardPrograms: [
      {
        ID: "XX123|YY2Y2",
        name: "Comdata Credit",
        active: true,
        issueCards: true,
        __typename: "CardProgram",
      },
    ],
    shippingAddress: {
      address1: "855 106th Ave NE",
      city: "BELLEVUE",
      country: "USA",
      postalCode: "98004",
      state: "WA",
    },
  },
  roles: [RoleCode.FM],
  toggles: [featureFlags.USER_TRAVEL, featureFlags.USER_TRAVEL_PREFS],
};

const mockTravel = {
  spotnana: {
    dob: {
      iso8601: "2022-07-04",
      __typename: "TmcDob",
    },
    emergencyContactInfo: {
      email: "qa@emergency.com",
      name: {
        family1: "Tester",
        family2: "QA",
        given: "Vasia",
        middle: "Petechkin",
        __typename: "TmcName",
      },
      phoneNumber: {
        countryCode: 1,
        countryCodeSource: "1",
        extension: "1",
        isoCountryCode: "US",
        italianLeadingZero: true,
        nationalNumber: 0,
        numberOfLeadingZeros: 0,
        preferredDomesticCarrierCode: "151",
        rawInput: "4358454220",
        type: "MOBILE",
        __typename: "TmcPhoneNumber",
      },
      __typename: "TmcEmergencyContactInfo",
    },
    gender: "MALE",
    identityDocs: {
      ktn: {
        number: "12345689",
        issueCountry: "US",
        __typename: "TmcKtn",
      },
      redress: {
        number: "123456",
        issueCountry: "US",
        __typename: "TmcKtn",
      },
      passport: {
        docId: "123456789",
        expiryDate: { iso8601: "2022-07-15", __typename: "TmcDate" },
        issueCountry: "US",
        issuedDate: { iso8601: "2022-07-10", __typename: "TmcDate" },
        nationalityCountry: "UK",
        __typename: "TmcPassport",
      },
      __typename: "TmcIdentityDocs",
    },
    name: {
      family1: "Trump",
      family2: "Test",
      given: "Donal",
      middle: "John",
      __typename: "TmcName",
    },
    title: "MR",
    email: "email@test.domain",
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
        __typename: "TmcPhoneNumber",
      },
    ],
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
        __typename: "TmcAddress",
      },
    ],
    __typename: "TmcTraveler",
  },
  __typename: "Traveler",
};

const mockTypes = {
  numOfStops: [],
  alliances: [],
  seatLocations: [],
  inclMealPrefs: [],
  __typename: "Traveler",
};

const mockEmailPreferencesMe = {
  confirmationEmailsPreference: {
    ccEmails: ["test@mail.com"],
    enabled: true,
    __typename: "EmailPreferencesData",
  },
  notificationEmailsPreference: {
    ccEmails: ["test1@mail.com"],
    enabled: true,
    __typename: "EmailPreferencesData",
  },
};

const mockLoyaltyProgramsMe = [
  {
    appliedTo: [],
    id: "1asd",
    issuedBy: "B6",
    type: "AIR",
    __typename: "TmcLoyaltyProgram",
  },
];

const mocksRequests = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      fetchPolicy: "network-only",
      nextFetchPolicy: "cache-first",
      variables: {
        tmc: "spotnana",
      },
    },
    result: {
      data: {
        travelerMe: mockTravel,
        travelPreferencesMe: {
          spotnana: {
            preferences: null,
            __typename: "TmcTravelPreferences",
          },
          __typename: "TravelPreferences",
        },
        emailPreferencesMe: {
          spotnana: {
            ...mockEmailPreferencesMe,
            __typename: "TmcEmailPreferences",
          },
          __typename: "EmailPreferences",
        },
        loyaltyProgramsMe: {
          spotnana: mockLoyaltyProgramsMe,
          __typename: "LoyaltyProgram",
        },
      },
    },
  },
  {
    request: {
      query: AIRLINES,
    },
    result: {
      data: {
        airlines: [
          {
            accountCode: null,
            airlineName: "Asta Linhas Aereas Ltda",
            __typename: "Airline",
          },
        ],
      },
    },
  },
  {
    request: {
      query: COUNTRIES,
    },
    result: {
      data: {
        countries,
      },
    },
  },
  {
    request: {
      query: GET_PAGE_CONTEXT,
      fetchPolicy: "network-only",
      nextFetchPolicy: "cache-first",
      variables: {
        tmc: "spotnana",
      },
    },
    result: {
      data: {
        travelerMe: mockTravel,
        travelPreferencesMe: {
          spotnana: {
            preferences: null,
            __typename: "TmcTravelPreferences",
          },
          __typename: "TravelPreferences",
        },
        emailPreferencesMe: {
          spotnana: {
            ...mockEmailPreferencesMe,
            __typename: "TmcEmailPreferences",
          },
          __typename: "EmailPreferences",
        },
        loyaltyProgramsMe: {
          spotnana: mockLoyaltyProgramsMe,
          __typename: "LoyaltyProgram",
        },
      },
    },
  },
  {
    request: {
      query: TRAVEL_PREFERENCES_TYPES,
      variables: {
        tmc: "spotnana",
      },
    },
    result: {
      data: {
        travelPreferencesTypes: mockTypes,
        __typename: "TravelPreferencesTypes",
      },
    },
  },
  {
    request: {
      query: GET_AIR_PROGRAMS,
      fetchPolicy: "network-only",
      variables: {
        tmc: "spotnana",
      },
    },
    result: {
      data: {
        airLoyaltyProgramsList: [
          {
            ID: "B6",
            name: "JetBlue Airways",
            __typename: "LoyaltyProgramsOption",
          },
          {
            ID: "A3",
            name: "Aegean Airlines",
            __typename: "LoyaltyProgramsOption",
          },
          {
            ID: "SU",
            name: "Aeroflot Russian Airlines",
            __typename: "LoyaltyProgramsOption",
          },
        ],
      },
    },
  },
  {
    request: {
      query: GET_HOTEL_PROGRAMS,
      fetchPolicy: "network-only",
      variables: {
        tmc: "spotnana",
      },
    },
    result: {
      data: {
        hotelLoyaltyProgramsList: [
          {
            ID: "RT",
            name: "Accor Live Limitless",
            __typename: "LoyaltyProgramsOption",
          },
          {
            ID: "FH",
            name: "Fiesta Rewards",
            __typename: "LoyaltyProgramsOption",
          },
          {
            ID: "JT",
            name: "Jumeirah One",
            __typename: "LoyaltyProgramsOption",
          },
        ],
      },
    },
  },
  {
    request: {
      query: GET_CAR_PROGRAMS,
      fetchPolicy: "network-only",
      variables: {
        tmc: "spotnana",
      },
    },
    result: {
      data: {
        carLoyaltyProgramsList: [
          {
            ID: "ET",
            name: "Enterprise - Enterprise Plus",
            __typename: "LoyaltyProgramsOption",
          },
          {
            ID: "ZE",
            name: "Hertz - Gold Plus Rewards",
            __typename: "LoyaltyProgramsOption",
          },
          {
            ID: "ZI",
            name: "Avis - Avis Preferred",
            __typename: "LoyaltyProgramsOption",
          },
        ],
      },
    },
  },
];

const mockUpdateInfo = {
  spotnana: {
    dob: {
      iso8601: "2022-08-18",
      __typename: "TmcDob",
    },
    name: {
      family1: "family1",
      family2: "family2",
      given: "given",
      middle: "middle",
      __typename: "TmcName",
    },
    gender: "gender",
    title: "title",
    __typename: "TmcTraveler",
  },
};

jest.mock("../../../services/rest/api");

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter>
    <MockedProvider
      cache={mockCache}
      resolvers={localResolvers.resolvers}
      mocks={mocks}
      addTypename
    >
      <AuthUserContext.Provider value={authUser}>
        <Index {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </MemoryRouter>
);

describe("TravelInfoPage component", () => {
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
    const closeNotifierBtn = document.querySelectorAll(".ant-notification-notice-close");
    if (closeNotifierBtn.length) fireEvent.click(closeNotifierBtn[0]);
  });

  it("should render without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={mocksRequests} />);

    await findByText("Traveler info");
    await findByText("Contact information");
    await findByText("Travel documents");
    await findByText("Emergency contact");
    await findByText("Alerts");
    await findByText("Loyalty programs");
  });

  it("should render correct travel info", async () => {
    const { findByText } = render(<TestComponent mocks={mocksRequests} />);
    await findByText(
      `Mr. ${mockTravel.spotnana.name.given} ${mockTravel.spotnana.name.middle} ${mockTravel.spotnana.name.family1} ${mockTravel.spotnana.name.family2}`,
    );
    await findByText("04 July 2022");
    await findByText("Male");
  });

  it("should render travel documents info", async () => {
    const { findByText } = render(<TestComponent mocks={mocksRequests} />);
    await findByText(mockTravel.spotnana.identityDocs.passport.docId);
    await findByText(mockTravel.spotnana.identityDocs.passport.nationalityCountry);
    await findByText("15 July 2022");
    await findByText("10 July 2022");
    await findByText(mockTravel.spotnana.identityDocs.ktn.number);
    await findByText(mockTravel.spotnana.identityDocs.redress.number);
  });

  it("should render emergency contract info", async () => {
    const { findByText } = render(<TestComponent mocks={mocksRequests} />);
    await findByText(
      `${mockTravel.spotnana.emergencyContactInfo.name.given} ${mockTravel.spotnana.emergencyContactInfo.name.middle} ${mockTravel.spotnana.emergencyContactInfo.name.family1}`,
    );
    await findByText(mockTravel.spotnana.emergencyContactInfo.email);
    await findByText("+1 (435) 845-4220");
  });

  it("should show modal after click edit contact information and cancel button ok", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const editBtn = await findByTestId("edit-trav-contact-info-btn");
    expect(editBtn).toBeEnabled();
    fireEvent.click(editBtn);

    const input = await findByTestId(constants.GIVEN);
    fireEvent.change(input, {
      target: { value: "test" },
    });

    const cancelBtn = await findByTestId("cancel-trav-contact-info-btn");
    fireEvent.click(cancelBtn);

    const modal = getByText("Are you sure you want to cancel edit info?");
    expect(modal).toBeInTheDocument();

    const okBtn = await findByTestId("ok-modal");
    fireEvent.click(okBtn);

    expect(editBtn).toBeEnabled();
  });

  it("should show modal after click edit emergency contact and cancel button ok", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const editBtn = await findByTestId("edit-emergency-contact-btn");
    expect(editBtn).toBeEnabled();
    fireEvent.click(editBtn);

    const firstNameInput = await findByTestId(constants.GIVEN);
    fireEvent.change(firstNameInput, {
      target: { value: "test" },
    });

    const cancelBtn = await findByTestId("cancel-emergency-contact-btn");
    fireEvent.click(cancelBtn);

    const modal = getByText("Are you sure you want to cancel edit info?");
    expect(modal).toBeInTheDocument();

    const okBtn = await findByTestId("ok-modal");
    fireEvent.click(okBtn);

    expect(editBtn).toBeEnabled();
  });

  it("should show modal after click edit travel documents and cancel button ok", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const editBtn = await findByTestId("edit-travel-documents-btn");
    expect(editBtn).toBeEnabled();
    fireEvent.click(editBtn);

    const firstNameInput = await findByTestId(constants.DOC_ID);
    fireEvent.change(firstNameInput, {
      target: { value: "123" },
    });

    const cancelBtn = await findByTestId("cancel-travel-documents-btn");
    fireEvent.click(cancelBtn);

    const modal = getByText("Are you sure you want to cancel edit info?");
    expect(modal).toBeInTheDocument();

    const okBtn = await findByTestId("ok-modal");
    fireEvent.click(okBtn);

    expect(editBtn).toBeEnabled();
  });

  it("should show modal after click edit travel documents and cancel button cancel", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const editBtn = await findByTestId("edit-travel-documents-btn");
    expect(editBtn).toBeEnabled();
    fireEvent.click(editBtn);

    const firstNameInput = await findByTestId(constants.DOC_ID);
    fireEvent.change(firstNameInput, {
      target: { value: "123" },
    });

    const cancelBtn = await findByTestId("cancel-travel-documents-btn");
    fireEvent.click(cancelBtn);

    const modal = getByText("Are you sure you want to cancel edit info?");
    expect(modal).toBeInTheDocument();

    const cancelModalBtn = await findByTestId("cancel-modal");
    fireEvent.click(cancelModalBtn);

    expect(cancelBtn).toBeEnabled();
  });

  it("should show modal after click edit emergency contact and cancel button cancel", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const editBtn = await findByTestId("edit-emergency-contact-btn");
    expect(editBtn).toBeEnabled();
    fireEvent.click(editBtn);

    const firstNameInput = await findByTestId(constants.GIVEN);
    fireEvent.change(firstNameInput, {
      target: { value: "test" },
    });

    const cancelBtn = await findByTestId("cancel-emergency-contact-btn");
    fireEvent.click(cancelBtn);

    const modal = getByText("Are you sure you want to cancel edit info?");
    expect(modal).toBeInTheDocument();

    const cancelModalBtn = await findByTestId("cancel-modal");
    fireEvent.click(cancelModalBtn);

    expect(cancelBtn).toBeEnabled();
  });

  it("should show modal after click edit contact information and cancel button cancel", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const editBtn = await findByTestId("edit-trav-contact-info-btn");
    expect(editBtn).toBeEnabled();
    fireEvent.click(editBtn);

    const input = await findByTestId(constants.GIVEN);
    fireEvent.change(input, {
      target: { value: "test" },
    });

    const cancelBtn = await findByTestId("cancel-trav-contact-info-btn");
    fireEvent.click(cancelBtn);

    const modal = getByText("Are you sure you want to cancel edit info?");
    expect(modal).toBeInTheDocument();

    const cancelModalBtn = await findByTestId("cancel-modal");
    fireEvent.click(cancelModalBtn);

    expect(cancelBtn).toBeEnabled();
  });

  it("should show validation contact information after click update", async () => {
    const { findByTestId, findByText, findAllByRole } = render(
      <TestComponent mocks={mocksRequests} />,
    );
    const editBtn = await findByTestId("edit-trav-contact-info-btn");
    fireEvent.click(editBtn);

    let input = await findByTestId(constants.GIVEN);
    fireEvent.change(input, {
      target: { value: "" },
    });
    input = await findByTestId(constants.FAMILY1);
    fireEvent.change(input, {
      target: { value: "" },
    });
    input = await findByTestId(constants.MIDDLE);
    fireEvent.change(input, {
      target: { value: "@" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.PHONE}`);
    fireEvent.change(input, {
      target: { value: "" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.EMAIL}`);
    fireEvent.change(input, {
      target: { value: "" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.HOME_ADDRESS}`);
    fireEvent.change(input, {
      target: { value: "" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.STATE}`);
    fireEvent.change(input, {
      target: { value: "" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.ZIP_CODE}`);
    fireEvent.change(input, {
      target: { value: "" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.CITY}`);
    fireEvent.change(input, {
      target: { value: "" },
    });

    input = await findByTestId(constants.GENDER);
    fireEvent.click(input);
    let dropdownOptions = await findAllByRole("option");
    fireEvent.click(dropdownOptions[0]);

    input = await findByTestId(constants.TITLE);
    fireEvent.click(input);
    dropdownOptions = await findAllByRole("option");
    fireEvent.click(dropdownOptions[2]);

    await findByText("Please select the right title");

    fireEvent.click(dropdownOptions[1]);
    input = await findByTestId(constants.GENDER);
    fireEvent.click(input);
    dropdownOptions = await findAllByRole("option");
    fireEvent.click(dropdownOptions[0]);

    await findByText("Please select the right gender");

    const updateBtn = await findByTestId("update-trav-contact-info-btn");
    fireEvent.click(updateBtn);

    await findByText("First name is required");
    await findByText("Last name is required");
    await findByText("Please enter a phone number using numbers only");
    await findByText("Please enter a valid email address");
    await findByText("Address is required");
    await findByText("State is required");
    await findByText("Zip code is required");
    await findByText("City is required");
  });

  it("should show validation travel documents after click update", async () => {
    const request = {
      spotnana: {
        dob: { iso8601: mockTravel.spotnana.dob.iso8601 },
        name: {
          family1: mockTravel.spotnana.name.family1,
          family2: mockTravel.spotnana.name.family2,
          given: "test",
          middle: mockTravel.spotnana.name.middle,
        },
        gender: mockTravel.spotnana.gender,
        title: mockTravel.spotnana.title,
      },
    };

    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_TRAVELER,
              awaitRefetchQueries: true,
              variables: {
                tmc: "spotnana",
                userID: "test-user-id",
                input: request,
              },
            },
            result: {
              data: {
                updateTravelerMe: {
                  spotnana: {
                    ...mockTravel.spotnana,
                    __typename: "TmcTraveler",
                  },
                  __typename: "UpdateTraveler",
                },
              },
            },
          },
        ]}
      />,
    );
    await wait();

    const editBtn = await findByTestId("edit-travel-documents-btn");
    fireEvent.click(editBtn);

    const doc = await findByTestId(constants.DOC_ID);
    fireEvent.change(doc, {
      target: { value: "" },
    });
    const updateBtn = await findByTestId("update-travel-documents-btn");
    fireEvent.click(updateBtn);
    await wait();

    await findByText("Please enter the passport number");
  });

  it("should show validation travel emergency contact click update", async () => {
    const { findByTestId, findByText } = render(<TestComponent mocks={mocksRequests} />);
    const editBtn = await findByTestId("edit-emergency-contact-btn");
    fireEvent.click(editBtn);
    const updateBtn = await findByTestId("update-emergency-contact-btn");

    const firstNameInput = await findByTestId(constants.GIVEN);
    fireEvent.change(firstNameInput, {
      target: { value: "" },
    });
    const secondNameInput = await findByTestId(constants.FAMILY1);
    fireEvent.change(secondNameInput, {
      target: { value: "" },
    });
    const middleNameInput = await findByTestId(constants.MIDDLE);
    fireEvent.change(middleNameInput, {
      target: { value: "$" },
    });
    const emailInput = await findByTestId(constants.EMAIL);
    fireEvent.change(emailInput, {
      target: { value: "" },
    });
    const phoneInput = await findByTestId(constants.PHONE);
    fireEvent.change(phoneInput, {
      target: { value: "" },
    });

    fireEvent.click(updateBtn);

    await findByText("Please, set the phone number");
    await findByText("Please fill the first name field");
    await findByText("Please fill the last name field");
    await findByText("Please fill the field without special characters or leading/trailing spaces");
    await findByText("Please enter a valid email address");
  });

  it("should not allow leading/trailing spaces in travel emergency contact", async () => {
    const { findByTestId, findAllByText } = render(<TestComponent mocks={mocksRequests} />);
    const editBtn = await findByTestId("edit-emergency-contact-btn");
    fireEvent.click(editBtn);
    const updateBtn = await findByTestId("update-emergency-contact-btn");

    const firstNameInput = await findByTestId(constants.GIVEN);
    fireEvent.change(firstNameInput, {
      target: { value: " First" },
    });
    const secondNameInput = await findByTestId(constants.FAMILY1);
    fireEvent.change(secondNameInput, {
      target: { value: "Second " },
    });
    const middleNameInput = await findByTestId(constants.MIDDLE);
    fireEvent.change(middleNameInput, {
      target: { value: " Middle " },
    });

    fireEvent.click(updateBtn);

    const result = await findAllByText(
      "Please fill the field without special characters or leading/trailing spaces",
    );
    expect(result.length).toBe(3);
  });

  it("should send success after click update contact information", async () => {
    const request = {
      spotnana: {
        dob: { iso8601: mockTravel.spotnana.dob.iso8601 },
        name: {
          family1: mockTravel.spotnana.name.family1,
          family2: mockTravel.spotnana.name.family2,
          given: "test",
          middle: mockTravel.spotnana.name.middle,
        },
        gender: mockTravel.spotnana.gender,
        title: mockTravel.spotnana.title,
        email: "a@a.test.com",
        phoneNumbers: [
          {
            countryCode: 1,
            extension: "1",
            rawInput: "1111111111",
            countryCodeSource: "UNSPECIFIED",
            isoCountryCode: "US",
            italianLeadingZero: false,
            nationalNumber: 0,
            numberOfLeadingZeros: 0,
            preferredDomesticCarrierCode: "",
            type: "MOBILE",
          },
        ],
        addresses: [
          {
            addressLines: ["Abc test"],
            administrativeArea: "USA",
            isDefault: true,
            locality: "Test",
            postalCode: "12345",
            regionCode: "US",
          },
        ],
      },
    };

    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_TRAVELER,
              awaitRefetchQueries: true,
              variables: {
                tmc: "spotnana",
                input: request,
              },
            },
            result: {
              data: {
                updateTravelerMe: {
                  spotnana: {
                    ...mockTravel.spotnana,
                    __typename: "TmcTraveler",
                  },
                  __typename: "UpdateTraveler",
                },
              },
            },
          },
        ]}
      />,
    );
    await wait();
    const editBtn = await findByTestId("edit-trav-contact-info-btn");
    fireEvent.click(editBtn);

    let input = await findByTestId(constants.GIVEN);
    fireEvent.change(input, {
      target: { value: "test" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.PHONE}`);
    fireEvent.change(input, {
      target: { value: "1111111111" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.EMAIL}`);
    fireEvent.change(input, {
      target: { value: "a@a.test.com" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.HOME_ADDRESS}`);
    fireEvent.change(input, {
      target: { value: "Abc test" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.STATE}`);
    fireEvent.change(input, {
      target: { value: "USA" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.ZIP_CODE}`);
    fireEvent.change(input, {
      target: { value: "12345" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.CITY}`);
    fireEvent.change(input, {
      target: { value: "Test" },
    });

    const updateBtn = await findByTestId("update-trav-contact-info-btn");
    fireEvent.click(updateBtn);

    await findByText("Contact information have been saved.");
  });

  it("should send success after click update travel documents", async () => {
    const request = {
      spotnana: {
        identityDocs: {
          passport: {
            docId: "123",
            issueCountry: mockTravel.spotnana.identityDocs.passport.issueCountry,
            nationalityCountry: mockTravel.spotnana.identityDocs.passport.nationalityCountry,
            expiryDate: {
              iso8601: mockTravel.spotnana.identityDocs.passport.expiryDate.iso8601,
            },
            issuedDate: {
              iso8601: mockTravel.spotnana.identityDocs.passport.issuedDate.iso8601,
            },
          },
          ktn: {
            number: mockTravel.spotnana.identityDocs.ktn.number,
            issueCountry: mockTravel.spotnana.identityDocs.passport.issueCountry,
          },
          redress: {
            number: mockTravel.spotnana.identityDocs.redress.number,
            issueCountry: mockTravel.spotnana.identityDocs.passport.issueCountry,
          },
        },
      },
    };

    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_TRAVELER,
              awaitRefetchQueries: true,
              variables: {
                tmc: "spotnana",
                input: request,
              },
            },
            result: {
              data: {
                updateTravelerMe: {
                  spotnana: {
                    ...mockTravel.spotnana,
                    __typename: "TmcTraveler",
                  },
                  __typename: "UpdateTraveler",
                },
              },
            },
          },
        ]}
      />,
    );
    await wait();
    const editBtn = await findByTestId("edit-travel-documents-btn");
    fireEvent.click(editBtn);

    const firstNameInput = await findByTestId(constants.DOC_ID);
    fireEvent.change(firstNameInput, {
      target: { value: "123" },
    });
    const updateBtn = await findByTestId("update-travel-documents-btn");
    fireEvent.click(updateBtn);

    await findByText("Travel documents have been saved.");
  });

  it("should send success after click emergency contact info", async () => {
    const request = {
      spotnana: {
        emergencyContactInfo: {
          email: mockTravel.spotnana.emergencyContactInfo.email,
          name: {
            given: "test",
            middle: mockTravel.spotnana.emergencyContactInfo.name.middle,
            family1: mockTravel.spotnana.emergencyContactInfo.name.family1,
          },
          phoneNumber: {
            rawInput: mockTravel.spotnana.emergencyContactInfo.phoneNumber.rawInput,
            extension: "1",
          },
        },
      },
    };

    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_TRAVELER,
              awaitRefetchQueries: true,
              variables: {
                tmc: "spotnana",
                input: request,
              },
            },
            result: {
              data: {
                updateTravelerMe: {
                  spotnana: {
                    ...mockTravel.spotnana,
                    __typename: "TmcTraveler",
                  },
                  __typename: "UpdateTraveler",
                },
              },
            },
          },
        ]}
      />,
    );
    await wait();
    const editBtn = await findByTestId("edit-emergency-contact-btn");
    fireEvent.click(editBtn);

    const firstNameInput = await findByTestId(constants.GIVEN);
    const phoneInput = await findByTestId(constants.PHONE);
    fireEvent.change(firstNameInput, {
      target: { value: "test" },
    });

    fireEvent.focus(phoneInput);
    const updateBtn = await findByTestId("update-emergency-contact-btn");
    fireEvent.click(updateBtn);

    await findByText("Emergency contact have been saved.");
  });

  it("should send error after click update contact information", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_TRAVELER,
              awaitRefetchQueries: true,
              variables: {
                tmc: "spotnana",
                input: mockUpdateInfo,
              },
            },
            error: {
              message: "GraphQL Error.",
            },
          },
        ]}
      />,
    );

    const editBtn = await findByTestId("edit-trav-contact-info-btn");
    fireEvent.click(editBtn);

    let input = await findByTestId(constants.GIVEN);
    fireEvent.change(input, {
      target: { value: "test" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.PHONE}`);
    fireEvent.change(input, {
      target: { value: "1111111111" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.EMAIL}`);
    fireEvent.change(input, {
      target: { value: "a@a.test.com" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.HOME_ADDRESS}`);
    fireEvent.change(input, {
      target: { value: "Abc test" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.STATE}`);
    fireEvent.change(input, {
      target: { value: "USA" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.ZIP_CODE}`);
    fireEvent.change(input, {
      target: { value: "12345" },
    });
    input = await findByTestId(`${constants.CONTACT_INFO}_${constants.CITY}`);
    fireEvent.change(input, {
      target: { value: "Test" },
    });

    const updateBtn = await findByTestId("update-trav-contact-info-btn");
    fireEvent.click(updateBtn);

    await findByText("Contact information have not been saved.");
  });

  it("should send error after click update travel documents", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_TRAVELER,
              awaitRefetchQueries: true,
              variables: {
                tmc: "spotnana",
                input: mockUpdateInfo,
              },
            },
            error: {
              message: "GraphQL Error.",
            },
          },
        ]}
      />,
    );

    const editBtn = await findByTestId("edit-travel-documents-btn");
    fireEvent.click(editBtn);

    const firstNameInput = await findByTestId(constants.DOC_ID);
    fireEvent.change(firstNameInput, {
      target: { value: "123" },
    });
    const updateBtn = await findByTestId("update-travel-documents-btn");
    fireEvent.click(updateBtn);

    await findByText("Travel documents have not been saved.");
  });

  it("should send error after click update emergency contact", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_TRAVELER,
              awaitRefetchQueries: true,
              variables: {
                tmc: "spotnana",
                input: mockUpdateInfo,
              },
            },
            error: {
              message: "GraphQL Error.",
            },
          },
        ]}
      />,
    );

    await wait();
    const editBtn = await findByTestId("edit-emergency-contact-btn");
    fireEvent.click(editBtn);

    const firstNameInput = await findByTestId(constants.GIVEN);
    const phoneInput = await findByTestId(constants.PHONE);
    fireEvent.change(firstNameInput, {
      target: { value: "test" },
    });
    fireEvent.focus(phoneInput);
    const updateBtn = await findByTestId("update-emergency-contact-btn");
    fireEvent.click(updateBtn);

    await findByText("Emergency contact have not been saved.");
  });

  it("should render Alerts info and Loyalty programs", async () => {
    const { findByText } = render(<TestComponent mocks={mocksRequests} />);
    await findByText(mockEmailPreferencesMe.confirmationEmailsPreference.ccEmails[0]);
    await findByText(mockEmailPreferencesMe.notificationEmailsPreference.ccEmails[0]);
    await findByText("Confirmation emails");
    await findByText("Flight notification");

    await findByText("Air");
    await findByText("JetBlue Airways");
    await findByText("Lodging");
    await findByText("Car rental");
  });

  it("should show cancel modal after click edit and do changes Alerts", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const editBtn = await findByTestId("edit-email-pref-btn");
    expect(editBtn).toBeEnabled();
    fireEvent.click(editBtn);

    const firstConfirmInput = await findByTestId("confirmation-email-input-0");
    fireEvent.change(firstConfirmInput, {
      target: { value: "test111@mail.com" },
    });

    const firstNotifyInput = await findByTestId("notification-email-input-0");
    fireEvent.change(firstNotifyInput, {
      target: { value: "test222@mail.com" },
    });

    const cancelBtn = await findByTestId("cancel-email-pref-btn");
    fireEvent.click(cancelBtn);

    const modal = getByText("Are you sure you want to cancel edit info?");
    expect(modal).toBeInTheDocument();

    const cancelModalBtn = await findByTestId("cancel-modal");
    fireEvent.click(cancelModalBtn);

    expect(cancelBtn).toBeEnabled();
  });

  it("should show cancel modal after click edit and do changes Loyalty", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const editBtn = await findByTestId("edit-loyalty-pref-btn");
    expect(editBtn).toBeEnabled();
    fireEvent.click(editBtn);

    const firstHotelInput = await findByTestId("HOTEL0input");
    fireEvent.change(firstHotelInput, {
      target: { value: "some-id-123" },
    });

    const firstHotelSelect = await findByTestId("HOTEL0select");
    fireEvent.click(firstHotelSelect);
    const options = getByText("Accor Live Limitless");
    fireEvent.click(options);

    const cancelBtn = await findByTestId("cancel-loyalty-pref-btn");
    fireEvent.click(cancelBtn);

    const modal = getByText("Are you sure you want to cancel edit info?");
    expect(modal).toBeInTheDocument();

    const cancelModalBtn = await findByTestId("cancel-modal");
    fireEvent.click(cancelModalBtn);

    expect(cancelBtn).toBeEnabled();
  });

  it("check validation on Alerts block", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const invalidEmail = "invalid_email";
    const validEmail = "valide@mail.com";

    const editBtn = await findByTestId("edit-email-pref-btn");
    expect(editBtn).toBeEnabled();
    fireEvent.click(editBtn);

    const firstConfirmInput = await findByTestId("confirmation-email-input-0");
    fireEvent.change(firstConfirmInput, {
      target: { value: invalidEmail },
    });

    const error = getByText("Please enter a valid email address");
    expect(error).toBeInTheDocument();

    fireEvent.change(firstConfirmInput, {
      target: { value: validEmail },
    });

    const cancelBtn = await findByTestId("cancel-email-pref-btn");
    fireEvent.click(cancelBtn);

    const modal = getByText("Are you sure you want to cancel edit info?");
    expect(modal).toBeInTheDocument();

    const cancelModalBtn = await findByTestId("cancel-modal");
    fireEvent.click(cancelModalBtn);

    expect(cancelBtn).toBeEnabled();
  });

  it("check validation on Loyalty block", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const editBtn = await findByTestId("edit-loyalty-pref-btn");
    expect(editBtn).toBeEnabled();
    fireEvent.click(editBtn);

    const firstHotelInput = await findByTestId("HOTEL0input");
    fireEvent.change(firstHotelInput, {
      target: { value: "some-id-123" },
    });

    const loyaltyError = getByText("Please select a program");
    expect(loyaltyError).toBeInTheDocument();
    fireEvent.change(firstHotelInput, {
      target: { value: "" },
    });

    const firstHotelSelect = await findByTestId("HOTEL0select");
    fireEvent.click(firstHotelSelect);
    const options = getByText("Accor Live Limitless");
    fireEvent.click(options);

    const programError = getByText("Please add program number");
    expect(programError).toBeInTheDocument();
  });

  it("should update Loyalty Programs", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_LOYALTY_PROGRAM,
              awaitRefetchQueries: true,
              variables: {
                tmc: "spotnana",
                input: {
                  spotnana: [
                    {
                      appliedTo: [],
                      id: "testid123",
                      issuedBy: "B6",
                      type: "AIR",
                      __typename: "TmcLoyaltyProgram",
                    },
                  ],
                },
              },
              refetchQueries: [
                {
                  query: GET_PAGE_CONTEXT,
                  variables: {
                    tmc: "spotnana",
                  },
                },
              ],
            },
            result: {
              data: {
                updateLoyaltyProgramsMe: {
                  spotnana: [
                    {
                      appliedTo: [],
                      id: "testid123",
                      issuedBy: "B6",
                      type: "AIR",
                      __typename: "TmcLoyaltyProgram",
                    },
                  ],
                  __typename: "LoyaltyProgram",
                },
              },
            },
          },
        ]}
      />,
    );

    await wait();
    const editBtn = await findByTestId("edit-loyalty-pref-btn");
    fireEvent.click(editBtn);

    const firstHotelInput = await findByTestId("AIR0input");
    fireEvent.change(firstHotelInput, {
      target: { value: "testid123" },
    });

    const updateBtn = await findByTestId("update-loyalty-pref-btn");
    fireEvent.click(updateBtn);

    await findByText("Loyalty programs have been saved.");
  });

  it("should update Alerts", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...mocksRequests,
          {
            request: {
              query: UPDATE_EMAIL_PREFERENCE,
              awaitRefetchQueries: true,
              variables: {
                tmc: "spotnana",
                input: {
                  spotnana: {
                    confirmationEmailsPreference: {
                      enabled: true,
                      ccEmails: ["newtestmail@mail.com"],
                      __typename: "EmailPreferencesData",
                    },
                    notificationEmailsPreference: {
                      enabled: true,
                      ccEmails: ["test1@mail.com"],
                      __typename: "EmailPreferencesData",
                    },
                    __typename: "TmcEmailPreferences",
                  },
                },
              },
              refetchQueries: [
                {
                  query: GET_PAGE_CONTEXT,
                  variables: {
                    tmc: "spotnana",
                  },
                },
              ],
            },
            result: {
              data: {
                updateEmailPreferencesMe: {
                  spotnana: {
                    confirmationEmailsPreference: {
                      enabled: true,
                      ccEmails: ["newtestmail@mail.com"],
                      __typename: "EmailPreferencesData",
                    },
                    notificationEmailsPreference: {
                      enabled: true,
                      ccEmails: ["test1@mail.com"],
                      __typename: "EmailPreferencesData",
                    },
                    __typename: "TmcEmailPreferences",
                  },
                  __typename: "EmailPreferences",
                },
              },
            },
          },
        ]}
      />,
    );

    await wait();
    const editBtn = await findByTestId("edit-email-pref-btn");
    fireEvent.click(editBtn);

    const firstConfirmInput = await findByTestId("confirmation-email-input-0");
    fireEvent.change(firstConfirmInput, {
      target: { value: "newtestmail@mail.com" },
    });

    const updateBtn = await findByTestId("update-email-pref-btn");
    fireEvent.click(updateBtn);

    await findByText("Alerts have been saved.");
  });

  it("check zip code validation on Contact information block", async () => {
    const { findByTestId, findByText } = render(<TestComponent mocks={mocksRequests} />);

    await wait();
    const editBtn = await findByTestId("edit-trav-contact-info-btn");
    fireEvent.click(editBtn);

    const zipCodeInput = await findByTestId("contact-info_postalCode");
    fireEvent.change(zipCodeInput, {
      target: { value: "" },
    });
    await findByText("Zip code is required");
    fireEvent.change(zipCodeInput, {
      target: { value: "1234" },
    });
    await findByText("Invalid ZIP Code format. Please fill a valid value.");
    fireEvent.change(zipCodeInput, {
      target: { value: "123456" },
    });
    await findByText("Invalid ZIP Code format. Please fill a valid value.");
  });
});
