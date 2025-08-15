import gql from "graphql-tag";
import { find, get, lowerFirst, map, reduce, replace } from "lodash";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Button, Checkbox, Form, Inline, Notifier, Skeleton, Switch } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ComponentError from "../../components/ComponentError";
import { ERP_CONFIGURATION_FRAGMENT } from "../../services/graphql/fragments";
import { SET_ERP_CONFIGURATION } from "../../services/graphql/mutations";
import { GET_ERP_CONNECTORS } from "../../services/graphql/queries";
import ExportSettingsField from "./ExportSettingsField";
import skeletonProps from "./skeleton";

const TitleStyled = styled.h3`
  color: ${Colors.midnight};
  font-style: normal;
  font-size: 0.875rem;
  font-weight: 700;
  letter-spacing: -0.0187rem;
`;

const FullDescription = styled.p`
  color: ${Colors.monumental};
  margin-bottom: 1.5rem !important;
  max-width: 47.5rem;
`;

const FieldWrapper = styled.div`
  border-bottom: 1px solid ${Colors.lunar_gray};
  margin-bottom: 1.5rem;
`;

const AdvancedSettingsWrapper = styled.div`
  .ant-form-item {
    display: block !important;
    margin-bottom: 0 !important;
  }
`;

const SwitchWrapper = styled(Inline)`
  align-items: center;
  border-bottom: 1px solid ${Colors.lunar_gray};
  padding: 1.25rem 0 1rem;
`;

const SpanStyled = styled.span`
  font-style: italic;
`;

const SwitchStyled = styled(Switch)`
  &.ant-switch-checked {
    background: #166fbd;
  }
`;

const ButtonStyled = styled(Button)`
  margin-top: 1.875rem;
  margin-right: 1rem;
`;

const SkeletonStyled = styled(Skeleton)`
  max-width: 47.5rem !important;
  width: 100%;
`;

const exportSettingsContent = [
  {
    type: "businessExpenses",
    title: "CenterCard business expenses",
    fullDescription:
      "CenterCard business expenses are expenses incurred on CenterCard on behalf of the business." +
      " A journal entry and a liabilities account are the most common selections." +
      " GL account must be Bank, Credit Card, or Other Current Assets.",
  },
  {
    type: "personalExpenses",
    title: "CenterCard personal expenses",
    glAccountLabel: "and debit the GL account",
    fullDescription:
      "Personal expenses are expenses incurred on a company CenterCard" +
      " for non-business transactions such as a weekend Uber trip to the" +
      " city. These expenses are marked personal by an employee. A journal" +
      " entry and a receivables account are the most common selections." +
      " The credit account for personal expenses is taken from the" +
      " CenterCard Business Expenses Settings. The Debit account for personal" +
      " expenses must be an Other Current Asset or Accounts Receivable Account.",
  },
  {
    type: "reimbursableExpenses",
    title: "Reimbursable expenses",
    fullDescription:
      "Reimbursable expenses are expenses that employees have made out of" +
      " pocket on behalf of the company such as mileage, a cash tip or a" +
      " business purchase on their personal card. A journal entry and a" +
      " liabilities account are the most common selections." +
      " GL account is usually an Accounts Payable account.",
  },
];

const advancedSettingsContent = [
  {
    id: "exportUnsubmitted",
    label: "Unsubmitted",
  },
  {
    id: "exportSubmitted",
    label: "In Review",
  },
  {
    id: "exportReviewed",
    label: "Reviewed",
  },
  {
    id: "exportReadyToPost",
    label: "Archived",
  },
];

export const GET_PAGE_CONTEXT = gql`
  query pageContext {
    erpConfiguration {
      ...ERPConfigurationFragment
    }
    erpAccounts {
      ID
      name
      type
    }
  }
  ${ERP_CONFIGURATION_FRAGMENT}
`;

