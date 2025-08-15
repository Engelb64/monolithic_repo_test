export type TravelPolicyRecord = {
  ID: string;
  conditions: string;
  description: string;
  name: string;
  sourceIDs: { sourceID: { ID: string }; sourceName: string }[];
  type: string;
};

export enum PolicyTypes {
  carType = "vehicleRental",
  flightType = "airfare",
  lodgingType = "hotel",
}

export type TravelPolicyRuleGroup = {
  ID: string;
  name: string;
  policyID: string;
  rules: any[];
  tmcType: string;
  type: PolicyTypes;
};

export type TokenExchange = {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
  token_type: string;
};
