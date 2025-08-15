import { useEffect } from "react";
import { shallowEqual } from "fast-equals";

import { Button, Modal, Text } from "@core/ui";

import { useRolePageContext } from "../context";
import { useGoBack } from "../hooks";

const DiscardChangesModal = () => {
  const goBack = useGoBack();
  const closeModal = useRolePageContext((state) => state.closeModal);
  const modalState = useRolePageContext(
    (state) => (state.modal?.kind === "discard" ? state.modal : undefined),
    shallowEqual,
  );

  useEffect(() => {
    if (modalState && !modalState.hasChanges) {
      closeModal();
      goBack();
    }
  }, [closeModal, goBack, modalState]);

  return (
    <Modal
      closeModal={closeModal}
      open={modalState?.hasChanges ?? false}
      title="Discard changes?"
      actionButtons={[
        <Button
          key="cancel-btn"
          variant="secondary"
          size="large"
          text="Cancel"
          onClick={closeModal}
        />,
        <Button key="discard-btn" variant="primary" size="large" text="Discard" onClick={goBack} />,
      ]}
      className="gap-0 p-6"
    >
      <Text className="mb-10 mt-2">
        Are you sure that you want to discard changes? Any changes made to the role’s permissions
        will not be saved.
      </Text>
    </Modal>
  );
};

export default DiscardChangesModal;
