import type { ReactElement, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../../lib/utils";
import { Button } from "../Button";
import { Icon } from "../Icon";
import { Text } from "../Text";
import { Dialog, DialogClose, DialogContent } from "./dialog";
import { FullScreenStepIndicator, StepIndicator } from "./StepIndicator";

const modalVariants = cva(null, {
  variants: {
    iconPosition: {
      start: "mr-auto",
      center: "mx-auto",
      end: "ml-auto",
    },
    width: {
      small: "max-w-80",
      medium: "max-w-[40rem]",
      large: "max-w-[50rem]",
      full: "max-w-full",
      auto: "w-auto min-w-[25rem]",
    },
    height: {
      auto: "h-auto",
      medium: "min-h-[18rem]",
      large: "min-h-[40rem]",
      full: "h-full",
    },
  },
  defaultVariants: {
    iconPosition: "start",
    width: "medium",
    height: "auto",
  },
});

export type ModalProps = {
  closeModal: () => void;
  open: boolean;
  actionButtons?: ReactElement[];
  children?: ReactNode;
  className?: string;
  closeOnClickOutside?: boolean;
  currentStep?: number;
  extraSpacing?: boolean;
  height?: "auto" | "medium" | "large" | "full";
  layout?: "default" | "horizontal";
  leadingIcon?: ReactElement;
  showCloseButton?: boolean;
  showHeaderCloseButton?: boolean;
  steps?: string[];
  subtitle?: ReactNode;
  title?: string;
  warning?: string;
  width?: "auto" | "small" | "medium" | "large" | "full";
} & VariantProps<typeof modalVariants>;

const FullScreenModal = ({
  open,
  closeModal,
  width,
  height,
  className,
  title,
  showCloseButton,
  actionButtons,
  steps,
  currentStep,
  children,
}: Pick<
  ModalProps,
  | "open"
  | "closeModal"
  | "width"
  | "height"
  | "className"
  | "title"
  | "showCloseButton"
  | "actionButtons"
  | "steps"
  | "currentStep"
  | "children"
>) => {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && closeModal()}>
      <DialogContent
        className={cn(modalVariants({ width, height }), className, "px-6 rounded-none")}
      >
        <div className="flex items-center justify-between">
          <Text variant="h1" color="text-500" weight="bold">
            {title}
          </Text>
          <div className="flex items-center gap-2">
            {showCloseButton && (
              <DialogClose asChild>
                <Button
                  variant="ghost"
                  size="large"
                  shape="rectangular"
                  onClick={closeModal}
                  tabIndex={-1}
                  data-testid="closeButton"
                  text="Exit"
                />
              </DialogClose>
            )}
            {actionButtons && <div className="flex items-center gap-2">{actionButtons}</div>}
          </div>
        </div>
        <div className="flex justify-between">
          <div className="w-[15.75rem]">
            {!!steps?.length && (
              <div id="stepIndicator">
                <FullScreenStepIndicator currentStep={currentStep!} steps={steps} />
              </div>
            )}
          </div>
          <div className="w-[50.25rem]">{children}</div>
          {/* Spacer */}
          <div className="w-[15.75rem]" />
        </div>
      </DialogContent>
    </Dialog>
  );
};

export const Modal = ({
  title,
  subtitle,
  warning,
  children,
  showCloseButton = false,
  showHeaderCloseButton = false,
  steps,
  currentStep = 0,
  extraSpacing = false,
  open,
  closeModal,
  actionButtons,
  className,
  leadingIcon,
  iconPosition,
  closeOnClickOutside = true,
  width = "medium",
  height = "auto",
  layout = "default",
}: ModalProps) => {
  if (layout === "horizontal") {
    return (
      <FullScreenModal
        open={open}
        closeModal={closeModal}
        width={width}
        height={height}
        className={className}
        title={title}
        showCloseButton={showCloseButton}
        actionButtons={actionButtons}
        steps={steps}
        currentStep={currentStep}
      >
        {children}
      </FullScreenModal>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && closeOnClickOutside && closeModal()}>
      <DialogContent
        className={`${modalVariants({ width, height })} ${className}`}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
        }}
      >
        {(!!steps?.length || showCloseButton) && (
          <div className="flex items-center justify-end">
            {!!steps?.length && (
              <div id="stepIndicator" className="flex-1">
                <StepIndicator currentStep={currentStep} steps={steps} />
              </div>
            )}
            {showCloseButton && (
              <DialogClose asChild>
                <Button
                  variant="secondary"
                  size="medium"
                  shape="circle"
                  iconName="X"
                  iconPosition="only"
                  onClick={closeModal}
                  data-testid="closeButton"
                />
              </DialogClose>
            )}
          </div>
        )}
        <div id="modalHeader" className="flex shrink-0 flex-col gap-1">
          <div className={`flex items-center gap-2 ${extraSpacing ? "mt-6 pt-6" : ""}`}>
            {leadingIcon && (
              <div
                id="leading"
                className={`${modalVariants({ iconPosition })}  min-h-0 [&>*]:block`}
              >
                {leadingIcon}
              </div>
            )}
            {title && (
              <Text
                id="modalTitle"
                variant="h2"
                color="primary-600"
                weight="extra-bold"
                className="h-auto flex-1"
              >
                {title}
              </Text>
            )}
            {showHeaderCloseButton && (
              <DialogClose asChild>
                <Button
                  variant="secondary"
                  size="medium"
                  shape="circle"
                  iconName="X"
                  iconPosition="only"
                  onClick={closeModal}
                  tabIndex={-1}
                  data-testid="closeButtonHeader"
                />
              </DialogClose>
            )}
          </div>
          {subtitle && (
            <Text id="modalSubtitle" color="primary-600">
              {subtitle}
            </Text>
          )}
          {warning && (
            <div
              className="mt-2 flex flex-row items-center gap-1 rounded-lg border-2 border-solid border-accent-500 bg-accent-300 p-2"
              data-testid="warning"
            >
              <Icon color="text-500" name="TriangleAlert" size="small" />
              <Text variant="body" color="warning-dark">
                {warning}
              </Text>
            </div>
          )}
        </div>
        <div id="modalBody" className="grow">
          {children}
        </div>
        <div id="modalFooter" className="flex justify-end gap-2">
          {actionButtons}
        </div>
      </DialogContent>
    </Dialog>
  );
};
