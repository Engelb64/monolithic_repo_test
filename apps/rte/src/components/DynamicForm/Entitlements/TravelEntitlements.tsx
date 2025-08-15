import { useCallback, useContext, useMemo } from "react";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { userHasFeatures } from "../../../common/userHasFeatures";
import type { IAuthUser } from "../../../features/UserInfoPage/types";
import FEATURE_FLAG from "../../../utils/featureFlags";
import LegacyTravelArrangerConfigurator, {
  LEGACY_TRAVEL_ARRANGER_CONFIGURATOR,
} from "./LegacyTravelArrangerConfigurator";
import TravelArrangerConfigurator from "./TravelArrangerConfigurator";
import TravelCheckbox from "./TravelCheckbox";
import type { CostCenter, TravelArrangerConfiguration, TravelConfiguration } from "./types";

type TravelEntitlementsProps = {
  errors: Record<string, string>;
  onChange: (value: TravelConfiguration) => void;
  userCostCenters: CostCenter[];
  value: TravelConfiguration;
};

const TravelEntitlements = ({
  value,
  onChange,
  errors,
  userCostCenters,
}: TravelEntitlementsProps) => {
  const authUser = useContext<IAuthUser>(AuthUserContext);
  const areGuestTravelersEnabled = useMemo(
    () => userHasFeatures(authUser.toggles, [FEATURE_FLAG.TRAVEL_GUEST_TRAVELER]),
    [authUser.toggles],
  );

  const handleManagerCheckChange = useCallback(
    (checked: boolean) => {
      onChange({
        kind: checked ? "manager" : "unspecified",
      });
    },
    [onChange],
  );

  const handleArrangerCheckChange = useCallback(
    (checked: boolean) => {
      if (!checked) {
        onChange({
          kind: "unspecified",
        });

        return;
      }

      const initialValue: TravelArrangerConfiguration = areGuestTravelersEnabled
        ? {
            kind: "arranger",
            bookingConfiguration: {
              kind: "scoped",
              forUsers: "all",
              scope: "entire-company",
            },
          }
        : {
            kind: "legacy-arranger",
            canBookFor: [],
          };

      onChange(initialValue);
    },
    [areGuestTravelersEnabled, onChange],
  );

  const handleTravelerCheckChange = useCallback(
    (checked: boolean) => {
      onChange({
        kind: checked ? "traveler" : "unspecified",
      });
    },
    [onChange],
  );

  return (
    <div className="flex flex-col gap-4">
      <TravelCheckbox
        label="Travel Manager"
        description={`Can book Travel for employees${
          areGuestTravelersEnabled ? " and guests" : ""
        }, manage Travel Details and Policies.`}
        checked={value.kind === "manager"}
        onChange={handleManagerCheckChange}
      />
      <div>
        <TravelCheckbox
          label="Travel Arranger"
          description={`Can book Travel for other members${
            areGuestTravelersEnabled ? " and manage guests" : ""
          }.`}
          checked={
            value.kind === "legacy-arranger" ||
            value.kind === "arranger" ||
            value.kind === "manager"
          }
          disabled={value.kind === "manager"}
          onChange={handleArrangerCheckChange}
        />
        {value.kind === "arranger" && areGuestTravelersEnabled && (
          <TravelArrangerConfigurator
            onChange={onChange}
            value={value}
            errors={errors}
            userCostCenters={userCostCenters}
          />
        )}
        {value.kind === "legacy-arranger" && !areGuestTravelersEnabled && (
          <LegacyTravelArrangerConfigurator
            onChange={onChange}
            value={value}
            error={errors[LEGACY_TRAVEL_ARRANGER_CONFIGURATOR]}
          />
        )}
      </div>
      <TravelCheckbox
        label="Traveler"
        description="Can view and book Travel for themselves."
        checked={value.kind !== "unspecified"}
        disabled={value.kind !== "unspecified" && value.kind !== "traveler"}
        onChange={handleTravelerCheckChange}
      />
    </div>
  );
};

export default TravelEntitlements;
