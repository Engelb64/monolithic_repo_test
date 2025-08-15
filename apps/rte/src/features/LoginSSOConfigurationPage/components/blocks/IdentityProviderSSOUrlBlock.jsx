import PropTypes from "prop-types";

import { Form, Input } from "@core/ui-legacy";

import DataBlock from "../DataBlock";
import { Block } from "../styledComponents";

const IdentityProviderSSOUrlBlock = ({ isEditMode, form, blockProps, identityProviderSSOUrl }) =>
  isEditMode ? (
    <Block>
      <Form.Field
        as={Input}
        options={{
          id: "identityProviderSSOUrl",
          rules: [
            {
              required: true,
              message: `Enter ${blockProps.label}`,
            },
          ],
          initialValue: identityProviderSSOUrl,
        }}
        item={{
          label: `${blockProps.label}`,
          required: true,
          form,
        }}
        element={{
          placeholder: `Enter ${blockProps.label}`,
          size: "large",
        }}
      />
    </Block>
  ) : (
    <DataBlock title={blockProps.label} value={identityProviderSSOUrl} />
  );

IdentityProviderSSOUrlBlock.propTypes = {
  isEditMode: PropTypes.bool,
  form: PropTypes.object,
  blockProps: PropTypes.object,
  identityProviderSSOUrl: PropTypes.string,
};

export default IdentityProviderSSOUrlBlock;
