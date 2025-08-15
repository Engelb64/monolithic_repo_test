import { memo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { arePropsEqual } from "../../../utils/arePropsEqual";

const TextStyled = styled.span`
  font-size: 1rem;
  font-weight: 400;
  line-height: 1.5rem;
  display: inline-block;
  color: ${Colors.monumental};

  ol {
    padding-inline-start: 1.5rem;
  }
`;

const UnknownTypeModal = ({ onClose }) => (
  <Modal
    data-testid="unknown-type-modal"
    width="650px"
    title="Unknown file type"
    visible
    okText="Close"
    onOk={onClose}
    okButtonProps={{
      "data-testid": "unknown-type-modal-close-btn",
      type: "primary",
    }}
    cancelButtonProps={{ style: { display: "none" } }}
  >
    <TextStyled>
      To troubleshoot an unknown file type try these steps:
      <ol>
        <li>Download the file</li>
        <li>Determine the file type</li>
        <li>Navigate to the app page where the data can be manually uploaded.</li>
      </ol>
    </TextStyled>
  </Modal>
);

UnknownTypeModal.propTypes = {
  onClose: PropTypes.func.isRequired,
};

export default memo(UnknownTypeModal, arePropsEqual);
