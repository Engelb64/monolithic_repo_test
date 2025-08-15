import { useEffect } from "react";
import moment from "moment";
import PropTypes from "prop-types";

import { DatePicker, Form, Input } from "@core/ui-legacy";

import DataSelector from "../../../components/DataSelector";
import {
  DATE_FORMAT,
  DATE_FORMAT_SERVER,
  DOC_ID,
  EXPIRY_DATE,
  ISSUE_COUNTRY,
  ISSUED_DATE,
  KNOWN_TRAVELER_NUMBER,
  NATIONALITY_COUNTRY,
  REDRESS_NUMBER,
} from "../constants";
import { Block, DataBlock } from "./styledComponents";

const TravelDocumentsForm = ({ form, data, countries }) => {
  const isDocRequired =
    !!form.getFieldsValue()?.nationalityCountry ||
    !!form.getFieldsValue()?.issuedDate ||
    !!form.getFieldsValue()?.expiryDate ||
    !!form.getFieldsValue()?.redressNumber ||
    (!!form.getFieldsValue()?.issueCountry && !form.getFieldsValue()?.knownTravelerNumber);

  const isFieldsRequired = !!form.getFieldsValue()?.docId;
  const isIssueCountryRequired = !!form.getFieldsValue()?.knownTravelerNumber || isFieldsRequired;

  useEffect(
    () => {
      if (!isFieldsRequired) {
        form.validateFields();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isFieldsRequired],
  );

  const disabledDate = (current) =>
    // Can not select days in the future
    current && current > moment().endOf("day");

  return (
    <>
      <Block isDisabled>
        <Block.Value isDisabled>
          Please enter the information that matches the travel documents (ex. passport)
        </Block.Value>
      </Block>
      <Block>
        <Form.Field
          as={Input}
          options={{
            id: DOC_ID,
            rules: [
              {
                required: isDocRequired,
                message: "Please enter the passport number",
              },
            ],
            initialValue: data?.passport?.docId,
          }}
          item={{
            label: "Passport number",
            required: isDocRequired,
            form,
          }}
          element={{
            autoFocus: true,
            placeholder: "Enter passport",
            size: "large",
            "data-testid": DOC_ID,
            "data-private": true,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={DataSelector}
          options={{
            id: ISSUE_COUNTRY,
            rules: [
              {
                required: isIssueCountryRequired,
                message: "Please select the passport issuing country",
              },
            ],
            initialValue: data?.passport?.issueCountry || data?.ktn?.issueCountry,
          }}
          item={{
            label: "Passport issuing country",
            required: isIssueCountryRequired,
            form,
          }}
          element={{
            placeholder: "Select country",
            size: "large",
            children: countries,
            "data-testid": ISSUE_COUNTRY,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={DataSelector}
          options={{
            id: NATIONALITY_COUNTRY,
            rules: [
              {
                required: isFieldsRequired,
                message: "Please select the nationality",
              },
            ],
            initialValue: data?.passport?.nationalityCountry,
          }}
          item={{
            label: "Nationality",
            required: isFieldsRequired,
            form,
          }}
          element={{
            placeholder: "Select nationality",
            size: "large",
            children: countries,
            "data-testid": NATIONALITY_COUNTRY,
          }}
        />
      </Block>
      <DataBlock>
        <Block>
          <Form.Field
            as={DatePicker}
            options={{
              id: ISSUED_DATE,
              rules: [
                {
                  validator: (rule, value, callback) => {
                    if (!value && isFieldsRequired) {
                      callback("Please select the passport issue date");
                    } else if (
                      new Date(value).getTime() >=
                      new Date(form.getFieldValue(EXPIRY_DATE)).getTime()
                    ) {
                      callback("The Issue date greater than Expiry date");
                    } else if (new Date(value).getTime() > Date.now()) {
                      callback("The Issue date greater than Current date");
                    } else {
                      callback();
                    }
                  },
                },
              ],
              initialValue:
                data?.passport?.issuedDate?.iso8601 &&
                moment(data?.passport?.issuedDate?.iso8601, DATE_FORMAT_SERVER),
            }}
            item={{
              label: "Passport issue date",
              required: isFieldsRequired,
              form,
            }}
            element={{
              placeholder: DATE_FORMAT,
              size: "large",
              "data-testid": ISSUED_DATE,
              format: DATE_FORMAT,
              onBlur: () => {
                if (isFieldsRequired) form.validateFields();
              },
              disabledDate,
            }}
          />
        </Block>
        <Block>
          <Form.Field
            as={DatePicker}
            options={{
              id: EXPIRY_DATE,
              rules: [
                {
                  validator: (rule, value, callback) => {
                    if (!value && isFieldsRequired) {
                      callback("Please select the passport expiry date");
                    } else if (
                      new Date(value).getTime() <=
                      new Date(form.getFieldValue(ISSUED_DATE)).getTime()
                    ) {
                      callback("The Expiry date later than Issue date");
                    } else {
                      callback();
                    }
                  },
                },
              ],
              initialValue:
                data?.passport?.expiryDate?.iso8601 &&
                moment(data?.passport?.expiryDate?.iso8601, DATE_FORMAT_SERVER),
            }}
            item={{
              label: "Passport expiry date",
              required: isFieldsRequired,
              form,
            }}
            element={{
              placeholder: DATE_FORMAT,
              size: "large",
              "data-testid": EXPIRY_DATE,
              format: DATE_FORMAT,
              onBlur: () => {
                if (isFieldsRequired) form.validateFields();
              },
            }}
          />
        </Block>
      </DataBlock>
      <Block>
        <Form.Field
          as={Input}
          options={{
            id: KNOWN_TRAVELER_NUMBER,
            initialValue: data?.ktn?.number,
          }}
          item={{
            label: "Known traveler number",
            required: false,
            form,
          }}
          element={{
            placeholder: "Enter traveler number",
            size: "large",
            "data-testid": KNOWN_TRAVELER_NUMBER,
            "data-private": true,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={Input}
          options={{
            id: REDRESS_NUMBER,
            initialValue: data?.redress?.number,
          }}
          item={{
            label: "Redress number",
            required: false,
            form,
          }}
          element={{
            placeholder: "Enter redress number",
            size: "large",
            "data-testid": REDRESS_NUMBER,
          }}
        />
      </Block>
    </>
  );
};

TravelDocumentsForm.propTypes = {
  form: PropTypes.object,
  data: PropTypes.object,
  countries: PropTypes.array,
};

export default TravelDocumentsForm;
