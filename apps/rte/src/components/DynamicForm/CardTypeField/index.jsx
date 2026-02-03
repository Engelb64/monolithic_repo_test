import { useCallback, useContext } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";

import { useFlag } from "@core/feature-flags/clients";
import { Badge } from "@core/ui";
import { Form } from "@core/ui-legacy";

import MiniPhysicalCard from "../../../assets/imgs/mini-physical-card.svg?react";
import MiniSingleUseCard from "../../../assets/imgs/mini-single-use-card.svg?react";
import MiniVirtualCard from "../../../assets/imgs/mini-virtual-card.svg?react";
import PhysicalCardTypeIcon from "../../../assets/imgs/physical-card-type-icon.svg?react";
import VirtualCardTypeIcon from "../../../assets/imgs/virtual-card-type-icon.svg?react";
import DynamicFormContext from "../../../common/DynamicFormContext";
import { CARD_TYPE } from "../../../utils/constants";
import { CardTypeChoiceContainer, Container, DisabledCardTypeChoiceContainer } from "./styles";

const getCardTypeProps = (cardType, hasSingleUseCard) => {
  switch (cardType) {
    case CARD_TYPE.PHYSICAL:
      return {
        icon: hasSingleUseCard ? MiniPhysicalCard : PhysicalCardTypeIcon,
        label: "Physical Card",
        description: hasSingleUseCard
          ? "Recommended as your main card or for multi-use. Can be used upon activation."
          : "Takes 2-5 business days to ship.",
      };
    case CARD_TYPE.VIRTUAL:
      return {
        icon: hasSingleUseCard ? MiniVirtualCard : VirtualCardTypeIcon,
        label: "Virtual Card",
        description: hasSingleUseCard
          ? "Recommended for immediate use or for a single purpose."
          : "Employee can spend immediately.",
      };
    case CARD_TYPE.SINGLE_TRANSACTION:
      return {
        icon: MiniSingleUseCard,
        label: "One-Time Virtual Card",
        badge: {
          variant: "primary",
          text: "Single Purchase",
        },
        description:
          "Available immediately, One-Time Virtual Cards close after a single transaction.",
      };
    default:
      return {
        icon: null,
        label: "Unknown Card Type",
        description: "Unknown Card Type.",
      };
  }
};

const CardTypeChoice = ({ icon, label, description, selected, onClick, cardType, badge }) => {
  const IconComponent = icon;
  const showVC = useFlag("release-manage-virtual-cards");

  if (!showVC && cardType === CARD_TYPE.VIRTUAL) {
    return (
      <DisabledCardTypeChoiceContainer>
        {icon && <IconComponent />}
        <h3>{label}</h3>
        <p>Virtual card creation is currently disabled</p>
      </DisabledCardTypeChoiceContainer>
    );
  }
  return (
    <CardTypeChoiceContainer
      {...{ selected, onClick }}
      type="button"
      aria-label={`Select ${label.toLowerCase()}`}
    >
      <div className="flex flex-wrap items-start justify-between">
        {icon && <IconComponent />}
        {badge && <Badge variant={badge.variant} text={badge.text} />}
      </div>
      <h3>{label}</h3>
      <p>{description}</p>
    </CardTypeChoiceContainer>
  );
};

CardTypeChoice.propTypes = {
  icon: PropTypes.object,
  label: PropTypes.string,
  description: PropTypes.string,
  selected: PropTypes.bool,
  onClick: PropTypes.func,
  cardType: PropTypes.string,
};

const CardTypeField = ({ value, values, onChange }) => {
  const hasSingleUse = useFlag("release-one-time-card");
  return (
    <Container>
      {values.map((choice) => {
        const { icon, label, badge, description } = getCardTypeProps(choice, hasSingleUse);
        return (
          <CardTypeChoice
            icon={icon}
            label={label}
            badge={badge}
            description={description}
            cardType={choice}
            selected={value === choice}
            onClick={() => onChange(choice)}
            key={choice}
          />
        );
      })}
    </Container>
  );
};

CardTypeField.propTypes = {
  value: PropTypes.string,
  values: PropTypes.array,
  onChange: PropTypes.func,
};

const FormCardTypeField = ({ entity, field }) => {
  const { property, defaultValue, values } = field;
  const { form, onChange } = useContext(DynamicFormContext);
  const initialValue = _get(entity, property, defaultValue ?? CARD_TYPE.PHYSICAL);
  const hasSingleUse = useFlag("release-one-time-card");
  const handleChange = useCallback(
    (cardType) => {
      if (cardType === "singleTransaction") {
        return onChange(field, { cardFormat: "virtual", cardBehavior: "singleTransaction" });
      }
      if (hasSingleUse) {
        return onChange(field, { [property]: cardType, cardBehavior: "standard" });
      }
      return onChange(field, { [property]: cardType });
    },
    [hasSingleUse, field, onChange, property],
  );
  return (
    <Form.Field
      {...{
        as: CardTypeField,
        options: {
          id: property,
          initialValue,
        },
        item: {
          label: "",
          form,
        },
        element: {
          values,
          onChange: handleChange,
        },
      }}
    />
  );
};

FormCardTypeField.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
};

export default FormCardTypeField;
