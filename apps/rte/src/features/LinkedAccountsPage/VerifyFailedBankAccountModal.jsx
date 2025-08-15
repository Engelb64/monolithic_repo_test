import styled from "styled-components";

import { Modal } from "@core/ui-legacy";

import Link from "../../components/Link";
import * as Routes from "../../utils/routes";

const ContactSupportLink = styled(Link)`
  font-weight: 700 !important;
`;

const VerifyFailedBankAccountModal = (props) => (
  <Modal visible title="Verification Unsuccessful" {...props}>
    This account needs an additional review before it can be linked. If you would still like to use
    this bank account, please{" "}
    <ContactSupportLink
      id="contact-support-link-failed-verify"
      href={Routes.CONTACT_SUPPORT}
      target="_blank"
    >
      contact Customer Support.
    </ContactSupportLink>{" "}
    Or you may add a different bank account.
  </Modal>
);

export default VerifyFailedBankAccountModal;
