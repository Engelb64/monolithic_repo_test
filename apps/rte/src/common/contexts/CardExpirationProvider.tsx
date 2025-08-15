import {
  createContext,
  useCallback,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useQuery } from "@tanstack/react-query";
import dayjs, { type Dayjs } from "dayjs";

import { Permissions, RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";

import {
  bannersSchema,
  cardProgramSchema,
  useStepEndDate,
} from "../../features/cards-expiration/cardsExpiration.utils";
import type {
  NotificationBanners,
  ShippingPreferences,
  Steps,
} from "../../features/cards-expiration/types";
import type { IAuthUser, ShippingAddress } from "../../features/UserInfoPage/types";
import { wrapRequest } from "../../services/rest/utils";
import { isEntitled } from "../../utils/entitlements";
import type { BillingAddress } from "../types";
import usePersistentStorage from "../usePersistentStorage";

type CardExpirationContextValue = {
  currentPreference: ShippingPreferences;
  currentStep: Steps;
  handleSPAddressVerification: () => void;
  isCardReIssuanceEnabled: boolean;
  modalStatus: string;
  orgAddress: Omit<ShippingAddress, "address">;
  refetchBanners: () => Promise<NotificationBanners>;
  setCurrentStep: Dispatch<SetStateAction<Steps>>;
  setModalStatus: (v: string | ((v: string) => string)) => void;
  setPreferenceEndDate: Dayjs;
  setShowAddressConfirmationModal: Dispatch<SetStateAction<boolean>>;
  setShowAddressVerificationUI: Dispatch<SetStateAction<boolean>>;
  setShowSPAddressUpdateSidebar: Dispatch<SetStateAction<boolean>>;
  setShowSidebar: Dispatch<SetStateAction<boolean>>;
  setShowThanksModal: Dispatch<
    SetStateAction<"hide" | "show" | "showAddressConfirmed" | "showAddressIncorrect">
  >;
  showAddressConfirmationModal: boolean;
  showAddressVerificationFMIcon: boolean;
  showAddressVerificationUI: boolean;
  showSPAddressUpdateSidebar: boolean;
  showShippingPreferenceBanner: boolean;
  showSidebar: boolean;
  showThanksModal: "hide" | "show" | "showAddressConfirmed" | "showAddressIncorrect";
  banners?: NotificationBanners;
  billingAddress?: BillingAddress;
  cardProgramId?: string;
  expirationYYMM?: string;
  orgId?: string;
  shippingMonth?: string;
  userAddress?: BillingAddress;
};

type CardExpirationProviderProps = {
  children: ReactNode;
  me: IAuthUser;
};

export const CardExpirationContext = createContext({} as CardExpirationContextValue);

export const CardExpirationProvider = ({ children, me }: CardExpirationProviderProps) => {
  const orgId = me.organization?.ID ?? "";
  const storageKey = orgId ? `expModal-${orgId}` : "expModal";
  const [showThanksModal, setShowThanksModal] = useState<
    "hide" | "show" | "showAddressConfirmed" | "showAddressIncorrect"
  >("hide");
  const [showAddressConfirmationModal, setShowAddressConfirmationModal] = useState(false);
  const [showSPAddressUpdateSidebar, setShowSPAddressUpdateSidebar] = useState(false);
  const [modalStatus, setModalStatus] = usePersistentStorage(storageKey, "false");
  const [currentStep, setCurrentStep] = useState<Steps>("selection");
  const [showSidebar, setShowSidebar] = useState(false);

  const isCardReIssuanceEnabled = Boolean(useFlag("release-card-reissuance-client"));
  const { expirationYYMM, ID: cardProgramId } = me?.organization.cardPrograms?.[0] ?? {};
  const shippingDate = dayjs(expirationYYMM, "YYMM").utc().endOf("month").subtract(45, "day"); // Physical cards are reissued ~60 days before expiration and shipped within 10-15 days.
  const shippingMonth = shippingDate.format("MMMM");

  const { data } = useQuery({
    queryKey: ["cardPrograms", cardProgramId],
    queryFn: () =>
      wrapRequest({
        url: `/card-reissuance/v3.0?programid=${cardProgramId}`,
        method: "GET",
        schema: cardProgramSchema,
      }),
  });

  const { data: banners, refetch } = useQuery<NotificationBanners>({
    queryKey: ["cardReissuance"],
    queryFn: () =>
      wrapRequest({ url: "/users/v3.0/reminders", method: "GET", schema: bannersSchema }),
  });

  const refetchBanners = useCallback(async (): Promise<NotificationBanners> => {
    const response = await refetch();
    if (response.data) {
      return response.data;
    }
    throw new Error("Failed to fetch banners");
  }, [refetch]);

  const setPreferenceEndDate = useStepEndDate({
    expirationYYMM,
    type: "ui-set-shipping-preference-selection",
    endDaysDefault: 120,
  });

  const showSPAddressVerification = Boolean(
    isCardReIssuanceEnabled && banners?.cardReissuance["ui-approaching-new-expiration-spender"],
  );

  const isVerificationAllowed = data?.[0]?.shippingPreference?.preference === "individual_verified";

  const [showAddressVerificationUI, setShowAddressVerificationUI] =
    useState(showSPAddressVerification);

  const showAddressVerificationFMIcon = Boolean(
    isCardReIssuanceEnabled &&
      banners?.cardReissuance["ui-approaching-new-expiration-admin"] &&
      isVerificationAllowed,
  );

  const hasCardEditAccess = isEntitled(me, {
    roles: [RoleCode.FM],
    permissions: [Permissions.cards.edit],
  });

  const isWithinTimeline = banners?.cardReissuance["ui-set-shipping-preference-selection"];
  const showWarnings = Boolean(isCardReIssuanceEnabled && isWithinTimeline && hasCardEditAccess);

  if (modalStatus !== `${showWarnings}` && modalStatus !== "dismissed") {
    setModalStatus(`${showWarnings}`);
  }

  const showShippingPreferenceBanner = showWarnings && modalStatus !== "true" && !showSidebar;
  const currentAddress = data?.[0]?.centralAddress || me.organization.shippingAddress;
  const currentPreference = data?.[0]?.shippingPreference?.preference || "individual_unverified";

  const handleSPAddressVerification = useCallback(() => {
    setShowSPAddressUpdateSidebar((prev) => !prev);
    setShowAddressVerificationUI((prev) => !prev);
  }, []);

  const value = useMemo(
    () => ({
      showSidebar,
      setShowSidebar,
      showShippingPreferenceBanner,
      showThanksModal,
      setShowThanksModal,
      showAddressConfirmationModal,
      setShowAddressConfirmationModal,
      userAddress: me?.billingAddress,
      expirationYYMM,
      shippingMonth,
      showAddressVerificationUI,
      setShowAddressVerificationUI,
      orgAddress: currentAddress,
      setPreferenceEndDate,
      cardProgramId,
      orgId,
      currentStep,
      setCurrentStep,
      currentPreference,
      showSPAddressUpdateSidebar,
      handleSPAddressVerification,
      setShowSPAddressUpdateSidebar,
      showAddressVerificationFMIcon,
      banners,
      isCardReIssuanceEnabled,
      modalStatus,
      setModalStatus,
      refetchBanners,
    }),
    [
      showSidebar,
      showShippingPreferenceBanner,
      showThanksModal,
      showAddressConfirmationModal,
      me?.billingAddress,
      expirationYYMM,
      shippingMonth,
      showAddressVerificationUI,
      setShowAddressVerificationUI,
      setPreferenceEndDate,
      cardProgramId,
      orgId,
      currentStep,
      currentAddress,
      currentPreference,
      showSPAddressUpdateSidebar,
      handleSPAddressVerification,
      showAddressVerificationFMIcon,
      banners,
      isCardReIssuanceEnabled,
      modalStatus,
      setModalStatus,
      refetchBanners,
    ],
  );

  return <CardExpirationContext.Provider value={value}>{children}</CardExpirationContext.Provider>;
};
