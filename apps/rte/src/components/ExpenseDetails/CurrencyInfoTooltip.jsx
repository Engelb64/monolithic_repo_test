import PropTypes from "prop-types";
import styled from "styled-components";

import { Col, FormattedNumber, Icon, Row, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { currencyConversionString } from "../../utils/expense";

const CurrencyInfoDiv = styled.div`
  min-width: 275px;
  font-size: 12px;
`;

const StyledIcon = styled(Icon)`
  color: ${Colors.monumental};
  margin-left: 0.25em;
`;

const BoldText = styled.p`
  font-weight: bold;
`;

const CurrencyInfoTooltip = ({ originatingCurrency, billingCurrency, exchangeRate }) => {
  const getTooltipTitle = () => (
    <CurrencyInfoDiv>
      <Row>
        <Col span={10}>
          <BoldText>Converted to</BoldText>
        </Col>
        <Col span={14}>
          <BoldText>
            <FormattedNumber
              value={billingCurrency.amountTotal}
              currencyCode={billingCurrency.name}
              options={{
                style: "currency",
                currencyDisplay: "narrowSymbol",
                suffix: billingCurrency.name,
              }}
            />
          </BoldText>
        </Col>
      </Row>
      <Row>
        <Col span={10}>
          <BoldText>Converted from</BoldText>
        </Col>
        <Col span={14}>
          <BoldText>
            <FormattedNumber
              value={originatingCurrency.amountTotal}
              currencyCode={originatingCurrency.name}
              options={{
                style: "currency",
                currencyDisplay: "narrowSymbol",
                suffix: originatingCurrency.name,
              }}
            />
          </BoldText>
        </Col>
      </Row>
      <Row>
        <Col span={10}>
          <BoldText>Exchange rate</BoldText>
        </Col>
        <Col span={14}>
          {currencyConversionString(originatingCurrency, exchangeRate, billingCurrency)}
        </Col>
      </Row>
    </CurrencyInfoDiv>
  );
  return (
    <Tooltip title={getTooltipTitle} placement="bottom">
      <StyledIcon type="info-circle" />
    </Tooltip>
  );
};

CurrencyInfoTooltip.propTypes = {
  exchangeRate: PropTypes.number,
  originatingCurrency: PropTypes.shape({
    name: PropTypes.string,
    amountRaw: PropTypes.number,
    amountTotal: PropTypes.number,
  }),
  billingCurrency: PropTypes.shape({
    name: PropTypes.string,
    amountRaw: PropTypes.number,
    amountTotal: PropTypes.number,
  }),
};

export default CurrencyInfoTooltip;
