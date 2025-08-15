import { useState } from "react";

import { Button, Modal, RadioGroup, RadioGroupItem, Text } from "@core/ui";

import useExpenseReceipts from "../../common/useExpenseReceipts";
import type { IAuthUser } from "../../features/UserInfoPage/types";

const DETACH = "DETACH";
const DELETE = "DELETE";

type DeleteDetachReceiptModalProps = {
  expenseId: string;
  fileId?: string;
  onClose: () => void;
  open: boolean;
  user: IAuthUser;
  delegateOf?: string;
};

export const DeleteDetachReceiptModal = ({
  onClose,
  open,
  expenseId,
  fileId,
  user,
  delegateOf,
}: DeleteDetachReceiptModalProps) => {
  const { loading, error, deleteReceipt, detachReceipt } = useExpenseReceipts({
    expenseId,
    delegateOf,
    getMapScreenshot: undefined,
  });
  const [actionTypeSelected, setActionTypeSelected] = useState(DELETE);

  const handleAction = async (e) => {
    e.preventDefault();
    await (actionTypeSelected === DELETE ? deleteReceipt(fileId) : detachReceipt(fileId));

    if (!error && onClose) {
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      closeModal={onClose}
      title="Remove this receipt?"
      subtitle="Select between storing the receipt in the receipt bin for later or deleting the receipt
        permanently from Center."
      actionButtons={[
        <Button key="cancel" variant="secondary" text="Cancel" onClick={onClose} size="large" />,
        <Button
          key="remove"
          variant="primary"
          size="large"
          isLoading={loading}
          text="Remove"
          iconPosition="left"
          onClick={(e) => handleAction(e)}
        />,
      ]}
    >
      <div className="mb-[2rem] ">
        <RadioGroup value={actionTypeSelected} onValueChange={setActionTypeSelected}>
          <div className="flex items-center">
            <RadioGroupItem value={DETACH} />
            <Text className="ml-2">
              Store receipt in {user?.fullName ? `${user?.fullName}'s ` : ""}receipt bin for later
            </Text>
          </div>
          <div className="flex items-center">
            <RadioGroupItem value={DELETE} />
            <Text className="ml-2">
              Delete receipt <b>permanently</b> from Center
            </Text>
          </div>
        </RadioGroup>
      </div>
    </Modal>
  );
};
