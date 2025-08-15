import PropTypes from "prop-types";

import { Form, Input } from "@core/ui-legacy";

import DataBlock from "../DataBlock";
import { Block, StyledInstructionsLabel } from "../styledComponents";

const IssuerBlock = ({
  isEditMode,
  issuer,
  blockProps,
  form,
  setIsShowingInstructionsDialog,
  isInputHidden,
}) =>
  isEditMode ? (
    <>
      <Block onClick={setIsShowingInstructionsDialog}>
        <StyledInstructionsLabel>Single-Sign-On Setup Instructions</StyledInstructionsLabel>
      </Block>
      {!isInputHidden && (
        <Block>
          <Form.Field
            as={Input}
            options={{
              id: "issuer",
              rules: [
                {
                  required: true,
                  message: `Enter ${blockProps.label.toLowerCase()}`,
                },
              ],
              initialValue: issuer,
            }}
            item={{
              label: blockProps.label,
              required: true,
              form,
            }}
            element={{
              placeholder: `Enter ${blockProps.label}`,
              size: "large",
            }}
          />
        </Block>
      )}
    </>
  ) : (
    !isInputHidden && <DataBlock title={blockProps.label} value={issuer} />
  );
IssuerBlock.propTypes = {
  isEditMode: PropTypes.bool,
  issuer: PropTypes.string,
  blockProps: PropTypes.object,
  form: PropTypes.object,
  setIsShowingInstructionsDialog: PropTypes.func,
  isInputHidden: PropTypes.bool,
};
export default IssuerBlock;
