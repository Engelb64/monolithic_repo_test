import { type FC, type ReactElement } from "react";
import _ from "lodash";
import { useQuery } from "react-apollo";

import { ConditionOperator } from "@core/rule-builder";
import { Divider, Spin } from "@core/ui-legacy";

import ComponentError from "../../components/ComponentError";
import { GET_POLICY_RULE_GROUP } from "../../services/graphql/queries";
import { SmallTitle, SubText } from "../TravelPolicy/styledComponents";
import {
  PolicyTypes,
  type TravelPolicyRecord,
  type TravelPolicyRuleGroup,
} from "../TravelPolicy/types";
import {
  Content,
  PolicySection,
  SmallTitleValue,
  SubTitle,
  SubTitleWrap,
} from "./styledComponents";

type ExternalPolicyI = {
  policy: TravelPolicyRecord;
};

type TravelPolicyRuleGroupResponseI = {
  data: {
    travelPolicyRuleGroup: TravelPolicyRuleGroup[];
  };
  error: any;
  loading: boolean;
};

export const ExternalPolicy: FC<ExternalPolicyI> = ({ policy }): ReactElement => {
  const { data, loading, error } = useQuery(GET_POLICY_RULE_GROUP, {
    variables: {
      policyID: policy.ID,
    },
    fetchPolicy: "network-only",
  }) as TravelPolicyRuleGroupResponseI;

  const getClassNameByClassLevel = (classLevel: number): string => {
    const map = {
      0: "N/A",
      1: "Economy",
      2: "Premium Economy",
      3: "Business",
      4: "First",
    };
    if (!map[classLevel]) {
      return "N/A";
    }
    return map[classLevel];
  };

  const renderFlightBlock = () => {
    const airfare = data.travelPolicyRuleGroup.find((item) => item.type === PolicyTypes.flightType);
    const maxPriceRule = airfare?.rules.find(
      (rule) => rule.description === "Max price of flight booking",
    );
    const maxPriceValue = maxPriceRule?.conditions[0]?.value
      ? maxPriceRule.conditions[0].value / 100
      : null;
    const renderValuePrice = maxPriceValue ? `$${maxPriceValue}` : "N/A";

    const domesticRule = airfare?.rules.find(
      (rule) => rule.description === "Highest cabin that can be booked for domestic flight",
    );
    const domesticValue = domesticRule?.conditions?.find((c) =>
      c.property.includes("cabinClassLevel"),
    )?.value;
    const renderedDomesticValue = getClassNameByClassLevel(domesticValue);

    const internationalRule = airfare?.rules.find(
      (rule) => rule.description === "Highest cabin that can be booked for international flight",
    );
    const internationalValue = internationalRule?.conditions?.find((c) =>
      c.property.includes("cabinClassLevel"),
    )?.value;
    const renderedInternationalValue = getClassNameByClassLevel(internationalValue);

    const overNightRule = airfare?.rules.find(
      (rule) => rule.description === "Highest cabin that can be booked for overnight flight",
    );
    const overNightValue = overNightRule?.conditions?.find((c) =>
      c.property.includes("cabinClassLevel"),
    )?.value;
    const renderedOverNightValue = getClassNameByClassLevel(overNightValue);

    const windowRule = airfare?.rules.find((rule) => rule.description === "Advance Booking Window");
    const windowValue = windowRule?.conditions?.find(
      (condition) => condition.operator === ConditionOperator.LTE,
    )?.value;
    const renderWindow = windowValue ? `${windowValue} days` : "N/A";
    return (
      <PolicySection>
        <SubTitle>Flight</SubTitle>
        <SubTitleWrap>
          <SmallTitle>Maximum price per booking</SmallTitle>
          <SmallTitleValue>{renderValuePrice}</SmallTitleValue>
        </SubTitleWrap>
        <SubText>Flights above the price would be marked out of policy.</SubText>
        <Divider />
        <SubTitleWrap>
          <SmallTitle>Highest cabin class - Domestic flights</SmallTitle>
          <SmallTitleValue>{renderedDomesticValue}</SmallTitleValue>
        </SubTitleWrap>
        <SubText>Domestic flights above this class would be marked out of policy.</SubText>
        <Divider />
        <SubTitleWrap>
          <SmallTitle>Highest cabin class - International flights</SmallTitle>
          <SmallTitleValue>{renderedInternationalValue}</SmallTitleValue>
        </SubTitleWrap>
        <SubText>International flights above this class would be marked out of policy.</SubText>
        <Divider />
        <SubTitleWrap>
          <SmallTitle>Highest cabin class - Overnight</SmallTitle>
          <SmallTitleValue>{renderedOverNightValue}</SmallTitleValue>
        </SubTitleWrap>
        <SubText>Overnight flights above this class would be marked out of policy.</SubText>
        <Divider />
        <SubTitleWrap>
          <SmallTitle>Booking window</SmallTitle>
          <SmallTitleValue>{renderWindow}</SmallTitleValue>
        </SubTitleWrap>
        <SubText>Number of days before departure a flight becomes out of policy.</SubText>
      </PolicySection>
    );
  };
  const renderLodgingBlock = () => {
    const hotel = data.travelPolicyRuleGroup.find((item) => item.type === PolicyTypes.lodgingType);
    const maxPriceRule = hotel?.rules.find(
      (rule) => rule.description === "Max price of a hotel booking",
    );
    const maxPriceValue = maxPriceRule?.conditions[0]?.value
      ? maxPriceRule.conditions[0].value / 100
      : null;
    const renderValuePrice = maxPriceValue ? `$${maxPriceValue}` : "N/A";
    return (
      <PolicySection>
        <SubTitle>Lodging</SubTitle>
        <SubTitleWrap>
          <SmallTitle>Maximum average price per night</SmallTitle>
          <SmallTitleValue>{renderValuePrice}</SmallTitleValue>
        </SubTitleWrap>
        <SubText>
          If the average nightly rate is above this price, booking would be marked out of policy.
        </SubText>
      </PolicySection>
    );
  };
  const renderCarRentalBlock = () => {
    const car = data.travelPolicyRuleGroup.find((item) => item.type === PolicyTypes.carType);
    const maxPriceRule = car?.rules.find(
      (rule) => rule.description === "Max car price per number of days",
    );
    const maxPriceValue = maxPriceRule?.conditions[0]?.value
      ? maxPriceRule.conditions[0].value / 100
      : null;
    const renderValuePrice = maxPriceValue ? `$${maxPriceValue}` : "N/A";
    const allowedTypesRules = car?.rules.find((rule) => rule.description === "Allowed Car Types");
    const allowedTypesRule = allowedTypesRules?.conditions?.find(
      (c) => c.operator === ConditionOperator.NOF,
    );
    const types = allowedTypesRule?.value ? JSON.parse(allowedTypesRule?.value) : [];
    const modifiedTypes = types?.map((type) => _.capitalize(type)).join(", ") || "N/A";
    return (
      <PolicySection>
        <SubTitle>Car Rental</SubTitle>
        <SubTitleWrap>
          <SmallTitle>Maximum price per day</SmallTitle>
          <SmallTitleValue>{renderValuePrice}</SmallTitleValue>
        </SubTitleWrap>
        <SubText>
          Rental with the average daily rate above this price would be marked out of policy.
        </SubText>
        <Divider />
        <SubTitleWrap>
          <SmallTitle>Allowed car categories</SmallTitle>
          <SmallTitleValue>{modifiedTypes}</SmallTitleValue>
        </SubTitleWrap>
        <SubText>The types of cars that are in policy.</SubText>
      </PolicySection>
    );
  };

  if (error) {
    return <ComponentError size="large" />;
  }

  return (
    <Spin spinning={loading}>
      <Content>
        {data?.travelPolicyRuleGroup ? (
          <>
            {renderFlightBlock()}
            {renderLodgingBlock()}
            {renderCarRentalBlock()}
          </>
        ) : null}
      </Content>
    </Spin>
  );
};
