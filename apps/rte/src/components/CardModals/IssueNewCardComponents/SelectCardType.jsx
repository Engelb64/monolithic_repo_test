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
  const handleUpdateStep = (cardType) => {
    updateStep(currentStep + 1);
    // nextStep();
    setFormData((prevData) => ({
      ...prevData,
      cardType,
    }));
  };

  return (
    <SelectCardTypeWrapper $isCardholderEditable>
      <TitleModalStep>{title}</TitleModalStep>
      <DescriptionModalStep>Select the card below that you need.</DescriptionModalStep>
      <CardTypesWrapper>
        <CardWrapper onClick={() => handleUpdateStep("physical")}>
          <CardIconPhysical />
          <CardName>Physical Card</CardName>
          <CardDescription>Takes 2-5 business days to ship.</CardDescription>
        </CardWrapper>
        {/* TODO will be updated in CV3-20421 onClick={() => handleUpdateStep('virtual')} */}
        {showVC ? (
          <CardWrapper onClick={() => handleUpdateStep("virtual")}>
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
