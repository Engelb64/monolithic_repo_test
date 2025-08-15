import ArrivalDateField from "../components/Expenses/ArrivalDateField";
import ArrivalTimeField from "../components/Expenses/ArrivalTimeField";
import BookedOnField from "../components/Expenses/BookedOnField";
import CheckInField from "../components/Expenses/CheckInField";
import CheckoutDateField from "../components/Expenses/CheckoutDateField";
import CheckOutField from "../components/Expenses/CheckOutField";
import DepartureDateField from "../components/Expenses/DepartureDateField";
import DepartureTimeField from "../components/Expenses/DepartureTimeField";
import DestinationAirportCodeField from "../components/Expenses/DestinationAirportCodeField";
import FlightNumberField from "../components/Expenses/FlightNumberField";
import FolioNameField from "../components/Expenses/FolioNameField";
import GuestNameField from "../components/Expenses/GuestNameField";
import IssuingCarrierField from "../components/Expenses/IssuingCarrierField";
import OriginAirportCodeField from "../components/Expenses/OriginAirportCodeField";
import PassengerNameField from "../components/Expenses/PassengerNameField";
import RentalAgreementNumberField from "../components/Expenses/RentalAgreementNumberField";
import RentalClassNameField from "../components/Expenses/RentalClassNameField";
import RentalLocationIdField from "../components/Expenses/RentalLocationIdField";
import RenterNameField from "../components/Expenses/RenterNameField";
import ReturnDateField from "../components/Expenses/ReturnDateField";
import ReturnLocationIdField from "../components/Expenses/ReturnLocationIdField";
import ServiceClassCodeField from "../components/Expenses/ServiceClassCodeField";
import TicketNumberField from "../components/Expenses/TicketNumberField";

const PASSENGER_NAME = {
  property: "fields.travel.booking.airfare[0].passengerName",
  label: "Passenger name",
  component: PassengerNameField,
};

const DESTINATION_AIRPORT_CODE = {
  property: "fields.travel.booking.airfare[0].flightLegs[0].destinationAirportCode",
  label: "Destination airport code",
  component: DestinationAirportCodeField,
};

const ARRIVAL_TIME = {
  property: "fields.travel.booking.airfare[0].flightLegs[0].arrivalTime",
  label: "Arrival time",
  component: ArrivalTimeField,
};

const DEPARTURE_DATE = {
  property: "fields.travel.booking.airfare[0].flightLegs[0].departureDate",
  label: "Departure date",
  component: DepartureDateField,
};

const ARRIVAL_DATE = {
  property: "fields.travel.booking.airfare[0].flightLegs[0].arrivalDate",
  label: "Arrival date",
  component: ArrivalDateField,
};

const ORIGIN_AIRPORT_CODE = {
  property: "fields.travel.booking.airfare[0].flightLegs[0].originAirportCode",
  label: "Origin airport code",
  component: OriginAirportCodeField,
};

const DEPARTURE_TIME = {
  property: "fields.travel.booking.airfare[0].flightLegs[0].departureTime",
  label: "Departure time",
  component: DepartureTimeField,
};

const SERVICE_CLASS_CODE = {
  property: "fields.travel.booking.airfare[0].flightLegs[0].serviceClassCode",
  label: "Cabin class",
  component: ServiceClassCodeField,
};

const FLIGHT_NUMBER = {
  property: "fields.travel.booking.airfare[0].flightLegs[0].flightNumber",
  label: "Flight number",
  component: FlightNumberField,
};

const BOOKED_ON = {
  property: "fields.travel.booking.airfare[0].issueDate",
  label: "Booked on",
  component: BookedOnField,
};

const ISSUING_CARRIER = {
  property: "fields.travel.booking.airfare[0].issuingCarrier",
  label: "Issuing carrier",
  component: IssuingCarrierField,
};

const TICKET_NUMBER = {
  property: "fields.travel.booking.airfare[0].ticketNumber",
  label: "Ticket number",
  component: TicketNumberField,
};

const RETURN_LOCATION_ID = {
  property: "fields.travel.booking.vehicleRental[0].returnCity",
  label: "Return location",
  component: ReturnLocationIdField,
};

const RENTAL_LOCATION_ID = {
  property: "fields.travel.booking.vehicleRental[0].rentalLocationCity",
  label: "Pickup location",
  component: RentalLocationIdField,
};

const RETURN_DATE = {
  property: "fields.travel.booking.vehicleRental[0].returnDate",
  label: "Return date",
  component: ReturnDateField,
};

const CHECKOUT_DATE = {
  property: "fields.travel.booking.vehicleRental[0].checkoutDate",
  label: "Pickup date",
  component: CheckoutDateField,
};

const RENTAL_CLASS_NAME = {
  property: "fields.travel.booking.vehicleRental[0].rentalClassName",
  label: "Car class",
  component: RentalClassNameField,
};

const CHECK_OUT = {
  property: "fields.travel.booking.hotel[0].checkOutDate",
  label: "Check-out",
  component: CheckOutField,
};

const CHECK_IN = {
  property: "fields.travel.booking.hotel[0].checkInDate",
  label: "Check-in",
  component: CheckInField,
};

const FOLIO_NAME = {
  property: "fields.travel.booking.hotel[0].folioName",
  label: "Folio name",
  component: FolioNameField,
};

const GUEST_NAME = {
  property: "fields.travel.booking.hotel[0].renterName",
  label: "Guest name",
  component: GuestNameField,
};

const RENTER_NAME = {
  property: "fields.travel.booking.vehicleRental[0].renterName",
  label: "Renter name",
  component: RenterNameField,
};

const RENTAL_AGREEMENT_NUMBER = {
  property: "fields.travel.booking.vehicleRental[0].rentalAgreementNumber",
  label: "Rental agreement number",
  component: RentalAgreementNumberField,
};

const BASE_AIRFARE_FIELDS = [BOOKED_ON, ISSUING_CARRIER, TICKET_NUMBER, PASSENGER_NAME];

const BASE_FLIGHT_LEGS_FIELDS = [
  FLIGHT_NUMBER,
  SERVICE_CLASS_CODE,
  DEPARTURE_DATE,
  DEPARTURE_TIME,
  ORIGIN_AIRPORT_CODE,
  ARRIVAL_DATE,
  ARRIVAL_TIME,
  DESTINATION_AIRPORT_CODE,
];

const BASE_VEHICLE_RENTAL_FIELDS = [
  RENTER_NAME,
  RENTAL_CLASS_NAME,
  RENTAL_AGREEMENT_NUMBER,
  CHECKOUT_DATE,
  RETURN_DATE,
  RENTAL_LOCATION_ID,
  RETURN_LOCATION_ID,
];

const BASE_HOTEL_FIELDS = [GUEST_NAME, FOLIO_NAME, CHECK_IN, CHECK_OUT];

const FORM_FIELDS_V2 = {
  airfare: BASE_AIRFARE_FIELDS,
  flightLegs: BASE_FLIGHT_LEGS_FIELDS,
  vehicleRental: BASE_VEHICLE_RENTAL_FIELDS,
  hotel: BASE_HOTEL_FIELDS,
};

const getFieldsWithData = (formName, expense) => {
  const fields = FORM_FIELDS_V2[formName];

  if (!fields) return [];

  const expenseFields = expense?.fields ?? [];

  return fields
    .filter(({ property }) => expenseFields.find((fld) => fld.property === property)?.isVisible)
    .map((field) => {
      const { property, component, label } = field;

      return {
        component,
        data: expense,
        property,
        fieldProps: expenseFields.find((fld) => fld.property === property) ?? {},
        label,
      };
    });
};

export { getFieldsWithData };
