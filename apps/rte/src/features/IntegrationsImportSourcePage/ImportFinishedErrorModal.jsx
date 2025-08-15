import PropTypes from "prop-types";

import { Modal } from "@core/ui-legacy";

const ImportFinishedErrorModal = ({ errorCount, onImportFinished, onClose }) => {
  const entry = errorCount === 1 ? "entry" : "entries";
  return (
    <Modal
      visible
      centered
      title="Are you sure you want to finish?"
      okText="Finish"
      onOk={onImportFinished}
      okButtonProps={{
        id: "finish-import-btn",
        "data-testid": "finish-import-btn",
      }}
      cancelText="Cancel"
      onCancel={onClose}
    >
      <p>
        {`You have ${errorCount} ${entry} that did not sync successfully. 
        Are you sure you want to finish without resolving the error?`}
      </p>
    </Modal>
  );
};

ImportFinishedErrorModal.propTypes = {
  errorCount: PropTypes.number.isRequired,
  onImportFinished: PropTypes.func,
  onClose: PropTypes.func,
};

export default ImportFinishedErrorModal;
