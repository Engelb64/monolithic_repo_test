import { useCallback } from "react";

import type { Role } from "@core/entitlements-sdk";
import { Button, Modal, Text } from "@core/ui";

import AlertIcon from "../../assets/imgs/alert_circle_fill.svg?react";
import { useDeleteRoleMutation } from "../../services/rest/entitlements";

type DeleteRoleModalProps = {
  onClose: () => void;
  role?: Role;
};

const DeleteRoleModal = ({ role, onClose }: DeleteRoleModalProps) => {
  const deleteRole = useDeleteRoleMutation();

  const handleConfirm = useCallback(async () => {
    if (!role) {
      return;
    }

    await deleteRole.mutateAsync(role);

    onClose();
  }, [deleteRole, onClose, role]);

  return (
    <Modal
      closeModal={onClose}
      open={Boolean(role)}
      title="Are you sure you want to delete this role?"
      actionButtons={[
        <Button
          key="cancel-btn"
          variant="secondary"
          size="large"
          text="Cancel"
          disabled={deleteRole.isLoading}
          onClick={onClose}
        />,
        <Button
          key="delete-btn"
          variant="destructive"
          size="large"
          text="Delete"
          isLoading={deleteRole.isLoading}
          onClick={handleConfirm}
        />,
      ]}
      className="gap-0 p-6"
    >
      <div className="mb-10 mt-3 flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-solid border-danger-600 bg-danger-300 p-3">
          <AlertIcon />
          <Text>This action cannot be undone.</Text>
        </div>
        <Text>
          All users assigned to this role will no longer have the permissions associated with the
          role. If the user is not assigned to any other roles, they will return to the default
          Spender role.
        </Text>
      </div>
    </Modal>
  );
};

export default DeleteRoleModal;
