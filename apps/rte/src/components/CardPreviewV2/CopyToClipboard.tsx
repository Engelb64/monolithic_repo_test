import { CopyToClipboard as Wrapper } from "react-copy-to-clipboard";
import { toast } from "sonner";

import { Icon } from "@core/ui";
import { cn } from "@core/ui/lib/utils";

type CopyToClipboardProps = {
  text: string;
  ariaLabel?: string;
  className?: string;
};

export const CopyToClipboard = ({ text, className, ariaLabel }: CopyToClipboardProps) => {
  const handleCopy = () => {
    toast("Copied to clipboard", {
      icon: <Icon name="Check" size="small" color="primary-500" />,
      position: "top-center",
      classNames: {
        toast:
          "bg-neutrals-200 w-auto !translate-x-2/4 translate-y-16 py-2 px-3 border-none rounded shadow-[0_0_4px_0_rgba(0,0,0,0.25)] font-normal",
        title: "text-primary-500 text-base",
      },
    });
  };

  return (
    <Wrapper text={text} onCopy={handleCopy}>
      <button
        className={cn(
          "m-0 flex cursor-pointer items-center justify-center border-none bg-transparent p-0",
          className,
        )}
        aria-label={ariaLabel || "Copy to clipboard"}
      >
        <Icon background="default" name="Files" size="small" color="primary-400" />
      </button>
    </Wrapper>
  );
};
