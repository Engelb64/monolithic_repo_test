import { useEffect, useRef } from "react";
import MaskedInput from "antd-mask-input";
import PropTypes from "prop-types";

import { Form, Input } from "@core/ui-legacy";

import { EMAIL, FAMILY1, FORMAT, GIVEN, MIDDLE, PHONE } from "../constants";
import { Block } from "./styledComponents";

const EmergencyContactForm = ({ form, data, valuePhone, setValuePhone }) => {
  const inputRef = useRef();

  useEffect(() => {
    if (!valuePhone && inputRef.current) {
      inputRef.current.firstChild.focus();
    }
  }, [valuePhone]);

  const parse = (value) => value.replace(/\(|\)|_|\+|\s|-/g, "");

  const onChange = (e) => setValuePhone(parse(e.target.value));

  const onFocus = (e) => {
    if (!valuePhone) {
      form.setFieldsValue({ [PHONE]: e.target.value });
      if (e.target.value) setValuePhone(parse(e.target.value));
    }
  };

  const validatePhoneNumber = (rule, value, callback) => {
    if (!valuePhone) {
      callback("Please, set the phone number");
    } else if (valuePhone.length < 10) {
      callback("Phone number must be 10 characters");
    } else {
      callback();
    }
  };

  return (
    <>
      <Block>
        <Block.Value isDisabled>
          Please enter the information that matches the emergency contact (ex. full name, email)
        </Block.Value>
      </Block>
      <Block>
        <Form.Field
          as={Input}
          options={{
            id: GIVEN,
            rules: [
              {
                required: true,
                message: "Please fill the first name field",
              },
              {
                pattern: FORMAT,
                message:
                  "Please fill the field without special characters or leading/trailing spaces",
              },
            ],
            initialValue: data?.name?.given,
          }}
          item={{
            label: "First name",
            required: true,
            form,
          }}
          element={{
            autoFocus: true,
            placeholder: "Enter first name",
            size: "large",
            "data-testid": GIVEN,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={Input}
          options={{
            id: FAMILY1,
            rules: [
              {
                required: true,
                message: "Please fill the last name field",
              },
              {
                pattern: FORMAT,
                message:
                  "Please fill the field without special characters or leading/trailing spaces",
              },
            ],
            initialValue: data?.name?.family1,
          }}
          item={{
            label: "Last name",
            required: true,
            form,
          }}
          element={{
            placeholder: "Enter last name",
            size: "large",
            "data-testid": FAMILY1,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={Input}
          options={{
            id: MIDDLE,
            rules: [
              {
                pattern: FORMAT,
                message:
                  "Please fill the field without special characters or leading/trailing spaces",
              },
            ],
            initialValue: data?.name?.middle,
          }}
          item={{
            label: "Middle name",
            form,
          }}
          element={{
            placeholder: "Enter middle name",
            size: "large",
            "data-testid": MIDDLE,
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
            initialValue: data?.email,
          }}
          item={{
            label: "Email",
            form,
          }}
          element={{
            placeholder: "email@example.com",
            size: "large",
            "data-testid": EMAIL,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={MaskedInput}
          options={{
            id: PHONE,
            rules: [
              {
                validator: validatePhoneNumber,
              },
            ],
            initialValue: data?.phoneNumber?.rawInput,
          }}
          item={{
            label: "Phone",
            required: true,
            form,
          }}
          element={{
            ref: inputRef,
            mask: "(000) 000 0000",
            name: "phone",
            onChange,
            onFocus,
            "data-testid": PHONE,
          }}
        />
      </Block>
    </>
  );
};

EmergencyContactForm.propTypes = {
  form: PropTypes.object,
  data: PropTypes.object,
  valuePhone: PropTypes.string,
  setValuePhone: PropTypes.func,
};

export default EmergencyContactForm;
