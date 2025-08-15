import { useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Checkbox, Divider, Icon, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const ModalStyled = styled(Modal)`
  .ant-modal-body {
    margin-bottom: 1rem;
  }
`;

const DividerStyled = styled(Divider)`
  margin-top: 1.5rem;
  margin-bottom: 1.5rem;
`;

const Subheader = styled.div`
  font-size: 1rem;
  color: ${Colors.monumental};
`;

const CheckboxSection = styled.div`
  display: flex;
  align-items: flex-start;
`;

const CheckboxSectionContent = styled.div`
  margin-right: 2.5rem;

  h3 {
    font-size: 1.125rem;
    line-height: 1.375rem;
    font-weight: bold;
  }

  .ant-checkbox-wrapper {
    display: flex;
    align-items: flex-start;
    margin-bottom: 0.5rem;
  }

  .ant-checkbox {
    margin-top: 0.375rem;
  }

  .ant-checkbox-wrapper + .ant-checkbox-wrapper {
    margin-left: 0;
  }
`;

const Bolder = styled.b`
  font-weight: 600;
`;

const ErrorStyled = styled.div`
  color: ${Colors.danger_red};
`;

const MappingConfigurationModal = ({ onClose, onOk, loading }) => {
  const [firstCheckbox, setFirstCheckbox] = useState(false);
  const [secondCheckbox, setSecondCheckbox] = useState(false);
  const [errorStatus, setErrorStatus] = useState(false);
  const handleOk = () => {
    if (firstCheckbox && secondCheckbox) {
      onOk();
    } else {
      setErrorStatus(true);
    }
  };
  return (
    <ModalStyled
      visible
      title="Turn on mapping configuration"
      okText="Turn on mapping configuration"
      onCancel={onClose}
      onOk={handleOk}
      okButtonProps={{
        "data-testid": "create-mapping-configuration-btn",
        loading,
      }}
      cancelButtonProps={{
        "data-testid": "cancel-create-mapping-configuration-btn",
      }}
      width="800px"
    >
      <Subheader>
        Mapping configurations allow you to assign expense field values to incoming expenses based
        on the conditions configured. The expense field will be hidden on the expense form but will
        show up on export with their assigned values. Default values and visibility rules will be
        disabled while mapping configuration is turned on.
      </Subheader>
      <DividerStyled />
      <CheckboxSection>
        <Icon
          type="exclamation-circle"
          theme="filled"
          style={{
            color: Colors.danger_red,
            marginRight: "0.625rem",
            fontSize: "1.375rem",
          }}
        />
        <CheckboxSectionContent>
          <h3>Warning: This action affects existing expenses</h3>
          <Checkbox
            defaultChecked={firstCheckbox}
            onChange={(e) => {
              setFirstCheckbox(e.target.checked);
              if (e.target.checked && secondCheckbox) setErrorStatus(false);
            }}
          >
            This expense field will be{" "}
            <Bolder>
              removed from all present and past expenses and the information will be lost.
            </Bolder>
          </Checkbox>
          <Checkbox
            defaultChecked={secondCheckbox}
            onChange={(e) => {
              setSecondCheckbox(e.target.checked);
              if (e.target.checked && firstCheckbox) setErrorStatus(false);
            }}
          >
            This expense field will be <Bolder>removed from all expense forms.</Bolder>
          </Checkbox>
        </CheckboxSectionContent>
      </CheckboxSection>
      {errorStatus && (
        <ErrorStyled>
          <Icon
            type="close-circle"
            theme="filled"
            style={{
              color: Colors.danger_red,
              marginRight: "0.375rem",
              fontSize: "0.875rem",
            }}
          />
          Please check the boxes before continuing
        </ErrorStyled>
      )}
    </ModalStyled>
  );
};

MappingConfigurationModal.propTypes = {
  onClose: PropTypes.func,
  onOk: PropTypes.func,
  loading: PropTypes.bool,
};

export default MappingConfigurationModal;
