import { memo, useMemo } from "react";

import type { Role } from "@core/entitlements-sdk";
import { Text } from "@core/ui";

import UsersIcon from "../../../assets/imgs/users.svg?react";
import { useFormattedLastEditedDate, useGoToDetailsPage, useRoleAssigneesInfo } from "../hooks";
import CustomBadge from "./CustomBadge";
import RoleActionsDropdownMenu from "./RoleActionsDropdownMenu";

type RoleInfoCardProps = {
  role: Role;
};

const RoleInfoCard = memo(({ role }: RoleInfoCardProps) => {
  const { selectedAssignees, remainingCount } = useRoleAssigneesInfo(role);
  const goToDetailsPage = useGoToDetailsPage(role);

  const additionalInfo = useMemo(() => {
    if (role.userPreviews.length === 1) {
      const [firstPreview] = role.userPreviews;

      return `${firstPreview?.firstName} ${firstPreview?.lastName}`;
    }

    if (remainingCount === 1) {
      return `+${remainingCount} other`;
    }

    if (remainingCount > 1) {
      return `+${remainingCount} others`;
    }

    return null;
  }, [remainingCount, role.userPreviews]);

  const lastEdited = useFormattedLastEditedDate(role);

  return (
    <button
      className="flex w-80 cursor-pointer flex-col gap-6 rounded border-0 bg-transparent p-4 text-left indent-0 shadow-card"
      onClick={goToDetailsPage}
    >
      <div className="flex w-full justify-between">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-full bg-[#F1F1F5]">
            <UsersIcon />
          </div>
          <div>
            <Text weight="bold">{role.name}</Text>
            <Text variant="subtext" color="neutrals-400">
              Last edited {lastEdited}.
            </Text>
          </div>
        </div>
        {role.isCustom && <CustomBadge />}
      </div>
      <div className="flex w-full justify-between">
        <div className="flex select-none items-center gap-1">
          <div className="flex flex-row-reverse">
            {selectedAssignees.map(({ ID, initials, backgroundColor }) => (
              <div
                key={ID}
                className="relative size-6 overflow-hidden rounded-full border border-solid border-white [&:not(:last-child)]:ml-[-0.5rem]"
                style={{
                  backgroundColor,
                }}
              >
                <div className="flex h-full items-center justify-center text-xs text-white">
                  {initials}
                </div>
              </div>
            ))}
          </div>
          {additionalInfo && (
            <Text variant="subtext" color="[#6C7580]">
              {additionalInfo}
            </Text>
          )}
        </div>
        <RoleActionsDropdownMenu role={role} />
      </div>
    </button>
  );
});

export default RoleInfoCard;
