import MaskedInput from "antd-mask-input";
import PropTypes from "prop-types";

import { Form, Input } from "@core/ui-legacy";

import { formatPhone, parsePhone } from "../../../utils";
import { CITY, CONTACT_INFO, EMAIL, HOME_ADDRESS, PHONE, STATE, ZIP_CODE } from "../constants";
import { Block, RowBlock } from "./styledComponents";

const ContactInformationForm = ({ form, data }) => {
  const validatePhoneNumber = (rule, value, callback) => {
    // const regexp = /^[0-9]{10}$/g;
    const valuePhone = parsePhone(value);

    if (valuePhone) {
      callback();
    } else {
      callback("Please enter a phone number using numbers only");
    }
  };
  const validateZipCode = (rule, value, callback) => {
    const regexp = /^(\d{5}(-\d{4})?|[A-Za-z]\d[A-Za-z] \d[A-Za-z]\d)$/g;
    if (!value) {
      return callback("Zip code is required");
    }
    if (!regexp.test(value)) {
      return callback("Invalid ZIP Code format. Please fill a valid value.");
    }
    callback();
  };

  const onFocus = () => {
    if (!form.getFieldValue(PHONE))
      form.setFieldsValue({
        [PHONE]: formatPhone(data?.phoneNumbers?.[0]?.rawInput),
      });
  };

  return (
    <>
      <Block>
        <Form.Field
          as={MaskedInput}
          options={{
            id: PHONE,
            rules: [
              {
                required: true,
                validator: validatePhoneNumber,
              },
            ],
            initialValue: data?.phoneNumbers?.[0]?.rawInput
              ? formatPhone(data?.phoneNumbers?.[0]?.rawInput)
              : null,
          }}
          item={{
            label: "Mobile phone number",
            required: true,
            form,
          }}
          element={{
            mask: "(000) 000 0000",
            placeholder: "(123) 456 7890",
            onFocus,
            "data-testid": `${CONTACT_INFO}_${PHONE}`,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={Input}
          options={{
            id: EMAIL,
            rules: [
              {
                type: "email",
                required: true,
                message: "Please enter a valid email address",
              },
            ],
            initialValue: data?.[EMAIL],
          }}
          item={{
            label: "Personal email address",
            required: true,
            form,
          }}
          element={{
            placeholder: "email@example.com",
            size: "large",
            "data-testid": `${CONTACT_INFO}_${EMAIL}`,
          }}
        />
      </Block>
      <Block isDisabledWidth>
        <Form.Field
          as={Input}
          options={{
            id: HOME_ADDRESS,
            initialValue: data?.addresses?.[0]?.[HOME_ADDRESS].join(", "),
            rules: [
              {
                required: true,
                message: "Address is required",
              },
            ],
          }}
          item={{
            label: "Address",
            required: true,
            form,
          }}
          element={{
            placeholder: "Address",
            size: "large",
            "data-testid": `${CONTACT_INFO}_${HOME_ADDRESS}`,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={Input}
          options={{
            id: CITY,
            initialValue: data?.addresses?.[0]?.[CITY],
            rules: [
              {
                required: true,
                message: "City is required",
              },
            ],
          }}
          item={{
            label: "City",
            required: true,
            form,
          }}
          element={{
            placeholder: "City",
            size: "large",
            "data-testid": `${CONTACT_INFO}_${CITY}`,
          }}
        />
      </Block>
      <RowBlock className="address-fields">
        <Form.Field
          as={Input}
          options={{
            id: STATE,
            initialValue: data?.addresses?.[0]?.[STATE],
            rules: [
              {
                required: true,
                message: "State is required",
              },
            ],
          }}
          item={{
            label: "State",
            required: true,
            form,
          }}
          element={{
            placeholder: "State",
            size: "large",
            "data-testid": `${CONTACT_INFO}_${STATE}`,
          }}
        />
        <Form.Field
          as={Input}
          options={{
            id: ZIP_CODE,
            rules: [
              {
                validator: validateZipCode,
              },
            ],
            initialValue: data?.addresses?.[0]?.[ZIP_CODE],
          }}
          item={{
            label: "Zip code",
            required: true,
            form,
          }}
          element={{
            placeholder: "Zip code",
            size: "large",
            "data-testid": `${CONTACT_INFO}_${ZIP_CODE}`,
          }}
        />
      </RowBlock>
    </>
  );
};

ContactInformationForm.propTypes = {
  form: PropTypes.object,
  data: PropTypes.object,
};

export default ContactInformationForm;
