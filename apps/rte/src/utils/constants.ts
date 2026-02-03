import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

export const AUTH_DATE_LABEL = "Transaction Date";
export const POSTED_DATE_LABEL = "Settle Date";

export const MIME_TYPES = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  csv: "text/csv",
  xml: "text/xml",
  json: "application/json",
  image: "image/*",
  crt: "application/x-x509-ca-cert",
  pem: "application/x-pem-file",
  cer: "application/pkix-cert",
  cert: "application/x-x509-ca-cert",
};

export const SSO_IDP_PUBLIC_CERT_TYPES = {
  [MIME_TYPES.crt]: "crt",
  [MIME_TYPES.pem]: "pem",
  [MIME_TYPES.cer]: "cer",
  [MIME_TYPES.cert]: "cert",
};

// Bad UX with separating by mime types
// https://centerid.atlassian.net/browse/CV3-24289
export const RECEIPT_MIME_TYPES = {
  [MIME_TYPES.image]: [".png", ".gif", ".jpeg", ".jpg", ".pdf"],
  // [MIME_TYPES.pdf]: ['.pdf'],
};

export const CSV_MIME_TYPES = {
  [MIME_TYPES.csv]: [".csv"],
};

export const XML_MIME_TYPES = {
  [MIME_TYPES.xml]: [".xml"],
};

export const EMAIL_REMINDER_TYPES = {
  delinquent: "delinquent",
  pendingApproval: "pendingApproval",
  unsubmitted: "unsubmitted",
};

export const EXPORT_FIELD_UI_TYPES = {
  concatenated: "concatenated-field",
  emptyField: "empty-field",
};

export const FIELD_UI_TYPES = {
  dropdown: "input-dropdown-list",
  dropdownSearch: "input-dropdown-list-search",
  inputDate: "input-date-field",
  inputCurrency: "input-currency-field",
  inputDistance: "input-distance-field",
  inputNumber: "input-numeric-field",
  inputRoute: "input-route-field",
  inputText: "input-text-field",
  switch: "input-switch",
  toggle: "input-toggle",
  section: "section",
  splits: "splits-field",
  message: "message",
};

export const DYNAMIC_FORM_FIELDS_UI_TYPES = {
  avatar: "avatar-field",
  date: "date-field",
  dateRange: "date-range-field",
  datePicker: "date-picker-field",
  inputText: "input-text-field",
  inputEmail: "input-email-field",
  inputNumber: "input-numeric-field",
  inputCurrency: "input-currency-field",
  inputPhone: "input-phone-field",
  switch: "input-switch",
  dropdown: "input-dropdown-field",
  multiCheckbox: "input-multi-checkbox-field",
  checkbox: "input-checkbox-field",
  issueCard: "issue-card-field",
  cardType: "card-type-field",
  concatenate: "concatenate-field",
  section: "section",
  permission: "permission-field",
  button: "button-field",
  text: "text-field",
  banner: "banner-field",
  radio: "radio-field",
  scheduleInfo: "schedule-info-field",
  entitlements: "entitlements-section-group",
  cadence: "cadence-field",
  templateDropdown: "template-dropdown-field",
  limitV2: "limit-v2-field",
  templateControlsComponent: "template-controls-component",
};

export const HARDCODED_FIELD_UI_TYPES = {
  attendees: "attendees-field",
  bookingSection: "booking-section",
  currencyName: "currency-name-field",
  distanceMode: "distance-mode-field",
  merchant: "merchant-field",
  purpose: "purpose-field",
  receipt: "receipt-field",
  traveler: "traveler-field",
  trip: "trip-field",
  istrip: "istrip-field",
  forexSection: "forex-section",
};

export const LOGICAL_OPERATOR_LIST = [
  {
    value: LogicalOperator.All,
    label: "all",
  },
  {
    value: LogicalOperator.Any,
    label: "any",
  },
];

export const FIELD_CAN_BE_USED_ON_VALUES = {
  Export: "export",
  ExpenseDetails: "expenseDetails",
  ApprovalRule: "approvalRule",
  VisibilityRule: "visibilityRule",
  SearchCriteria: "searchCriteria",
  Insights: "insights",
  MappingConfiguration: "mappingConfiguration",
};

