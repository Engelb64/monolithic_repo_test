import { Text } from "@core/ui";

import type { SecurityInfo } from "../CardPreview/types";
import { CopyToClipboard } from "./CopyToClipboard";

type CardSecurityInfoProps = { isVirtual: boolean; name: string; securityInfo: SecurityInfo };

export const CardSecurityInfo = ({ securityInfo, isVirtual, name }: CardSecurityInfoProps) => {
  const { unmaskedCardNumber, cardExpiration, securityCode } = securityInfo;
  const cardNumberParts = unmaskedCardNumber.split(" ");
  const textColor = isVirtual ? "text-500" : "text-50";
  const textColorClassName = `text-${textColor}`;

  return (
    <div
      data-private
      className={`flex h-[11.25rem] w-[18.125rem] shrink-0 flex-col items-start p-[0.75rem] ${textColorClassName}`}
    >
      <div className="flex flex-[1_0_0] flex-col">
        <Text weight="bold">{name}</Text>
      </div>
      <div className="flex flex-col items-center gap-6 self-stretch">
        <div data-private className="flex min-w-full items-center justify-between self-stretch">
          {cardNumberParts.map((group) => (
            <Text key={group} variant="large">
              {group}
            </Text>
          ))}
          <div className="flex cursor-pointer items-center justify-center">
            <CopyToClipboard {...{ text: unmaskedCardNumber, ariaLabel: "Copy card number" }} />
          </div>
        </div>
        <div data-private className="flex items-center gap-16 self-stretch">
          <div className="flex flex-col items-start justify-center">
            <Text variant="subtext" className="uppercase opacity-90" aria-hidden="true">
              VALID THRU
            </Text>
            <span aria-label={`Valid through ${cardExpiration}`}>
              <Text variant="large" color="primary-600">
                {cardExpiration}
              </Text>
            </span>
          </div>
          <div data-private className="flex flex-col items-start justify-center">
            <Text variant="subtext" className="uppercase opacity-90" aria-hidden="true">
              CVC
            </Text>
            <span aria-label={`CVC ${securityCode}`}>
              <Text variant="large" color="primary-600">
                {securityCode}
              </Text>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
