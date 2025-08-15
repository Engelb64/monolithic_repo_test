import { useCallback, useState } from "react";

import { Notifier } from "@core/ui-legacy";

import { disableUser } from "../../services/rest/api";
import { ModalStyled } from "./styles";

export type DisableUserModalProps = {
  onClose: () => void;
  onDisable: () => void;
  userEmail: string;
  userName: string;
};

export const DisableUserModal = ({
  userEmail,
  userName,
  onClose,
  onDisable,
}: DisableUserModalProps) => {
  const [disabling, setDisabling] = useState(false);

  const handleOk = async () => {
    try {
      setDisabling(true);
      await disableUser({ loginID: userEmail });
      Notifier.notification({
        type: "success",
        message: `User disabled`,
        description: `The user has been disabled successfully.`,
      });

      onDisable();
    } catch (e) {
      let message = "Something went wrong";
      if (
        e &&
        typeof e === "object" &&
        "message" in e &&
        e.message &&
        typeof e.message === "string"
      ) {
        message = e.message.split("Invalid request. ").at(-1) ?? message;
      }

      Notifier.notification({
        type: "error",
        message: `User could not be disabled`,
        description: message,
      });
      window.console.error(e);
      onClose();
    } finally {
      setDisabling(false);
    }
  };

  const handleCancel = useCallback(() => {
    if (disabling) {
      return;
    }

    onClose();
  }, [disabling, onClose]);

  return (
    <ModalStyled
      visible
      title={`Disable ${userName}?`}
      okText="Disable"
      onCancel={handleCancel}
      onOk={() => {
        void handleOk();
      }}
      okButtonProps={{
        type: "danger",
        loading: disabling,
        "data-testid": "disable-btn",
      }}
      cancelButtonProps={{
        type: "cancel",
        "data-testid": "cancel-disable-btn",
        style: {
          display: disabling ? "none" : "unset",
        },
      }}
    >
      Disabling the user will only block their app access. They will still be able to spend and use
      their cards.
    </ModalStyled>
  );
};
