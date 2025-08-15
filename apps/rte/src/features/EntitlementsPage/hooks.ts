import { useCallback, useMemo } from "react";
import dayjs from "dayjs";
import { useHistory } from "react-router-dom";

import type { Role } from "@core/entitlements-sdk";
import { getColorFromString } from "@core/ui-legacy/utils/getColorFromString";

import { constructRoute } from "../../utils/routes";
import * as Routes from "../../utils/routes";
import type { RolePageLocationState } from "../EntitlementsRolePage/types";
import { getInitials } from "./utils";

export const useRoleAssigneesInfo = (role: Role) => {
  return useMemo(() => {
    const selectedAssignees = role.userPreviews
      .slice(0, 2)
      .map(({ userID, firstName, lastName, avatarBackgroundColor }) => {
        const fullName = `${firstName} ${lastName}`;

        return {
          ID: userID,
          initials: getInitials(fullName),
          backgroundColor: avatarBackgroundColor ?? getColorFromString(userID),
          fullName,
        };
      });

    const remainingCount = Math.max(role.userCount - selectedAssignees.length, 0);

    return {
      selectedAssignees,
      remainingCount,
    };
  }, [role.userCount, role.userPreviews]);
};

export const useFormattedLastEditedDate = (role: Role) =>
  useMemo(() => dayjs(role.modifiedAt).format("MMM Do, YYYY"), [role.modifiedAt]);

export const useGoToDetailsPage = (role: Role) => {
  const history = useHistory<RolePageLocationState>();

  return useCallback(() => {
    history.push(constructRoute(Routes.ENTITLEMENTS_ROLE_DETAILS, { id: role.ID }), {
      source: "edit",
      role,
    });
  }, [history, role]);
};
