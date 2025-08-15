import assert from "assert";

export type StateValues = {
  antiForgeryToken: string;
  connectorType: string;
  landingPageURL: string;
  orgID: string;
  state: string;
};

type CreateInput = {
  antiForgeryToken: string;
  erpType: string;
  landingPageURL: string;
  orgID: string;
};

export const State = {
  create({ orgID, erpType, antiForgeryToken, landingPageURL }: CreateInput): string {
    const encodedOrgID = Buffer.from(orgID).toString("base64");
    const encodedERPType = Buffer.from(erpType).toString("base64");
    const encodedAntiForgeryToken = Buffer.from(antiForgeryToken).toString("base64");
    const encodedLandingPageURL = Buffer.from(landingPageURL).toString("base64");
    return `${encodedOrgID}:${encodedERPType}:${encodedAntiForgeryToken}:${encodedLandingPageURL}`;
  },

  parse(state: string): StateValues {
    assert(state, "Missing state.");
    const parts = state.split(":");
    // @ts-expect-error TS2769
    const orgID = Buffer.from(parts[0], "base64").toString();
    // @ts-expect-error TS2769
    const erpType = Buffer.from(parts[1], "base64").toString();
    // @ts-expect-error TS2769
    const antiForgeryToken = Buffer.from(parts[2], "base64").toString();
    // @ts-expect-error TS2769
    const landingPageURL = Buffer.from(parts[3], "base64").toString();

    return {
      antiForgeryToken,
      connectorType: erpType,
      landingPageURL,
      orgID,
      state,
    };
  },
};
