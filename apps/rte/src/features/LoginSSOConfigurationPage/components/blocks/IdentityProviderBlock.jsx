import PropTypes from "prop-types";

import { Form } from "@core/ui-legacy";

import DataSelector from "../../../../components/DataSelector";
import ssoConfig from "../../ssoConfig.json";
import DataBlock from "../DataBlock";
import { Block } from "../styledComponents";

const IdentityProviderBlock = ({ isEditMode, blockProps, form, setIdentityProviderId }) =>
  isEditMode ? (
    <Block>
      <Form.Field
        as={DataSelector}
        options={{
          id: "identityProvider",
          rules: [
            {
              required: true,
              message: `Select ${blockProps.label}`,
            },
          ],
          initialValue: blockProps.id,
        }}
        item={{
          label: blockProps.label,
          required: true,
          form,
        }}
        element={{
          style: { maxWidth: "100%" },
          mode: "default",
          placeholder: `Select ${blockProps.label}`,
          size: "large",
          children: ssoConfig,
          onChange: setIdentityProviderId,
        }}
      />
    </Block>
  ) : (
    <DataBlock title={blockProps.label} value={blockProps.name} />
  );

IdentityProviderBlock.propTypes = {
  isEditMode: PropTypes.bool,
  blockProps: PropTypes.object,
  form: PropTypes.object,
  setIdentityProviderId: PropTypes.func,
};

export default IdentityProviderBlock;
