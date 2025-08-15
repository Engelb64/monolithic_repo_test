import type { WrappedFormUtils } from "antd/lib/form/Form";
import type { ApolloError } from "apollo-client";
import type { History } from "history";

import type { Permission, RoleCode, UserConstraints } from "@core/access-checker";

import type { Cardholder, CardType, CostCenterReference, UserType } from "../../common/types";
import type { DelegateUser } from "../../common/useDelegateUser";
import type { CardRequest } from "../../components/CardPreview/types";
import type { FeatureFlag } from "../../utils/featureFlags";
import type { RefetchCard } from "../CardDetailsPage/types";

export type AllowedCountries = "USA" | "CAN";

export type ShippingAddress = {
  address: string;
  address1: string;
  city: string;
  country: AllowedCountries;
  postalCode: string;
  state: string;
  address2?: string | null;
};

type ISpotnana = {
  icon: string;
  label: string;
  legalEntityID: string;
  name: string;
  orgID: string;
  ssoLink: string;
  urlPolicyiFrame: string;
};

type IPartnerFields = {
  spotnana?: ISpotnana;
};

type IOrganization = {
  ID: string;
  currencyCode: string;
  name: string;
  partnerFields: IPartnerFields;
  shippingAddress: ShippingAddress;
  cardPrograms?: ICardProgram[];
  sandbox?: boolean;
};

type ITraverlArrangerInfo = {
  costCenters: string[];
  users: string[];
};

export type ICardProgram = {
  ID?: string;
  active?: boolean;
  expirationYYMM?: string;
  issueCards?: boolean;
  name?: string;
};

type InsigtsViewerOf = {
  costCenters: Pick<ICostCenter, "ID">[] | string[];
  users: Pick<IAuthUser, "ID">[] | string[];
};

type BillingAddress = {
  address: string;
  address2: string;
  city: string;
  country: string;
  postalCode: string;
  state: string;
  isChanged?: boolean;
  isVerified?: boolean;
  timestamp?: string;
};

export type IAuthUser = {
  ID: string;
  archived: boolean;
  billingAddress: BillingAddress;
  cardOrdering: Record<string, unknown>;
  constraints: UserConstraints;
  defaultCostCenter: CostCenterReference;
  delegateOf: DelegateUser[];
  emailStatus: string;
  firstName: string;
  fraudEnrolled: boolean;
  fullName: string;
  insightsViewerOf: InsigtsViewerOf;
  integrationInfo: Record<string, unknown>;
  lastName: string;
  loginID: string;
  organization: IOrganization;
  permissions: Permission[];
  roles: RoleCode[];
  toggles: FeatureFlag[];
  travelArrangerOfInfo: ITraverlArrangerInfo;
  avatarBackgroundColor?: string;
  avatarURI?: string;
  cardItems?: CardType[];
};

type MatchParams = {
  id?: string;
};
type IMatch = {
  params?: MatchParams;
};
type ILocationState = {
  goBackRoute: string;
  goBackTitle: string;
  isCardsTab?: boolean;
};

type IHistory = History<ILocationState>;

export type IUserInfoPageProps = {
  authUser: IAuthUser;
  history: IHistory;
  match: IMatch;
};

export type IUserInfoPage = {
  variables?: {
    id?: string;
  };
} & React.FunctionComponent<IUserInfoPageProps>;
export type CardActions = "issue" | "replace" | "setStatus" | "deactivate" | "disable";

export type ICostCenter = {
  ID: string;
  name: string;
};

type IFieldsData = {
  userForm: {
    fields: Record<string, unknown>;
    user: Record<string, unknown>;
  };
};

export type DetailsPageProps = {
  archived: boolean;
  dynamicFormContext: Record<string, unknown>;
  entityLoading: boolean;
  fieldsData: IFieldsData;
  isLoading: boolean;
  renderActionButtons: () => void;
  renderCards: () => void;
  showCardSection: unknown;
  user: UserType;
  cardsTabDisabled?: boolean;
  isCardsTab?: boolean;
  renderDeactivateUserButton?: () => void;
};

export type AlertStyledProps = {
  message: string;
  showIcon: boolean;
  type: string;
};

export type IssueReplacementCardModalProps = {
  authUser: IAuthUser;
  card: Partial<CardType> | Record<string, unknown>;
  form: WrappedFormUtils;
  user: Partial<IAuthUser>;
  fullName?: string;
  index?: string;
  onCancel?: (e?: CardType | null) => void;
  onOk?: (name: string) => void;
  shippingAddress?: ShippingAddress;
};

export type OverlineLabelProps = {
  label: string;
  styleLabel: React.CSSProperties;
  styleText: {
    color: string;
    fontSize: string;
    fontWeight: string;
  };
  text: React.ReactNode;
};

export type HeadingStyledProps = {
  isDeactivated?: boolean;
};

export type SectionStyledProps = {
  isDeactivated?: boolean;
  key?: string;
};

export type ActionStyledProps = {
  isDeactivated?: boolean;
};

export type ContainerStyledProps = {
  flag: boolean;
};

export type DynamicFormWrapperProps = {
  archived: boolean;
  flag: boolean;
};
export type ActionButtonsWrapperProps = {
  virtualCards: boolean;
};

export type OverlineLabelStyleProps = {
  text: boolean | string | React.ReactNode;
  flag?: boolean;
};

export type UserPageCardsTabProps = {
  cardRequests: CardRequest[];
  cardRequestsLoading: boolean;
  refetchCardRequests: () => Promise<void>;
  user: UserType;
  cardRequestsError?: ApolloError;
};

export type UserPageCardDetailsProps = {
  card: CardType;
  cardHolder: Cardholder;
  refetchCards: RefetchCard;
};

export type UserPageCardRequestDetailsProps = {
  cardRequest: CardRequest;
  handleReviewCardRequest: (string) => void;
};

export type VirtualCardTabsWrapperProps = {
  guestInfoPage?: boolean;
};
