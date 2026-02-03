import type { ICardProgramInstance } from "@core/cards-sdk";

import type { CIDFaker } from ".";

export class CardPrograms {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  public cardProgram = (withBankError = false): ICardProgramInstance => {
    return {
      ID: this.fake.cid.ID(),
      name: this.fake.company.name(),
      programID: "Comdata Credit",
      comdataID: {
        customerID: this.fake.helpers.replaceSymbols("??##?"),
        accountCode: this.fake.helpers.replaceSymbols("?-###"),
      },
      bankSetup: {
        error: withBankError ? this.fake.lorem.sentence() : undefined,
        infoEntered: false,
        name: this.fake.company.name(),
        pennyTransfersVerified: false,
      },
      active: true,
      issueCards: true,
    };
  };
}
