import { get } from "lodash";

import {
  BookingType,
  FlagSourceEnum,
  TravelInsightsViewName,
  type IFlightDetails,
} from "@core/center-sdk";
import { Time } from "@core/common";

import { ExportFields, type IExportFormField } from "./ExportFields";
import type { IExportExpense } from "./util";

const { DateTime } = Time;

const categoryMap = {
  [BookingType.airfare]: "Air",
  [BookingType.hotel]: "Hotel",
  [BookingType.vehicleRental]: "Car",
  [BookingType.misc]: "Car", // Ride share case
};

const bookingSourceMap = {
  spotnana: "On Platform",
  external: "Off Platform",
};

// TODO: Move forms into DB
export class TravelInsights {
  static readonly overviewFieldsProperties = [
    ["Category", "fields.travel.booking.type"],
    ["Booking Source", "fields.travel.booking.platform"],
  ];

  static readonly hotelFieldsProperties = [
    ["Arrival Date", "fields.travel.booking.hotel[*].arrivalDate"], // TODO: Create field in db
    ["Departure Date", "fields.travel.booking.hotel[*].departureDate"], // TODO: Create field in db
    ["Room Rate", "fields.travel.booking.hotel[*].roomRate"], // TODO: Create field in db
    ["Hotel Name", "fields.travel.booking.hotel[*].merchantName"], // TODO: Create field in db
    ["Number of Nights", "fields.travel.booking.hotel[*].numberOfNights"], // TODO: Create field in db (synthetic field)
    // ["Number of Rooms", ""], // TODO: Create field in db
    ["Booking Source", "fields.travel.booking.platform"],
    // ["Travel Agency", ""],
  ];

  static readonly airfareFieldsProperties = [
    ["Routing", "fields.travel.booking.airfare[*].routing"], // TODO: Create field in db  (synthetic field)
    ["Travel Begin Date", "fields.travel.booking.startDate"], // TODO: Create field in db
    ["Travel End Date", "fields.travel.booking.endDate"], // TODO: Create field in db
    ["Travel Duration (Days)", "fields.travel.booking.duration"], // TODO: Create field in db (synthetic field)
    ["Number of Segments", "fields.travel.booking.airfare[*].flightLegs"], // TODO: Create field in db (synthetic field)
    ["Ticket Number", "fields.travel.booking.airfare[*].ticketNumber"],
    ["Service Class", "fields.travel.booking.airfare[*].flightLegs[*].serviceClassName"], // TODO: Create field in db
    // ["Refundability", ""],
    // ["Total CO2 Emissions (kg)", ""],
    ["Booking Source", "fields.travel.booking.platform"],
    ["Travel Agency", "fields.travel.booking.airfare[*].travelAgencyName"],
  ];

  static readonly vehicleRentalFieldsProperties = [
    ["Car Type", "fields.travel.booking.vehicleRental[*].carType"], // TODO: Create field in db (synthetic field)
    ["Rental Company", "fields.travel.booking.vehicleRental[*].rentalCompany"], // TODO: Create field in db
    ["Agreement Number", "fields.travel.booking.vehicleRental[*].rentalAgreementNumber"],
    ["Pickup Date", "fields.travel.booking.vehicleRental[*].checkoutDate"],
    ["Return Date", "fields.travel.booking.vehicleRental[*].returnDate"],
    ["Rental Class", "fields.travel.booking.vehicleRental[*].rentalClassName"],
    ["Rental Location", "fields.travel.booking.vehicleRental[*].rentalLocationID"], // TODO: Create field in db
    ["Return Location", "fields.travel.booking.vehicleRental[*].returnLocationID"], // TODO: Create field in db
    ["Booking Source", "fields.travel.booking.platform"],
    // ["Travel Agency", "fields.travel.booking.airfare[*].travelAgencyName"],
  ];

