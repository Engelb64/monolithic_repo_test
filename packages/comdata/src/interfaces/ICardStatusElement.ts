import type { ICardContact } from "./ICardContact";
import type { ICardLimits } from "./ICardLimits";

export type ICardStatusElement = {
  bin: string;
  cardBlockReasonCode: string;
  cardContact: ICardContact;
  cardHolderFirstName: string;
  cardHolderLastName: string;
  cardLastFour: string;
  cardLimits: ICardLimits;
  creationDate: string;
  // employeeNumber in transactions
  employeeId: string;
  expirationDate: string;
  misc1: string;
  misc2: string;
  modificationTime: string;
  status: string;
  token: string;
  cardProfile?: {
    companyStandardId: string;
  };
};
