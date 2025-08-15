import PropTypes from "prop-types";
import styled from "styled-components";
import media from "styled-media-query";

import { Button, Form, Heading, Radio, Select, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const DescriptionHeading = styled(Heading)`
  color: ${Colors.monumental};
`;

const DescriptionBody = styled.span`
  color: ${Colors.monumental};
  font-size: 1rem;
`;

const RadioGroupStyled = styled(Radio.Group)`
  margin-top: 0.25rem;

  label:nth-child(2) {
    margin-bottom: 0.25rem;
  }

  .ant-radio-wrapper {
    white-space: normal;
  }
`;

const RadioStyled = styled(Radio)`
  display: inline;

  .ant-radio-disabled {
    .ant-radio-inner {
      background-color: ${Colors.white};
    }

    + span {
      color: ${Colors.monumental};
      line-height: 1rem;
    }
  }

  span {
    line-height: 1rem;
  }
`;

const RadioSubtext = styled.span`
  color: ${({ disabled }) => (disabled ? Colors.monumental : Colors.midnight)};
  padding-left: 1.5rem;
  font-size: 0.75rem;
  font-style: normal;
  font-weight: 350;
  line-height: 1rem;
`;

const RadioLabel = styled.div`
  margin-top: 0.5rem;
  display: flex;
  flex-direction: column;
  line-height: 1.5rem;

  > div {
    padding-left: 1.5rem;
  }

  .ant-form-item {
    padding-bottom: 0;
  }
`;

const SubOptions = styled.div`
  margin-top: 0.5rem;

  ${RadioGroupStyled} {
    margin-top: 0;
  }
`;

const DirectPolicyDisabledMessage = styled.div`
  font-size: 0.75rem;
  ${media.lessThan("small")`
    margin-left: 0;
  `};
`;

export const CADENCE_DAILY = "daily";
export const CADENCE_WEEKLY = "weekly";
export const CADENCE_SEMI_MONTHLY = "semiMonthly";
export const CADENCE_MONTHLY = "monthly";

// The backend uses a bit field to determine on which day(s) of the week transfers
// should occur. The most significant bit is Sunday, the least significant is Saturday.
// Below are the day of the week constants, defined in binary for illustrative purposes.
export const DAY_SUN = 0b1000000; //  64
export const DAY_MON = 0b0100000; //  32
export const DAY_TUE = 0b0010000; //  16
export const DAY_WED = 0b0001000; //   8
export const DAY_THU = 0b0000100; //   4
export const DAY_FRI = 0b0000010; //   2
export const DAY_SAT = 0b0000001; //   1

export const SEMI_FIRST = "firstAndFifteenth";
export const SEMI_LAST = "fifteenthAndLast";

export const MONTHLY_MAX = 31; // largest month value
export const MONTHLY_MIN = 28; // smallest month value which could be the last day

export const weeklyOptions = [
  { label: "Sunday", value: DAY_SUN },
  { label: "Monday", value: DAY_MON },
  { label: "Tuesday", value: DAY_TUE },
  { label: "Wednesday", value: DAY_WED },
  { label: "Thursday", value: DAY_THU },
  { label: "Friday", value: DAY_FRI },
  { label: "Saturday", value: DAY_SAT },
];

export const decorateNumber = (num) => {
  // exceptions
  if (num === 11) return "11th";
  if (num === 12) return "12th";
  if (num === 13) return "13th";

  switch (num % 10) {
    case 1:
      return `${num}st`;
    case 2:
      return `${num}nd`;
    case 3:
      return `${num}rd`;
    default:
      return `${num}th`;
  }
};

export const monthlyOptions = Array.from({ length: MONTHLY_MAX })
  .fill()
  .map((_, num) => ({
    label: decorateNumber(num + 1),
    value: num + 1,
  }));

const ReimbursementPolicyForm = ({
  cadenceDescription,
  form,
  handleReimbursementPolicyChange,
  hasVerifiedBankAccount,
  loading,
  monthlyValue,
  reimbursementCadence,
  selectedPolicy,
  semiMonthlyValue,
  setMonthlyValue,
  setReimbursementCadence,
  setSemiMonthlyValue,
  setSelectedPolicy,
  isDailyScheduleAllowed,
  isDirectPolicyEnabled,
  isPaymentScheduleUpdated,
  setIsReimbursementPolicyChangeModalOpen,
  setWeeklyValue,
  weeklyValue,
}) => {
  const isUpdateDisabled = () => {
    if (selectedPolicy !== isDirectPolicyEnabled) return false;
    if (selectedPolicy && isPaymentScheduleUpdated) return false;
    return true;
  };

  const getRadioChangeHandler = (setter) => (e) => setter(e.target.value);
  const getSelectChangeHandler = (setter) => (val) => setter(val);
  const renderSelectOptions = (values) =>
    values.map(({ label, value }) => (
      <Select.Option key={value} value={value}>
        {label}
      </Select.Option>
    ));

  const renderDescription = () => (
    <>
      <DescriptionHeading as="h6">Description</DescriptionHeading>
      <DescriptionBody>{cadenceDescription}</DescriptionBody>
    </>
  );

  const renderSemiMonthlyOptions = () => (
    <>
      <RadioLabel>
        <RadioStyled value={SEMI_FIRST}>1st and 15th days of each month</RadioStyled>
      </RadioLabel>
      <RadioLabel>
        <RadioStyled value={SEMI_LAST}>15th and last days of each month</RadioStyled>
      </RadioLabel>
    </>
  );

  const renderFrequencyOptions = () => (
    <RadioGroupStyled
      value={reimbursementCadence}
      onChange={getRadioChangeHandler(setReimbursementCadence)}
    >
      <Heading as="h6">Frequency</Heading>
      {isDailyScheduleAllowed && (
        <RadioLabel>
          <RadioStyled value={CADENCE_DAILY}>Daily</RadioStyled>
          <RadioSubtext>Transfers occur daily at the end of the day: 2PM CST</RadioSubtext>
        </RadioLabel>
      )}
      <RadioLabel>
        <RadioStyled value={CADENCE_WEEKLY}>Weekly</RadioStyled>
        <RadioSubtext>
          Transfers occur weekly on the chosen day of the week.
          {reimbursementCadence === CADENCE_WEEKLY && (
            <SubOptions>
              <>
                <Heading as="h6">Day of the week</Heading>
                <Form.Field
                  as={Select}
                  item={{ form }}
                  options={{
                    id: "weeklyValue",
                    initialValue: weeklyValue,
                    rules: [
                      {
                        required: true,
                        message: "Please select a day of the week",
                      },
                    ],
                  }}
                  element={{
                    onChange: getSelectChangeHandler(setWeeklyValue),
                    children: renderSelectOptions(weeklyOptions),
                    placeholder: "Choose day of the week",
                  }}
                />
                {renderDescription()}
              </>
            </SubOptions>
          )}
        </RadioSubtext>
      </RadioLabel>
      <RadioLabel>
        <RadioStyled value={CADENCE_SEMI_MONTHLY}>Semi-monthly</RadioStyled>
        <RadioSubtext>
          Transfers occur semi-monthly on the chosen days of the month.
          {reimbursementCadence === CADENCE_SEMI_MONTHLY && (
            <SubOptions>
              <Heading as="h6">Options</Heading>
              <Form.Field
                as={RadioGroupStyled}
                item={{ form }}
                options={{
                  id: "semiMonthlyValue",
                  initialValue: semiMonthlyValue,
                }}
                element={{
                  children: renderSemiMonthlyOptions(),
                  onChange: getRadioChangeHandler(setSemiMonthlyValue),
                }}
              />
              {renderDescription()}
            </SubOptions>
          )}
        </RadioSubtext>
      </RadioLabel>
      <RadioLabel>
        <RadioStyled value={CADENCE_MONTHLY}>Monthly</RadioStyled>
        <RadioSubtext>
          Transfers occur monthly on the chosen day of the month.
          {reimbursementCadence === CADENCE_MONTHLY && (
            <SubOptions>
              <Heading as="h6">Day of the month</Heading>
              <Form.Field
                as={Select}
                item={{ form }}
                options={{
                  id: "monthlyValue",
                  initialValue: monthlyValue,
                  rules: [
                    {
                      required: true,
                      message: "Please select a day of the month",
                    },
                  ],
                }}
                element={{
                  children: renderSelectOptions(monthlyOptions),
                  onChange: getSelectChangeHandler(setMonthlyValue),
                  placeholder: "Choose day of the month",
                }}
              />
              {renderDescription()}
            </SubOptions>
          )}
        </RadioSubtext>
      </RadioLabel>
    </RadioGroupStyled>
  );

  const renderDirectRadio = (enabled) => (
    <RadioLabel>
      <Tooltip
        placement="topLeft"
        title={
          !hasVerifiedBankAccount && (
            <DirectPolicyDisabledMessage>
              A bank account must be verified before enabling the direct policy.
            </DirectPolicyDisabledMessage>
          )
        }
        align={{ offset: [-12, 0] }}
      >
        <RadioStyled value id="direct-reimbursement-option-input" disabled={!enabled}>
          Direct
        </RadioStyled>
      </Tooltip>
      <RadioSubtext disabled={!enabled}>
        Approved out of pocket expenses are reimbursed via ACH direct deposits through Center.
      </RadioSubtext>
      {selectedPolicy && (
        <Form.Field
          as={RadioGroupStyled}
          item={{ form }}
          options={{
            id: "directReimbursementCadence",
            initialValue: reimbursementCadence,
          }}
          element={{
            children: renderFrequencyOptions(),
            onChange: getRadioChangeHandler(setReimbursementCadence),
          }}
        />
      )}
    </RadioLabel>
  );

  const renderPolicyOptions = () => (
    <>
      <RadioLabel>
        <RadioStyled value={false} id="indirect-reimbursement-option-input">
          Indirect
        </RadioStyled>
        <RadioSubtext>
          Out of pocket expenses will not be reimbursed by way of an ACH transfer through Center.
        </RadioSubtext>
      </RadioLabel>

      {hasVerifiedBankAccount ? renderDirectRadio(true) : <>{renderDirectRadio(false)}</>}
    </>
  );

  return (
    <>
      <Form>
        <Heading as="h6">Policy type</Heading>
        <Form.Field
          as={RadioGroupStyled}
          item={{ form }}
          options={{
            id: "reimbursementPolicy",
            initialValue: selectedPolicy,
          }}
          element={{
            onChange: getRadioChangeHandler(setSelectedPolicy),
            children: renderPolicyOptions(),
          }}
        />
      </Form>
      <Button
        id="update-policy-btn"
        key="update-policy-btn"
        size="large"
        onClick={() => {
          form.validateFields((err) => {
            if (!err) {
              // If there is a policy change, the user should be presented with a modal explaining
              // the change to them first...
              if (selectedPolicy === isDirectPolicyEnabled) {
                // ...otherwise, if it's just a change to the direct policy settings, the user doesn't
                // need to go through the modal.
                handleReimbursementPolicyChange();
              } else {
                setIsReimbursementPolicyChangeModalOpen(true);
              }
            }
          });
        }}
        disabled={loading || isUpdateDisabled()}
        type="primary"
      >
        Update
      </Button>
    </>
  );
};

ReimbursementPolicyForm.propTypes = {
  cadenceDescription: PropTypes.string.isRequired,
  form: PropTypes.object.isRequired,
  handleReimbursementPolicyChange: PropTypes.func.isRequired,
  hasVerifiedBankAccount: PropTypes.bool.isRequired,
  loading: PropTypes.bool.isRequired,
  monthlyValue: PropTypes.number,
  reimbursementCadence: PropTypes.string.isRequired,
  semiMonthlyValue: PropTypes.string.isRequired,
  isDailyScheduleAllowed: PropTypes.bool.isRequired,
  isDirectPolicyEnabled: PropTypes.bool.isRequired,
  isPaymentScheduleUpdated: PropTypes.bool.isRequired,
  setIsReimbursementPolicyChangeModalOpen: PropTypes.func.isRequired,
  selectedPolicy: PropTypes.bool.isRequired,
  setMonthlyValue: PropTypes.func.isRequired,
  setReimbursementCadence: PropTypes.func.isRequired,
  setSemiMonthlyValue: PropTypes.func.isRequired,
  setSelectedPolicy: PropTypes.func.isRequired,
  setWeeklyValue: PropTypes.func.isRequired,
  weeklyValue: PropTypes.number,
};

export default Form.create({})(ReimbursementPolicyForm);
