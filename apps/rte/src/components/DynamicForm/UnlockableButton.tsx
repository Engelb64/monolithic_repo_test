import { memo } from "react";
import styled from "styled-components";

import LockedIcon from "../../assets/imgs/locked.svg?react";
import UnlockedIcon from "../../assets/imgs/unlocked.svg?react";

export const LockedIconButton = styled(LockedIcon)`
  cursor: pointer;
`;

const UnlockableButton = ({ unlocked, unlock }: { unlock: () => void; unlocked: boolean }) => {
  return unlocked ? (
    <UnlockedIcon aria-label="Section is unlocked" />
  ) : (
    <LockedIconButton
      role="button"
      onClick={unlock}
      aria-label="Unlock section to edit"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          unlock();
        }
      }}
    />
  );
};

export default memo(UnlockableButton);
