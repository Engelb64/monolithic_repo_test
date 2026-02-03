import styled from "styled-components";
import media from "styled-media-query";

import { Alert, Button, Form, Heading } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import CenterLogo from "../../assets/imgs/centercardlogo.svg?react";
import Link from "../../components/Link";

// TODO: Replace when the new colors are available globally
const primary400 = "#007ae0";
const text400 = "#606060";
const danger600 = "#B73115";

export const Title = styled(Heading)`
  text-align: center;
  margin: 0 0 0.94rem;
  font-size: 1.125rem;
  font-style: normal;
  font-weight: 600;
  line-height: 1.5rem;
`;

export const Wrapper = styled.div`
  max-width: 28.5rem;
  width: 100%;
`;

export const CenterLogoStyled = styled(CenterLogo)`
  width: 100%;
  height: 2.5rem;
  display: block;
  margin-bottom: 1.5rem;
  text-align: center;
`;

export const InnerWrapper = styled.div`
  background-color: ${Colors.white};
  box-shadow: 0 2px 10px 0 rgb(0 0 0 / 10%) !important;
  padding: 1.5rem 2.5rem !important;
  ${media.lessThan("medium")`
    margin: 0 0.5rem !important;
  `};
`;

export const LogoWrapper = styled.div`
  width: 100%;
  display: block;
  padding: 1rem 0;
  box-shadow: 0 2px 10px 0 rgb(0 0 0 / 10%) !important;
  background-color: var(--cen-colors-navBackground-500);
  text-align: center;
`;

export const ABLogo = styled.img`
  max-height: 2rem;
  height: 100%;
  max-width: 7.5rem;
  object-fit: contain;
`;

export const SubTitle = styled.h5`
  color: ${text400};
  text-align: center;
  font-size: 1rem;
  font-style: normal;
  font-weight: 350;
  line-height: 1.5rem;
  margin-bottom: 0;
`;

export const EmailText = styled.div`
  color: ${text400};
  text-align: center;
  margin-bottom: 1.5rem;
  font-size: 1rem;
  font-style: normal;
  font-weight: 600;
  line-height: 1.5rem;
`;

export const PenLineButton = styled.button`
  background-color: transparent;
  border: 0;
  margin-left: 0.5rem;
  cursor: pointer;
  padding: 0;

  :focus {
    outline: none;
  }
`;

export const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

export const LoginBtn = styled(Button)`
  background-color: ${Colors.river_blue} !important;
  margin: 0.94rem 0 0 !important;
  font-weight: 700 !important;
`;

export const LinkStyled = styled(Link)`
  a {
    color: ${primary400} !important;
  }

  display: block;
  text-align: center;
  margin-top: 2rem;
  font-size: 0.75rem;
  font-style: normal;
  font-weight: 350;
  line-height: 1rem;
`;

export const LinkStyled2 = styled(Link)`
  a {
    color: ${primary400} !important;
  }

  :has(:disabled) {
    cursor: not-allowed;
    color: gray;
    opacity: 0.7;

    > * {
      cursor: not-allowed !important;
    }
  }

  text-align: center;
  font-size: 0.75rem;
  font-style: normal;
  font-weight: 350;
  line-height: 1rem;
`;

export const Version = styled.div`
  font-size: 0.75rem;
  color: ${Colors.monumental};
  text-align: center;
  margin-top: 2rem;
  width: 100%;
`;

export const StyledForm = styled(Form)`
  input {
    border-radius: 0.25rem;
    border-color: ${Colors.fog_gray};
  }

  .ant-form-item-label {
    font-size: 0.75rem;
    font-style: normal;
    font-weight: 600;
    line-height: 1.25rem !important;
  }

  .ant-row {
    padding-bottom: 0 !important;
    margin-bottom: 0.5rem !important;
  }

  .ant-row:last-of-type {
    padding-bottom: 0 !important;
    margin-bottom: 0 !important;
  }
`;

export const StyledHelpText = styled.div`
  margin-top: 2rem;
  color: ${text400};
  display: flex;
  justify-content: center;
  align-items: center;
  width: 100%;
  height: 100%;
  font-size: 0.75rem;
  font-style: normal;
  font-weight: 500;
  line-height: 1rem;

  span {
    color: ${primary400};
  }
`;

export const OTPCharacterInput = styled.input<{ $hasError: boolean }>`
  transition: 0.1s ease-in-out;
  width: 2rem;
  height: 2.1rem;
  user-select: none;
  background-color: white;
  border: 2px solid ${Colors.medium_gray};
  box-shadow: none;
  font-size: 1.125rem;
  font-style: normal;
  font-weight: 900;
  line-height: 1.5rem;
  text-align: center;
  outline: none;
  caret-color: ${(input) => (input.value && !input.$hasError ? "transparent" : "black")};

  &:focus {
    border-color: ${primary400};
  }

  ${(input) => `border-color: ${input.$hasError ? danger600 : Colors.medium_gray} !important;`}
`;

export const OTPCharacterContainer = styled.div`
  display: flex;
  gap: 0.75rem;
`;

export const OTPErrorText = styled.div`
  color: ${danger600};
  font-size: 0.75rem;
  font-style: normal;
  font-weight: 500;
  line-height: 1.25rem;
`;

export const OTPInputContainer = styled.div`
  display: flex;
  flex-direction: column;
`;

export const OTPInputWrapper = styled.div`
  display: flex;
  justify-content: center;
`;

export const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
`;
