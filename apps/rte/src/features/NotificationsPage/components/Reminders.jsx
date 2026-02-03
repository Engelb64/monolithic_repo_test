import PropTypes from "prop-types";
import styled from "styled-components";

import { Checkbox, Form, Heading, Radio } from "@core/ui-legacy";

import DataSelector from "../../../components/DataSelector";
import { GET_USERS_FOR_DROPDOWN } from "../../../services/graphql/queries";
import {
  CONTAINER_ID,
  DayOfWeekEnum,
  FrequencyEnum,
  NOTIFICATION_APR_REMINDERS_CBX,
  NOTIFICATION_APR_REMINDERS_DAYSOFWEEK,
  NOTIFICATION_APR_REMINDERS_FREQUENCY,
  NOTIFICATION_APR_REMINDERS_RECIPIENTS,
  NOTIFICATION_SUB_REMINDERS_CBX,
  NOTIFICATION_SUB_REMINDERS_DAYSOFWEEK,
  NOTIFICATION_SUB_REMINDERS_RECIPIENTS,
  NOTIFICATION_TYPES,
} from "../constants";
import { Body } from "../styledComponents";
import { BorderLessRow, RowStyled } from "./styledComponents";

const RadioGroup = Radio.Group;

const RadioStyled = styled(Radio)`
  display: block;
  margin-bottom: 0.25rem;
`;
const CheckBoxWrapper = styled.div`
  .ant-form-item {
    margin-bottom: 2px !important;
  }
`;
const RadioWrapperStyled = styled.div`
  .ant-form-item {
    margin-bottom: 0 !important;
  }
`;

