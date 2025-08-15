import { useCallback } from "react";
import { useHistory, useParams } from "react-router-dom";

import { Permissions, RoleCode } from "@core/access-checker";

import { useHasAccessToUser } from "../../utils/entitlements";
import { constructRoute } from "../../utils/routes";
import * as Routes from "../../utils/routes";
import {
  Capitalize,
  Field,
  FieldLabel,
  FieldList,
  FieldListHeader,
  FieldValue,
  Section,
  ViewProfileButton,
} from "./styles";
import type { CardholderDetailsSectionProps } from "./types";
import {
  getAddressFirstLineText,
  getAddressSecondLineText,
  getAddressThirdLineText,
} from "./utils";

const CardholderDetailsSection = ({ cardholder, mode }: CardholderDetailsSectionProps) => {
  const { id } = useParams<{ id: string }>();
  const history = useHistory();

  const canViewCardholder = useHasAccessToUser(Permissions.users.read, cardholder);

  const handleViewProfileClick = useCallback(() => {
    if (!cardholder) {
      return;
    }

    history.push(constructRoute(Routes.USER_INFO, { id: cardholder.ID }), {
      goBackTitle: "Card details",
      goBackRoute: constructRoute(Routes.ADMIN_CARD_DETAILS, { id }),
    });
  }, [cardholder, history, id]);

  return (
    <Section>
      <FieldList {...{ gapRem: 1 }}>
        <FieldListHeader>Cardholder details</FieldListHeader>
        {mode === "admin" && (
          <ViewProfileButton
            {...{
              type: "quaternary",
              onClick: handleViewProfileClick,
              disabled: !canViewCardholder,
            }}
          >
            View profile
          </ViewProfileButton>
        )}
        <Field>
          <FieldLabel>Cardholder</FieldLabel>
          <FieldValue>
            <Capitalize>{cardholder.fullName}</Capitalize>
          </FieldValue>
        </Field>
        <Field>
          <FieldLabel>User type</FieldLabel>
          <FieldValue>
            {cardholder.roles.includes(RoleCode.guestTraveler) ? "Guest" : "Employee"}
          </FieldValue>
        </Field>
        <Field>
          <FieldLabel>Default cost center</FieldLabel>
          <FieldValue>{cardholder.defaultCostCenter.name}</FieldValue>
        </Field>
        <Field>
          <FieldLabel>Billing address</FieldLabel>
          <FieldValue>
            <Capitalize>{cardholder.fullName}</Capitalize>
          </FieldValue>
          <FieldValue>{getAddressFirstLineText(cardholder)}</FieldValue>
          <FieldValue>{getAddressSecondLineText(cardholder)}</FieldValue>
          <FieldValue>{getAddressThirdLineText(cardholder)}</FieldValue>
        </Field>
      </FieldList>
    </Section>
  );
};

export default CardholderDetailsSection;
