import { useState, type FC } from "react";

import { TooltipStyled } from "./styles";
import type { CardNameTooltipProps } from "./types";

const CardNameTooltip: FC<CardNameTooltipProps> = ({ name, isOverflowing, children }) => {
  const [tooltipVisible, setTooltipVisible] = useState(false);

  return (
    <TooltipStyled
      {...{
        placement: "top",
        title: name,
        getPopupContainer: (triggerNode) => triggerNode.parentNode as HTMLElement,
        visible: tooltipVisible && isOverflowing,
        onVisibleChange: setTooltipVisible,
        align: {
          offset: [0, 3],
        },
      }}
    >
      {children}
    </TooltipStyled>
  );
};

export default CardNameTooltip;
