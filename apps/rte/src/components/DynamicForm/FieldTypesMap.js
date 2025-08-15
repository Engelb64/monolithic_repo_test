import { ExpirationBanner } from "../../features/cards-expiration/banners/ExpirationBanner";
import { DYNAMIC_FORM_FIELDS_UI_TYPES } from "../../utils/constants";
import AvatarField from "./AvatarField";
import ButtonField from "./ButtonField";
import CadencePickerField from "./CadencePickerField";
import CardField from "./CardField";
import CardTypeField from "./CardTypeField";
import CheckboxField from "./CheckboxField";
import ConcatenateField from "./ConcatenateField";
import CurrencyField from "./CurrencyField";
import DateField from "./DateField";
import DatePickerField from "./DatePickerField";
import DateRangeField from "./DateRangeField";
import DropDownListField from "./DropDownListField";
import Entitlements from "./Entitlements";
import LimitInputFieldV2 from "./LimitInputFieldV2";
import MultiCheckboxField from "./MultiCheckboxField";
import PermissionField from "./PermissionField";
import PhoneField from "./PhoneField";
import RadioField from "./RadioField";
import ScheduleInfoField from "./ScheduledEvents/ScheduleInfoField";
import Section from "./Section";
import SimpleTextField from "./SimpleTextField";
import SwitchField from "./SwitchField";
import TemplateControlsComponent from "./TemplateControlsComponent";
import TemplateDropdownField from "./TemplateDropdownField";
import TextField from "./TextField";

const fieldTypeMap = {
  [DYNAMIC_FORM_FIELDS_UI_TYPES.avatar]: AvatarField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.date]: DateField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.inputText]: SimpleTextField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.inputEmail]: SimpleTextField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.inputNumber]: SimpleTextField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.inputCurrency]: CurrencyField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.inputPhone]: PhoneField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.switch]: SwitchField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.dropdown]: DropDownListField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.multiCheckbox]: MultiCheckboxField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.checkbox]: CheckboxField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.concatenate]: ConcatenateField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.text]: TextField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.section]: Section,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.permission]: PermissionField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.issueCard]: CardField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.button]: ButtonField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.cardType]: CardTypeField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.radio]: RadioField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.dateRange]: DateRangeField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.scheduleInfo]: ScheduleInfoField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.banner]: ExpirationBanner,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.datePicker]: DatePickerField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.entitlements]: Entitlements,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.cadence]: CadencePickerField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.limitV2]: LimitInputFieldV2,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.templateDropdown]: TemplateDropdownField,
  [DYNAMIC_FORM_FIELDS_UI_TYPES.templateControlsComponent]: TemplateControlsComponent,
};

export default fieldTypeMap;
