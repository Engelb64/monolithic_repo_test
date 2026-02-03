import Select from "react-select";
import styled from "styled-components";

import { Col, Heading, Radio } from "@core/ui-legacy";
import Input from "@core/ui-legacy/components/Input";
import Colors from "@core/ui-legacy/themes/colors";

import CloseIcon from "../../../assets/imgs/close-icon.svg?react";
import TooltipIconSvg from "../../../assets/imgs/tooltip.svg?react";

export const SelectCardTypeWrapper = styled.div`
  display: flex;
  flex-direction: column;
  margin-bottom: ${({ $isCardholderEditable }: { $isCardholderEditable?: boolean }) =>
    $isCardholderEditable ? "0" : "1rem"};
`;

export const ActionsWrapper = styled.div`
  display: flex;
  justify-content: flex-end;
  padding-top: 1.625rem;
  padding-bottom: 1.5rem;

  button:not(:last-child) {
    margin-right: 0.5rem;
  }

  button {
    padding-right: 0.75rem;
    padding-left: 0.75rem;
  }
`;

export const CardTypesWrapper = styled.div`
  display: flex;
  gap: 0 0.75rem;
  margin-bottom: 0.5rem;
`;

export const CardWrapper = styled.div`
  display: block;
  border: 1px solid ${Colors.lunar_gray};
  border-radius: 0.25rem;
  padding: 1rem 0.75rem 4.25rem;
  max-height: 9.625rem;
  width: 50%;
  cursor: pointer;
  transition: 0.3s;

  :hover {
    border: 1.5px solid ${Colors.royal};
    transition: 0.3s;
  }
`;

export const DisabledCardWrapper = styled.div`
  display: block;
  border: 1px solid ${Colors.lunar_gray};
  border-radius: 0.25rem;
  padding: 1rem 0.75rem 4.25rem;
  max-height: 9.625rem;
  width: 50%;
  cursor: not-allowed;
  opacity: 0.7;
  transition: 0.3s;
`;

export const TitleModalStep = styled.div`
  font-size: 1.125rem;
  line-height: 1.5rem;
  margin-top: 0;
  margin-bottom: 0.25rem;
  color: ${Colors.midnight};
  font-weight: 700;
`;
export const DescriptionModalStep = styled.div`
  margin: 0.5rem 0 1.5rem;
  ${({ isReviewStep }: { isReviewStep?: boolean }) => isReviewStep && `margin-bottom: 0`}
`;

export const CardName = styled.div`
  margin-top: 0.25rem;
`;

export const CardDescription = styled.div`
  color: ${Colors.dark_gray};
  font-size: 0.75rem;
`;

export const StyledInput = styled(Input)`
  border-width: 1px;
  border-style: solid;
  border-color: ${({ $hasError }) => ($hasError ? Colors.danger_red : "#E4E7ED")};
  border-radius: 0.25rem;
  width: 100%;
  max-width: 18.844rem;
  padding: 0.15rem 0 0.15rem 0.75rem;
  height: 38px;

  input {
    border: none !important;
    padding-left: 0 !important;
  }

  .ant-input-group-addon {
    background: transparent !important;
    border: none !important;
  }
`;

export const StyledLabel = styled.label`
  font-weight: 600;
  margin: 0.5rem 0 0;
  font-size: 0.75rem;
  line-height: 1.5rem;
  ::after${({ $required }: { $required?: boolean }) =>
    $required &&
    `{content: '*';
    font-size: 0.75rem;}`};
`;

export const StyledSelect = styled(Select)`
  width: 50%;
  border-width: 1px;
  border-style: solid;
  border-radius: 0.25rem;
  max-width: 18.844rem;
  border-color: ${({ $hasError }) => ($hasError ? Colors.danger_red : "#E4E7ED")};

  div {
    border: none;
  }

  svg {
    path {
      color: ${Colors.placeholder_gray};
    }
  }
`;

export const StyledCheckboxWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 0 0.5rem;
  margin: 0.75rem 0 0;
`;

export const StyledCheckbox = styled.input`
  width: 1rem;
  height: 1rem;
  accent-color: ${Colors.midnight};
`;

export const ChangeNameWrapper = styled.div`
  display: block;
`;

export const ChangeNameInputsWrapper = styled.div`
  display: flex;
  gap: 0 0.75rem;
`;

export const ChangeNameInputWrapper = styled.div`
  display: flex;
  flex-direction: column;
  width: ${({ $fullWidth }: { $fullWidth?: boolean }) => ($fullWidth ? "100%" : "50%")};
`;

export const ReviewCardLabel = styled.div`
  font-size: 0.75rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0 0.25rem;
`;

export const ReviewCardHolderName = styled.div`
  font-weight: 400;
