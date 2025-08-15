import type { ComponentType, SVGProps } from "react";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import { TooltipStyled } from "./ReceiptTooltip";
import type { IReceipt } from "./Types";

const { MOBILE } = MQBreakPoints;

const media = generateMedia({
  medium: `${MOBILE.maxWidth}px`,
});

export const CarouselHeader = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  display: none;
  ${media.greaterThan("medium")`
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  `};
`;

export const CarouselHeaderTop = styled.div`
  flex: 1;
`;

export const CarouselHeaderTopLabel = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
`;

export const StatusBarActionsWrapper = styled.div`
  flex: 1;
  display: flex;
  justify-content: end;
  padding-right: 24px;
  user-select: none;
  gap: 6px;

  &.bg-none > i {
    background: none;
  }
`;

const IconStyled = styled(Icon)`
  font-size: 1.125rem;
  vertical-align: 0 !important;
  width: 2.5rem;
  height: 2.5rem;
  line-height: 2.5rem !important;
  border-radius: 50%;
`;

export const HeaderIcon = styled(IconStyled)<{ disabled?: boolean }>`
  position: relative;
  display: flex;
  place-content: center center;
  align-items: center;
  background-color: rgb(96 96 96 / 80%);
  opacity: ${({ disabled }) => (disabled ? 0.2 : 1)};
`;

const TitleMessage = styled.span`
  font-size: 1rem;
  margin-left: 0.5rem;
  line-height: 1.5rem;
`;

export const SlideCounter = styled(TitleMessage)`
  font-size: 0.875rem;
  font-weight: normal;
  color: ${Colors.white};
  background-color: rgb(96 96 96 / 80%);
  padding: 8px 12px;
  border-radius: 20px;
`;

const ErrorMessage = styled.span`
  color: ${Colors.danger_red};
  margin-left: 0.5rem;
  line-height: 1.5rem;
  font-size: 1rem;
  font-weight: 300;
`;

const LoadingIconSmall = styled(Icon)`
  margin: 1rem auto;
`;

type TooltipIconProps = {
  component: ComponentType<SVGProps<SVGSVGElement>> | undefined;
  title: string;
  className?: string;
  disabled?: boolean;
  onClick?: () => void;
};

export const TooltipIcon = ({
  component,
  onClick,
  title,
  disabled,
  className,
}: TooltipIconProps) => {
  return (
    <TooltipStyled placement="bottom" title={title}>
      <HeaderIcon
        component={component}
        onClick={onClick}
        disabled={disabled}
        className={className}
      />
    </TooltipStyled>
  );
};

type TitleActionsProps = {
  activeIndex: number;
  receipts: IReceipt[];
  withReceipts: boolean;
  isReceiptRequired?: boolean;
  uploadingReceipt?: boolean;
};

export const TitleActions = ({
  uploadingReceipt,
  isReceiptRequired,
  withReceipts,
  receipts,
  activeIndex,
}: TitleActionsProps) => {
  if (uploadingReceipt) {
    return <LoadingIconSmall type="loading" />;
  }

  if (isReceiptRequired) {
    return <ErrorMessage>Receipt required</ErrorMessage>;
  }

  if (withReceipts) {
    return (
      <SlideCounter>
        {receipts.length && (
          <span>
            {activeIndex + 1} of {receipts.length}
          </span>
        )}
      </SlideCounter>
    );
  }

  return null;
};
