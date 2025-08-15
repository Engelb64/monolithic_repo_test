import { FIELD_UI_TYPES, HARDCODED_FIELD_UI_TYPES } from "../../utils/constants";
import BookingSection from "../Booking/BookingSection";
import AttendeesField from "./AttendeesField";
import CheckboxField from "./CheckboxField";
import CurrencyField from "./CurrencyField";
import CurrencyNameField from "./CurrencyNameField";
import DateField from "./DateField";
import DistanceField from "./DistanceField";
import DistanceModeField from "./DistanceModeField";
import DropDownListField from "./DropDownListField";
import ForexDetailsSection from "./ForexDetailsSection";
import MerchantField from "./MerchantField";
import MessageField from "./MessageField";
import PurposeField from "./PurposeField";
import ReceiptField from "./ReceiptField";
import RouteField from "./RouteField";
import Section from "./Section";
import SimpleTextField from "./SimpleTextField";
import SplitsField from "./SplitsField";
import SwitchField from "./SwitchField";
import TravelerField from "./TravelerField";
import TripField from "./TripField";
import TripIndicatorField from "./TripIndicatorField";

const fieldTypeMap = {
  [FIELD_UI_TYPES.dropdown]: DropDownListField,
  [FIELD_UI_TYPES.dropdownSearch]: DropDownListField,
  [FIELD_UI_TYPES.inputCurrency]: CurrencyField,
  [FIELD_UI_TYPES.inputDate]: DateField,
  [FIELD_UI_TYPES.inputDistance]: DistanceField,
  [FIELD_UI_TYPES.inputRoute]: RouteField,
  [FIELD_UI_TYPES.inputText]: SimpleTextField,
  [FIELD_UI_TYPES.section]: Section,
  [FIELD_UI_TYPES.splits]: SplitsField,
  [FIELD_UI_TYPES.switch]: SwitchField,
  // TODO: problem with Receipt Affidavit, uiType: input-toggle
  [FIELD_UI_TYPES.toggle]: CheckboxField,
  [FIELD_UI_TYPES.message]: MessageField,

  // types injected on client side,
  [HARDCODED_FIELD_UI_TYPES.attendees]: AttendeesField,
  [HARDCODED_FIELD_UI_TYPES.bookingSection]: BookingSection,
  [HARDCODED_FIELD_UI_TYPES.currencyName]: CurrencyNameField,
  [HARDCODED_FIELD_UI_TYPES.distanceMode]: DistanceModeField,
  [HARDCODED_FIELD_UI_TYPES.merchant]: MerchantField,
  [HARDCODED_FIELD_UI_TYPES.purpose]: PurposeField,
  [HARDCODED_FIELD_UI_TYPES.receipt]: ReceiptField,
  [HARDCODED_FIELD_UI_TYPES.traveler]: TravelerField,
  [HARDCODED_FIELD_UI_TYPES.trip]: TripField,
  [HARDCODED_FIELD_UI_TYPES.istrip]: TripIndicatorField,
  [HARDCODED_FIELD_UI_TYPES.forexSection]: ForexDetailsSection,
};

export default fieldTypeMap;
