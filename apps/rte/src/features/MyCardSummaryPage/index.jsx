import { filter } from "graphql-anywhere";
import gql from "graphql-tag";
import memoize from "memoize-one";
import PropTypes from "prop-types";
import { Query } from "react-apollo";
import { useHistory, useLocation } from "react-router-dom";

import { Col, Row } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import { userHasFeatures } from "../../common/userHasFeatures";
import CardBalanceSummary from "../../components/CardBalanceSummary";
import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";
import { getPrimaryCard } from "../../utils";
import FeatureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import { constructRoute } from "../../utils/routes";
import MyCenterCard from "./MyCenterCard";
import MyRecentExpenses from "./MyRecentExpenses";

const GET_CARD_SUMMARY = gql`
  query cardActivity($id: ID!, $limit: Int, $showpendingfirst: String) {
    cardActivity(id: $id, limit: $limit, showpendingfirst: $showpendingfirst) {
      ...CardBalanceSummaryFragment
      ...MyCenterCardFragment
    }
  }
  ${CardBalanceSummary.fragments.cardActivity}
  ${MyCenterCard.fragments.cardActivity}
`;

const MyCardSummaryPage = ({ authUser }) => {
  const {
    cardItems,
    organization: { currencyCode },
  } = authUser;

  const history = useHistory();
  const location = useLocation();
  const virtualMultiCardEnabled = userHasFeatures(authUser.toggles, [
    FeatureFlags.VIRTUAL_MULTI_CARD,
  ]);
  if (virtualMultiCardEnabled && location.pathname.includes(Routes.MYCARD)) {
    history.push(constructRoute(Routes.SPEND_EXPENSES));
  }

  const selectCard = memoize((userCards) => getPrimaryCard(userCards));
  const selectedCard = cardItems && selectCard(cardItems);

  // TODO: handle temporary solution
  if (!selectedCard) {
    console.log("No card available");
    return (
      <>
        <PageTitle>Overview</PageTitle>

        <Row gutter={24} type="flex">
          <Col xs={{ span: 24, order: 2 }} xl={{ span: 16, order: 1 }}>
            <Section>
              <CardBalanceSummary currencyCode={currencyCode} />
            </Section>
            <Section>
              <MyRecentExpenses currencyCode={currencyCode} />
            </Section>
          </Col>
          <Col xs={{ span: 24, order: 1 }} xl={{ span: 8, order: 2 }}>
            <Section>
              <MyCenterCard />
            </Section>
          </Col>
        </Row>
      </>
    );
  }

  return (
    <>
      <PageTitle>Overview</PageTitle>
      <Query
        query={GET_CARD_SUMMARY}
        variables={{ id: selectedCard.ID }}
        fetchPolicy="network-only"
      >
        {({ loading, error, data = {} }) => (
          <Row gutter={24} type="flex">
            <Col xs={{ span: 24, order: 2 }} xl={{ span: 16, order: 1 }}>
              <Section>
                <CardBalanceSummary
                  data={
                    data?.cardActivity &&
                    filter(CardBalanceSummary.fragments.cardActivity, data.cardActivity)
                  }
                  loading={loading}
                  error={error}
                  currencyCode={currencyCode}
                />
              </Section>
              <Section>
                <MyRecentExpenses currencyCode={currencyCode} />
              </Section>
            </Col>
            <Col xs={{ span: 24, order: 1 }} xl={{ span: 8, order: 2 }}>
              <Section>
                <MyCenterCard
                  data={
                    data?.cardActivity &&
                    filter(MyCenterCard.fragments.cardActivity, data.cardActivity)
                  }
                  loading={loading}
                  error={error}
                />
              </Section>
            </Col>
          </Row>
        )}
      </Query>
    </>
  );
};

MyCardSummaryPage.propTypes = {
  authUser: PropTypes.object,
};

export default withAuthUser(MyCardSummaryPage);
