import { useMemo } from "react";
import { capitalize } from "lodash";
import moment from "moment";
import PropTypes from "prop-types";

import { DatePicker, Form, Input } from "@core/ui-legacy";

import DataSelector from "../../../components/DataSelector";
import {
  DATE_FORMAT,
  DATE_FORMAT_SERVER,
  DOB,
  FAMILY1,
  FAMILY2,
  FORMAT,
  GENDER,
  GENDERS_MAP,
  GIVEN,
  MIDDLE,
  TITLE,
} from "../constants";
import { Block } from "./styledComponents";

const TravelInfoForm = ({ form, data }) => {
  const getGenders = useMemo(() => Object.keys(GENDERS_MAP), []);

  const getTitles = useMemo(() => [...GENDERS_MAP.Female, ...GENDERS_MAP.Male], []);

  return (
    <>
      <Block isDisabled>
        <Block.Value isDisabled>
          Please enter the information that matches the travel documents (ex. passport, DL)
        </Block.Value>
      </Block>
      <Block>
        <Form.Field
          as={DataSelector}
          options={{
            id: TITLE,
            rules: [
              {
                required: true,
                message: "Title is required",
              },
              {
                validator: (rule, value, callback) => {
                  const genderValue = capitalize(form.getFieldValue(GENDER) || data?.gender);
                  if (genderValue && !GENDERS_MAP[genderValue]?.includes(capitalize(value))) {
                    callback("Please select the right title");
                  } else {
                    callback();
                  }
                },
              },
            ],
            initialValue: getTitles.includes(capitalize(data?.title)) ? data?.title : "",
          }}
          item={{
            label: "Title",
            required: true,
            form,
          }}
          element={{
            placeholder: "Title",
            size: "large",
            children: getTitles.map((el) => ({
              ID: el.toUpperCase(),
              name: `${el}.`,
            })),
            "data-testid": TITLE,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={Input}
          options={{
            id: GIVEN,
            rules: [
              {
                required: true,
                message: "First name is required",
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
            placeholder: "First name",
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
                message: "Last name is required",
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
            placeholder: "Last name",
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
            initialValue: data?.name?.middle,
            rules: [
              {
                pattern: FORMAT,
                message:
                  "Please fill the field without special characters or leading/trailing spaces",
              },
            ],
          }}
          item={{
            label: "Middle name",
            form,
          }}
          element={{
            placeholder: "Middle name",
            size: "large",
            "data-testid": MIDDLE,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={Input}
          options={{
            id: FAMILY2,
            initialValue: data?.name?.family2,
            rules: [
              {
                pattern: FORMAT,
                message:
                  "Please fill the field without special characters or leading/trailing spaces",
              },
            ],
          }}
          item={{
            label: "Suffix",
            form,
          }}
          element={{
            placeholder: "Suffix",
            size: "large",
            "data-testid": FAMILY2,
          }}
        />
      </Block>
      <Block data-private>
        <Form.Field
          as={DatePicker}
          options={{
            id: DOB,
            rules: [
              {
                required: true,
                message: "Date of birth is required",
              },
            ],
            initialValue: data?.dob?.iso8601 && moment(data?.dob?.iso8601, DATE_FORMAT_SERVER),
          }}
          item={{
            label: "Date of birth",
            required: true,
            form,
          }}
          element={{
            placeholder: DATE_FORMAT,
            size: "large",
            "data-testid": DOB,
            format: DATE_FORMAT,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={DataSelector}
          options={{
            id: GENDER,
            rules: [
              {
                required: true,
                message: "Gender is required",
              },
              {
                validator: (rule, value, callback) => {
                  const titleValue = capitalize(form.getFieldValue(TITLE) || data?.title);
                  if (titleValue && !GENDERS_MAP[capitalize(value)]?.includes(titleValue)) {
                    callback("Please select the right gender");
                  } else {
                    callback();
                  }
                },
              },
            ],
            initialValue: getGenders.includes(capitalize(data?.gender)) ? data?.gender : "",
          }}
          item={{
            label: "Gender",
            required: true,
            form,
          }}
          element={{
            placeholder: "Select gender",
            size: "large",
            children: getGenders.map((el) => ({
              ID: el.toUpperCase(),
              name: el,
            })),
            "data-testid": GENDER,
          }}
        />
      </Block>
    </>
  );
};

TravelInfoForm.propTypes = {
  form: PropTypes.object,
  data: PropTypes.object,
};

export default TravelInfoForm;
