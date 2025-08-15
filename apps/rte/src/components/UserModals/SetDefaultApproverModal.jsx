import { useState } from "react";
import gql from "graphql-tag";
import { chain, keyBy } from "lodash";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Alert, Checkbox, Collapse, DatePicker, Form, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { GET_USER_FULLNAMES_WITH_ROLES, GET_USERS } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import DataSelector from "../DataSelector";
import { UNASSIGNED } from "../DynamicForm/DropDownListField";
import { Header } from "../DynamicForm/Section";

const { Panel } = Collapse;

export const DefaultApproverModalActions = {
  setOne: "setOne",
  setBatch: "setBatch",
  scheduleBatch: "scheduleBatch",
};

export const UPDATE_DEFAULT_APPROVER_RULES = gql`
  mutation updateDefaultApprover($input: [DefaultApproverInput]) {
    updateDefaultApprover(input: $input) {
      ID
      name
      ruleID
    }
  }
`;

export const UPDATE_DEFAULT_APPROVERS = gql`
  mutation updateDefaultApprovers($input: [DefaultApproversInput], $withSchedule: Boolean!) {
    updateDefaultApprovers(input: $input) {
      ID
      defaultApprover {
        ID
        name
        ruleID
      }
      defaultApprover @client {
        ID
        name
        ruleID
      }
      defaultApproverSchedule @include(if: $withSchedule) {
        ID
        effectiveDate
        fromEffectiveDate
        defaultApprover {
          ID
          name
        }
      }
    }
  }
`;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const UnassignedOption = styled.span`
  font-style: italic;
`;

const advancedHeaderOptions = { icon: "configuration" };

const CollapseStyled = styled(Collapse)`
  border: 1px solid ${Colors.splits_gray};
  border-radius: 0.5rem;

  .ant-collapse-header {
    border: none;

    .anticon {
      left: 1.25rem;
    }
  }

  div[aria-expanded="true"] {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }

  .ant-collapse-item {
    border: none;
    padding-bottom: 0;
  }

  .ant-collapse-content {
    background: none;
    border: none;
    overflow: visible;

    .ant-collapse-content-box {
      padding: 1rem;
      padding-top: 0;
    }

    .ant-collapse-content-box::before {
      font-size: 0.875rem;
      content: "Use the fields below to customize approval changes. Effective dates in the future will take effect at 12:00 AM CST.";
    }
  }
`;

const DatePickerStyled = styled(DatePicker)`
  width: 100%;

  svg {
    vertical-align: unset;
  }

  .ant-calendar-picker-icon {
    font-size: 14px;
  }
`;