const ExportSettingsForm = ({ form, connectorName, connectorType, onSaveComplete, onCancel }) => {
  const { data, error, loading } = useQuery(GET_PAGE_CONTEXT);
  const [updateExportSettings, { loading: updateLoading }] = useMutation(SET_ERP_CONFIGURATION, {
    refetchQueries: [{ query: GET_PAGE_CONTEXT }, { query: GET_ERP_CONNECTORS }],
  });

  if (error) return <ComponentError size="large" />;

  const erpConfiguration = get(data, "erpConfiguration", {});
  const exportSettings = get(erpConfiguration, "exportSettings", {});
  const advancedSettings = get(erpConfiguration, "advancedSettings", {});
  const erpAccounts = get(data, "erpAccounts", []);

  const handleSanitizeInput = (fieldValues) => {
    const input = { exportSettings: {}, advancedSettings: {} };
    if (fieldValues) {
      reduce(
        { ...fieldValues },
        (result, value, key) => {
          if (key && key.includes("ExportType")) {
            const exportKey = replace(key, "ExportType", "");

            const values = typeof value === "string" ? [value] : value;

            // concatenate the separated exportType value to store in erpConfiguration
            const exportTypeString =
              values &&
              values[0] &&
              (typeof values[0] === "string"
                ? lowerFirst(replace(values[0], " ", ""))
                : values[0]?.ID);
            input.exportSettings[exportKey] = { exportType: exportTypeString };
            if (values && values[1]) {
              input.exportSettings[exportKey].form = {
                ID: values[1]?.ID,
                name: values[1].name,
              };
            }
          }
          if (key && key.includes("AccountToCredit")) {
            const accountKey = replace(key, "AccountToCredit", "");
            const gl = find(erpAccounts, (g) => g.ID === value);
            input.exportSettings[accountKey].accountToCredit = {
              name: gl && gl.name,
              externalID: gl && gl.ID,
            };
          }
          if (key && key.includes("export")) {
            input.advancedSettings[key] = value && value;
          }
          return result;
        },
        {},
      );
    }
    input.exportSettings.archiveExpenses = get(fieldValues, "archiveExpenses");
    return input;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    form.validateFields((err, values) => {
      if (err) return;

      const input = handleSanitizeInput(values);
      updateExportSettings({
        variables: { input },
      })
        .then(() => {
          if (onSaveComplete) onSaveComplete();
        })
        .catch(() => {
          Notifier.notification({
            type: "error",
            message: "Update export settings",
            description: "Failed to update export settings. Please try again.",
          });
        });
    });
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    }
  };

  const getActions = () => [
    <ButtonStyled
      id="cancel-export-config-btn"
      key="cancel-export-config-btn"
      type="cancel"
      size="large"
      onClick={handleCancel}
    >
      Cancel
    </ButtonStyled>,
    <ButtonStyled
      id="update-export-config-btn"
      data-testid="update-export-config-btn"
      key="update-export-config-btn"
      type="primary"
      size="large"
      loading={updateLoading}
      htmlType="submit"
    >
      Save
    </ButtonStyled>,
  ];

  return (
    <SkeletonStyled loading={loading} active paragraph={skeletonProps}>
      <Form id="export-settings-form" layout="inline" onSubmit={handleSubmit}>
        {map(
          exportSettingsContent,
          ({ type, fullDescription, title, glAccountLabel, ...props }) => {
            const accountFilter = get(exportSettings[type], "accountTypeFilter", null);
            let viableAccounts;
            viableAccounts = accountFilter
              ? erpAccounts.filter((account) => accountFilter.includes(account.type))
              : erpAccounts;

            return (
              <FieldWrapper data-testid={`${type}-wrapper`} key={`${type}-wrapper`}>
                <TitleStyled>{title}</TitleStyled>
                <FullDescription>{fullDescription}</FullDescription>
                <ExportSettingsField
                  key={type}
                  form={form}
                  type={type}
                  connectorType={connectorType}
                  glAccountLabel={glAccountLabel}
                  initialExportType={get(exportSettings[type], "exportType", null)}
                  initialCustomForm={get(exportSettings[type], "form", null)}
                  initialAccountToCredit={get(
                    exportSettings[type],
                    "accountToCredit.externalID",
                    null,
                  )}
                  erpAccounts={viableAccounts}
                  possibleExportTypes={get(exportSettings[type], "possibleExportTypes", [])}
                  {...props}
                />
              </FieldWrapper>
            );
          },
        )}
        <AdvancedSettingsWrapper>
          <TitleStyled>Advanced settings</TitleStyled>
          <FullDescription>
            By default only reviewed expenses will be synced. You can include submitted and in
            review expenses by selecting them below.
          </FullDescription>
          {map(advancedSettingsContent, ({ id, label }) => (
            <Form.Field
              as={Checkbox}
              key={id}
              item={{ form }}
              options={{
                id,
                valuePropName: "checked",
                initialValue: get(advancedSettings, id),
              }}
              element={{ children: label }}
            />
          ))}
          <SwitchWrapper
            left={
              <p>
                Archive <SpanStyled>reviewed</SpanStyled> expenses after syncing with{" "}
                {connectorName}.
              </p>
            }
            right={
              <Form.Field
                as={SwitchStyled}
                item={{ form }}
                options={{
                  id: "archiveExpenses",
                  valuePropName: "checked",
                  initialValue: get(exportSettings, "archiveExpenses", false),
                }}
              />
            }
          />
        </AdvancedSettingsWrapper>
        {getActions()}
      </Form>
    </SkeletonStyled>
  );
};

ExportSettingsForm.propTypes = {
  form: PropTypes.object,
  connectorName: PropTypes.string.isRequired,
  connectorType: PropTypes.string.isRequired,
  onSaveComplete: PropTypes.func,
  onCancel: PropTypes.func,
};

export default Form.create({})(ExportSettingsForm);
