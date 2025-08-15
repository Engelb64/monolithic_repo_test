import { useCallback, useEffect } from "react";

import { useFlag } from "@core/feature-flags/clients";
import { Button } from "@core/ui";

import usePrevious from "../../../../common/usePrevious";
import { cardStatusCodesEnums } from "../../../../utils";
import type { ReplaceButtonProps } from "../types";
import { SpenderCardActionButton } from "./styles";
import useReplaceCooldown from "./useReplaceCooldown";

const ReplaceButton = ({ card, onShowModal }: ReplaceButtonProps) => {
  const [replaceCooldown, startCooldown] = useReplaceCooldown(card.ID);
  const previousCard = usePrevious(card);
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");

  useEffect(() => {
    if (previousCard?.ID !== card.ID) {
      return;
    }

    if (previousCard?.isProvisioning && !card.isProvisioning) {
      startCooldown();
    }
  }, [card.ID, card.isProvisioning, previousCard, startCooldown]);

  const handleClick = useCallback(() => {
    onShowModal("replace");
  }, [onShowModal]);

  const text =
    !card.isProvisioning && replaceCooldown ? `Replace in (${replaceCooldown}s)` : "Replace card";

  const isDisabled =
    card.isProvisioning ||
    card.isAdminLocked ||
    card.isPendingClose ||
    Boolean(replaceCooldown) ||
    card.statusCode === cardStatusCodesEnums.FraudBlocked;

  return hasCardManagementEnhancements ? (
    <Button
      text={text}
      variant="secondary"
      size="large"
      disabled={isDisabled}
      onClick={handleClick}
    />
  ) : (
    <SpenderCardActionButton type="quaternary" disabled={isDisabled} onClick={handleClick}>
      {text}
    </SpenderCardActionButton>
  );
};

export default ReplaceButton;