  private static getFieldsPropertiesList(properties: string[][]) {
    return [
      ["Traveler Name", "fields.travel.travelerName"], // TODO: Create field in db
      ["Transaction ID", "transactionID"],
      ["ID", "ID"],
      ["Transaction Date", "dateTime"],
      ["Amount", "amount"],
      ["Posted Amount", "fields.forex.billingCurrency.amountRaw"],
      ["Card Name", "card.fullName"], // TODO: Create field in db
      ["Last 4 of Card", "cardLast4"],
      ["Travel Booker Name", "fields.travel.booking.bookerName"], // TODO: Create field in db (To get user we have userID in fields.travel.booking.bookerUserID)
      ["MCC", "merchant.categoryCode"], // TODO: Create field in db
      ["Vendor", "merchant.name"],
      ...properties,
      ["Cost Center", "costCenterName"],
      ["Expense Type", "expenseTypeName"],
      ["GL Code", "glCode"],
      ["GL Account Name", "glName"],
      // ["Policy Group", "policyGroup"], // TODO: Unknown value, field not exist in db.
      ["Policy Compliance", "policyCompliance"], // TODO: Unknown value, field not exist in db. Possibly the same logic as for charts (expense.flags?.length ? "Compliant" : "Not Compliant")
      ["Policy Violation", "policyViolation"], // TODO:  Unknown value, field not exist in db. Possibly need to find flags.group.type === "policyViolation" and get flags.description
      ["Status", "status"],
      ["Approver", "approvedBy.fullName"], // TODO: Create field in db
      ["Final Approval Date", "approvedDateTime"],
      ["Reimbursable", "isOOP"],
      ["Personal", "isPersonal"],
      ["Source", "card.type"],
      // ["Account", "account"], // TODO: Unknown value, field not exist in db.
      ["Business Purpose", "purpose"],
      ["Employee Number", "employeeID"],
      ["Reimbursement Status", "fields.reimbursement.status"],
      ["Receipt Attached", "hasReceipts"],
      ["Notes", "notes"],
      ["Custom Fields (ALL)", "customFields.*"], // TODO: List of all custom fields. It's better to move this to the end of the list of columns to be able to store these forms in the database.
      ["Exchange rate used", "fields.forex.exchangeRate"],
      ["Foreign Amount", "fields.forex.originatingCurrency.amountRaw"],
      ["Foreign Currency Code", "fields.forex.originatingCurrency.name"],
      ["Foreign Currency Name", "fields.forex.originatingCurrency.namePlural"],
      ["Foreign Transaction Fee", "fields.forex.billingCurrency.foreignCrossBorderFee"],
      ["Transaction Currency", "fields.forex.originatingCurrency.name"],
      ["Transaction Currency Amount", "fields.forex.originatingCurrency.amountRaw"],
      ["Transaction Fee", "fields.forex.billingCurrency.crossBorderFee"],
    ];
  }

