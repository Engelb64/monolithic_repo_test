import { useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, Modal, Radio } from "@core/ui-legacy";

const RadioGroup = Radio.Group;

const RadioStyled = styled(Radio)`
  display: block !important;
  margin-bottom: 1rem !important;
`;

const ERPConnectorPaymentsModal = ({ form, onClose, onComplete }) => {
  const [isPaymentsEnabled, setIsPaymentsEnabled] = useState(true);

  const getRadioButtons = () => (
    <>
      <RadioStyled value>
        QuickBooks Payments is currently turned <b>ON</b>
      </RadioStyled>
      <RadioStyled value={false}>
        QuickBooks Payments is currently turned <b>OFF</b>
      </RadioStyled>
    </>
  );

  const handlePaymentsChange = (e) => {
    setIsPaymentsEnabled(e.target.value);
  };

  return (
    <Modal
      visible
      title="QuickBooks Integration"
      okText="Next"
      onCancel={onClose}
      onOk={() => onComplete(isPaymentsEnabled)}
    >
      <>
        <p>Select your current QuickBooks Payments setup:</p>
        <Form>
          <Form.Field
            as={RadioGroup}
            options={{
              id: "paymentsEnabled",
              initialValue: true,
            }}
            item={{
              form,
            }}
            element={{
              children: getRadioButtons(),
              onChange: handlePaymentsChange,
            }}
          />
        </Form>
      </>
    </Modal>
  );
};

ERPConnectorPaymentsModal.propTypes = {
  form: PropTypes.object,
  onClose: PropTypes.func,
  onComplete: PropTypes.func,
};

export default Form.create({})(ERPConnectorPaymentsModal);
