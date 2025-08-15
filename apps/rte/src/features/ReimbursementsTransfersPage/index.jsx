import { useState } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Notifier } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";
import { GET_DWOLLA_TRANSFERS, GET_ORG_DWOLLA_CUSTOMER_INFO } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import DwollaBalanceDisplay from "./components/DwollaBalanceDisplay";
import TransfersTable from "./components/TransfersTable";

const PageTitleStyled = styled(PageTitle)`
  &.reimbursements-page-title__subtitle {
    white-space: pre-line;
  }

  ${media.lessThan("small")`
    &.reimbursements-page-title__inlinestyled {
      flex-direction: column;
    }

    &.reimbursements-page-title__subtitle {
      white-space: normal;
    }
  `};

  ul {
    align-items: center;
  }

  li:first-child {
    padding-right: 0.5rem;
  }
`;

const ReimbursementsTransfersPage = ({ authUser }) => {
  const orgID = authUser?.organization?.ID;
  const [customerID, setCustomerID] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [currentPageSize, setCurrentPageSize] = useState(50);
  const [dwollaTransfersDataSource, setDwollaTransfersDataSource] = useState([]);

  useQuery(GET_ORG_DWOLLA_CUSTOMER_INFO, {
    variables: {
      orgID,
    },
    onCompleted: (data) => {
      setCustomerID(data?.orgDwollaCustomerInfo?.customerID);
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "orgDwollaCustomerInfo GraphQL error",
        details: {
          error: err,
        },
      });
      Notifier.notification({
        type: "error",
        message: "Failed to fetch org information",
        description: "Error in getting user organization info. Please refresh page and try again.",
        duration: 0,
      });
    },
    fetchPolicy: "no-cache",
  });

  const { loading: getDwollaTransfersDataLoading, fetchMore: fetchMoreTransfers } = useQuery(
    GET_DWOLLA_TRANSFERS,
    {
      variables: {
        limit: currentPageSize,
        offset: 0,
      },
      onCompleted: (data) => {
        if (data) setDwollaTransfersDataSource(data.dwollaTransfers);
      },
      onError: (err) => {
        API.logError(API.LogLevel.error, {
          message: "dwollaTransfers GraphQL error",
          details: {
            error: err,
          },
        });
        Notifier.notification({
          type: "error",
          message: "Failed to fetch transfers",
          description: "Error in fetching Dwolla Transfers. Please refresh page and try again.",
          duration: 0,
        });
      },
      skip: customerID === null,
      fetchPolicy: "network-only",
      notifyOnNetworkStatusChange: true,
    },
  );

  return (
    <>
      <PageTitleStyled
        className="reimbursements-page-title"
        subTitle="View, search, and filter your reimbursement transfer activity."
      >
        Transfers
      </PageTitleStyled>
      {customerID && <DwollaBalanceDisplay customerID={customerID} />}
      <Section>
        <TransfersTable
          dataSource={dwollaTransfersDataSource}
          loading={getDwollaTransfersDataLoading}
          currentPage={currentPage}
          currentPageSize={currentPageSize}
          onPageChanged={(newPage, newPageSize) => {
            setCurrentPage(newPage);
            setCurrentPageSize(newPageSize);
            fetchMoreTransfers({
              variables: {
                limit: newPageSize,
                offset: (newPage - 1) * newPageSize,
              },
              updateQuery: (prev, { fetchMoreResult }) => {
                if (!fetchMoreResult) return prev;
                return fetchMoreResult;
              },
            }).then((result) => {
              setDwollaTransfersDataSource(result.data.dwollaTransfers);
            });
          }}
        />
      </Section>
    </>
  );
};

ReimbursementsTransfersPage.propTypes = {
  authUser: PropTypes.object,
};

export default withAuthUser(ReimbursementsTransfersPage);
