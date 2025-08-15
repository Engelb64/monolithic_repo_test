import PropTypes from "prop-types";
import styled from "styled-components";

import { Alert, Modal, Radio } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import useExpenseReceipts from "../../common/useExpenseReceipts";

const DETACH = "DETACH";
const DELETE = "DELETE";

const ModalStyled = styled(Modal)`
  & .ant-modal-body {
    padding-top: 1.5rem !important;
  }
`;

const P = styled.p`
  margin: 1rem 0;
`;

const RadioDetach = styled(Radio)`
  margin: 0.5rem 0 !important;
`;

const RadioDelete = styled(RadioDetach)`
  color: ${Colors.danger_red} !important;
`;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const DeleteDetachReceipt = ({ expenseId, fileId, delegateOf, onClose, user, ...rest }) => {
  let actionTypeSelected = DELETE;
  const { loading, error, deleteReceipt, detachReceipt } = useExpenseReceipts({
    expenseId,
    delegateOf,
  });

  const handleAction = async (e) => {
    e.preventDefault();
    await (actionTypeSelected === DELETE ? deleteReceipt(fileId) : detachReceipt(fileId));

    if (!error && onClose) {
      onClose();
    }
  };

  const handleActionTypeChange = (action) => {
    actionTypeSelected = action;
  };

  return (
    <ModalStyled
      visible
      title="Remove receipt from this expense?"
      okText="Remove Receipt"
      onOk={(e) => handleAction(e)}
      okButtonProps={{
        type: "primary",
        loading,
      }}
      onCancel={onClose}
      cancelButtonProps={{ type: "cancel" }}
      {...rest}
    >
      {error && (
        <AlertStyled
          message="Oops! Something went wrong. Please try again."
          type="error"
          showIcon
        />
      )}
      <P>
        What do you want to do with the receipt? You can store the receipt in the receipt bin for
        later or delete the receipt from Center.
      </P>
      <Radio.Group
        defaultValue={actionTypeSelected}
        onChange={(e) => handleActionTypeChange(e.target.value)}
      >
        <RadioDetach value={DETACH}>
          Store receipt in {user?.fullName ? `${user?.fullName} ` : ""}receipt bin for later
        </RadioDetach>
        <RadioDelete value={DELETE}>Delete receipt from Center</RadioDelete>
      </Radio.Group>
    </ModalStyled>
  );
};

DeleteDetachReceipt.propTypes = {
  expenseId: PropTypes.string.isRequired,
  fileId: PropTypes.string.isRequired,
  delegateOf: PropTypes.string,
  onClose: PropTypes.func,
  user: PropTypes.object,
};

export default DeleteDetachReceipt;