`;

export const ReviewCardInfoWrapper = styled.div`
  margin-bottom: 0.5rem;
  max-width: 10rem;
`;

export const ErrorValidationLabel = styled.label`
  color: ${Colors.danger_red};
  font-size: 0.75rem;
`;

export const IssueCardHeaderModal = styled.div`
  display: flex;
  justify-content: space-between;
  padding: 0.5rem 0 0;
`;

export const IssueCardCloseIcon = styled(CloseIcon)`
  cursor: pointer;
`;

export const StepsWrapper = styled.div.attrs(() => ({
  role: "list",
}))`
  display: flex;
  gap: 0 1.25rem;
`;

export const StepItemWrapper = styled.div.attrs(() => ({
  role: "listitem",
}))`
  display: flex;
  gap: 0 0.5rem;
  align-items: center;
`;

export const StepItem = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  padding-bottom: 1.15px;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 50%;
  color: ${Colors.white};
  font-size: 0.75rem;
  line-height: 1.25rem;
  font-weight: 600;
  background: ${({ isActive }: { isActive: boolean }) =>
    isActive ? Colors.midnight : Colors.placeholder_gray};
`;

export const StepTitle = styled.div`
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ isActive }: { isActive: boolean }) =>
    isActive ? Colors.midnight : Colors.dark_gray};
`;

export const ColStyled = styled(Col)`
  #shippingMethod {
    width: 100%;
  }
`;
export const HeadingStyled = styled(Heading)`
  margin-bottom: 0.5rem;
  font-weight: 400;
`;

export const CardPreviewWrapperReview = styled.div`
  background: ${Colors.bg_gray};
  padding: 1rem;
  display: flex;
  margin: 1.5rem 0 1rem;
  gap: 0 1.5rem;
  border-radius: 0.25rem;
`;

export const RadioStyled = styled(Radio)`
  display: block !important;
  margin-bottom: 0.3rem !important;
  width: 100%;

  i {
    display: inline !important;
    text-align: left !important;
    font-size: 0.875rem !important;
    margin-left: 0.563rem !important;
  }

  .ant-tooltip-inner {
    min-width: 300px !important;
    font-size: 0.75rem !important;
  }

  .right {
    float: right;
    font-weight: 550;
  }
`;

export const Warning = styled.p`
  font-size: 0.75rem;
  vertical-align: middle;
  margin-top: 0;
  margin-bottom: 0.25rem;
  margin-left: 1.5rem;
  color: rgb(0 0 0 / 25%);
`;

export const FeeInfo = styled.div`
  font-size: 0.75rem;
  padding-left: 1.5rem;
  padding-top: 0.5rem;
  display: flex;
  width: 100%;
  flex-direction: column;
`;

export const FeeTitle = styled.div`
  white-space: normal;
`;

export const FeeBody = styled.div`
  padding-top: 0.5rem;
  display: flex;
  width: 100%;
  flex-direction: row;
  justify-content: space-between;
`;

export const FeeLeftBlock = styled.div`
  display: flex;
  flex-direction: column;
  text-align: left;
`;

export const FeeRightBlock = styled.div`
  display: flex;
  flex-direction: column;
  text-align: right;
  font-weight: 550;
`;

export const RadioGroup = styled(Radio.Group)`
  .ant-radio-wrapper:last-child {
    padding-bottom: 0 !important;
  }
`;

export const TooltipIcon = styled(TooltipIconSvg)`
  cursor: pointer;
`;

export const TooltipMessage = styled.div`
  background: ${Colors.white};
  padding: 0.5rem 1rem;
  font-size: 0.75rem;
  border-radius: 0.25rem;
  box-shadow: 0 2px 10px 0 rgb(0 0 0 / 10%);
  bottom: 0.25rem;
  position: relative;

  ::before {
    content: "";
    position: absolute;
    bottom: -0.625rem;
    left: 50%;
    margin-left: -0.313rem;
    border-width: 0.313rem;
    border-style: solid;
    border-color: ${Colors.white} transparent transparent transparent;
  }
`;

export const PurposeDescription = styled.div`
  margin-bottom: 0.5rem;
  ${({ isVirtualCardType }: { isVirtualCardType: boolean }) =>
    isVirtualCardType && `margin-bottom: 0;`}
`;

export const StyledPurposeInput = styled(StyledInput.TextArea)`
  min-height: 36px;
  border-radius: 4px;
`;

export const ReviewPurposeTitle = styled(Heading)`
  font-weight: 600;
`;

export const ShippingMethodRadio = styled.div`
  .ant-form-item {
    margin-bottom: 0;
  }
`;

export const StyledCardholderP = styled.p`
  margin-bottom: 0;
`;
