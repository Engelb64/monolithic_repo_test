import { useCallback, useState } from "react";
import { useHistory, useParams } from "react-router-dom";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button, Text } from "@core/ui";

import type { Cardholder } from "../../../common/types";
import { useHasAccessToUser } from "../../../utils/entitlements";
import { constructRoute } from "../../../utils/routes";
import * as Routes from "../../../utils/routes";
import type { PageMode } from "../types";
import {
  getAddressFirstLineText,
  getAddressSecondLineText,
  getAddressThirdLineText,
} from "../utils";
import { Section } from "./components";

type CardDetailsSectionProps = {
  cardholder: Cardholder;
  mode: PageMode;
};

export const CardDetailsSection = ({ cardholder, mode }: CardDetailsSectionProps) => {
  const { ID: cardholderID, fullName, roles, defaultCostCenter } = cardholder;
  const { id } = useParams<{ id: string }>();
  const history = useHistory();
  const [isCardholderDetailsExpanded, setIsCardholderDetailsExpanded] = useState(
    mode === "spender",
  );

  const canViewCardholder = useHasAccessToUser(Permissions.users.read, cardholder);

  const handleViewProfileClick = useCallback(() => {
    if (!cardholderID) {
      return;
    }

    history.push(constructRoute(Routes.USER_INFO, { id: cardholderID }), {
      goBackTitle: "Card details",
      goBackRoute: constructRoute(Routes.ADMIN_CARD_DETAILS, { id }),
    });
  }, [cardholderID, history, id]);
  return (
    <Section>
      <div className="flex w-full flex-col items-start gap-4">
        <div className="flex w-full items-center justify-between self-start">
          <div className="flex items-center">
            {mode === "admin" && isCardholderDetailsExpanded && (
              <Button
                variant="ghost"
                size="medium"
                iconName="ChevronUp"
                iconPosition="only"
                onClick={() => setIsCardholderDetailsExpanded(false)}
              />
            )}
            {mode === "admin" && !isCardholderDetailsExpanded && (
              <Button
                variant="ghost"
                size="medium"
                iconName="ChevronDown"
                iconPosition="only"
                onClick={() => setIsCardholderDetailsExpanded(true)}
              />
            )}
            <Text variant="h2" weight="bold">
              Cardholder details
            </Text>
          </div>
          {mode === "admin" && (
            <Button
              variant="secondary"
              size="medium"
              text="View profile"
              onClick={handleViewProfileClick}
              disabled={!canViewCardholder}
            />
          )}
        </div>
        {isCardholderDetailsExpanded && (
          <>
            <div className="flex flex-col items-start">
              <Text variant="medium" color="text-400" weight="bold">
                Cardholder
              </Text>
              <Text>{fullName}</Text>
            </div>
            <div className="flex flex-col items-start">
              <Text variant="medium" color="text-400" weight="bold">
                User type
              </Text>
              <Text>{roles.includes(RoleCode.guestTraveler) ? "Guest" : "Employee"}</Text>
            </div>
            <div className="flex flex-col items-start">
              <Text variant="medium" color="text-400" weight="bold">
                Default cost center
              </Text>
              <Text>{defaultCostCenter.name}</Text>
            </div>
            <div data-private className="flex flex-col items-start">
              <Text variant="medium" color="text-400" weight="bold">
                Billing address
              </Text>
              <Text>{fullName}</Text>
              <Text>{getAddressFirstLineText(cardholder)}</Text>
              <Text>{getAddressSecondLineText(cardholder)}</Text>
              <Text>{getAddressThirdLineText(cardholder)}</Text>
            </div>
          </>
        )}
      </div>
    </Section>
  );
};

export default CardDetailsSection;
