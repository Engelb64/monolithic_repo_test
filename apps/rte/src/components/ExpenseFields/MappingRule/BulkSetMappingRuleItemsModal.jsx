import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, Modal } from "@core/ui-legacy";

import DataSelector from "../../DataSelector";

const BodyStyled = styled.div`
  display: flex;
  flex-direction: column;
`;

const SelectorStyled = styled(DataSelector)`
  height: 2.125rem;

  .ant-select-selection__placeholder {
    color: #b9c4d3 !important;
  }
`;

const FormStyled = styled(Form)`
  margin-top: 1.5rem;
`;

const BulkSetMappingRuleItemsModal = ({
  onOk,
  form,
  loading,
  isVisible,
  valuesQuery,
  closeModal,
  expenseFieldName,
}) => {
  const handleSetMappingRuleItems = () => {
    const { mappingRuleItems } = form.getFieldsValue();
    onOk(mappingRuleItems);
  };

  const renderMappingDropdown = () => (
    <FormStyled>
      <Form.Field
        as={SelectorStyled}
        options={{
          id: "mappingRuleItems",
        }}
        item={{
          label: `${expenseFieldName}`,
          form,
        }}
        element={{
          name: "select-mapping",
          placeholder: `Select ${expenseFieldName}`,
          "data-testid": "select-mapping",
          size: "large",
          labelInValue: true,
          ...valuesQuery,
          optionKey: "ID",
        }}
      />
    </FormStyled>
  );

  return (
    <Modal
      visible={isVisible}
      title={`Set ${expenseFieldName} to`}
      okText="Apply"
      onOk={handleSetMappingRuleItems}
      onCancel={closeModal}
      okButtonProps={{
        type: "primary",
        loading,
        "data-testid": "confirm-mapping-rule-items-btn",
      }}
      cancelButtonProps={{ type: "cancel" }}
    >
      <BodyStyled>
        Assign {expenseFieldName} to the selected mapping rows.
        {renderMappingDropdown()}
      </BodyStyled>
    </Modal>
  );
};

BulkSetMappingRuleItemsModal.propTypes = {
  onOk: PropTypes.func,
  form: PropTypes.object,
  loading: PropTypes.bool,
  isVisible: PropTypes.bool,
  valuesQuery: PropTypes.object,
  closeModal: PropTypes.func,
  expenseFieldName: PropTypes.string,
};

export default Form.create({})(BulkSetMappingRuleItemsModal);
