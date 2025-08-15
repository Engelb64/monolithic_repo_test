import { PureComponent } from "react";
import { propType } from "graphql-anywhere";
import gql from "graphql-tag";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import MediaQuery from "react-responsive";
import styled from "styled-components";

import { Card, Col, Divider, FormattedNumber, Inline, KPI, Row } from "@core/ui-legacy";

import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import ComponentError from "../ComponentError";
import Section from "../Section";

const { MOBILE } = MQBreakPoints;
const LABELS = {
  AVAILABLE_BALANCE: "Available",
  SPENT: "Spent",
  CARD_LIMIT: "Card limit",
};

const Wrapper = styled.div`
  display: ${({ mq }) => (mq ? "flex" : "block")};
  justify-content: ${({ align }) => align};
`;

const DividerStyled = styled(Divider)`
  display: inline-block !important;
`;

const PeriodLabel = styled.div`
  font-weight: 700;
  font-size: 0.75rem;
  margin-bottom: 0.5rem;
`;

class CardBalanceSummary extends PureComponent {
  renderSummaryElement = (params) => {
    const { label, value, align, showKpi, valueStyle, currencyCode, decimalPrecision } = params;
    if (showKpi) {
      return (
        <Col sm={24} md={8}>
          <Wrapper align={align} mq={showKpi}>
            <KPI
              label={label}
              value={value}
              valueStyle={valueStyle}
              numberFormat={{ currencyCode, decimalPrecision }}
            />
          </Wrapper>
        </Col>
      );
    }
    return (
      <Col xs={24}>
        <Section>
          <Inline
            left={label}
            right={<FormattedNumber value={value} currencyCode={currencyCode} />}
          />
        </Section>
      </Col>
    );
  };

  renderPeriodLabel = () => {
    const formattedDate = moment().format("MMMM Y");
    return <PeriodLabel>{formattedDate}</PeriodLabel>;
  };

  render() {
    const { currencyCode, loading, error, data } = this.props;
    const { balance = 0, limit = 0, spent = 0 } = data || {};
    if (error) return <ComponentError />;
    const getRowProps = (isMobile) => {
      if (isMobile) return null;
      return {
        type: "flex",
        justify: "space-between",
        align: "bottom",
        gutter: 8,
      };
    };
    return (
      <MediaQuery {...MOBILE}>
        {(mqMatches) => (
          <Card loading={loading}>
            {this.renderPeriodLabel()}
            <Row {...getRowProps(mqMatches)}>
              {this.renderSummaryElement({
                label: LABELS.AVAILABLE_BALANCE,
                value: balance,
                currencyCode,
                align: "left",
                showKpi: true,
                valueStyle: mqMatches ? { fontSize: "1.625rem" } : { fontSize: "1.75rem" },
              })}
              {mqMatches && <DividerStyled />}
              {this.renderSummaryElement({
                label: LABELS.SPENT,
                value: spent,
                currencyCode,
                align: "center",
                showKpi: !mqMatches,
                valueStyle: { fontWeight: 400 },
              })}
              {this.renderSummaryElement({
                label: LABELS.CARD_LIMIT,
                value: limit,
                currencyCode,
                decimalPrecision: 0,
                align: "flex-end",
                showKpi: !mqMatches,
                valueStyle: { fontWeight: 400 },
              })}
            </Row>
          </Card>
        )}
      </MediaQuery>
    );
  }
}

CardBalanceSummary.fragments = {
  cardActivity: gql`
    fragment CardBalanceSummaryFragment on CardActivity {
      balance
      limit
      spent
    }
  `,
};

CardBalanceSummary.propTypes = {
  currencyCode: PropTypes.string,
  loading: PropTypes.bool,
  error: PropTypes.object,
  data: propType(CardBalanceSummary.fragments.cardActivity),
};

export default CardBalanceSummary;
