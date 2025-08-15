import { memo, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Input, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { arePropsEqual } from "../../../utils/arePropsEqual";

const ModalStyled = styled(Modal)`
  .ant-modal-footer {
    margin-top: 0 !important;
  }
`;

const InputStyled = styled(Input)`
  max-width: 31rem;
  height: 2.25rem;
  margin-top: 0.313rem;
  margin-bottom: 1rem;
  border-radius: 0.25rem;
  border: 1px solid ${Colors.fog_gray};
`;

const TextStyled = styled.div`
  font-size: 1rem;
  font-weight: 400;
  line-height: 1.5rem;
  display: inline-block;
  margin-bottom: 1rem;
  color: ${Colors.monumental};

  span {
    display: block;
  }
`;

const LabelStyled = styled.span`
  display: block;
`;

const AddKeyModal = ({ onOk, onCancel, loading }) => {
  const [sftpKey, setSftpKey] = useState("");

  const handleKeyChange = (e) => {
    setSftpKey(e.target.value);
  };

  return (
    <ModalStyled
      data-testid="sftp-add-key-modal"
      width="650px"
      title="Connect to Center using SFTP"
      visible
      okText="Add key"
      onOk={() => onOk(sftpKey)}
      onCancel={onCancel}
      okButtonProps={{
        "data-testid": "sftp-modal-next-btn",
        type: "primary",
        loading,
        disabled: loading || !sftpKey.trim().length,
      }}
      cancelText="Skip"
      cancelButtonProps={{
        "data-testid": "sftp-modal-skip-btn",
        type: "quaternary",
        style: {
          color: Colors.midnight,
          backgroundColor: Colors.lunar_gray,
        },
      }}
    >
      <TextStyled>
        Enter your public authentication key to initiate connection. Your administrator of the
        server where SFTP transfers occur should have access to this key.
      </TextStyled>
      <TextStyled>
        <span>Only RSA keys with 2048 and 4096 bit encryption are accepted.</span>
        <span>Currently DSA and ECDSA keys are not accepted.</span>
      </TextStyled>
      <LabelStyled>Public Authentication key</LabelStyled>
      <InputStyled
        id="new-sftp-key-input"
        data-testid="new-sftp-key-input"
        placeholder="Add your SFTP public authentication key"
        onChange={handleKeyChange}
      />
    </ModalStyled>
  );
};

AddKeyModal.propTypes = {
  onOk: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  loading: PropTypes.bool.isRequired,
};

export default memo(AddKeyModal, arePropsEqual);
