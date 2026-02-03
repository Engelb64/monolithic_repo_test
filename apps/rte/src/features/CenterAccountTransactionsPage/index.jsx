import { PureComponent } from "react";
import { filter } from "graphql-anywhere";
import gql from "graphql-tag";
import memoize from "memoize-one";
import PropTypes from "prop-types";
import { graphql, Mutation, Query } from "react-apollo";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import MFABalanceSummary from "../../components/MFABalanceSummary";
import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";
import { getCardProgram, getDefaultDateRange, getFormattedDateRange } from "../../utils";
import MFAActivities from "./MFAActivities";

const SHOW_PENDING_QUERY = { showpendingfirst: "true" };
const HIDE_PENDING_QUERY = { status: "posted,reversal,transactionfee" };
const limit = 25;

const GET_MFA_TRANSACTIONS = gql`
  query mfaActivity(
    $id: ID!
    $limit: Int
    $offset: String
    $status: String
    $showpendingfirst: String
    $from: AWSDateTime
    $to: AWSDateTime
  ) {
    mfaActivity(
      id: $id
      limit: $limit
      offset: $offset
      status: $status
      showpendingfirst: $showpendingfirst
      from: $from
      to: $to
    ) {
      ...MFABalanceSummaryFragment
      ...MFAActivitiesFragment
    }
  }
  ${MFABalanceSummary.fragments.mfaActivity}
  ${MFAActivities.fragments.mfaActivity}
`;

export const TOGGLE_SHOW_PENDING = gql`
  mutation setShowMFAPendingActivities($visible: Boolean) {
    setShowMFAPendingActivities(visible: $visible) @client
  }
`;

class CenterAccountTransactionsPage extends PureComponent {
  fetchMoreLoading = false;

  state = { dateRange: getDefaultDateRange() };

  componentDidMount() {
    document.title = "Account Transactions - Center Expense";
  }

  componentWillUnmount() {
    document.title = "Center Expense";
  }

  handleShowPending = (showPending, setShowPendingActivities) => {
    setShowPendingActivities({
      variables: { visible: showPending },
    });
  };

  handleDateRangeChange = (dateRange) => this.setState({ dateRange });

  render() {
    const { authUser, pendingFilterChecked } = this.props;
    const {
      organization: { currencyCode, cardPrograms },
    } = authUser;
    const { dateRange } = this.state;

    const selectCardProgram = memoize((programs) => getCardProgram(programs));
    const selectedCardProgram = cardPrograms && selectCardProgram(cardPrograms);

    // TODO: handle temporary solution
    if (!selectedCardProgram) {
      console.log("No card programs available");
      return null;
    }

    const cardStatusQuery = pendingFilterChecked ? SHOW_PENDING_QUERY : HIDE_PENDING_QUERY;

    return (
      <>
        <PageTitle>Transactions</PageTitle>
        <Query
          query={GET_MFA_TRANSACTIONS}
          variables={{
            id: selectedCardProgram.ID,
            limit,
            ...getFormattedDateRange(dateRange),
            ...cardStatusQuery,
          }}
          fetchPolicy="network-only"
          notifyOnNetworkStatusChange
        >
          {({ loading, error, data = {}, fetchMore }) => {
            const handleLoadMore = (limitItems = limit) => {
              this.fetchMoreLoading = true;
              return fetchMore({
                variables: {
                  offset: data.mfaActivity.pagination.offset,
                  limit: limitItems,
                  ...cardStatusQuery,
                },
                updateQuery: (prev, { fetchMoreResult }) => {
                  if (!fetchMoreResult) return prev;
                  const prevItems = prev.mfaActivity.items;
                  const result = {
                    mfaActivity: {
                      ...fetchMoreResult.mfaActivity,
                      items: [...prevItems, ...fetchMoreResult.mfaActivity.items],
                    },
                  };
                  this.fetchMoreLoading = false;
                  return result;
                },
              });
            };
            const canLoadMore = !!(data && data.mfaActivity && data.mfaActivity.pagination.next);
            const isLoading = loading && !data.mfaActivity;
            const isFiltering = loading && !!data.mfaActivity;
            return (
              <>
                <Section>
                  <MFABalanceSummary
                    data={
                      data &&
                      data.mfaActivity &&
                      filter(MFABalanceSummary.fragments.mfaActivity, data.mfaActivity)
                    }
                    loading={isLoading && (!data || !data.mfaActivity)}
                    error={error}
                    currencyCode={currencyCode}
                  />
                </Section>
                <Section>
                  <Mutation
                    mutation={TOGGLE_SHOW_PENDING}
                    ignoreResults
                    refetchQueries={[
                      {
                        query: GET_MFA_TRANSACTIONS,
                        variables: {
                          id: selectedCardProgram.ID,
                          limit,
                          showpendingfirst: pendingFilterChecked
                            ? null
                            : SHOW_PENDING_QUERY.showpendingfirst,
                          status: pendingFilterChecked ? HIDE_PENDING_QUERY.status : null,
                        },
                      },
                    ]}
                  >
                    {(setShowMFAPendingActivities) => (
                      <MFAActivities
                        data={
                          data &&
                          data.mfaActivity &&
                          filter(MFAActivities.fragments.mfaActivity, data.mfaActivity)
                        }
                        onLoadMore={() => handleLoadMore()}
                        fetchingMore={this.fetchMoreLoading}
                        canLoadMore={canLoadMore}
                        loading={isLoading}
                        isFiltering={isFiltering}
                        error={error}
                        currencyCode={currencyCode}
                        onShowPending={(showPending) =>
                          this.handleShowPending(showPending, setShowMFAPendingActivities)
                        }
                        defaultShowPending={pendingFilterChecked}
                        onDateRangeChange={(startEndDates) =>
                          this.handleDateRangeChange(startEndDates)
                        }
                      />
                    )}
                  </Mutation>
                </Section>
              </>
            );
          }}
        </Query>
      </>
    );
  }
}

CenterAccountTransactionsPage.propTypes = {
  authUser: PropTypes.object,
  pendingFilterChecked: PropTypes.bool,
};

const GET_SHOW_PENDING = gql`
  query {
    showMFAPendingActivities @client {
      visible
    }
  }
`;

const withShowPendingFilter = graphql(GET_SHOW_PENDING, {
  props: ({ data: { loading, error, showMFAPendingActivities } }) => {
    if (loading) return { loading, pendingFilterChecked: true };
    if (error) return { error };
    return {
      loading: false,
      pendingFilterChecked: showMFAPendingActivities.visible,
    };
  },
});

export default withAuthUser(withShowPendingFilter(CenterAccountTransactionsPage));
