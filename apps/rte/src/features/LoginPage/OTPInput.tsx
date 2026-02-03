import type React from "react";
import { useMemo, useRef } from "react";

import {
  OTPCharacterContainer,
  OTPCharacterInput,
  OTPErrorText,
  OTPInputContainer,
  OTPInputWrapper,
} from "./styles";

const OTPInput = ({
  value,
  onChange,
  characterAmount,
  error,
  loading,
}: {
  characterAmount: number;
  onChange: (value: string) => void;
  value: string;
  error?: string;
  loading?: boolean;
}) => {
  const references = useRef<(HTMLInputElement | null)[]>([]);
  const values = useMemo(
    () => Array.from({ length: characterAmount }, (_, index) => value?.[index] ?? " "),
    [characterAmount, value],
  );

  const handleBackspaceAndEnter = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    e.preventDefault();

    if (e.key === "Backspace" && !e.currentTarget.value && index > 0) {
      references.current?.[index - 1]?.focus();
    }

    if (e.key === "Enter" && e.currentTarget.value && index < characterAmount - 1) {
      references.current?.[index + 1]?.focus();
    }
  };

  return (
    <OTPInputWrapper>
      <span data-private>
        <OTPInputContainer>
          <OTPCharacterContainer>
            {Array.from({ length: characterAmount }).map((_, index) => (
              <OTPCharacterInput
                $hasError={Boolean(error)}
                disabled={loading}
                key={
                  /* eslint-disable-next-line react/no-array-index-key */
                  index
                }
                type="text"
                value={values?.[index]?.trim() || ""}
                ref={(el) => {
                  if (references.current) {
                    references.current[index] = el;
                  }
                }}
                aria-label={`Enter verification code – digit ${index + 1}, text field`}
                onKeyUp={(e) => handleBackspaceAndEnter(e, index)}
                onPaste={(e) => {
                  e.preventDefault();

                  const pastedData = [...e.clipboardData.getData("text").replace(/\s/g, "")];

                  const newValue = values
                    .map((_val, i) => (i < pastedData.length ? pastedData[i] : " "))
                    .join("")
                    .toUpperCase();

                  onChange(newValue);
                }}
                onChange={(e) => {
                  e.preventDefault();

                  const adjustedValue = e.target.value
                    ?.replace(/\s/g, "")
                    ?.split("")
                    ?.find((val) => val !== values[index]);

                  const newValue = values
                    .map((val, i) => (i === index ? adjustedValue : val))
                    .join("")
                    .toUpperCase();

                  if (adjustedValue) {
                    references.current?.[index + 1]?.focus();
                  } else {
                    references.current?.[index - 1]?.focus();
                  }

                  onChange(newValue);
                }}
              />
            ))}
          </OTPCharacterContainer>
          <OTPErrorText>{error}</OTPErrorText>
        </OTPInputContainer>
      </span>
    </OTPInputWrapper>
  );
};

export default OTPInput;
