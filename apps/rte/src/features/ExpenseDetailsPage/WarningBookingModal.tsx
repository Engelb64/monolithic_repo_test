import type { FC, ReactElement } from "react";
import styled from "styled-components";

import { Modal } from "@core/ui-legacy";

export const ModalStyled = styled(Modal)`
  .ant-modal-footer {
    padding: 2rem 1.75rem 1.75rem !important;
  }

  .ant-modal-footer button {
    padding: 0.5rem 0.75rem;
  }
`;

type WarningBookingModalI = {
  closeDialog: () => void;
};

const WarningBookingModal: FC<WarningBookingModalI> = ({ closeDialog }): ReactElement => (
  <ModalStyled
    visible
    title="Missing Travel Details"
    okText="Back to expenses"
    onOk={closeDialog}
    cancelButtonProps={{
      style: {
        display: "none",
      },
    }}
  >
    Please select a booking to match to this expense or choose “External” if this was booked outside
    of Spotnana
  </ModalStyled>
);

export default WarningBookingModal;