export const Reminders = ({ form, onChangeForm, isChecked, disabled }) => {
  const renderFrequency = (type) => (
    <>
      <RadioStyled
        value={FrequencyEnum.weekly}
        data-testid={`NOTIFICATION_${type}_FREQUENCY_${FrequencyEnum.weekly}`}
      >
        Weekly
      </RadioStyled>
      <RadioStyled
        value={FrequencyEnum.lastWeekOfTheMonth}
        data-testid={`NOTIFICATION_${type}_FREQUENCY_${FrequencyEnum.lastWeekOfTheMonth}`}
      >
        Last week of the month
      </RadioStyled>
    </>
  );

  return (
    <Body>
      <Heading as="h4">Reminders</Heading>
      <Body.Text>
        Choose the days of the week and frequency for each type of reminder to be sent.
        <Body.Note>
          Example: When Tuesday, Friday and ‘Last week of the month’ are selected, reminders will be
          sent on Tuesday and Friday on the last week of the month.
        </Body.Note>
      </Body.Text>
      <CheckBoxWrapper>
        <Form.Field
          as={Checkbox}
          options={{
            id: "SUBMITTAL_REMINDERS-isEnabled",
            valuePropName: "checked",
          }}
          item={{
            form,
          }}
          element={{
            children: "Submittal reminders",
            onChange: onChangeForm,
            "data-testid": NOTIFICATION_SUB_REMINDERS_CBX,
            disabled,
          }}
        />
      </CheckBoxWrapper>
      <BorderLessRow disabled={!isChecked(NOTIFICATION_TYPES.SUBMITTAL_REMINDERS)}>
        <Form.Field
          as={DataSelector}
          options={{
            id: "SUBMITTAL_REMINDERS-daysOfWeek",
            validateTrigger: "onChange",
            rules: [
              {
                required: isChecked(NOTIFICATION_TYPES.SUBMITTAL_REMINDERS),
                message: "Required field",
              },
            ],
          }}
          item={{
            label: "Days of the week",
            required: true,
            form,
          }}
          element={{
            placeholder: "Choose days of the week",
            allowClear: true,
            size: "large",
            mode: "multiple",
            children: DayOfWeekEnum.map((label, index) => ({
              ID: index.toString(),
              label,
            })),
            parentId: CONTAINER_ID,
            selectAllMode: true,
            disabled: !isChecked(NOTIFICATION_TYPES.SUBMITTAL_REMINDERS) || disabled,
            autoFocus: false,
            optionValue: "label",
            optionKey: "ID",
            onChange: onChangeForm,
            "data-testid": NOTIFICATION_SUB_REMINDERS_DAYSOFWEEK,
          }}
        />
        <Body.Subtitle>Frequency*</Body.Subtitle>
        <RadioWrapperStyled>
          <Form.Field
            as={RadioGroup}
            options={{
              id: `${NOTIFICATION_TYPES.SUBMITTAL_REMINDERS}-frequency`,
              validateTrigger: "onChange",
              rules: [
                {
                  required: isChecked(NOTIFICATION_TYPES.SUBMITTAL_REMINDERS),
                  message: "Frequency is required",
                },
              ],
            }}
            item={{
              form,
            }}
            element={{
              children: renderFrequency(NOTIFICATION_TYPES.SUBMITTAL_REMINDERS),
              disabled: !isChecked(NOTIFICATION_TYPES.SUBMITTAL_REMINDERS) || disabled,
              onChange: onChangeForm,
              name: `${NOTIFICATION_TYPES.SUBMITTAL_REMINDERS}-frequency`,
            }}
          />
        </RadioWrapperStyled>
        <Form.Field
          as={DataSelector}
          options={{
            id: "SUBMITTAL_REMINDERS-recipientsWithFullName",
            validateTrigger: "onChange",
            rules: [
              {
                required: isChecked(NOTIFICATION_TYPES.SUBMITTAL_REMINDERS),
                message: "Recipients is required",
              },
            ],
          }}
          item={{
            label: "Send replies to",
            required: true,
            form,
          }}
          element={{
            placeholder: "Add recipients",
            allowClear: true,
            size: "large",
            mode: "multiple",
            query: GET_USERS_FOR_DROPDOWN,
            queryDataField: "simpleUsers",
            serverSearchKey: "prefix",
            optionValue: "fullName",
            parentId: CONTAINER_ID,
            disabled: !isChecked(NOTIFICATION_TYPES.SUBMITTAL_REMINDERS) || disabled,
            autoFocus: false,
            onChange: onChangeForm,
            "data-testid": NOTIFICATION_SUB_REMINDERS_RECIPIENTS,
            variables: {
              limit: 25,
              archived: false,
            },
            labelInValue: true,
          }}
        />
      </BorderLessRow>
      <CheckBoxWrapper>
        <Form.Field
          as={Checkbox}
          options={{
            id: "APPROVAL_REMINDERS-isEnabled",
            valuePropName: "checked",
          }}
          item={{
            form,
          }}
          element={{
            children: "Approval reminders",
            onChange: onChangeForm,
            "data-testid": NOTIFICATION_APR_REMINDERS_CBX,
            disabled,
          }}
        />
      </CheckBoxWrapper>
      <RowStyled disabled={!isChecked(NOTIFICATION_TYPES.APPROVAL_REMINDERS)}>
        <Form.Field
          as={DataSelector}
          options={{
            id: "APPROVAL_REMINDERS-daysOfWeek",
            validateTrigger: "onChange",
            rules: [
              {
                required: isChecked(NOTIFICATION_TYPES.APPROVAL_REMINDERS),
                message: "Required field",
              },
            ],
          }}
          item={{
            label: "Days of the week",
            required: true,
            form,
          }}
          element={{
            placeholder: "Choose days of the week",
            allowClear: true,
            size: "large",
            mode: "multiple",
            children: DayOfWeekEnum.map((label, index) => ({
              ID: index.toString(),
              label,
            })),
            parentId: CONTAINER_ID,
            selectAllMode: true,
            disabled: !isChecked(NOTIFICATION_TYPES.APPROVAL_REMINDERS) || disabled,
            autoFocus: false,
            optionValue: "label",
            optionKey: "ID",
            onChange: onChangeForm,
            "data-testid": NOTIFICATION_APR_REMINDERS_DAYSOFWEEK,
          }}
        />
        <Body.Subtitle>Frequency*</Body.Subtitle>
        <RadioWrapperStyled>
          <Form.Field
            as={RadioGroup}
            options={{
              id: `${NOTIFICATION_TYPES.APPROVAL_REMINDERS}-frequency`,
              validateTrigger: "onChange",
              rules: [
                {
                  required: isChecked(NOTIFICATION_TYPES.APPROVAL_REMINDERS),
                  message: "Frequency is required",
                },
              ],
            }}
            item={{
              form,
            }}
            element={{
              children: renderFrequency(NOTIFICATION_TYPES.APPROVAL_REMINDERS),
              disabled: !isChecked(NOTIFICATION_TYPES.APPROVAL_REMINDERS) || disabled,
              onChange: onChangeForm,
              "data-testid": NOTIFICATION_APR_REMINDERS_FREQUENCY,
              name: `${NOTIFICATION_TYPES.APPROVAL_REMINDERS}-frequency`,
            }}
          />
        </RadioWrapperStyled>
        <Form.Field
          as={DataSelector}
          options={{
            id: "APPROVAL_REMINDERS-recipientsWithFullName",
            validateTrigger: "onChange",
            rules: [
              {
                required: isChecked(NOTIFICATION_TYPES.APPROVAL_REMINDERS),
                message: "Recipients is required",
              },
            ],
          }}
          item={{
            label: "Send replies to",
            required: true,
            form,
          }}
          element={{
            placeholder: "Add recipients",
            allowClear: true,
            size: "large",
            mode: "multiple",
            query: GET_USERS_FOR_DROPDOWN,
            queryDataField: "simpleUsers",
            serverSearchKey: "prefix",
            optionValue: "fullName",
            parentId: CONTAINER_ID,
            disabled: !isChecked(NOTIFICATION_TYPES.APPROVAL_REMINDERS) || disabled,
            autoFocus: false,
            onChange: onChangeForm,
            "data-testid": NOTIFICATION_APR_REMINDERS_RECIPIENTS,
            variables: {
              limit: 25,
              archived: false,
            },
            labelInValue: true,
          }}
        />
      </RowStyled>
    </Body>
  );
};

Reminders.propTypes = {
  form: PropTypes.object,
  onChangeForm: PropTypes.func,
  isChecked: PropTypes.func,
  disabled: PropTypes.bool,
};
