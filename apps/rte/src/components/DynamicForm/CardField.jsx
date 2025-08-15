import { useContext, useState } from "react";
import _ from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { RoleCode } from "@core/access-checker";
import { Form, InputCurrencyNumber, Radio } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import DynamicFormContext from "../../common/DynamicFormContext";
import { validateCardLimitInput } from "../../utils";

const IndentedDiv = styled.div`
  margin-left: 1.5rem;
`;

const MessageText = styled.p`
  font-size: 0.75rem;
  color: ${Colors.monumental};
  margin-top: 0.625rem;
`;

const CardLimitInput = styled(InputCurrencyNumber)`
  width: 9.375rem !important;
`;

export const userTypeEnum = {
  user: "user",
  guest: "guest",
};

const RadioGroup = Radio.Group;

const CARD_LIMIT_ID = "cardLimit";

const CardField = ({ entity, field, authUser }) => {
  const { form, onChange } = useContext(DynamicFormContext);
  const { property, defaultValue } = field;

  const initialValue = _.get(entity, property, defaultValue);
  const userType = _.get(entity, "userType");
  const title =
    userType === userTypeEnum.user || authUser.roles.includes(RoleCode.FM)
      ? "Issue new CenterCard upon creation"
      : "Request new CenterCard upon creation";

  const [card, setCard] = useState(initialValue);

  const validateCardLimitInputIfIssueCard = (rule, value, callback) => {
    if (form.getFieldValue(property)) {
      validateCardLimitInput(rule, value, callback);
    }
    callback();
  };

  const getCardLimitSection = () => (
    <>
      <Radio value>{title}</Radio>
      <IndentedDiv>
        <MessageText>
          User will be sent a new CenterCard and can activate and spend on card once obtained
        </MessageText>
        <Form.Field
          {...{
            as: CardLimitInput,
            options: {
              id: CARD_LIMIT_ID,
              rules: [
                {
                  required: !!card,
                  validator: validateCardLimitInputIfIssueCard,
                },
              ],
            },
            item: {
              label: "Monthly card limit",
              form,
            },
            element: {
              size: "large",
              disabled: !card,
            },
          }}
        />
      </IndentedDiv>
      <Radio
        {...{
          value: false,
        }}
      >
        Issue card later
      </Radio>
    </>
  );

  return (
    <Form.Field
      {...{
        as: RadioGroup,
        options: {
          id: property,
          initialValue,
        },
        item: {
          form,
        },
        element: {
          children: getCardLimitSection(),
          onChange: (e) => {
            onChange(field, { [property]: e.target.value });
            setCard(e.target.value);
            form.resetFields([CARD_LIMIT_ID]);
          },
        },
      }}
    />
  );
};

CardField.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
  authUser: PropTypes.object,
};

export default withAuthUser(CardField);
