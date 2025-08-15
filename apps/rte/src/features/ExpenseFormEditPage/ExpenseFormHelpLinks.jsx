import { useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const ButtonStyled = styled(Button)`
  &:not(.ant-btn-background-ghost, [disabled]) {
    color: ${Colors.link_blue} !important;
  }
`;

const ExpenseFormHelpLinks = ({ isReimbursableLinkAvailable }) => {
  const [showDialogAboutRule, setShowDialogAboutRule] = useState(false);
  const [showDialogAboutReimbursable, setShowDialogAboutReimbursable] = useState(false);
  return (
    <>
      {isReimbursableLinkAvailable && (
        <div>
          <ButtonStyled
            id="open-modal-about-reimbursable-btn"
            data-testid="open-modal-about-reimbursable-btn"
            type="link"
            size="large"
            onClick={() => setShowDialogAboutReimbursable(true)}
          >
            How do reimbursable expenses work?
          </ButtonStyled>
        </div>
      )}
      <div>
        <ButtonStyled
          id="open-modal-about-rules-btn"
          data-testid="open-modal-about-rules-btn"
          type="link"
          size="large"
          onClick={() => setShowDialogAboutRule(true)}
        >
          How do field rules work?
        </ButtonStyled>
      </div>
      {showDialogAboutReimbursable && (
        <Modal
          visible
          title="How reimbursable expenses work"
          okText="Okay"
          onOk={() => setShowDialogAboutReimbursable(false)}
          okButtonProps={{
            "data-testid": "close-about-reimbursable-btn",
          }}
          cancelButtonProps={{ style: { display: "none" } }}
        >
          Transaction fields like <b>Amount</b>, <b>Transaction Date</b>, and <b>Merchant</b> are
          typically auto-filled using the transaction data from card swipe. For reimbursable
          expenses or in any case where the transaction data is not present, these fields will be
          added to the expense form for manual entry.
        </Modal>
      )}
      {showDialogAboutRule && (
        <Modal
          visible
          title="How to set and use field rules"
          okText="Okay"
          onOk={() => setShowDialogAboutRule(false)}
          okButtonProps={{
            "data-testid": "close-about-rule-btn",
          }}
          cancelButtonProps={{ style: { display: "none" } }}
        >
          For each field on the expense form, you can set rules that tell Center when to make a
          field visible vs. hidden and required vs. optional.{" "}
          <b>Only one rule can be applied per field.</b> Drag to reorder your field rules to change
          priority. The rule with the highest priority will always be evaluated first. If no rule is
          triggered, the default rule will be applied.
        </Modal>
      )}
    </>
  );
};

ExpenseFormHelpLinks.propTypes = {
  isReimbursableLinkAvailable: PropTypes.bool,
};

ExpenseFormHelpLinks.defaultProps = {
  isReimbursableLinkAvailable: false,
};

export default ExpenseFormHelpLinks;
