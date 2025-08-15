import { useCallback, useMemo, useState } from "react";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import { isEntitled } from "../../utils/entitlements";
import useDeactivateUserJob from "./hooks/useDeactivateUserJob";
import { ModalStyled } from "./styles";
import type { DeactivationUserModalProps } from "./types";

const DeactivateUserModal = ({
  userID,
  userName,
  roles,
  onClose,
  onDeactivate,
}: DeactivationUserModalProps) => {
  const deactivateUser = useDeactivateUserJob(userID);
  const [deactivating, setDeactivating] = useState(false);
  const isGuest = useMemo(
    () =>
      isEntitled(
        { roles },
        {
          roles: [RoleCode.guestTraveler],
        },
      ),
    [roles],
  );

  const handleOk = useCallback(async () => {
    try {
      setDeactivating(true);
      await deactivateUser();

      Notifier.notification({
        type: "success",
        message: `User deactivated`,
        description: `The user has been deactivated successfully.`,
      });

      onDeactivate();
    } catch (e: unknown) {
      const isErrWithMessage =
        e && typeof e === "object" && "message" in e && typeof e.message === "string";
      const description =
        isErrWithMessage && (e as Error).message.includes("Support User")
          ? "Can not deactivate Center Support user."
          : "Some cards cannot be closed at this time. Please close them manually before trying again.";
      Notifier.notification({
        type: "error",
        message: `User could not be deactivated`,
        description,
      });

      onClose();
    } finally {
      setDeactivating(false);
    }
  }, [deactivateUser, onClose, onDeactivate]);

  const handleCancel = useCallback(() => {
    if (deactivating) {
      return;
    }

    onClose();
  }, [deactivating, onClose]);

  return (
    <ModalStyled
      {...{
        visible: true,
        title: `Deactivate ${userName}?`,
        okText: "Deactivate",
        onCancel: handleCancel,
        onOk: handleOk,
        okButtonProps: {
          type: "danger",
          loading: deactivating,
          "data-testid": "deactivate-btn",
        },
        cancelButtonProps: {
          type: "cancel",
          "data-testid": "cancel-deactivation-btn",
          style: {
            display: deactivating ? "none" : "unset",
          },
        },
      }}
    >{`All cards ${
      isGuest ? "and card requests " : " "
    }associated with this user will be closed and the user’s account will be deactivated. We recommend you review any approval rules involving this user.`}</ModalStyled>
  );
};

export default DeactivateUserModal;
