import styled from "styled-components";

import { Button, Icon, Modal, Radio } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const Title = styled.div`
  display: flex;
  justify-content: space-between;
  width: 100%;
`;

Title.Text = styled.h4`
  font-size: 1.125rem;
  font-weight: bold;
  line-height: 1.5rem;
  margin: 0;
`;

export const Wrapper = styled.div`
  display: flex;
  place-content: center center;
  align-items: center;
  padding-right: 40px;
`;

export const Block = styled.div`
  display: flex;
  flex-direction: column;
  margin-top: 1rem;

  form {
    display: flex;
    flex-direction: column;
  }

  #phone {
    border-radius: 0.25rem;
    width: 11.375rem;
    height: 2.25rem;
  }
`;

export const ColorBlock = styled.div`
  display: flex;
  flex-direction: row;
`;

Block.Title = styled.span`
  font-size: 0.75rem;
  line-height: 1.25rem;
`;
Block.Value = styled.span`
  font-size: 1rem;
  line-height: 1.5rem;
  color: ${({ isDisabled }) => (isDisabled ? Colors.monumental : Colors.midnight)};
`;

export const CheckBox = styled.div`
  display: flex;
  margin-top: 1rem;
`;

CheckBox.title = styled(Block.Value)`
  margin-left: 0.5rem;
  color: ${({ isDisabled }) => (isDisabled ? Colors.monumental : Colors.midnight)};
`;

export const ButtonStyled = styled(Button)`
  margin-top: 1.75rem;
  margin-right: 0.5rem;
`;
export const ColorButtonStyled = styled(Button)`
  margin-top: 1rem;
  margin-right: 0.5rem;
`;
export const ProfileButton = styled(Button)`
  margin-top: 1rem;
  display: flex;
  justify-content: flex-start;
  line-height: 1.5rem;
  letter-spacing: 0;
  padding: 0;
`;

export const CellStyled = styled(Radio.Button)`
  height: 2rem;
  width: 2rem;
  display: block;
  border-radius: 50% !important;
  border: none !important;
  background: ${({ background }) => background} !important;
  cursor: pointer;

  &:focus,
  &:focus-visible {
    outline: 3px solid #000;
    outline-offset: 2px;
  }
`;
export const CheckIcon = styled(Icon)`
  margin-top: 1rem;
  height: 0.875rem;
  width: 0.875rem;
  border-radius: 50%;
  border: none;
  background-color: ${Colors.royal};
  color: ${Colors.white};
`;

export const ModalStyled = styled(Modal)`
  .ant-modal-header {
    padding: 1.75rem 1.75rem 1.25rem;
  }

  .ant-modal-footer {
    padding: 1.75rem !important;

    [data-testid="ok-modal"] {
      margin-left: 0.25rem;
    }
  }
`;

export const InfoFraudBlock = styled.div`
  color: ${Colors.dark_gray};
  margin-top: -0.938rem;
  margin-bottom: 0.938rem;
`;
