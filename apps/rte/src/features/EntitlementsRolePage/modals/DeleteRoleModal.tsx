import { useCallback } from "react";
import { shallowEqual } from "fast-equals";

import WrappedDeleteRoleModal from "../../../components/DeleteRoleModal";
import { useRolePageContext } from "../context";
import { useGoBack } from "../hooks";

const DeleteRoleModal = () => {
  const goBack = useGoBack();
  const modalState = useRolePageContext(
    (state) => (state.modal?.kind === "delete" ? state.modal : undefined),
    shallowEqual,
  );

  const closeModal = useRolePageContext((state) => state.closeModal);

  const handleClose = useCallback(() => {
    closeModal();
    goBack();
  }, [closeModal, goBack]);

  return <WrappedDeleteRoleModal onClose={handleClose} role={modalState?.role} />;
};

export default DeleteRoleModal;
