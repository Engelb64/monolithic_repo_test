import type { IComdataCustomerID, ShippingMethod } from "@core/cards-sdk";
import type { IAddress } from "@core/common";

export type ICardRequest = {
  firstName: string;
  lastName: string;
  DOB?: string;
  billingAddress?: IAddress;
  cardLinkType?: string;
  cardProgramID?: string;
  cardStatus?: string;
  cellNumber?: string;
  comdataID?: IComdataCustomerID;
  email?: string;
  employeeNumber?: string;
  fraudEnrolled?: boolean;
  limit?: number;
  memberNumber?: string;
  phone?: string;
  primaryCardReferenceID?: string;
  profileFlag?: string; // On company standard profile? "N" if profileValue = "000", "Y" if profileValue != "000"
  profileValue?: string;
  shipToFirstName?: string;
  shipTolastName?: string;
  shippingAddress?: IAddress;
  shippingMethod?: ShippingMethod;
  stakeholderID?: string;
  startingNumbers?: string;
};
