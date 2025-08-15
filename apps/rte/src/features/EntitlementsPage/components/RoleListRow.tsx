import { memo, useMemo } from "react";

import type { Role } from "@core/entitlements-sdk";

import { useFormattedLastEditedDate, useGoToDetailsPage, useRoleAssigneesInfo } from "../hooks";
import CustomBadge from "./CustomBadge";
import RoleActionsDropdownMenu from "./RoleActionsDropdownMenu";

type RoleListRowProps = {
  role: Role;
};

const RoleListRow = memo(({ role }: RoleListRowProps) => {
  const { selectedAssignees, remainingCount } = useRoleAssigneesInfo(role);
  const lastEdited = useFormattedLastEditedDate(role);
  const goToDetailsPage = useGoToDetailsPage(role);

  const usersText = useMemo(() => {
    const selectedAssigneesText = selectedAssignees.map(({ fullName }) => fullName).join(", ");

    let additionalInfo: string | null = null;
    if (remainingCount === 1) {
      additionalInfo = `+ ${remainingCount} other`;
    }

    if (remainingCount > 1) {
      additionalInfo = `+ ${remainingCount} others`;
    }

    if (additionalInfo) {
      return `${selectedAssigneesText} ${additionalInfo}`;
    }

    return selectedAssigneesText;
  }, [remainingCount, selectedAssignees]);

  return (
    <tr className="cursor-pointer border-0 border-b border-solid border-neutrals-200">
      <th scope="row" className="w-[30%] py-3 text-base font-semibold" onClick={goToDetailsPage}>
        <div className="flex items-center gap-2">
          {role.name}
          {role.isCustom && <CustomBadge />}
        </div>
      </th>
      <td className="w-[35%] py-3 text-[#849099]" onClick={goToDetailsPage}>
        {usersText}
      </td>
      <td className="w-[30%] py-3 text-md text-[#6C7580]" onClick={goToDetailsPage}>
        {lastEdited}
      </td>
      <td className="w-[5%] py-3" onClick={goToDetailsPage}>
        <div className="flex items-center justify-end">
          <RoleActionsDropdownMenu role={role} />
        </div>
      </td>
    </tr>
  );
});

export default RoleListRow;
