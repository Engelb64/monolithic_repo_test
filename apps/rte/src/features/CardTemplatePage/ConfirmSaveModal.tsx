// ConfirmSaveModal.tsx
import type React from "react";

import { Modal, Text } from "@core/ui";
import { Spin } from "@core/ui-legacy";

import { CardMerchantRules } from "../../components/AdvancedCardControl/CardMerchantRules";
import CardControlsSection from "../../components/CardActionModals/ApplyTemplate/CardControlsSection";
import type { CardTemplateDtoType } from "../../services/rest/cardTemplates/cardTemplates";
import { getConfirmSaveActions } from "./ConfirmSaveActions";

type ConfirmSaveModalProps = {
  closeModal: () => void;
  onCancel: () => void;
  onCreateNewTemplate: () => void;
  onUpdateCards: () => void;
  open: boolean;
  template: CardTemplateDtoType;
};

export const ConfirmSaveModal: React.FC<ConfirmSaveModalProps> = ({
  open,
  closeModal,
  template,
  onCancel,
  onCreateNewTemplate,
  onUpdateCards,
}) => (
  <Modal
    actionButtons={getConfirmSaveActions(onCancel, onCreateNewTemplate, onUpdateCards)}
    open={open}
    closeModal={closeModal}
    warning="The selected cards will now have the following controls applied."
  >
    <div className="flex flex-col gap-2">
      <Text>
        Please review the changes you will make to all cards on this template. If you prefer not to
        update existing cards, you can create a new template instead.
      </Text>
      <CardControlsSection templateDetails={template} />
      {template?.rules ? <CardMerchantRules rules={template.rules} /> : <Spin />}
    </div>
  </Modal>
);
