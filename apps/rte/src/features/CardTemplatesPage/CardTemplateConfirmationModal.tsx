import { noop } from "lodash";

import { Button, Modal, Text } from "@core/ui";
import type { ButtonVariant } from "@core/ui/components/Button";

export type ConfirmationModalProps = {
  isOpen: boolean;
  onConfirm: () => Promise<void>;
  onCancel?: () => void;
  type?:
    | "SetDefault"
    | "DeleteConfirmation"
    | "RemoveDefaultConfirmation"
    | "DeleteTemplate"
    | "default";
};

type ModalComposition = {
  buttonText: string;
  content: JSX.Element;
  title: string;
  variant: ButtonVariant;
  warning: string;
};

const ConfirmationModals = ({
  isOpen,
  onCancel,
  onConfirm,
  type = "default",
}: ConfirmationModalProps) => {
  const modalCompositions: Record<
    "SetDefault" | "DeleteConfirmation" | "RemoveDefaultConfirmation" | "default",
    ModalComposition
  > = {
    SetDefault: {
      title: "Set as default?",
      buttonText: "Set as default",
      warning: "",
      content: (
        <Text>
          Please note that you can only set one default template per template type. Do you want to
          set this template as the default for <strong>this template type</strong>? You can always
          change it later.
        </Text>
      ),
      variant: "primary",
    },
    DeleteConfirmation: {
      title: "Delete this template?",
      buttonText: "Delete",
      warning: "All cards on this template will not have any advanced controls or merchant rules",
      content: (
        <Text>
          Deleting this template will delete its configurations. This action{" "}
          <strong>cannot be undone.</strong>
        </Text>
      ),
      variant: "destructive",
    },
    RemoveDefaultConfirmation: {
      title: "Remove default template?",
      buttonText: "Remove",
      warning: "",
      content: (
        <Text>
          Do you want to remove this template as the default? You can always add it back later.
        </Text>
      ),
      variant: "destructive",
    },
    default: {
      title: "",
      buttonText: "",
      warning: "",
      // eslint-disable-next-line react/jsx-no-useless-fragment
      content: <></>,
      variant: "primary",
    },
  };

  const handleCancel = onCancel ?? noop;
  return (
    <Modal
      width="large"
      height="medium"
      open={isOpen}
      closeModal={handleCancel}
      title={modalCompositions[type].title}
      warning={modalCompositions[type].warning}
      actionButtons={[
        <Button
          key="cancel"
          text="Cancel"
          size="large"
          variant="secondary"
          onClick={handleCancel}
        />,
        <Button
          key="confirm"
          text={modalCompositions[type].buttonText}
          size="large"
          variant={modalCompositions[type].variant}
          onClick={onConfirm}
        />,
      ]}
    >
      {modalCompositions[type].content}
    </Modal>
  );
};

export default ConfirmationModals;
