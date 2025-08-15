// Importing TS types for JSDocs for intellisense
import { useCallback, useState } from "react";
import PropTypes from "prop-types";
import { HexColorInput, HexColorPicker } from "react-colorful";
import styled from "styled-components";

import { Button } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { useClickAway } from "../../../common/useClickAway";

const Text = styled.p`
  color: ${Colors.monumental};
  font-size: 1rem;
  line-height: 1.25;
  margin-bottom: 0;
  z-index: unset;
`;

const ColorPickerWrapper = styled.div`
  opacity: ${(props) => (props.disabled ? "0.8" : "1")};
  cursor: ${(props) => (props.disabled ? "not-allowed" : "pointer")};
  display: grid;
  grid-template-columns: 1fr auto;
  column-gap: 1rem;
  margin-bottom: 0.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid #e9e9e9;
  position: relative;
`;

const ColorPicker = styled.div`
  position: relative;
`;

const ColorSquare = styled.div`
  width: 1.5rem;
  height: 1.5rem;
  background-color: ${(props) => props.color};
  border-radius: 3px;
`;

const Popover = styled.div`
  position: absolute;
  border-radius: 9px;
  box-shadow: 0 6px 12px rgb(0 0 0 / 15%);
  top: 36px;
  z-index: 999;

  .react-colorful__last-control {
    border-radius: 0;
  }

  & input {
    width: 100%;
    border: none;
    text-align: right;
    text-transform: uppercase;
    overflow: hidden;
    padding: 0.25rem;
    border-radius: 0 0 9px 9px;
  }
`;

const StyledButton = styled(Button)`
  border: 1px solid ${Colors.cool_gray};
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  column-gap: 0.5rem;
  padding: 0 0.25rem;
  width: 7.125rem;
`;

/**
 * Color Picker Field
 * @param {object} props - form props and router props
 * @param {WrappedFormUtils} props.form - form props
 * @param {string} props.id - form field id
 * @param {string} props.details - field details
 * @param {boolean} [props.disabled] - is the field disabled
 * @returns {React.ReactNode}
 */
export const ColorPickerField = ({ form, id, details, disabled }) => {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useClickAway(() => {
    setIsOpen(false);
  });
  const value = form.getFieldValue(id);
  const setColor = useCallback(
    (color) => {
      form.setFieldsValue({
        [id]: color,
      });
    },
    [id, form],
  );

  const handleOpen = useCallback(() => {
    setIsOpen(true);
  }, []);

  return (
    <ColorPickerWrapper disabled={disabled}>
      <Text>{details}</Text>
      <ColorPicker>
        {isOpen && (
          <Popover ref={ref}>
            <HexColorPicker color={value} onChange={setColor} />
            <HexColorInput prefixed color={value} onChange={setColor} />
          </Popover>
        )}
        {form.getFieldDecorator(id, {
          initialValue: form.getFieldValue(id),
        })(
          <StyledButton disabled={disabled} onClick={handleOpen} type="secondary">
            <ColorSquare color={value} />
            <Text>{value?.toUpperCase()}</Text>
          </StyledButton>,
        )}
      </ColorPicker>
    </ColorPickerWrapper>
  );
};

ColorPickerField.propTypes = {
  form: PropTypes.object.isRequired,
  id: PropTypes.string.isRequired,
  details: PropTypes.string.isRequired,
  disabled: PropTypes.bool,
};
