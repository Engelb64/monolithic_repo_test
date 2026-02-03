import { useState } from "react";
import PropTypes from "prop-types";

import { useFlag } from "@core/feature-flags/clients";

import CardIconPhysical from "../../../assets/imgs/physical-card-type-icon.svg?react";
import CardIconVirtual from "../../../assets/imgs/virtual-card-type-icon.svg?react";
import {
  CardDescription,
  CardName,
  CardTypesWrapper,
  CardWrapper,
  DescriptionModalStep,
  DisabledCardWrapper,
  SelectCardTypeWrapper,
  TitleModalStep,
} from "./styles";
import { ISSUE_MODAL_STEPS } from "./utils";

const SelectCardType = ({
  updateStep,
  currentStep,
  setFormData,
  title = ISSUE_MODAL_STEPS.CARD_TYPE,
}) => {
  const showVC = useFlag("release-manage-virtual-cards");
  const [selectedCardType, setSelectedCardType] = useState(null);

  const handleUpdateStep = (cardType) => {
    updateStep(currentStep + 1);
    // nextStep();
    setFormData((prevData) => ({
      ...prevData,
      cardType,
    }));
  };

  const handleSelectCardType = (cardType) => {
    setSelectedCardType(cardType);
    handleUpdateStep(cardType);
  };

  const handleKeyDown = (event, cardType, isDisabled) => {
    if (isDisabled) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleSelectCardType(cardType);
    }
  };

  return (
    <SelectCardTypeWrapper $isCardholderEditable>
      <TitleModalStep>{title}</TitleModalStep>
      <DescriptionModalStep>Select the card below that you need.</DescriptionModalStep>
      <CardTypesWrapper>
        <CardWrapper
          role="radio"
          aria-checked={selectedCardType === "physical"}
          tabIndex={0}
          onClick={() => handleSelectCardType("physical")}
          onKeyDown={(event) => handleKeyDown(event, "physical", false)}
        >
          <CardIconPhysical />
          <CardName>Physical Card</CardName>
          <CardDescription>Takes 2-5 business days to ship.</CardDescription>
        </CardWrapper>
        {/* TODO will be updated in CV3-20421 onClick={() => handleUpdateStep('virtual')} */}
        {showVC ? (
          <CardWrapper
            role="radio"
            aria-checked={selectedCardType === "virtual"}
            tabIndex={0}
            onClick={() => handleSelectCardType("virtual")}
            onKeyDown={(event) => handleKeyDown(event, "virtual", false)}
          >
            <CardIconVirtual />
            <CardName>Virtual Card</CardName>
            <CardDescription>Employee can spend immediately.</CardDescription>
          </CardWrapper>
        ) : (
          <DisabledCardWrapper>
            <CardIconVirtual />
            <CardName>Virtual Card</CardName>
            <CardDescription>Virtual card creation is currently disabled</CardDescription>
          </DisabledCardWrapper>
        )}
      </CardTypesWrapper>
    </SelectCardTypeWrapper>
  );
};

SelectCardType.propTypes = {
  updateStep: PropTypes.func,
  currentStep: PropTypes.number,
  setFormData: PropTypes.func,
  title: PropTypes.string,
};

export default SelectCardType;
