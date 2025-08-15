import { Modal } from "@core/ui-legacy";

export const MAX_PDF_SIZE = 100;

type MaxPrintModalProps = {
  setIsMaxPrintModalOpen: (isOpen: boolean) => void;
  visible: boolean;
};

export const MaxPrintModal = ({ visible, setIsMaxPrintModalOpen }: MaxPrintModalProps) => (
  <Modal
    visible={visible}
    title="Maximum PDF limit exceeded"
    okText="OK"
    onOk={() => setIsMaxPrintModalOpen(false)}
    cancelButtonProps={{ hidden: true }}
  >
    {`We're sorry, creating a PDF with greater than ${MAX_PDF_SIZE}
    expenses is currently not supported. Please select fewer expenses and try
    again.`}
  </Modal>
);
