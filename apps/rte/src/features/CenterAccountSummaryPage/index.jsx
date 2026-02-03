import { memo, useEffect, useMemo } from "react";
import { filter } from "graphql-anywhere/lib";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { Query } from "react-apollo";

import { Card, Col, Row } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import SimpleButton from "../../components/Link";
import MFABalanceSummary from "../../components/MFABalanceSummary";
import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";
import { getCardProgram, isCredit } from "../../utils";
import * as Routes from "../../utils/routes";
import CenterAccountDeposits from "./CenterAccountDeposits";
import CenterAccountRecentActivities from "./CenterAccountRecentActivities";

const GET_MFA_SUMMARY = gql`
  query mfaActivity($id: ID!, $limit: Int, $showpendingfirst: String) {
    mfaActivity(id: $id, limit: $limit, showpendingfirst: $showpendingfirst) {
      ...MFABalanceSummaryFragment
      ...RecentMFAActivitiesFragment
    }
  }
  ${MFABalanceSummary.fragments.mfaActivity}
  ${CenterAccountRecentActivities.fragments.mfaActivity}
`;

const CenterAccountSummaryPage = (props) => {
  const { authUser } = props;
  const {
    organization: { currencyCode, cardPrograms },
  } = authUser;

  const selectedCardProgram = useMemo(() => getCardProgram(cardPrograms), [cardPrograms]);

  useEffect(() => {
    document.title = "Account Summary - Center Expense";
    return () => {
      document.title = "Center Expense";
    };
  }, []);

  // TODO: handle temporary solution
  if (!selectedCardProgram) {
    return null;
  }

  const renderSidebar = () => {
    if (isCredit(selectedCardProgram)) {
      return null;
    }
    return (
      <>
        <Col xs={24} xl={8}>
          <Section>
            <CenterAccountDeposits />
          </Section>
        </Col>
        <Col xs={24} xl={8}>
          <Section>
            <Card>
              <SimpleButton id="manage-linked-account-link" to={Routes.LINKED_ACCOUNTS}>
                Manage linked accounts
              </SimpleButton>
            </Card>
          </Section>
        </Col>
      </>
    );
  };

  return (
    <>
      <PageTitle>Summary</PageTitle>
      <Query
        query={GET_MFA_SUMMARY}
        variables={{
          id: selectedCardProgram.ID,
          limit: 10,
          showpendingfirst: "true",
        }}
        fetchPolicy="network-only"
      >
        {({ loading, error, data = {} }) => (
          <Row gutter={24}>
            <Col xs={24} xl={isCredit(selectedCardProgram) ? 24 : 16}>
              <Section>
                <MFABalanceSummary
                  data={
                    data &&
                    data.mfaActivity &&
                    filter(MFABalanceSummary.fragments.mfaActivity, data.mfaActivity)
                  }
                  loading={loading}
                  error={error}
                  currencyCode={currencyCode}
                />
              </Section>
              <Section>
                <CenterAccountRecentActivities
                  data={
                    data &&
                    data.mfaActivity &&
                    filter(CenterAccountRecentActivities.fragments.mfaActivity, data.mfaActivity)
                  }
                  loading={loading}
                  error={error}
                  currencyCode={currencyCode}
                />
              </Section>
            </Col>
            {renderSidebar()}
          </Row>
        )}
      </Query>
    </>
  );
};

CenterAccountSummaryPage.propTypes = {
  authUser: PropTypes.object,
};

export default withAuthUser(memo(CenterAccountSummaryPage));