const SetDefaultApproverModal = ({
  action,
  selectedUsers,
  onOk,
  onError,
  onComplete,
  form,
  ...otherProps
}) => {
  let input = [];

  const approverPlannerEnabled = useFlag("release-effective-approver");
  const scheduleOnly = action === DefaultApproverModalActions.scheduleBatch;

  const [updatedUsers, setUpdatedUsers] = useState([]);

  const setDefaultApproverCompleted = (data) => {
    let res = data?.updateDefaultApprover;
    if (approverPlannerEnabled) {
      res = data?.updateDefaultApprovers;
    }

    const failedUpdates = res.reduce((failed, update, index) => {
      if (update === null) {
        failed.push(updatedUsers[index]);
      }

      return failed;
    }, []);

    const updatedUserCount = selectedUsers.length - failedUpdates.length;
    const notificationParams = failedUpdates.length
      ? {
          message: "Edit default approver error",
          type: "error",
          description: `${updatedUserCount} ${
            updatedUserCount === 1 ? "user was" : "users were"
          } updated. ${failedUpdates.length} failed.`,
        }
      : {
          message: "Edit default approver success",
          description: `${updatedUserCount} ${
            updatedUserCount === 1 ? "user was" : "users were"
          } updated.`,
        };
    if (onComplete) {
      onComplete({
        newSelectedKeys: failedUpdates.map(({ userID }) => userID),
      });
    }

    if (onOk) onOk(notificationParams);
  };

  const updateCache = (cache, { data }) => {
    const { updateDefaultApprover } = data;

    if (!updateDefaultApprover.length) return;

    try {
      const cacheItems = cache.readQuery({
        query: GET_USERS,
      });
      const userMap = keyBy(cacheItems.users.items, "ID");

      updateDefaultApprover.forEach((rule, index) => {
        let currentRule = rule;
        if (approverPlannerEnabled) {
          currentRule = currentRule?.defaultApprover ?? null;
        }

        if (rule !== null) {
          const { userID } = input[index];
          userMap[userID].defaultApprover = currentRule;
        }
      });

      cache.writeQuery({
        query: GET_USERS,
        data: cacheItems,
      });
    } catch (err) {
      API.logError(API.LogLevel.error, {
        message: "Failed to update Apollo cache on bulk approver update.",
        details: {
          error: err,
          update: updateDefaultApprover,
        },
      });
    }
  };

  let loading = false;
  let error;

  const [updateDefaultApproverRules, { loading: updateRulesLoading, error: updateRulesError }] =
    useMutation(UPDATE_DEFAULT_APPROVER_RULES, {
      onCompleted: setDefaultApproverCompleted,
      update: updateCache,
    });

  const [
    updateDefaultApprovers,
    { loading: updateDefaultApproversLoading, error: updateDefaultApproversError },
  ] = useMutation(UPDATE_DEFAULT_APPROVERS, {
    onCompleted: setDefaultApproverCompleted,
  });

  loading = updateRulesLoading;
  error = updateRulesError;

  if (approverPlannerEnabled) {
    loading = updateDefaultApproversLoading;
    error = updateDefaultApproversError;
  }

  const handleSetDefaultApprover = async () => {
    const { defaultApprover, effectiveApprover, effectiveDate, fromEffectiveDate } =
      form.getFieldsValue();
    const defaultApproverID =
      !defaultApprover || defaultApprover.key === UNASSIGNED ? null : defaultApprover.key;
    const defaultApproverName = defaultApproverID ? defaultApprover.label : null;

    if (approverPlannerEnabled) {
      const effectiveApproverID =
        effectiveApprover?.key === UNASSIGNED ? null : effectiveApprover?.key;

      const effectiveApproverName = effectiveApprover?.label;

      let schedule;
      // effectiveApproverID could be null as a valid value
      if (effectiveDate && effectiveApproverID !== undefined) {
        schedule = [
          {
            approverName: effectiveApproverName,
            effectiveDate: effectiveDate.format("YYYY-MM-DD"),
            fromEffectiveDate,
            defaultApproverID: effectiveApproverID,
          },
        ];
      }

      if (scheduleOnly && !schedule) {
        // TODO: add validation, not all data is provided - this should not happen
        return;
      }

      selectedUsers.forEach((user) => {
        input.push({
          userID: user.ID,
          approverName: scheduleOnly ? user.defaultApprover?.name : defaultApproverName,
          approverID: scheduleOnly ? user.defaultApprover?.ID : defaultApproverID,
          schedule,
        });
      });

      updateDefaultApprovers({
        variables: { input, withSchedule: !!schedule },
      });
    } else {
      const newRules = []; // Users who are missing a ruleID need a new rule created.
      selectedUsers.forEach((user) => {
        const ruleOrUserID = user.defaultApprover?.ruleID ?? null;
        const ruleID = ruleOrUserID === user.ID ? null : ruleOrUserID;
        const approver = {
          userID: user.ID, // spender
          approverID: defaultApproverID,
          approverName: defaultApproverName,
          ruleID,
        };

        if (ruleID) {
          input.push(approver);
        } else {
          newRules.push(approver);
        }
      });

      input = [...input, ...newRules]; // keep new rules at the end.
      setUpdatedUsers(input);

      updateDefaultApproverRules({
        variables: { input },
      });
    }
  };

  const getCopy = () => {
    let title;
    const message = null;
    const label = "Default approver";
    const buttonType = "primary";
    const buttonText = "Save";
    const prefix = scheduleOnly ? "Schedule" : "Edit";
    if (selectedUsers.length === 1) {
      const [{ fullName }] = selectedUsers;
      title = `${prefix} default approver for ${fullName}`;
    } else {
      title = `${prefix} default approver for ${selectedUsers.length} employees`;
    }
    return {
      title,
      message,
      label,
      buttonText,
      buttonType,
    };
  };

  const getOptions = (res) => {
    const unassignedUser = {
      ID: UNASSIGNED,
      fullName: <UnassignedOption>{UNASSIGNED}</UnassignedOption>,
    };
    const filtered = chain(res)
      .get(["items"], [])
      .filter(({ roles }) => !roles.includes(RoleCode.guestTraveler))
      .value();

    return [unassignedUser, ...filtered];
  };

  const { title, message, label, buttonText, buttonType } = getCopy();

  const firstUser = selectedUsers?.[0];

  const renderAdvancedOptions = () => {
    const existingSchedule =
      selectedUsers?.length === 1 ? firstUser?.defaultApproverSchedule?.[0] : null;
    return (
      <>
        <Form.Field
          as={DataSelector}
          options={{
            id: "effectiveApprover",
            initialValue: existingSchedule
              ? {
                  key: existingSchedule.defaultApprover?.ID ?? UNASSIGNED,
                  label: existingSchedule.defaultApprover?.name ?? UNASSIGNED,
                }
              : undefined,
          }}
          item={{
            label: "Approver",
            text: existingSchedule
              ? (existingSchedule?.defaultApprover?.name ?? UNASSIGNED)
              : undefined,
            form,
          }}
          element={{
            placeholder: "Approver",
            allowClear: false,
            size: "large",
            notFoundContent: "No users found",
            optionValue: "fullName",
            query: GET_USER_FULLNAMES_WITH_ROLES,
            queryDataField: "users",
            serverSearchKey: "prefix",
            getOptions,
            labelInValue: true,
          }}
        />
        <Form.Field
          as={DatePickerStyled}
          options={{
            id: "effectiveDate",
            initialValue: existingSchedule
              ? moment.tz(existingSchedule.effectiveDate, "America/Chicago")
              : undefined,
          }}
          item={{
            label: "Effective date",
            form,
          }}
          element={{
            placeholder: "Date",
            size: "large",
            allowClear: false,
            format: "MMMM DD, YYYY",
            disabledDate: (current) => {
              if (!current) return false;
              // TODO: update to luxon after migration off of Ant Design v3 (ui-legacy)
              // Can not select days too far in the past or in the future outside of allowed range
              if (current < moment().add(-30, "days").startOf("day")) return true;
              if (current > moment().add(365, "days").endOf("day")) return true;
              return false;
            },
            getCalendarContainer: () => document.querySelector("#effectiveDate"),
          }}
        />
        <Form.Field
          as={Checkbox}
          options={{
            id: "fromEffectiveDate",
            initialValue: existingSchedule?.fromEffectiveDate ?? false,
            valuePropName: "checked",
          }}
          item={{
            form,
          }}
          element={{
            children: "Only apply to expenses starting from effective date",
          }}
        />
      </>
    );
  };

  return (
    <Modal
      {...otherProps}
      visible
      title={title}
      okText={buttonText}
      onOk={handleSetDefaultApprover}
      okButtonProps={{ type: buttonType, loading }}
      cancelButtonProps={{ type: "cancel" }}
      onComplete
    >
      <>
        {error && (
          <AlertStyled
            message="Oops! Something went wrong. Please try again."
            type="error"
            showIcon
          />
        )}
        {message}
        <Form>
          {(!approverPlannerEnabled || action !== DefaultApproverModalActions.scheduleBatch) && (
            <Form.Field
              as={DataSelector}
              options={{
                id: "defaultApprover",
                initialValue: {
                  key: firstUser?.defaultApprover?.ID ?? UNASSIGNED,
                  label: firstUser?.defaultApprover?.name ?? UNASSIGNED,
                },
              }}
              item={{
                label,
                text: firstUser?.defaultApprover?.name ?? UNASSIGNED,
                form,
              }}
              element={{
                allowClear: false,
                size: "large",
                notFoundContent: "No users found",
                optionValue: "fullName",
                query: GET_USER_FULLNAMES_WITH_ROLES,
                queryDataField: "users",
                serverSearchKey: "prefix",
                getOptions,
                labelInValue: true,
              }}
            />
          )}
          {approverPlannerEnabled && action === DefaultApproverModalActions.setOne && (
            <CollapseStyled>
              <Panel header={<Header name="Advanced options" options={advancedHeaderOptions} />}>
                {renderAdvancedOptions()}
              </Panel>
            </CollapseStyled>
          )}
          {approverPlannerEnabled && scheduleOnly && renderAdvancedOptions()}
        </Form>
      </>
    </Modal>
  );
};

SetDefaultApproverModal.propTypes = {
  selectedUsers: PropTypes.array.isRequired,
  onOk: PropTypes.func,
  onComplete: PropTypes.func,
  onError: PropTypes.func,
  form: PropTypes.object,
};

export default Form.create({})(SetDefaultApproverModal);
