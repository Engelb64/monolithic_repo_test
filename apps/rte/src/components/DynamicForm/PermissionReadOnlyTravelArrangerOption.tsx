import { useContext } from "react";

import { RoleCode } from "@core/access-checker";
import type { ITravelArrangerOfInfo } from "@core/common";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import type { IAuthUser } from "../../features/UserInfoPage/types";
import FeatureFlags from "../../utils/featureFlags";
import PermissionReadOnlyOption, {
  type PermissionReadOnlyFieldOption,
  type PermissionReadOnlyProps,
} from "./PermissionReadOnlyOption";

type PermissionReadOnlyTravelArrangerOptionProps = PermissionReadOnlyProps;
type TravelArrangerOfInfoReadOnlyValue = ITravelArrangerOfInfo & {
  costCenters: string;
  users: string;
};

const PermissionReadOnlyTravelArrangerOption = ({
  option,
  entity,
  isEnabled,
}: PermissionReadOnlyTravelArrangerOptionProps) => {
  const authUser: IAuthUser = useContext(AuthUserContext);
  const areGuestTravellersEnabled = userHasFeatures(authUser.toggles, [
    FeatureFlags.TRAVEL_GUEST_TRAVELER,
  ]);

  const entityValue = entity.travelArrangerOfInfo as TravelArrangerOfInfoReadOnlyValue;
  if (!entityValue || !areGuestTravellersEnabled) {
    return (
      <PermissionReadOnlyOption
        {...{
          option,
          entity,
          isEnabled,
        }}
      />
    );
  }
  const travelArrangerOptions: PermissionReadOnlyFieldOption[] = [];
  if (entityValue?.userType === "selectedUsers") {
    travelArrangerOptions.push({
      ID: RoleCode.travelArranger,
      name: "Travel arranger for these users",
      text: entityValue.users,
    });
  } else if (entityValue?.userType === "allUsers") {
    travelArrangerOptions.push(
      ...[
        {
          ID: RoleCode.travelArranger,
          name: "Travel arranger for guests",
          text: "Yes",
        },
        {
          ID: RoleCode.travelArranger,
          name: "Travel arranger for employees",
          text: "Yes",
        },
      ],
    );
  } else if (entityValue?.userType === "employees") {
    travelArrangerOptions.push(
      ...[
        {
          ID: RoleCode.travelArranger,
          name: "Travel arranger for guests",
          text: "No",
        },
        {
          ID: RoleCode.travelArranger,
          name: "Travel arranger for employees",
          text: "Yes",
        },
      ],
    );
  } else if (entityValue?.userType === "guestTravelers") {
    travelArrangerOptions.push(
      ...[
        {
          ID: RoleCode.travelArranger,
          name: "Travel arranger for guests",
          text: "Yes",
        },
        {
          ID: RoleCode.travelArranger,
          name: "Travel arranger for employees",
          text: "No",
        },
      ],
    );
  }
  if (entityValue?.scope === "costCenters") {
    travelArrangerOptions.push({
      ID: RoleCode.travelArranger,
      name: "Travel arranger for these cost centers",
      text: entityValue.costCenters,
    });
  }
  return (
    <>
      {travelArrangerOptions.map((travelArrangerOption) => (
        <PermissionReadOnlyOption
          {...{
            option: travelArrangerOption,
            entity,
            isEnabled,
            key: travelArrangerOption.ID,
          }}
        />
      ))}
    </>
  );
};

export default PermissionReadOnlyTravelArrangerOption;
