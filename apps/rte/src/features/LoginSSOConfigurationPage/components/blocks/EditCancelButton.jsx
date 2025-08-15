import PropTypes from "prop-types";

import { Button } from "@core/ui-legacy";

const EditCancelButton = ({ isEditMode, onClick }) =>
  isEditMode ? (
    <Button
      id="cancel-login-options-btn"
      data-testid="cancel-login-options-btn"
      type="quaternary"
      onClick={onClick}
    >
      Cancel
    </Button>
  ) : (
    <Button
      id="edit-login-options-btn"
      data-testid="edit-login-options-btn"
      type="quaternary"
      onClick={onClick}
    >
      Edit
    </Button>
  );

EditCancelButton.propTypes = {
  isEditMode: PropTypes.bool,
  onClick: PropTypes.func.isRequired,
};

export default EditCancelButton;
