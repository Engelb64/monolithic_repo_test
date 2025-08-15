import { useCallback, useEffect } from "react";
import { shallowEqual } from "fast-equals";

import { Button, Modal, Text } from "@core/ui";

import AlertIcon from "../../../assets/imgs/alert_triangle.svg?react";
import { useUpdateRoleMutation } from "../../../services/rest/entitlements";
import ReviewChangesCard from "../components/ReviewChangesCard";
import { useRolePageContext, useRolePageStore } from "../context";
import { useGoBack } from "../hooks";
import { buildConstraintsInput, flattenPermissions } from "../utils";

const ReviewChangesModal = () => {
  const goBack = useGoBack();
  const closeModal = useRolePageContext((state) => state.closeModal);
  const store = useRolePageStore();
  const updateRole = useUpdateRoleMutation();
  const modalState = useRolePageContext(
    (state) => (state.modal?.kind === "review" ? state.modal : undefined),
    shallowEqual,
  );

  useEffect(() => {
    if (modalState && !modalState.changes) {
      closeModal();
      goBack();
    }
  }, [closeModal, goBack, modalState]);

  const handleConfirm = useCallback(async () => {
    const pageState = store.getState();
    if (!pageState.original?.ID) {
      return;
    }

    closeModal();

    await updateRole.mutateAsync({
      ID: pageState.original.ID,
      data: {
        name: pageState.current.name,
        permissions: flattenPermissions(pageState.current.roleWizard),
        constraints: buildConstraintsInput(pageState.current.roleWizard),
      },
    });

    goBack();
  }, [closeModal, goBack, store, updateRole]);

  return (
    <Modal
      closeModal={closeModal}
      open={Boolean(modalState?.changes)}
      title="Please review your changes"
      actionButtons={[
        <Button
          key="cancel-btn"
          variant="secondary"
          size="large"
          text="Cancel"
          onClick={closeModal}
        />,
        <Button
          key="confirm-btn"
          variant="primary"
          size="large"
          text="Confirm"
          onClick={handleConfirm}
        />,
      ]}
      className="max-w-fit gap-0 overflow-hidden p-6"
    >
      <div className="mb-10 mt-3 flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-solid border-accent-500 bg-accent-500/[.10] p-3">
          <AlertIcon />
          <Text>All users assigned to this role will have these permissions changed.</Text>
        </div>
        {modalState?.changes && <ReviewChangesCard changes={modalState.changes} />}
      </div>
    </Modal>
  );
};

export default ReviewChangesModal;
