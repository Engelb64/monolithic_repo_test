import { useCallback, useMemo } from "react";
import styled from "styled-components";

import type { PermissionGroup } from "@core/access-checker";
import type { ConstraintItem } from "@core/entitlements-sdk";
import {
  Badge,
  Icon,
  Text,
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@core/ui";
import Colors from "@core/ui-legacy/themes/colors";

import DataSelector from "../../../components/DataSelector";
import { DISABLED_TEXT_CLASS } from "../constants";
import { useRolePageContext } from "../context";
import {
  useConstraintError,
  useConstraintScope,
  useIsPageDisabled,
  useIsWizardDisabled,
} from "../hooks";
import type { ConstraintConfig, ConstraintState } from "../types";
import DropdownMenu from "./DropdownMenu";

type PermissionConstraintConfiguratorProps = {
  config: ConstraintConfig;
  permissionGroupKey: PermissionGroup;
};

type OptionLabelProps = {
  item: ConstraintItem;
  scope: ConstraintState;
};

const EntitySelect = styled(DataSelector)<{ $hasError: boolean }>`
  width: 100%;

  &.ant-select-focused {
    .ant-select-selection {
      border-color: ${({ $hasError }) => ($hasError ? Colors.danger_red : Colors.midnight)};
    }
  }

  .ant-select-selection {
    border-radius: 0.25rem;
    border-color: ${({ $hasError }) => ($hasError ? Colors.danger_red : Colors.fog_gray)};
  }

  &:not(.ant-select-disabled) .ant-select-selection {
    &:hover,
    &:focus {
      border-color: ${({ $hasError }) => ($hasError ? Colors.danger_red : Colors.midnight)};
    }
  }

  &.ant-select-disabled .ant-select-selection {
    background-color: transparent;
  }

  .ant-select-selection__choice__remove {
    color: ${Colors.classic_blue};
  }

  .ant-select-selection__choice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: ${Colors.classic_blue};
    background-color: ${Colors.sky} !important;
    border: none;
    border-radius: 6.25rem;
    font-size: 0.75rem;
    line-height: 1.25rem;
  }

  &.ant-select-disabled .ant-select-selection__choice {
    cursor: not-allowed;
  }
`;

const createOptionID = (type: string, kind: string) => `${type}__${kind}`;

const OptionLabel = ({ item: { name, archived }, scope }: OptionLabelProps) => {
  const scopeTypeName = useMemo(() => {
    if (scope.type === "cost-center") {
      return "cost center";
    }

    return scope.type;
  }, [scope.type]);

  if (!archived) {
    return <Text variant="subtext">{name}</Text>;
  }

  return (
    <div className="flex items-center gap-1">
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="flex items-center">
              <Icon name="Info" size="xsmall" color="text-400" />
            </div>
          </TooltipTrigger>
          <TooltipContent align="center" sideOffset={10} className="shadow-card">
            <Text color="text-500">This {scopeTypeName} has been deactivated.</Text>
            <TooltipArrow className="fill-white" />
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <Text variant="subtext">{name}</Text>
    </div>
  );
};

const ConstraintConfigurator = ({
  config: { title, scopeOptions },
  permissionGroupKey,
}: PermissionConstraintConfiguratorProps) => {
  const isWizardDisabled = useIsWizardDisabled();
  const isPageDisabled = useIsPageDisabled();
  const error = useConstraintError(permissionGroupKey);
  const setPermissionConstraint = useRolePageContext((state) => state.setPermissionConstraint);
  const selectWhiteBackgroundClass = "[&_.ant-select-selection]:!bg-white";

  const scope = useConstraintScope(permissionGroupKey);
  const scopeConfig = useMemo(
    () => scopeOptions.find(({ type, kind }) => type === scope.type && kind === scope.kind),
    [scope.kind, scope.type, scopeOptions],
  );

  const options = useMemo(() => {
    return scopeOptions.map(({ name, type, kind }) => ({
      ID: createOptionID(type, kind),
      name,
    }));
  }, [scopeOptions]);

  const handleScopeChange = useCallback(
    (newScope: string) => {
      const [type, kind] = newScope.split("__");
      const selectedOption = scopeOptions.find(
        (option) => option.type === type && option.kind === kind,
      );

      if (!selectedOption) {
        return;
      }

      if (selectedOption.kind === "select") {
        setPermissionConstraint({
          permissionGroupKey,
          value: {
            type: selectedOption.type,
            kind: selectedOption.kind,
            entities: [],
          },
        });

        return;
      }

      setPermissionConstraint({
        permissionGroupKey,
        value: {
          type: selectedOption.type,
          kind: selectedOption.kind,
        },
      });
    },
    [permissionGroupKey, scopeOptions, setPermissionConstraint],
  );

  const handleEntitiesChange = useCallback(
    (
      newEntities: {
        key: string;
        label: { props: OptionLabelProps };
      }[],
    ) => {
      if (scope.kind !== "select") {
        return;
      }

      setPermissionConstraint({
        permissionGroupKey,
        value: {
          ...scope,
          entities: newEntities.map((entity) => ({
            ID: entity.key,
            name: entity.label.props.item.name,
            archived: entity.label.props.item.archived,
          })),
        },
      });
    },
    [permissionGroupKey, scope, setPermissionConstraint],
  );

  const entities = useMemo(() => {
    if (scope.kind !== "select") {
      return [];
    }

    return scope.entities.map((entity) => ({
      key: entity.ID,
      label: <OptionLabel item={entity} scope={scope} />,
    }));
  }, [scope]);

  const entitiesSet = useMemo(() => new Set(entities.map((entity) => entity.key)), [entities]);

  return (
    <div className="flex flex-wrap items-start gap-2">
      <div className="flex items-center gap-2">
        <Text className={`text-nowrap ${isWizardDisabled ? DISABLED_TEXT_CLASS : ""}`}>
          {title}
        </Text>
        <DropdownMenu
          onChange={handleScopeChange}
          value={createOptionID(scope.type, scope.kind)}
          disabled={isWizardDisabled || isPageDisabled}
          className={`[&_.ant-select-dropdown.ant-select-dropdown--single]:!w-[10.75rem] [&_.ant-select]:w-[10.75rem] ${
            isWizardDisabled || isPageDisabled ? "" : selectWhiteBackgroundClass
          }`}
        >
          {options}
        </DropdownMenu>
      </div>
      {scope.kind === "select" && scopeConfig?.kind === "select" && (
        <div className="grow">
          <EntitySelect
            value={entities}
            onChange={handleEntitiesChange}
            disabled={isWizardDisabled || isPageDisabled}
            mode="multiple"
            allowClear
            notFoundContent={scopeConfig.dropdown.notFoundContent}
            placeholder={scopeConfig.dropdown.placeholder}
            query={scopeConfig.dropdown.query}
            queryDataField={scopeConfig.dropdown.queryDataField}
            serverSearchKey={scopeConfig.dropdown.serverSearchKey}
            optionKey={scopeConfig.dropdown.optionKey}
            optionValue={scopeConfig.dropdown.optionValue}
            optionLabelProp="label"
            labelInValue
            showArrow
            getPopupContainer={(triggerNode) => triggerNode.parentNode as HTMLElement}
            $hasError={Boolean(error)}
            customMenuRenderer={{
              Renderer: ({ item: { ID, name, archived } }: { item: ConstraintItem }) => {
                if (!archived) {
                  return name;
                }

                const isSelected = entitiesSet.has(ID);

                return (
                  <div className="group flex items-center gap-2" title={name}>
                    <Text
                      className={`group-hover:font-semibold ${isSelected ? "font-semibold" : ""}`}
                    >
                      {name}
                    </Text>
                    <Badge text="deactivated" variant="neutral" />
                  </div>
                );
              },
              optionProps: (item: ConstraintItem) => {
                return {
                  title: item.name,
                  label: <OptionLabel item={item} scope={scope} />,
                };
              },
            }}
          />
          {error && (
            <Text className="leading-5 text-[#AF2712]" variant="subtext" weight="light">
              {error}
            </Text>
          )}
        </div>
      )}
    </div>
  );
};

export default ConstraintConfigurator;
