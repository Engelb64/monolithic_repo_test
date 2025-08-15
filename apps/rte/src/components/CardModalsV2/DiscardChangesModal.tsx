import { Button, Modal } from "@core/ui";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => void;
};

export const DiscardChangesModal = ({ isOpen, onClose, onConfirm }: Props) => {
  return (
    <Modal
      className="min-w-[34.25rem]"
      open={isOpen}
      closeModal={onClose}
      actionButtons={[
        <Button key="Cancel" text="Cancel" size="large" variant="secondary" onClick={onClose} />,
        <Button key="Discard" text="Discard" size="large" variant="primary" onClick={onConfirm} />,
      ]}
      title="Discard changes?"
      subtitle="Any changes made to the card will not be saved."
    />
  );
};
