import { useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Checkbox, Modal } from "@core/ui-legacy";

const CheckboxWrapper = styled.div`
  display: flex;
  gap: 0.5rem;
`;

const WhitelistAchIdModal = ({ nextStep, onCancel }) => {
  const [isAcknowledged, setIsAcknowledged] = useState(false);

  const handleCheck = () => setIsAcknowledged((prevIsAcknowledged) => !prevIsAcknowledged);

  return (
    <Modal
      title="Add bank account"
      visible
      onOk={nextStep}
      okText="Next"
      okButtonProps={{ disabled: !isAcknowledged }}
      onCancel={onCancel}
    >
      <p>
        In order to reduce the likelihood of ACH errors, please be sure to whitelist our payments
        processor, Dwolla, with your financial institution (FI).
      </p>
      <p>
        Dwolla&apos;s company ACH ID is &quot;945440567 &quot;. Please note a required single space
        is included at the end of the ACH ID.
      </p>
      <CheckboxWrapper>
        <Checkbox checked={isAcknowledged} onClick={handleCheck} />
        <p>
          I acknowledge that I have or will whitelist Dwolla with our FI and that the bank for the
          org is a business account which is intended to send funds. I understand that not doing so
          can result in ACH errors.
        </p>
      </CheckboxWrapper>
    </Modal>
  );
};

WhitelistAchIdModal.propTypes = {
  nextStep: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export default WhitelistAchIdModal;
