import { Button, Modal } from "@core/ui";

import { SlideCounter } from "../ExpenseDetails/ReceiptStatusBarV2.utils";
import type { IReceipt } from "../ExpenseDetails/Types";

type ReceiptModalV2Props = {
  activeIndex: number;
  children: React.ReactNode;
  closeModal: () => void;
  open: boolean;
  receipts: IReceipt[];
};

const ReceiptModalV2 = ({
  children,
  closeModal,
  open,
  receipts,
  activeIndex,
}: ReceiptModalV2Props) => (
  <Modal
    title=""
    closeModal={closeModal}
    open={open}
    className="min-w-[100vw] bg-neutrals-600 px-10 py-0 h-full"
  >
    <div className="absolute left-0 top-0 z-10 flex w-full justify-between px-20 py-4">
      <Button
        key="cancel"
        shape="circle"
        variant="ghost"
        size="large"
        onClick={closeModal}
        iconName="X"
        iconPosition="only"
        className="border-none bg-transparent text-neutral-50"
      />
      {receipts.length > 0 && (
        <SlideCounter>
          {receipts.length && (
            <span>
              {activeIndex + 1} of {receipts.length}
            </span>
          )}
        </SlideCounter>
      )}
      <div className="w-10" />
    </div>
    {children}
  </Modal>
);

export default ReceiptModalV2;