  static overrideTravelInsightsValueByProperty(
    expense: IExportExpense,
    expenseValue: string,
    expenseProperty: string,
  ): string {
    const isArrayField = expenseProperty?.includes("[*]");
    const property: string = isArrayField
      ? expenseProperty.replace(/\[\*\]/g, ".0")
      : expenseProperty;
    let value: string = isArrayField ? get(expense, property) : expenseValue;

    switch (property) {
      case "policyCompliance": {
        const hasTravelPolicyFlag = expense.flags?.some(
          (flag) => flag.source === FlagSourceEnum.travelPolicy,
        );
        value = hasTravelPolicyFlag ? "Out of Policy" : "In Policy";
        break;
      }
      case "policyViolation": {
        const travelPolicyFlag = expense.flags?.find(
          (flag) => flag.source === FlagSourceEnum.travelPolicy,
        );
        value = travelPolicyFlag?.description || "";
        break;
      }
      case "fields.travel.booking.type": {
        value = categoryMap[value] || "";
        break;
      }
      case "fields.travel.booking.platform": {
        value = bookingSourceMap[value?.toLowerCase()] || "";
        break;
      }
      case "fields.travel.booking.vehicleRental.0.carType": {
        const rideshareMCC = "4121";
        value =
          expense?.merchant?.categoryCode === rideshareMCC &&
          expense.fields?.travel?.booking?.type === BookingType.misc
            ? "Rideshare"
            : "Car Rental";
        break;
      }
      case "fields.travel.booking.airfare.0.flightLegs": {
        const flightLegs: IFlightDetails[] = get(expense, property, []);
        value = String(flightLegs.length);
        break;
      }
      case "fields.travel.booking.duration": {
        const startDate = get(expense, "fields.travel.booking.startDate");
        const endDate = get(expense, "fields.travel.booking.endDate");

        if (startDate && endDate) {
          const diff = DateTime.fromISO(endDate).diff(DateTime.fromISO(startDate), "days").days;
          value = String(Math.round(diff));
        } else value = "";
        break;
      }
      case "fields.travel.booking.hotel.0.numberOfNights": {
        const startDate = get(expense, "fields.travel.booking.hotel.0.arrivalDate");
        const endDate = get(expense, "fields.travel.booking.hotel.0.departureDate");

        if (startDate && endDate) {
          const diff = DateTime.fromISO(endDate).diff(DateTime.fromISO(startDate), "days").days;
          value = String(diff);
        } else value = "";
        break;
      }
      case "fields.travel.booking.airfare.0.routing": {
        const points: string[] = [];
        const flightLegs: IFlightDetails[] = get(
          expense,
          "fields.travel.booking.airfare.0.flightLegs",
          [],
        );
        flightLegs.forEach((fl) => {
          if (!points.length && fl.originAirportCode) {
            points.push(fl.originAirportCode);
          }
          if (fl.destinationAirportCode) {
            points.push(fl.destinationAirportCode);
          }
        });

        value = points.join("->");
        break;
      }
      case "fields.forex.billingCurrency.amountRaw": {
        value = ExportFields.formatCurrencyField(value, property);
        break;
      }
    }

    return value ?? "";
  }

  static createFormFieldsList(
    fields: IExportFormField[],
    properties: string[][],
  ): IExportFormField[] {
    const fieldsMap = fields.reduce<Record<string, IExportFormField>>((acc, field) => {
      const { property } = field;
      if (property) {
        acc[property] = field;
      }
      return acc;
    }, {});

    const customFields = fields.filter(
      (field) => typeof field.property === "string" && field.property?.startsWith("customFields"),
    );
    const formFields = properties.reduce<Partial<IExportFormField>[]>((acc, curr) => {
      const [name = "", property = ""] = curr;
      if (property === "customFields.*") {
        acc.push(...customFields);
        return acc;
      }
      const field: Partial<IExportFormField> = fieldsMap[property] ?? { property, name };

      if (name && name.toLowerCase() !== field?.name?.toLowerCase()) {
        field.name = name;
      }
      acc.push(field);
      return acc;
    }, []);
    return formFields as IExportFormField[];
  }

  static getFormFields(
    fields: IExportFormField[],
    viewName: TravelInsightsViewName,
  ): IExportFormField[] {
    let fieldsPropertiesList: string[][] = [];
    switch (viewName) {
      case TravelInsightsViewName.Overview: {
        fieldsPropertiesList = this.getFieldsPropertiesList(this.overviewFieldsProperties);
        break;
      }
      case TravelInsightsViewName.Airfare: {
        fieldsPropertiesList = this.getFieldsPropertiesList(this.airfareFieldsProperties);
        break;
      }
      case TravelInsightsViewName.Hotel: {
        fieldsPropertiesList = this.getFieldsPropertiesList(this.hotelFieldsProperties);
        break;
      }
      case TravelInsightsViewName.VehicleRental: {
        fieldsPropertiesList = this.getFieldsPropertiesList(this.vehicleRentalFieldsProperties);
        break;
      }
      default: {
        throw new Error("Invalid viewName.");
      }
    }
    return this.createFormFieldsList(fields, fieldsPropertiesList);
  }
}
