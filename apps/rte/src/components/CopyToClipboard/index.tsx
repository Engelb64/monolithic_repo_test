import { useCallback } from "react";
import { CopyToClipboard as Wrapper } from "react-copy-to-clipboard";

import { Button, Notifier } from "@core/ui-legacy";

import CheckIcon from "../../assets/imgs/check.svg?react";
import { CopyMessageContainer } from "./styles";
import type { CopyToClipboardProps } from "./types";

const CopyToClipboard = ({ text }: CopyToClipboardProps) => {
  const handleCopy = useCallback(() => {
    Notifier.notification({
      type: "plain",
      message: (
        <CopyMessageContainer>
          <CheckIcon />
          <span>Copied to clipboard</span>
        </CopyMessageContainer>
      ),
      className: "copy-to-clipboard",
      placement: "top-center",
      closeIcon: <></>,
    });
  }, []);

  return (
    <Wrapper
      {...{
        text,
        onCopy: handleCopy,
      }}
    >
      <Button
        {...{
          type: "blue-link",
          size: "small",
          icon: "copy",
          "data-testid": "copy",
        }}
      />
    </Wrapper>
  );
};

export default CopyToClipboard;
