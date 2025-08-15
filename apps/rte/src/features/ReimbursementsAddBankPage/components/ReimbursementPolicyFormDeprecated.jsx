import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";
import media from "styled-media-query";

import { Form, Radio } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ChangeReimbursementPolicyModalDeprecated from "./ChangeReimbursementPolicyModalDeprecated";

const RadioGroup = Radio.Group;

const RadioGroupStyled = styled(RadioGroup)`
  margin-top: 1.5rem;

  label:nth-child(2) {
    margin-bottom: 0.25rem;
  }

  .ant-radio-wrapper {
    white-space: normal;
  }
`;

const RadioStyled = styled(Radio)`
  margin-bottom: 0.5rem;

  .ant-radio-disabled {
    .ant-radio-inner {
      background-color: ${Colors.white};
    }

    + span {
      color: ${Colors.monumental};
      line-height: 1rem;
    }
  }
`;

const RadioGroupContainer = styled.div`
  display: inline-flex;
  flex-direction: column;
`;

const DirectPolicyDisabledMessage = styled.div`
  color: ${Colors.monumental};
  font-size: 0.75rem;
  margin-left: 1.5rem;

  ${media.lessThan("small")`
    margin-left: 0;
  `};
`;
const ReimbursementPolicyFormDeprecated = ({
  form,
  hasVerifiedBankAccount,
  isDirectPolicyEnabled,
  orgID,
  refetchOrgDwollaCustomerInfo,
  disabled,
}) => {
  const [isReimbursementPolicyChangeModalOpen, setIsReimbursementPolicyChangeModalOpen] =
    useState(false);

  const getRadioButtons = () => (
    <RadioGroupContainer>
      <RadioStyled value={false} id="indirect-reimbursement-option-input">
        Indirect - Out of pocket expenses will not be reimbursed by way of an ACH transfer through
        Center.
      </RadioStyled>
      <RadioStyled value id="direct-reimbursement-option-input" disabled={!hasVerifiedBankAccount}>
        Direct - Approved out of pocket expenses are reimbursed via semi-monthly ACH deposits
        through Center.
      </RadioStyled>
      {!hasVerifiedBankAccount && (
        <DirectPolicyDisabledMessage>
          A bank account must be verified before enabling the direct policy.
        </DirectPolicyDisabledMessage>
      )}
    </RadioGroupContainer>
  );

  const handlePolicyChange = () => {
    setIsReimbursementPolicyChangeModalOpen(true);
  };

  useEffect(() => {
    // the isDirectPolicyEnabled state changes will also set the Radio Buttons
    if (isDirectPolicyEnabled !== form.getFieldValue("isDirectPolicyEnabledRadioGroup")) {
      form.setFieldsValue({
        isDirectPolicyEnabledRadioGroup: isDirectPolicyEnabled,
      });
    }
  }, [form, isDirectPolicyEnabled]);

  return (
    <>
      <Form>
        <Form.Field
          as={RadioGroupStyled}
          options={{
            id: "isDirectPolicyEnabledRadioGroup",
            initialValue: isDirectPolicyEnabled,
          }}
          item={{
            form,
          }}
          element={{
            children: getRadioButtons(),
            onChange: handlePolicyChange,
            disabled,
          }}
        />
      </Form>
      {isReimbursementPolicyChangeModalOpen && (
        <ChangeReimbursementPolicyModalDeprecated
          orgID={orgID}
          isDirectPolicyEnabled={isDirectPolicyEnabled}
          refetchOrgDwollaCustomerInfo={refetchOrgDwollaCustomerInfo}
          setIsReimbursementPolicyChangeModalOpen={setIsReimbursementPolicyChangeModalOpen}
        />
      )}
    </>
  );
};

ReimbursementPolicyFormDeprecated.propTypes = {
  form: PropTypes.object,
  hasVerifiedBankAccount: PropTypes.bool,
  isDirectPolicyEnabled: PropTypes.bool,
  orgID: PropTypes.string.isRequired,
  refetchOrgDwollaCustomerInfo: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};

export default Form.create({})(ReimbursementPolicyFormDeprecated);
