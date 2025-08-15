import { useCallback, type Dispatch, type SetStateAction } from "react";
import { useQuery } from "@tanstack/react-query";

import type { CardTemplate } from "@core/card-templates-sdk";
import type { TCadence } from "@core/cards-sdk";
import { useFlag } from "@core/feature-flags/clients";
import { Text } from "@core/ui";

import type { CardBehavior, CardFormat, CardLimitFrequency } from "../../common/types";
import { ExpirationBanner } from "../../features/cards-expiration/banners/ExpirationBanner";
import type { IAuthUser } from "../../features/UserInfoPage/types";
import { getUsers, getUsersQueryKey } from "../../services/rest/users/api";
import type { User } from "../../services/rest/users/users";
import { cardBehaviorEnum } from "../../utils";
import { ConditionalCollapsableSection } from "../AdvancedCardControl/ConditionalCollapsableSection";
import { ConditionalFormInputWrapper } from "../AdvancedCardControl/ConditionalFormInputWrapper";
import { AutoCloseSection } from "../CardControlsSidebar/sections/AutoCloseSection";
import { LockSection } from "../CardControlsSidebar/sections/LockSection";
import { TemporaryLimitSection } from "../CardControlsSidebar/sections/TemporaryLimitSection";
import { AdminLockSection } from "./AdminLockSection";
import { AdvancedCardControlsSection } from "./AdvancedCardControlsSection";
import { CardHolderSection } from "./CardHolderSection";
import { CardLimitSection } from "./CardLimitSection";
import type {
  AdminLockEventProps,
  AutoCloseEventProps,
  CardHolder,
  TemporaryLimitEventProps,
  ValidationErrors,
} from "./types";

export type BannerField = { name?: CardFormat };

type DetailsStepProps = {
  authUser: IAuthUser;
  cadence: TCadence;
  cardHolder: CardHolder;

  frequency: CardLimitFrequency;
  isAdminLocked: boolean;
  isCardholderEditable: boolean;
  isCustomNameChecked: boolean;
  onFrequencyChange: (frequency: CardLimitFrequency) => void;
  resetError: (field: keyof ValidationErrors) => void;
  setCadence: Dispatch<SetStateAction<TCadence>>;
  setCardHolder: Dispatch<SetStateAction<CardHolder>>;

  setIsAdminLocked: Dispatch<SetStateAction<boolean>>;
  setIsCustomNameChecked: Dispatch<SetStateAction<boolean>>;
  setLimit: Dispatch<SetStateAction<number | undefined>>;
  setTemplate: Dispatch<SetStateAction<CardTemplate | null>>;
  setTemplateID: Dispatch<SetStateAction<string | null>>;
  template: CardTemplate | null;
  templateID: string | null;
  validationErrors: ValidationErrors;
  cardBehavior?: CardBehavior;
  cardFormat?: CardFormat;
  limit?: number;
};

type Props = DetailsStepProps &
  TemporaryLimitEventProps &
  AutoCloseEventProps &
  AdminLockEventProps;

