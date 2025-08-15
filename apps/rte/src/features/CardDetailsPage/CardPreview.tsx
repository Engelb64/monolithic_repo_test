import { useCallback, useEffect } from "react";

import { useFlag } from "@core/feature-flags/clients";

import CardPreviewWrapper from "../../components/CardPreview/CardPreviewWrapper";
import { CardPreviewContainer, CardPreviewSpin, ToggleSecurityInfoButton } from "./styles";
import type { CardPreviewProps } from "./types";

const CardPreview = ({
  card,
  cardName,
  mode,
  cardSecurityInfo,
  activeCardID,
  setActiveCardID,
  loading,
}: CardPreviewProps) => {
  const showVC = useFlag("release-virtual-cards");

  useEffect(() => {
    setActiveCardID(null);
  }, [setActiveCardID, card.ID]);

  const handleToggleSecurityInfo = useCallback(() => {
    if (loading) {
      return;
    }

    if (activeCardID) {
      setActiveCardID(null);

      return;
    }

    setActiveCardID(card.ID);
  }, [activeCardID, card.ID, loading, setActiveCardID]);

  return (
    <CardPreviewSpin {...{ spinning: loading }}>
      <CardPreviewContainer>
        <CardPreviewWrapper
          {...{
            card,
            fullName: cardName,
            amountKind: "balance",
            securityInfo: cardSecurityInfo,
          }}
        />
        {showVC && mode === "spender" && card.cardFormat === "virtual" && (
          <ToggleSecurityInfoButton
            {...{
              type: "blue-link",
              onClick: handleToggleSecurityInfo,
              disabled: card.isProvisioning,
            }}
          >
            {activeCardID ? "Hide" : "Show"} card number
          </ToggleSecurityInfoButton>
        )}
      </CardPreviewContainer>
    </CardPreviewSpin>
  );
};

export default CardPreview;
