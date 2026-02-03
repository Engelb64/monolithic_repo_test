import { RoleCode, UserBase as User, type IAddress, type IUser } from "@core/common";

import type { CIDFaker } from ".";

export class Users {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  public user = ({
    id,
    orgID,
    roles,
    toggles,
  }: { id?: string; orgID?: string; roles?: RoleCode[]; toggles?: string[] } = {}): IUser => {
    const email = this.fake.internet.email();
    // This is missing properties but good enough for tests)
    return new User({
      ID: id ?? this.fake.cid.ID(),
      orgID: orgID || this.fake.cid.ID(),
      loginID: email,
      firstName: this.fake.person.firstName(),
      lastName: this.fake.person.lastName(),
      emailAddress: email,
      roles: roles ?? [RoleCode.SP],
      toggles: toggles ?? [],
      cards: [],
    });
  };

  public address = (): IAddress => {
    const state = this.fake.location.state({ abbreviated: true });
    return {
      address1: this.fake.location.streetAddress(),
      city: this.fake.location.city(),
      state,
      country: this.fake.location.countryCode(),
      postalCode: String(this.fake.location.zipCode({ state })),
    };
  };
}
