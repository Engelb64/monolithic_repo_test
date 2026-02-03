// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

// Record ID 1003
export type IACxCardRecord = {
  EmployeeOrVehicleCard: string; // E= Employee V=Vehicle Card
  CardAssignedFirstName: string; //
  CardAssignedLastName: string; //
  CardAssignedEmployeeNumber: string; //
  DriverLicenseNumber: string; //
  DriverLicenseStateProvince: string; //
  DriverLicenseCountry: string; // USA = United States CAN=Canada
  CustomerStandardProfileNumber: string; // If no profile number defaults to "000"
  UseCustomerProfile: string; // Y=Yes or N=No
  TripNumber: string; //
  IDNumber: string; //
  VehicleNumber: string; //
  VehicleDescription: string; //
  VIN: string; //
  VehicleLicensePlate: string; //
  VehicleRegistrationExpiration: string; // MMYY
  Misc1: string; //
  Misc2: string; //
  Misc3: string; //
  Misc4: string; // Future Use
  VehicleFuelType: string; //
  VehicleTankCapacity: string; //
  TrailerNumber: string; //
  PromptedDriverID: string; //
  POSFirstName: string; //
  POSLastName: string; //
  VirtualCardRepairOrderNumber: string; // Card F11 / 08
  VirtualCardInvoiceNumber: string; // Card F11 / 08
  VirtualCardWarrantyReport: string; // Y=Yes or N=No
  VirtualCardWarrantyPeriod: string; // Free Form text entered by the user appears on Card F11 / 08
  VirtualCardVendorNumber: string; //
  CardType: string; // T= For Virtual Card
  Driver_ID_Misc_1: string; //
  Driver_ID_Misc_2: string; //
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
