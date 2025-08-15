import { PureComponent } from "react";
import { propType } from "graphql-anywhere";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import MediaQuery from "react-responsive";

import { Card, KPI } from "@core/ui-legacy";

import ComponentError from "../ComponentError";

class MFABalanceSummary extends PureComponent {
  renderSummaryElement = (params) => {
    const { label, value, align, valueStyle, labelStyle, currencyCode, decimalPrecision } = params;

    return (
      <KPI
        value={value}
        label={label}
        valueStyle={valueStyle}
        labelStyle={labelStyle}
        align={align}
        numberFormat={{ currencyCode, decimalPrecision }}
      />
    );
  };

  render() {
    const { currencyCode, error, data, loading } = this.props;
    const { balance = 0 } = data || {};
    if (error) return <ComponentError />;
    return (
      <MediaQuery minWidth={1170}>
        {(mqMatches) => (
          <Card loading={loading}>
            {this.renderSummaryElement({
              value: balance,
              label: "Available",
              align: "left",
              currencyCode,
              valueStyle: mqMatches ? { fontSize: "1.75rem" } : { fontSize: "1.375rem" },
              labelStyle: mqMatches ? { fontSize: "0.85rem" } : { fontSize: "0.75rem" },
            })}
          </Card>
        )}
      </MediaQuery>
    );
  }
}

MFABalanceSummary.fragments = {
  mfaActivity: gql`
    fragment MFABalanceSummaryFragment on MFAActivity {
      balance
    }
  `,
};

MFABalanceSummary.propTypes = {
  currencyCode: PropTypes.string,
  loading: PropTypes.bool,
  error: PropTypes.object,
  data: propType(MFABalanceSummary.fragments.mfaActivity),
};

export default MFABalanceSummary;
