import { useMemo } from "react";
import { replace, upperFirst } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form } from "@core/ui-legacy";

import DataSelector from "../../components/DataSelector";
import { ERP_TYPE_CODE } from "../../utils/erp";
import CustomFormsSelector from "./CustomFormsSelector";

const FigmaBorderSettings = `
  border:1px solid #e6e6e6;
  border-radius: 4px;
`;
const width = "100%"; // 35rem will suit Figma & look better, but isn't adaptive

const DataSelectorStyled = styled(DataSelector)`
  .ant-select-selection,
  .ant-form-item-control-wrapper,
  .ant-select {
    width: ${width};
  }
`;

const Container = styled.section`
  .ant-row {
    display: flex;
    flex-direction: column;
  }

  .ant-form-item-label {
    text-align: left;
  }

  .ant-col {
    margin-right: auto;
    width: ${width};
  }

  .ant-cascader-picker,
  .ant-select-selection,
  .ant-cascader-input {
    ${FigmaBorderSettings}
  }
`;

const ExportSettingsField = ({
  form,
  type,
  connectorType,
  glAccountLabel,
  possibleExportTypes,
  initialExportType,
  initialCustomForm,
  initialAccountToCredit,
  erpAccounts,
}) => {
  const isAccountViable = useMemo(
    () => erpAccounts.find((account) => account.ID === initialAccountToCredit),
    [initialAccountToCredit, erpAccounts],
  );

  const initialExportTypeObject = useMemo(
    () => ({
      ID: initialExportType,
      name: upperFirst(replace(initialExportType, /([a-z])([A-Z])/g, "$1 $2")),
    }),
    [initialExportType],
  );

  return (
    <Container>
      {connectorType === ERP_TYPE_CODE.netsuite ? (
        <Form.Field
          as={CustomFormsSelector}
          options={{
            id: `${type}ExportType`,
            validateTrigger: "onSubmit",
            // split up the camelCase values for exportType per UX layout
            initialValue: initialCustomForm
              ? [initialExportTypeObject, initialCustomForm]
              : [initialExportTypeObject],
            rules: [{ required: true, message: "Required" }],
          }}
          item={{
            label: "Export expenses as the transaction type",
            form,
          }}
          element={{
            size: "large",
            placeholder: "Choose an option",
            notFoundContent: "No transaction types found",
            optionKey: "ID",
            optionValue: "name",
            children: possibleExportTypes.map((ID) => ({
              key: ID,
              ID,
              name: upperFirst(replace(ID, /([a-z])([A-Z])/g, "$1 $2")),
              isLeaf: false,
            })),
            parentId: "export-settings-form",
          }}
        />
      ) : (
        <Form.Field
          as={DataSelectorStyled}
          options={{
            id: `${type}ExportType`,
            validateTrigger: "onSubmit",
            // split up the camelCase values for exportType per UX layout
            initialValue: upperFirst(replace(initialExportType, /([a-z])([A-Z])/g, "$1 $2")),
            rules: [{ required: true, message: "Required" }],
          }}
          item={{
            label: "Export expenses as the transaction type",
            form,
          }}
          element={{
            size: "large",
            placeholder: "Choose an option",
            notFoundContent: "No transaction types found",
            optionValue: "ID",
            children: possibleExportTypes.map((x) => ({
              ID: upperFirst(replace(x, /([a-z])([A-Z])/g, "$1 $2")),
            })),
            parentId: "export-settings-form",
          }}
        />
      )}
      <Form.Field
        as={DataSelectorStyled}
        options={{
          id: `${type}AccountToCredit`,
          validateTrigger: "onSubmit",
          initialValue: isAccountViable ? initialAccountToCredit : null,
          rules: [{ required: true, message: "Required" }],
        }}
        item={{
          label: glAccountLabel || "and credit the GL account",
          form,
        }}
        element={{
          size: "large",
          optionValue: "name",
          placeholder: "Choose an account",
          notFoundContent: "No GL accounts found",
          allowClear: true,
          children: erpAccounts || [],
          parentId: "export-settings-form",
        }}
      />
    </Container>
  );
};

ExportSettingsField.propTypes = {
  form: PropTypes.object,
  type: PropTypes.string,
  glAccountLabel: PropTypes.string,
  initialExportType: PropTypes.string,
  initialCustomForm: PropTypes.object,
  initialAccountToCredit: PropTypes.string,
  possibleExportTypes: PropTypes.array,
  erpAccounts: PropTypes.array,
  connectorType: PropTypes.string,
};

export default ExportSettingsField;
