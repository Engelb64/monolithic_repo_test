// DiscardChangesModal.tsx
import type React from "react";

import { Modal, Text } from "@core/ui";

import { getDiscardChangesActions } from "./DiscardChangesActions";

type DiscardChangesModalProps = {
  closeModal: () => void;
  onCancel: () => void;
  onDiscard: () => void;
  open: boolean;
};

export const DiscardChangesModal: React.FC<DiscardChangesModalProps> = ({
  open,
  closeModal,
  onCancel,
  onDiscard,
}) => (
  <Modal
    open={open}
    title="Are you sure?"
    closeModal={closeModal}
    actionButtons={getDiscardChangesActions(onCancel, onDiscard)}
  >
    <Text variant="body">
      If you exit now, all of your progress will be deleted. Do you want to proceed?
    </Text>
  </Modal>
);
