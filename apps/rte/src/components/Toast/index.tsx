import { toast } from "sonner";

import AlertIcon from "../../assets/imgs/alert_circle_fill.svg?react";
import CloseIcon from "../../assets/imgs/close.svg?react";
import SuccessIcon from "../../assets/imgs/success.svg?react";

const toastBaseStyling = {
  toast:
    "bg-neutrals-50 border h-14 border-neutrals-200 shadow-lg rounded-lg p-4 flex items-center",
  title: "text-base text-text-500 font-semibold font-center",
};

const toastWithDescription = {
  toast: `${toastBaseStyling.toast} h-[5.5rem]`,
  title: toastBaseStyling.title,
  content: "gap-0 justify-between h-full",
  icon: "self-start size-[1.125rem] m-[0.19rem]",
  description: "text-base text-text-500 font-center",
};

const closeButton = (withDescription: boolean) => (
  <button
    className={`my-0 ml-auto mr-0 flex cursor-pointer items-center justify-center border-none bg-transparent p-0 ${
      withDescription ? "self-start" : ""
    }`}
    onClick={() => toast.dismiss()}
  >
    <CloseIcon />
  </button>
);

export const showSuccessToast = (text: string, iconColor = "success-500") => {
  const colorClass = `text-${iconColor}`;

  toast.success(text, {
    icon: <SuccessIcon className={colorClass} />,
    action: closeButton,
    classNames: toastBaseStyling,
  });
};

export const showErrorToast = (text: string, description?: string) => {
  toast.error(text, {
    description,
    icon: <AlertIcon />,
    className: "w-[28.75rem] !translate-x-[-6.9rem]",
    action: closeButton(Boolean(description)),
    classNames: description ? toastWithDescription : toastBaseStyling,
  });
};

export const showLoadingToast = (text: string) => {
  toast.loading(text, {
    action: closeButton,
    classNames: toastBaseStyling,
  });
};
