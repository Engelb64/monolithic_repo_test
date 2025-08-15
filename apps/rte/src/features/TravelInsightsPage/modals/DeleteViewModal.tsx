import { Button, Modal } from "@core/ui";

type DeleteViewModalProps = {
  closeModal: () => void;
  onDelete: () => void;
  open: boolean;
  viewName: string;
};

export const DeleteViewModal = ({ closeModal, onDelete, open, viewName }: DeleteViewModalProps) => {
  return (
    <Modal
      open={open}
      closeModal={closeModal}
      title={`Are you sure you want to delete "${viewName}"?`}
      actionButtons={[
        <Button key="cancel" variant="secondary" size="large" onClick={closeModal} text="Cancel" />,
        <Button key="delete" variant="destructive" size="large" text="Delete" onClick={onDelete} />,
      ]}
    />
  );
};
