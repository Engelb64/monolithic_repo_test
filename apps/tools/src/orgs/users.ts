import { fake } from "@core/fake-data";

export type UsersGenProps = {
  cardLimit: number;
  orgID: string;
  userRoles: {
    FM: {
      count: number;
      withCard: number;
    };
    SP: {
      count: number;
      withCard: number;
    };
  };
  domainName?: string;
};

export type FakeUser = {
  additionalCostCenter: string;
  cardLimit: number;
  city: string;
  country: string;
  defaultCostCenter: string;
  email: string;
  employeeID: string;
  firstName: string;
  isFinanceManager: boolean;
  issueCard: boolean;
  lastName: string;
  orgID: string;
  sendWelcomeEmail: boolean;
  shippingAddress: string;
  state: string;
  zipCode: string;
};

export const generateFakeUser = ({
  orgID,
  domainName,
  cardLimit,
  withCard,
  isFinanceManager,
}: {
  cardLimit: number;
  domainName: string;
  isFinanceManager: boolean;
  orgID: string;
  withCard: boolean;
}): FakeUser => {
  fake.seed();
  const firstName = fake.name.firstName().replace("'", "").slice(0, 15); // to prevent names like `o'conner`
  const lastName = fake.name.lastName().replace("'", "").slice(0, 15); // to prevent names like `o'conner`
  const randomizer = fake.lorem.word({ length: { min: 3, max: 10 } }); // add one more random factor

  let email = `${firstName}.${lastName}.${randomizer}@${domainName}.domain`;

  if (isFinanceManager) email = "fm." + email;

  const fakeUser: FakeUser = {
    orgID,
    sendWelcomeEmail: false,
    firstName,
    lastName,
    email,
    employeeID: fake.string.uuid(),
    isFinanceManager,
    issueCard: withCard,
    cardLimit,
    shippingAddress: fake.location.streetAddress().slice(0, 30),
    city: fake.location.city(),
    state: "US",
    country: "USA",
    zipCode: "12345",
    defaultCostCenter: "Root",
    additionalCostCenter: "",
  };

  return fakeUser;
};

export const generateUsersCsv = (fakeUsers: FakeUser[]) => {
  const rows: string[] = [];

  const header = [
    "welcomeEmail",
    "firstName",
    "lastName",
    "emailAddress",
    "employeeID",
    "FM",
    "orderCard",
    "cardLimit",
    "address1",
    "city",
    "state",
    "country",
    "zipCode",
    "defaultCostCenter",
    "costCenters",
    "address2",
    "phone",
    "defaultApprover",
  ].join(",");
  rows.push(header);

  fakeUsers.forEach((fakeUser) => {
    const data = [
      fakeUser.sendWelcomeEmail ? "Yes" : "No",
      fakeUser.firstName,
      fakeUser.lastName,
      fakeUser.email,
      fakeUser.employeeID,
      fakeUser.isFinanceManager ? "Yes" : "No",
      fakeUser.issueCard ? "Yes" : "No",
      fakeUser.cardLimit,
      fakeUser.shippingAddress,
      fakeUser.city,
      fakeUser.state,
      fakeUser.country,
      fakeUser.zipCode,
      fakeUser.defaultCostCenter,
      fakeUser.defaultCostCenter,
      "",
      "",
      "",
    ].join(",");
    rows.push(data);
  });

  return rows.join("\n");
};
