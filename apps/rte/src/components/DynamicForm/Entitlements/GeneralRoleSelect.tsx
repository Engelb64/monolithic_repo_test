import { useCallback, useMemo } from "react";

import { RoleCode } from "@core/access-checker";
import type { Role } from "@core/entitlements-sdk";
import {
  Text,
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@core/ui";
import { Checkbox } from "@core/ui-legacy";

import { GET_ROLES } from "../../../services/graphql/queries";
import DataSelect from "./DataSelect";
import { SPENDER_ROLE } from "./utils";

export const GENERAL_ROLE_SELECT_ID = "general-role-select";

type GeneralRoleSelectProps = {
  assignedRoles: Map<string, string>;
  errors: Record<string, string>;
  onChange: (roles: Pick<Role, "ID" | "name">[]) => void;
};

type OptionLabelProps = {
  role: Role;
};

const OptionLabel = ({ role }: OptionLabelProps) => {
  if (role.ID !== (RoleCode.SP as string)) {
    return <div>{role.name}</div>;
  }

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div>{role.name}</div>
        </TooltipTrigger>
        <TooltipContent align="center" sideOffset={10} className="shadow-card">
          <Text color="primary-600">
            The Spender role is a default role that is assigned to all users and cannot be removed.
          </Text>
          <TooltipArrow className="fill-white" />
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

const GeneralRoleSelect = ({ assignedRoles, onChange, errors }: GeneralRoleSelectProps) => {
  const value = useMemo(
    () => Array.from(assignedRoles, ([ID, name]) => ({ key: ID, label: name })),
    [assignedRoles],
  );

  const handleChange = useCallback(
    (changedValue: { key: string; label: { props: OptionLabelProps } }[]) => {
      onChange(changedValue.map(({ key, label }) => ({ ID: key, name: label.props.role.name })));
    },
    [onChange],
  );

  return (
    <DataSelect
      id={GENERAL_ROLE_SELECT_ID}
      error={errors[GENERAL_ROLE_SELECT_ID]}
      label="Role"
      required
      value={value}
      onChange={handleChange}
      mode="multiple"
      size="large"
      notFoundContent="No roles found"
      queryDataField="roles"
      query={GET_ROLES}
      fetchPolicy="network-only"
      optionKey="ID"
      serverSearchKey="search"
      placeholder="Select role"
      showArrow
      menuItemSelectedIcon={<div className="hidden" />}
      optionLabelProp="label"
      labelInValue
      mapOptions={(roles: Role[]) => [SPENDER_ROLE, ...roles]}
      customMenuRenderer={{
        Renderer: ({ item: { ID, name, isCustom } }: { item: Role }) => {
          const isSelected = assignedRoles.has(ID);

          return (
            <div className="flex gap-1">
              <div className="flex gap-[0.62rem]">
                <Checkbox checked={isSelected} className="pointer-events-none select-none" />
                <Text className={isSelected ? "font-bold" : ""}>{name}</Text>
              </div>
              {isCustom && (
                <Text variant="subtext" className="text-xs font-semibold uppercase text-[#6C7580]">
                  custom
                </Text>
              )}
            </div>
          );
        },
        optionProps: (role: Role) => {
          if (role.ID !== (RoleCode.SP as string)) {
            return {
              title: role.name,
              label: <OptionLabel role={role} />,
            };
          }

          return {
            disabled: true,
            className: "!hidden",
            title: role.name,
            label: <OptionLabel role={role} />,
          };
        },
      }}
    />
  );
};

export default GeneralRoleSelect;
