import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button, Input, Label, Modal } from "@core/ui";

type LabelViewModalProps = {
  closeModal: () => void;
  onSave: (viewName: string) => Promise<void>;
  open: boolean;
  setNewViewName: (viewName: string) => void;
  viewName?: string;
};

export const LabelViewModal = ({
  closeModal,
  onSave,
  open,
  viewName,
  setNewViewName,
}: LabelViewModalProps) => {
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setNewViewName(viewName || "");
  }, [viewName, setNewViewName]);

  const handleSave = async () => {
    setLoading(true);
    try {
      await onSave(viewName || "");
      closeModal();
    } catch {
      toast.error("Failed to save view");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      closeModal={closeModal}
      title={viewName ? "Rename" : "Save as new"}
      subtitle="Name this view so you can easily select it again."
      actionButtons={[
        <Button key="cancel" variant="secondary" text="Cancel" onClick={closeModal} size="large" />,
        <Button
          key="save"
          variant="primary"
          size="large"
          text="Save"
          onClick={handleSave}
          disabled={loading}
        />,
      ]}
    >
      <div className="mb-[2rem]">
        <Label>View name</Label>
        <Input
          placeholder={viewName ?? "View name"}
          onChange={(e) => setNewViewName(e.target.value)}
        />
      </div>
    </Modal>
  );
};
