import gql from "graphql-tag";
import _parseInt from "lodash/parseInt";
import PropTypes from "prop-types";
import { Mutation } from "react-apollo";
import styled from "styled-components";

import { Collapse, Form, InputCurrencyNumber, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import Link from "../../components/Link";
import * as Routes from "../../utils/routes";

const { Panel } = Collapse;

const CollapseStyled = styled(Collapse)`
  margin-bottom: 15px !important;

  .ant-collapse-header {
    color: ${Colors.link_blue} !important;
    padding: 0 0 0 1.25rem !important;
    font-weight: 700 !important;
  }

  .ant-collapse-item {
    border: 0 !important;
  }

  .ant-collapse-header .arrow {
    left: 0 !important;
    line-height: 1.438rem !important;
  }

  .ant-collapse-content > .ant-collapse-content-box {
    padding: 0.4375rem 0 0 !important;
  }
`;

const ContactSupportLink = styled(Link)`
  font-weight: 700 !important;
`;

const VerifyAccountMessage = styled.p`
  margin-bottom: 0;
`;

const VerifyBankAccountModal = ({ form, bankAccount, onOk, onError, ...otherProps }) => {
  const handleVerifyAccount = (verifyBankAccount) => {
    form.validateFields((err, values) => {
      if (!err) {
        verifyBankAccount({
          variables: {
            id: bankAccount.ID,
            input: {
              amount1: _parseInt(values.amount1),
              amount2: _parseInt(values.amount2),
            },
          },
        });
      }
    });
  };
  const handleInputValidation = (rule, value, callback) => {
    if (!value || value.length > 2 || _parseInt(value) < 1 || _parseInt(value) > 99) {
      callback("Please enter the amount exactly as it appears in your bank statement.");
    }
    callback();
  };
  const text = (
    <p>
      The microtransfers take 1-3 days to show in your account. Please check your bank statement
      later or{" "}
      <ContactSupportLink
        id="contact-support-link-verify-bank-modal"
        href={Routes.CONTACT_SUPPORT}
        target="_blank"
      >
        contact support.
      </ContactSupportLink>
    </p>
  );
  const rules = [
    {
      validator: handleInputValidation,
    },
  ];
  return (
    <Mutation
      mutation={VERIFY_BANK_ACCOUNT}
      onCompleted={() => {
        if (onOk) onOk();
      }}
      onError={() => {
        if (onError) onError();
      }}
    >
      {(verifyBankAccount, { loading }) => (
        <Modal
          {...otherProps}
          visible
          title="Verify your account"
          okText="Verify"
          onOk={() => handleVerifyAccount(verifyBankAccount)}
          okButtonProps={{ type: "primary", loading }}
          cancelButtonProps={{ type: "cancel" }}
        >
          <>
            <VerifyAccountMessage>
              Please enter the two microtransfer amounts made in your {bankAccount.nickname}
              account. Do not guess the amounts.
            </VerifyAccountMessage>
            <CollapseStyled bordered={false}>
              <Panel header="Don’t see the microtransfers?" key="1">
                {text}
              </Panel>
            </CollapseStyled>
            <Form hideRequiredMark>
              <Form.Field
                as={InputCurrencyNumber}
                options={{
                  id: "amount1",
                  rules,
                  validateTrigger: null,
                }}
                item={{
                  label: "Amount #1",
                  form,
                }}
                element={{
                  name: "amount1",
                  size: "large",
                  placeholder: "00",
                  centsOnly: true,
                  autoFocus: true,
                }}
              />
              <Form.Field
                as={InputCurrencyNumber}
                options={{
                  id: "amount2",
                  rules,
                  validateTrigger: null,
                }}
                item={{
                  label: "Amount #2",
                  form,
                }}
                element={{
                  name: "amount2",
                  size: "large",
                  placeholder: "00",
                  centsOnly: true,
                }}
              />
            </Form>
          </>
        </Modal>
      )}
    </Mutation>
  );
};

VerifyBankAccountModal.propTypes = {
  bankAccount: PropTypes.object.isRequired,
  onOk: PropTypes.func,
  onError: PropTypes.func,
  form: PropTypes.object,
};

const VERIFY_BANK_ACCOUNT = gql`
  mutation verifyBankAccount($id: ID!, $input: BankAccountVerifyInput!) {
    verifyBankAccount(id: $id, input: $input) {
      ID
      verification
    }
  }
`;

export default Form.create()(VerifyBankAccountModal);
