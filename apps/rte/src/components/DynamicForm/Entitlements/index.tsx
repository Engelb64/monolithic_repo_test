import { useContext, useMemo } from "react";
import { Link } from "react-router-dom";

import { Permissions } from "@core/access-checker";
import type { Role } from "@core/entitlements-sdk";
import { Form } from "@core/ui-legacy";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import DynamicFormContext from "../../../common/DynamicFormContext";
import type { UserType } from "../../../common/types";
import { userHasFeatures } from "../../../common/userHasFeatures";
import type { IAuthUser } from "../../../features/UserInfoPage/types";
import { useIsUserEntitledTo } from "../../../utils/entitlements";
import FEATURE_FLAG from "../../../utils/featureFlags";
import type { FieldProps } from "../types";
import DelegateSelect from "./DelegateSelect";
import EntitlementsInfo from "./EntitlementsInfo";
import GeneralRoleSelect from "./GeneralRoleSelect";
import {
  ERROR_DELIMITER,
  useEntitlementsConfigurationActions,
  useEntitlementsValidationRules,
  useUserAssignedCostCenters,
} from "./hooks";
import InsightsSelect from "./InsightsSelect";
import Section from "./Section";
import SectionHeader from "./SectionHeader";
import SubSectionHeader from "./SubSectionHeader";
import TravelEntitlements from "./TravelEntitlements";
import type { CostCenter, EntitlementsConfiguration } from "./types";
import { parseEntitlementsConfiguration } from "./utils";

type EntitlementsSectionGroupProps = {
  availableCostCenters: CostCenter[];
  "data-__field": {
    errors?: {
      message: string;
    }[];
  };
  mode: "edit" | "view";
  onChange: (value: EntitlementsConfiguration) => void;
  userCostCenters: CostCenter[];
  value: EntitlementsConfiguration;
};

const Entitlements = ({
  value,
  onChange,
  "data-__field": { errors: formFieldErrors },
  availableCostCenters,
  userCostCenters,
  mode,
}: EntitlementsSectionGroupProps) => {
  const canViewEntitlements = useIsUserEntitledTo({
    permissions: [Permissions.entitlements.read],
  });

  const errors = useMemo(
    () =>
      (formFieldErrors ?? [])?.reduce<Record<string, string>>((acc, error) => {
        const [field, message] = error.message.split(ERROR_DELIMITER);
        if (field && message) {
          acc[field] = message;
        }

        return acc;
      }, {}),
    [formFieldErrors],
  );

  const authUser = useContext<IAuthUser>(AuthUserContext);
  const isTravelEnabled = useMemo(
    () => userHasFeatures(authUser.toggles, [FEATURE_FLAG.USER_TRAVEL]),
    [authUser.toggles],
  );

  const { onInsightsChange, onRoleSelectChange, onTravelChange, onDelegateOfChange } =
    useEntitlementsConfigurationActions(value, onChange, availableCostCenters);

  if (mode === "view") {
    return <EntitlementsInfo configuration={value} isTravelEnabled={isTravelEnabled} />;
  }

  return (
    <div className="mb-2 flex flex-col gap-6">
      <Section>
        <div className="flex flex-col gap-4">
          <div className="flex justify-between">
            <SectionHeader title="Roles and Permissions" />
            <Link
              to="/admin/entitlements"
              className={
                canViewEntitlements ? "underline" : "pointer-events-none cursor-none text-text-300"
              }
            >
              View roles
            </Link>
          </div>
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-4">
              <SubSectionHeader title="General" />
              <GeneralRoleSelect
                assignedRoles={value.generalRoleSelect.assignedRoles}
                onChange={onRoleSelectChange}
                errors={errors}
              />
              <InsightsSelect
                configuration={value}
                onChange={onInsightsChange}
                availableCostCenters={availableCostCenters}
              />
            </div>
            {isTravelEnabled && (
              <div className="flex flex-col gap-4">
                <SubSectionHeader title="Travel" />
                <TravelEntitlements
                  value={value.travel}
                  onChange={onTravelChange}
                  errors={errors}
                  userCostCenters={userCostCenters}
                />
              </div>
            )}
          </div>
        </div>
      </Section>
      <Section>
        <div className="flex flex-col gap-4">
          <SectionHeader title="Delegate" />
          <DelegateSelect value={value.delegateOf} onChange={onDelegateOfChange} />
        </div>
      </Section>
    </div>
  );
};

const FormFieldWrapper = ({ entity: userForm, field }: FieldProps) => {
  const authUser = useContext<IAuthUser>(AuthUserContext);
  const featureFlags = useMemo(() => new Set(authUser.toggles), [authUser]);

  const { externalData, form } = useContext(DynamicFormContext);
  const availableCostCenters = useMemo(
    () => (externalData?.costCenters ?? []) as CostCenter[],
    [externalData?.costCenters],
  );

  const userCostCenters = useUserAssignedCostCenters(availableCostCenters, userForm);

  const userRoles = useMemo(
    () => (externalData.userRoles ?? []) as Role[],
    [externalData?.userRoles],
  );

  const configuration = useMemo(
    () =>
      parseEntitlementsConfiguration(
        userRoles,
        featureFlags,
        externalData?.user as UserType | undefined,
      ),
    [userRoles, externalData?.user, featureFlags],
  );

  const rules = useEntitlementsValidationRules();

  return (
    <Form.Field
      as={Entitlements}
      options={{
        id: "entitlements",
        initialValue: configuration,
        rules,
      }}
      item={{
        form,
        showError: false,
      }}
      element={{
        userCostCenters,
        availableCostCenters,
        mode: field.readOnly ? "view" : "edit",
      }}
    />
  );
};

export default FormFieldWrapper;