export const NESTED_FIELDS = ["fields.forex.originatingCurrency", "fields.travel.isTravelRelated"];

export const IMPORT_CSV_STUCK_ERROR = "Please try again in a few minutes";

export const AMOUNT_ACTION_OPTIONS = [
  {
    name: "Amount equal to zero",
    ID: ConditionOperator.EQ,
  },
  {
    name: "Amount greater than or equal to zero",
    ID: `${ConditionOperator.EQ},${ConditionOperator.GT}`,
  },
  {
    name: "Amount greater than zero",
    ID: ConditionOperator.GT,
  },
  {
    name: "Amount less than or equal to zero",
    ID: `${ConditionOperator.EQ},${ConditionOperator.LT}`,
  },
  {
    name: "Amount less than zero",
    ID: ConditionOperator.LT,
  },
];

export const EmailStatuses = {
  undeliverable: "undeliverable",
  deliverable: "deliverable",
  risky: "risky",
  unknown: "unknown",
};

export const EXPENSE_HUB_VIEW_NAME = {
  unsubmitted: "fm-unsubmitted",
  inReview: "fm-inreview",
  reviewed: "fm-reviewed",
  archived: "fm-archived",
  all: "fm-all",
};

export const DIALOG_KEY = {
  AddVisibilityRule: "addVisibilityRule",
  ReplaceVisibilityRule: "replaceVisibilityRule",
  DeleteVisibilityRules: "deleteVisibilityRules",
};

export const MILEAGE_MODES = {
  byRoute: "Calculate by route",
  manual: "Enter manually",
};

export const nextMileageMode = {
  [MILEAGE_MODES.byRoute]: MILEAGE_MODES.manual,
  [MILEAGE_MODES.manual]: MILEAGE_MODES.byRoute,
};

export const IMPORT_TYPES = {
  users: "Users",
  costCenters: "Cost Centers",
  expenseTypes: "Expense Types",
};

export const CSV_CHAR_ERROR = "CSV_NON_TRIMABLE_CHAR_AFTER_CLOSING_QUOTE";

export const DEFAULT_OPTION_KYE = "key";

export const CARD_REQUEST_STATUS = {
  IN_REVIEW: "inReview",
  APPROVED: "approved",
  DENIED: "denied",
};

export const GUEST_RESTRICTION = {
  noAccess: "noAccess",
  centerAndSpotnana: "centerAndSpotnana",
  center: "center",
};

export const SYNTHETIC_USER_ID = "synthetic-user-id";
export const GLOBAL_POLICY_RUN = "GLOBAL_POLICY_RUN_SERVICE";

export const CARD_TYPE = {
  PHYSICAL: "physical",
  VIRTUAL: "virtual",
  SINGLE_TRANSACTION: "singleTransaction",
} as const;

export const BookingPlatform = {
  spotnana: "Spotnana",
  external: "External",
};

export const DEFAULT_INDEX = 0;

export const SECTION_PROPERTY = {
  airfare: "fields.travel.booking.airfare",
  hotel: "fields.travel.booking.hotel",
  vehicleRental: "fields.travel.booking.vehicleRental",
};

export const NO_VALUE = "No value added";

export enum SortOrderType {
  asc = "asc",
  desc = "desc",
}

export const EMPLOYEE_COLUMN_SORT_SETTINGS = [
  {
    fieldId: "firstName",
    direction: SortOrderType.asc,
    name: "Employee first name A-Z",
  },
  {
    fieldId: "firstName",
    direction: SortOrderType.desc,
    name: "Employee first name Z-A",
  },
  {
    fieldId: "lastName",
    direction: SortOrderType.asc,
    name: "Employee last name A-Z",
  },
  {
    fieldId: "lastName",
    direction: SortOrderType.desc,
    name: "Employee last name Z-A",
  },
];

export const INSIGHT_DRILL_DOWN_ID = "insightDrillDownId";

