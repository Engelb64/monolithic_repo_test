import { memo } from "react";
import styled from "styled-components";

import LockedIcon from "../../assets/imgs/locked.svg?react";
import UnlockedIcon from "../../assets/imgs/unlocked.svg?react";

export const LockedIconButton = styled(LockedIcon)`
  cursor: pointer;
`;

const UnlockableButton = ({ unlocked, unlock }: { unlock: () => void; unlocked: boolean }) => {
  return unlocked ? <UnlockedIcon /> : <LockedIconButton role="button" onClick={unlock} />;
};

export default memo(UnlockableButton);
