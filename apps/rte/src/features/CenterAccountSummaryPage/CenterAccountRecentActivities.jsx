import { PureComponent } from "react";
import { propType } from "graphql-anywhere";
import gql from "graphql-tag";
import memoize from "memoize-one";
import PropTypes from "prop-types";

import { Card, Heading, Inline } from "@core/ui-legacy";

import ComponentError from "../../components/ComponentError";
import Link from "../../components/Link";
import MFAActivityTable from "../../components/MFAActivityTable";
import * as Routes from "../../utils/routes";

class CenterAccountRecentActivities extends PureComponent {
  data = memoize((items) => items?.slice(0, 10));

  renderLink = ({ id, text, arrowDirection = "right" }) => (
    <Link id={id} to={Routes.CENTERACCOUNT_TRANSACTIONS} arrowDirection={arrowDirection}>
      {text}
    </Link>
  );

  renderTitle = () => (
    <Inline
      left={<Heading as="h5">Recent activity</Heading>}
      right={this.renderLink({
        id: "view-all-mfa-transactions-2",
        text: "View all transactions",
      })}
    />
  );

  render() {
    const { loading, error, data, currencyCode } = this.props;
    const { items } = data || {};
    if (error) return <ComponentError size="large" />;

    return (
      <Card loading={loading}>
        <MFAActivityTable
          data={this.data(items)}
          title={this.renderTitle()}
          currencyCode={currencyCode}
          showTxStatusLabel
        />
      </Card>
    );
  }
}

CenterAccountRecentActivities.fragments = {
  mfaActivity: gql`
    fragment RecentMFAActivitiesFragment on MFAActivity {
      items {
        ID
        amount
        transactionDate
        merchantName
        messageType
        transactionType
        info {
          status
          typeLabel
        }
      }
    }
  `,
};

CenterAccountRecentActivities.propTypes = {
  currencyCode: PropTypes.string,
  loading: PropTypes.bool,
  error: PropTypes.object,
  data: propType(CenterAccountRecentActivities.fragments.mfaActivity),
};

export default CenterAccountRecentActivities;
