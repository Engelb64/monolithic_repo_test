import PropTypes from "prop-types";

import { Form, Input } from "@core/ui-legacy";

import DataBlock from "../DataBlock";
import { Block } from "../styledComponents";

// eslint-disable-next-line consistent-return
const validateAllowedDomains = (rule, value, callback) => {
  if (!value) {
    return callback("Enter at least one allowed domain");
  }

  const domains = value
    .split(",")
    .map((domain) => domain.trim().toLowerCase())
    .filter(Boolean);

  if (domains.length === 0) {
    return callback("Enter at least one allowed domain");
  }

  // eslint-disable-next-line no-restricted-syntax
  for (const domain of domains) {
    if (!/^([\w-]+\.)+[\w-]{2,20}$/.test(domain)) {
      return callback(`${domain} is invalid`);
    }

    if (["gmail.com", "yahoo.com", "hotmail.com", "outlook.com"].includes(domain)) {
      return callback(`${domain} is not allowed`);
    }
  }
  callback();
};
const AllowedDomainsBlock = ({ isEditMode, form, blockProps, allowedDomains }) =>
  isEditMode ? (
    <Block>
      <Form.Field
        as={Input}
        options={{
          id: "allowedDomains",
          rules: [
            {
              validator: validateAllowedDomains,
            },
          ],
          initialValue: allowedDomains,
        }}
        item={{
          label: blockProps.label,
          required: true,
          form,
        }}
        element={{
          placeholder: "your.org.domain,your.org.domain2",
          size: "large",
        }}
      />
    </Block>
  ) : (
    <DataBlock title={blockProps.label} value={allowedDomains} />
  );

AllowedDomainsBlock.propTypes = {
  isEditMode: PropTypes.bool,
  form: PropTypes.object,
  blockProps: PropTypes.object,
  allowedDomains: PropTypes.string,
};

export default AllowedDomainsBlock;
