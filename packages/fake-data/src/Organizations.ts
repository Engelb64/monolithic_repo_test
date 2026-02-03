import { OrgStatus, type IOrganization } from "@core/center-sdk";

import type { CIDFaker } from ".";

export class Organizations {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  public organization = (): IOrganization => {
    return {
      ID: this.fake.cid.ID(),
      name: this.fake.company.name(),
      currencyCode: "USD",
      email: this.fake.internet.exampleEmail(),
      createdOn: this.fake.date.recent().toISOString(),
      shippingAddress: this.fake.users.address(),
      cardPrograms: [],
      kycAMLComplete: false,
      fiscalYearStartDate: this.fake.date.past().toISOString(),
      timeZone: this.fake.location.timeZone(),
      status: this.fake.helpers.arrayElement([undefined, OrgStatus.Onboarding, OrgStatus.Active]), // leave off OrgStatus.Archived for now
    };
  };
}
