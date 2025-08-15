import { useMemo } from "react";

import FlagTags from "../../../components/FlagTags";
import { flattenBubbles } from "../../../utils/expense";
import { FlagsContainer } from "./styles";
import type { FlagsColumnProps } from "./types";

const FlagsColumn = ({ expense }: FlagsColumnProps) => {
  const bubbles = useMemo(() => flattenBubbles(expense), [expense]);

  return (
    <FlagsContainer>
      <FlagTags
        {...{
          flags: bubbles,
        }}
      />
    </FlagsContainer>
  );
};

export default FlagsColumn;
