import { useCallback, useContext, useMemo, useState } from "react";
import { get, set } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { RoleCode } from "@core/access-checker";
import { Checkbox, Form, Icon, Tooltip } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import DynamicFormContext from "../../common/DynamicFormContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import featureFlags from "../../utils/featureFlags";
import { getPartners } from "../../utils/tmc";
import PermissionReadOnlyField from "./PermissionReadOnlyField";

const CheckboxGroup = styled.div`
  & {
    display: flex;
    flex-direction: column;
  }

  & > .ant-checkbox-wrapper {
    display: inline-block;
    margin: 0 0 1rem;
  }

  & > .ant-checkbox + span {
    padding-right: 8px;
    padding-left: 8px;
  }
`;

const ChildNodeWrapper = styled.div`
  margin-left: 1.5rem;

  div.ant-row.ant-form-item {
    margin-top: 1rem;
    margin-bottom: 0 !important;
    padding-bottom: 0 !important;
  }
`;

const Permission = ({
  value: initialValue,
  options,
  onChange,
  entity,
  setChildNodeValueToNull,
  shouldResetChildNode,
}) => {
  const { fieldTypeMap } = useContext(DynamicFormContext);
  const [value, setValue] = useState(initialValue);

  const renderTooltip = (tooltip) => {
    if (!tooltip) return null;
    const { title, option } = tooltip;
    return (
      <Tooltip
        {...{
          title,
        }}
      >
        <Icon {...option} />
      </Tooltip>
    );
  };

  const renderChildNode = (childNode) => {
    if (!childNode) return null;
    const ElementType = fieldTypeMap[childNode.uiType];
    if (!ElementType) return null;
    return (
      <ChildNodeWrapper
        {...{
          key: childNode.property,
        }}
      >
        <ElementType {...{ entity, field: childNode }} />
      </ChildNodeWrapper>
    );
  };

  // if the option has a childNode and that option will be checked, we will reset the value,
  // if the option has a childNode and that option will be unchecked, we will set null to the value.
  // reset value is set to the initial value
  const handleOnChange = (e, ID) => {
    let newValue = [...value];
    let childNodeIDForSetInitialValue;
    if (e.target.checked) {
      newValue.push(ID);
      if (ID === RoleCode.FM && shouldResetChildNode) {
        newValue = newValue.filter((val) => val !== RoleCode.insightsViewer);
        setChildNodeValueToNull("insightsViewerOfCostCenters");
      }
      const childNode = options.find((op) => op.ID === ID)?.childNode;
      if (childNode && shouldResetChildNode) {
        childNodeIDForSetInitialValue = childNode.property;
      }
    } else {
      newValue = newValue.filter((val) => val !== ID);
      const childNode = options.find((op) => op.ID === ID)?.childNode;
      if (childNode && shouldResetChildNode) {
        setChildNodeValueToNull(childNode.property);
      }
    }
    setValue(newValue);
    onChange(newValue, childNodeIDForSetInitialValue);
  };

  const isDisabledCheckBox = useCallback(
    (ID) => {
      switch (ID) {
        case RoleCode.insightsViewer:
          return value.includes(RoleCode.FM);
        case RoleCode.travelArranger:
        case RoleCode.TM:
          return value.includes(
            ID === RoleCode.travelArranger ? RoleCode.TM : RoleCode.travelArranger,
          );
        default:
          return false;
      }
    },
    [value],
  );

  return (
    <CheckboxGroup>
      {options.map(({ ID, name, tooltip, childNode, options }) => (
        <div
          {...{
            className: "ant-checkbox-wrapper",
            key: `${ID}-checkbox-wrapper`,
          }}
        >
          <div>
            <Checkbox
              {...{
                ...options,
                checked: value.includes(ID),
                onChange: (e) => handleOnChange(e, ID),
                disabled: isDisabledCheckBox(ID),
                key: ID,
              }}
            >
              {name}
            </Checkbox>
            {renderTooltip(tooltip)}
          </div>
          {value.includes(ID) && renderChildNode(childNode)}
        </div>
      ))}
    </CheckboxGroup>
  );
};

const PermissionField = ({ entity, field, authUser }) => {
  const { form, onChange, initialUserFromContext } = useContext(DynamicFormContext);
  const { defaultValue, property, values, readOnly, isEnabled, options: fieldOptions } = field;

  const {
    organization: { partnerFields },
    toggles,
  } = authUser;

  const tmcs = getPartners(partnerFields);

  const options = useMemo(
    () =>
      values?.filter((v) => {
        if ([RoleCode.travelArranger, RoleCode.TM].includes(v.ID)) {
          return userHasFeatures(toggles, [featureFlags.USER_TRAVEL]) && !!tmcs?.length;
        }
        if (v.ID === RoleCode.traveler) {
          return userHasFeatures(toggles, [featureFlags.TRAVELER]);
        }
        return true;
      }) ?? [],
    [tmcs, toggles, values],
  );

  const childNodeIDs = options.reduce(
    (acc, role) => (role.childNode ? [...acc, role.childNode.property] : acc),
    [],
  );

  const initialValue = get(entity, property, defaultValue ?? []);

  const setChildNodeValueToNull = (childNodeID) => {
    form.setFieldsValue({ [childNodeID]: null });
  };

  if (readOnly) {
    return <PermissionReadOnlyField {...{ field, entity, options }} />;
  }

  return (
    <Form.Field
      {...{
        as: Permission,
        options: {
          id: property,
          initialValue,
          onChange: (newPermissions, childNodeIDForReset) => {
            const updatedEntity = { [property]: newPermissions };
            if (childNodeIDForReset) {
              set(
                updatedEntity,
                [childNodeIDForReset],
                get(initialUserFromContext, childNodeIDForReset, null),
              );
            }
            return onChange(field, updatedEntity, childNodeIDs);
          },
        },
        item: {
          form,
        },
        element: {
          ...fieldOptions,
          options,
          entity,
          isEnabled,
          setChildNodeValueToNull,
        },
      }}
    />
  );
};

Permission.propTypes = {
  options: PropTypes.arrayOf(
    PropTypes.shape({
      ID: PropTypes.string,
      name: PropTypes.string,
      tooltip: PropTypes.shape({
        title: PropTypes.string,
        option: PropTypes.object,
      }),
      childNode: PropTypes.object,
      options: PropTypes.object,
    }),
  ),
  onChange: PropTypes.func,
  value: PropTypes.arrayOf(PropTypes.string),
  entity: PropTypes.object,
  setChildNodeValueToNull: PropTypes.func,
  readOnly: PropTypes.bool,
  isEnabled: PropTypes.bool,
  shouldResetChildNode: PropTypes.bool,
};

Permission.defaultProps = {
  shouldResetChildNode: true,
};

PermissionField.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
  authUser: PropTypes.object,
};

export default withAuthUser(PermissionField);