export const COUNTRY_LIST = [
  { label: "Afghanistan", value: "AFG" },
  { label: "Åland Islands", value: "ALA" },
  { label: "Albania", value: "ALB" },
  { label: "Algeria", value: "DZA" },
  { label: "American Samoa", value: "ASM" },
  { label: "Andorra", value: "AND" },
  { label: "Angola", value: "AGO" },
  { label: "Anguilla", value: "AIA" },
  { label: "Antarctica", value: "ATA" },
  { label: "Antigua and Barbuda", value: "ATG" },
  { label: "Argentina", value: "ARG" },
  { label: "Armenia", value: "ARM" },
  { label: "Aruba", value: "ABW" },
  { label: "Australia", value: "AUS" },
  { label: "Austria", value: "AUT" },
  { label: "Azerbaijan", value: "AZE" },
  { label: "Bahamas", value: "BHS" },
  { label: "Bahrain", value: "BHR" },
  { label: "Bangladesh", value: "BGD" },
  { label: "Barbados", value: "BRB" },
  { label: "Belarus", value: "BLR" },
  { label: "Belgium", value: "BEL" },
  { label: "Belize", value: "BLZ" },
  { label: "Benin", value: "BEN" },
  { label: "Bermuda", value: "BMU" },
  { label: "Bhutan", value: "BTN" },
  { label: "Bolivia", value: "BOL" },
  { label: "Bonaire, Sint Eustatius and Saba", value: "BES" },
  { label: "Bosnia and Herzegovina", value: "BIH" },
  { label: "Botswana", value: "BWA" },
  { label: "Bouvet Island", value: "BVT" },
  { label: "Brazil", value: "BRA" },
  { label: "British Indian Ocean Territory", value: "IOT" },
  { label: "Brunei Darussalam", value: "BRN" },
  { label: "Bulgaria", value: "BGR" },
  { label: "Burkina Faso", value: "BFA" },
  { label: "Burundi", value: "BDI" },
  { label: "Cape Verde", value: "CPV" },
  { label: "Cambodia", value: "KHM" },
  { label: "Cameroon", value: "CMR" },
  { label: "Canada", value: "CAN" },
  { label: "Cayman Islands", value: "CYM" },
  { label: "Central African Republic", value: "CAF" },
  { label: "Chad", value: "TCD" },
  { label: "Chile", value: "CHL" },
  { label: "China", value: "CHN" },
  { label: "Christmas Island", value: "CXR" },
  { label: "Cocos (Keeling) Islands", value: "CCK" },
  { label: "Colombia", value: "COL" },
  { label: "Comoros", value: "COM" },
  { label: "Congo", value: "COG" },
  { label: "Congo, Democratic Republic of the", value: "COD" },
  { label: "Cook Islands", value: "COK" },
  { label: "Costa Rica", value: "CRI" },
  { label: "Ivory Coast", value: "CIV" },
  { label: "Croatia", value: "HRV" },
  { label: "Cuba", value: "CUB" },
  { label: "Curaçao", value: "CUW" },
  { label: "Cyprus", value: "CYP" },
  { label: "Czechia", value: "CZE" },
  { label: "Denmark", value: "DNK" },
  { label: "Djibouti", value: "DJI" },
  { label: "Dominica", value: "DMA" },
  { label: "Dominican Republic", value: "DOM" },
  { label: "Ecuador", value: "ECU" },
  { label: "Egypt", value: "EGY" },
  { label: "El Salvador", value: "SLV" },
  { label: "Equatorial Guinea", value: "GNQ" },
  { label: "Eritrea", value: "ERI" },
  { label: "Estonia", value: "EST" },
  { label: "Eswatini", value: "SWZ" },
  { label: "Ethiopia", value: "ETH" },
  { label: "Falkland Islands", value: "FLK" },
  { label: "Faroe Islands", value: "FRO" },
  { label: "Fiji", value: "FJI" },
  { label: "Finland", value: "FIN" },
  { label: "France", value: "FRA" },
  { label: "French Guiana", value: "GUF" },
  { label: "French Polynesia", value: "PYF" },
  { label: "French Southern Territories", value: "ATF" },
  { label: "Gabon", value: "GAB" },
  { label: "Gambia", value: "GMB" },
  { label: "Georgia", value: "GEO" },
  { label: "Germany", value: "DEU" },
  { label: "Ghana", value: "GHA" },
  { label: "Gibraltar", value: "GIB" },
  { label: "Greece", value: "GRC" },
  { label: "Greenland", value: "GRL" },
  { label: "Grenada", value: "GRD" },
  { label: "Guadeloupe", value: "GLP" },
  { label: "Guam", value: "GUM" },
  { label: "Guatemala", value: "GTM" },
  { label: "Guernsey", value: "GGY" },
  { label: "Guinea", value: "GIN" },
  { label: "Guinea-Bissau", value: "GNB" },
  { label: "Guyana", value: "GUY" },
  { label: "Haiti", value: "HTI" },
  { label: "Heard Island and McDonald Islands", value: "HMD" },
  { label: "Holy See", value: "VAT" },
  { label: "Honduras", value: "HND" },
  { label: "Hong Kong", value: "HKG" },
  { label: "Hungary", value: "HUN" },
  { label: "Iceland", value: "ISL" },
  { label: "India", value: "IND" },
  { label: "Indonesia", value: "IDN" },
  { label: "Iran", value: "IRN" },
  { label: "Iraq", value: "IRQ" },
  { label: "Ireland", value: "IRL" },
  { label: "Isle of Man", value: "IMN" },
  { label: "Israel", value: "ISR" },
  { label: "Italy", value: "ITA" },
  { label: "Jamaica", value: "JAM" },
  { label: "Japan", value: "JPN" },
  { label: "Jersey", value: "JEY" },
  { label: "Jordan", value: "JOR" },
  { label: "Kazakhstan", value: "KAZ" },
  { label: "Kenya", value: "KEN" },
  { label: "Kiribati", value: "KIR" },
  { label: "North Korea", value: "PRK" },
  { label: "South Korea", value: "KOR" },
  { label: "Kuwait", value: "KWT" },
  { label: "Kyrgyzstan", value: "KGZ" },
  { label: "Laos", value: "LAO" },
  { label: "Latvia", value: "LVA" },
  { label: "Lebanon", value: "LBN" },
  { label: "Lesotho", value: "LSO" },
  { label: "Liberia", value: "LBR" },
  { label: "Libya", value: "LBY" },
  { label: "Liechtenstein", value: "LIE" },
  { label: "Lithuania", value: "LTU" },
  { label: "Luxembourg", value: "LUX" },
  { label: "Macao", value: "MAC" },
  { label: "Madagascar", value: "MDG" },
  { label: "Malawi", value: "MWI" },
  { label: "Malaysia", value: "MYS" },
  { label: "Maldives", value: "MDV" },
  { label: "Mali", value: "MLI" },
  { label: "Malta", value: "MLT" },
  { label: "Marshall Islands", value: "MHL" },
  { label: "Martinique", value: "MTQ" },
  { label: "Mauritania", value: "MRT" },
  { label: "Mauritius", value: "MUS" },
  { label: "Mayotte", value: "MYT" },
  { label: "Mexico", value: "MEX" },
  { label: "Micronesia", value: "FSM" },
  { label: "Moldova", value: "MDA" },
  { label: "Monaco", value: "MCO" },
  { label: "Mongolia", value: "MNG" },
  { label: "Montenegro", value: "MNE" },
  { label: "Montserrat", value: "MSR" },
  { label: "Morocco", value: "MAR" },
  { label: "Mozambique", value: "MOZ" },
  { label: "Myanmar", value: "MMR" },
  { label: "Namibia", value: "NAM" },
  { label: "Nauru", value: "NRU" },
  { label: "Nepal", value: "NPL" },
  { label: "Netherlands", value: "NLD" },
  { label: "New Caledonia", value: "NCL" },
  { label: "New Zealand", value: "NZL" },
  { label: "Nicaragua", value: "NIC" },
  { label: "Niger", value: "NER" },
  { label: "Nigeria", value: "NGA" },
  { label: "Niue", value: "NIU" },
  { label: "Norfolk Island", value: "NFK" },
  { label: "North Macedonia", value: "MKD" },
  { label: "Northern Mariana Islands", value: "MNP" },
  { label: "Norway", value: "NOR" },
  { label: "Oman", value: "OMN" },
  { label: "Pakistan", value: "PAK" },
  { label: "Palau", value: "PLW" },
  { label: "Palestine, State of", value: "PSE" },
  { label: "Panama", value: "PAN" },
  { label: "Papua New Guinea", value: "PNG" },
  { label: "Paraguay", value: "PRY" },
  { label: "Peru", value: "PER" },
  { label: "Philippines", value: "PHL" },
  { label: "Pitcairn", value: "PCN" },
  { label: "Poland", value: "POL" },
  { label: "Portugal", value: "PRT" },
  { label: "Puerto Rico", value: "PRI" },
  { label: "Qatar", value: "QAT" },
  { label: "Réunion", value: "REU" },
  { label: "Romania", value: "ROU" },
  { label: "Russia", value: "RUS" },
  { label: "Rwanda", value: "RWA" },
  { label: "Saint Barthélemy", value: "BLM" },
  { label: "Saint Helena, Ascension and Tristan da Cunha", value: "SHN" },
  { label: "Saint Kitts and Nevis", value: "KNA" },
  { label: "Saint Lucia", value: "LCA" },
  { label: "Saint Martin (French part)", value: "MAF" },
  { label: "Saint Pierre and Miquelon", value: "SPM" },
  { label: "Saint Vincent and the Grenadines", value: "VCT" },
  { label: "Samoa", value: "WSM" },
  { label: "San Marino", value: "SMR" },
  { label: "Sao Tome and Principe", value: "STP" },
  { label: "Saudi Arabia", value: "SAU" },
  { label: "Senegal", value: "SEN" },
  { label: "Serbia", value: "SRB" },
  { label: "Seychelles", value: "SYC" },
  { label: "Sierra Leone", value: "SLE" },
  { label: "Singapore", value: "SGP" },
  { label: "Sint Maarten (Dutch part)", value: "SXM" },
  { label: "Slovakia", value: "SVK" },
  { label: "Slovenia", value: "SVN" },
  { label: "Solomon Islands", value: "SLB" },
  { label: "Somalia", value: "SOM" },
  { label: "South Africa", value: "ZAF" },
  { label: "South Georgia and the South Sandwich Islands", value: "SGS" },
  { label: "South Sudan", value: "SSD" },
  { label: "Spain", value: "ESP" },
  { label: "Sri Lanka", value: "LKA" },
  { label: "Sudan", value: "SDN" },
  { label: "Surilabel", value: "SUR" },
  { label: "Svalbard and Jan Mayen", value: "SJM" },
  { label: "Sweden", value: "SWE" },
  { label: "Switzerland", value: "CHE" },
  { label: "Syrian Arab Republic", value: "SYR" },
  { label: "Taiwan", value: "TWN" },
  { label: "Tajikistan", value: "TJK" },
  { label: "Tanzania", value: "TZA" },
  { label: "Thailand", value: "THA" },
  { label: "Timor-Leste", value: "TLS" },
  { label: "Togo", value: "TGO" },
  { label: "Tokelau", value: "TKL" },
  { label: "Tonga", value: "TON" },
  { label: "Trinidad and Tobago", value: "TTO" },
  { label: "Tunisia", value: "TUN" },
  { label: "Turkey", value: "TUR" },
  { label: "Turkmenistan", value: "TKM" },
  { label: "Turks and Caicos Islands", value: "TCA" },
  { label: "Tuvalu", value: "TUV" },
  { label: "Uganda", value: "UGA" },
  { label: "Ukraine", value: "UKR" },
  { label: "United Arab Emirates", value: "ARE" },
  { label: "United Kingdom", value: "GBR" },
  { label: "United States", value: "USA" },
  { label: "United States Minor Outlying Islands", value: "UMI" },
  { label: "Uruguay", value: "URY" },
  { label: "Uzbekistan", value: "UZB" },
  { label: "Vanuatu", value: "VUT" },
  { label: "Venezuela", value: "VEN" },
  { label: "Vietnam", value: "VNM" },
  { label: "Virgin Islands, British", value: "VGB" },
  { label: "Virgin Islands, U.S.", value: "VIR" },
  { label: "Wallis and Futuna", value: "WLF" },
  { label: "Western Sahara", value: "ESH" },
  { label: "Yemen", value: "YEM" },
  { label: "Zambia", value: "ZMB" },
  { label: "Zimbabwe", value: "ZWE" },
];