export const DetailsStep = ({
  authUser,
  limit,
  setLimit,
  setIsCustomNameChecked,
  isAdminLocked,
  setIsAdminLocked,
  isCustomNameChecked,
  cardBehavior,
  cardFormat,
  cardHolder,
  setCardHolder,
  isCardholderEditable,
  validationErrors,
  resetError,
  scheduledEventsErrors,
  scheduledEventsWarnings,
  frequency,
  temporaryLimit,
  temporaryLimitDateRange,
  isTemporaryLimitOpen,
  onFrequencyChange,
  onTemporaryLimitChange,
  onTemporaryLimitDateRangeChange,
  onTemporaryLimitOpen,
  isAutoCloseOpen,
  autoCloseDate,
  onAutoCloseDateChange,
  onAutoCloseOpen,
  isLockOpen,
  lockEndDate,
  lockStartDate,
  onAdminLockEndDateChange,
  onAdminLockOpen,
  onAdminLockStartDateChange,
  templateID,
  setCadence,
  setTemplateID,
  cadence,
  template,
  setTemplate,
}: Props) => {
  const hasAdminLock = useFlag("release-admin-lock");
  const hasScheduledCardClosure = useFlag("release-scheduled-card-closure");
  const hasScheduledCardLock = useFlag("release-scheduled-card-lock");
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");
  const hasScheduledCardLimits = useFlag("release-scheduled-card-limits");

  const { data: users, isLoading } = useQuery<User[]>({
    queryKey: getUsersQueryKey({ orgId: authUser.organization.ID, userId: authUser.ID }),
    queryFn: getUsers,
  });

  const handleCustomNameCheck = useCallback(
    (checked: boolean) => {
      setIsCustomNameChecked(checked);
      if (checked) return;
      if (validationErrors.firstName) resetError("firstName");
      if (validationErrors.lastName) resetError("lastName");
      setCardHolder((prevData: CardHolder) => ({
        ...prevData,
        customFirstName: undefined,
        customLastName: undefined,
      }));
    },
    [
      resetError,
      setCardHolder,
      setIsCustomNameChecked,
      validationErrors.firstName,
      validationErrors.lastName,
    ],
  );

  const handleUpdateLimit = useCallback(
    (value?: number) => {
      resetError("limit");
      setLimit(value);
    },
    [resetError, setLimit],
  );

  const handleUpdateCardHolder = useCallback(
    (data: Partial<CardHolder>) => {
      if (data.cardHolderID) resetError("cardholder");
      if (data.customFirstName) resetError("firstName");
      if (data.customLastName) resetError("lastName");
      setCardHolder((prevData: CardHolder) => ({
        ...prevData,
        ...data,
      }));
    },
    [resetError, setCardHolder],
  );

  const isOneTime = cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION;
  const showAdvancedControls = (hasScheduledCardLock || hasScheduledCardClosure) && !isOneTime;

  return (
    <div className="flex flex-[1_0_0] flex-col items-start gap-[1.125rem] self-stretch">
      <div className="-mt-4">
        <ExpirationBanner field={{ name: cardFormat }} />
      </div>
      <ConditionalFormInputWrapper
        title="Who will receive this card?"
        iconName="User"
        condition={hasAdvancedCardControls}
      >
        <CardHolderSection
          isCustomNameChecked={isCustomNameChecked}
          setIsCustomNameChecked={handleCustomNameCheck}
          validationErrors={validationErrors}
          onChange={handleUpdateCardHolder}
          users={users}
          isLoading={isLoading}
          cardHolder={cardHolder}
          isCardholderEditable={isCardholderEditable}
          displayOption={hasAdvancedCardControls ? "cardHolderSelection" : "both"}
        />
      </ConditionalFormInputWrapper>
      {hasAdvancedCardControls ? (
        <AdvancedCardControlsSection
          onLimitChange={handleUpdateLimit}
          limitErrorMessage={validationErrors.limit}
          limit={limit}
          cadence={cadence}
          setCadence={setCadence}
          templateID={templateID}
          setTemplateID={setTemplateID}
          template={template}
          setTemplate={setTemplate}
          cardBehavior={cardBehavior}
        />
      ) : (
        <CardLimitSection
          onChange={handleUpdateLimit}
          errorMessage={validationErrors.limit}
          limit={limit}
          isOneTime={isOneTime}
          scheduledEventsErrors={scheduledEventsErrors}
          scheduledEventsWarnings={scheduledEventsWarnings}
          frequency={frequency}
          temporaryLimit={temporaryLimit}
          temporaryLimitDateRange={temporaryLimitDateRange}
          isTemporaryLimitOpen={isTemporaryLimitOpen}
          onFrequencyChange={onFrequencyChange}
          onTemporaryLimitChange={onTemporaryLimitChange}
          onTemporaryLimitDateRangeChange={onTemporaryLimitDateRangeChange}
          onTemporaryLimitOpen={onTemporaryLimitOpen}
        />
      )}
      <ConditionalCollapsableSection title="Advanced options" condition={hasAdvancedCardControls}>
        {hasAdminLock && (!hasScheduledCardLock || isOneTime) && (
          <AdminLockSection isLocked={isAdminLocked} setIsLocked={setIsAdminLocked} />
        )}
        {showAdvancedControls && (
          <div className="flex flex-col items-start gap-4 self-stretch">
            {!hasAdvancedCardControls && (
              <Text variant="h2" weight="bold">
                Advanced controls
              </Text>
            )}
            {hasAdvancedCardControls && hasScheduledCardLimits && !isOneTime && (
              <TemporaryLimitSection
                frequency={frequency}
                open={isTemporaryLimitOpen}
                dateRange={temporaryLimitDateRange}
                onOpenChange={onTemporaryLimitOpen}
                onDateRangeChange={onTemporaryLimitDateRangeChange}
                onLimitChange={onTemporaryLimitChange}
                limit={temporaryLimit}
                errors={scheduledEventsErrors}
                conflictWarnings={scheduledEventsWarnings.temporaryLimit}
                isActiveSchedule={false}
              />
            )}
            {hasScheduledCardClosure && (
              <AutoCloseSection
                open={isAutoCloseOpen}
                onOpenChange={onAutoCloseOpen}
                error={scheduledEventsErrors.autoCloseDate}
                onDateChange={onAutoCloseDateChange}
                autoCloseDate={autoCloseDate}
                conflictWarnings={scheduledEventsWarnings.autoClose}
              />
            )}
            {hasScheduledCardLock && (
              <LockSection
                open={isLockOpen}
                onOpenChange={onAdminLockOpen}
                errors={scheduledEventsErrors}
                onStartDateChange={onAdminLockStartDateChange}
                onEndDateChange={onAdminLockEndDateChange}
                action="Admin lock"
                startDate={lockStartDate}
                endDate={lockEndDate}
                conflictWarnings={scheduledEventsWarnings.lock}
                lockImmediately={isAdminLocked}
                onLockImmediately={setIsAdminLocked}
                isActiveSchedule={false}
              />
            )}
            {hasAdvancedCardControls && (
              <CardHolderSection
                isCustomNameChecked={isCustomNameChecked}
                setIsCustomNameChecked={handleCustomNameCheck}
                validationErrors={validationErrors}
                onChange={handleUpdateCardHolder}
                users={users}
                isLoading={isLoading}
                cardHolder={cardHolder}
                isCardholderEditable={isCardholderEditable}
                displayOption="customizeCardName"
              />
            )}
          </div>
        )}
      </ConditionalCollapsableSection>
    </div>
  );
};

export default DetailsStep;
