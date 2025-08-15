import { useContext } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { Query } from "react-apollo";
import MediaQuery from "react-responsive";
import styled from "styled-components";

import {
  Actions,
  Card,
  Date,
  Ellipsis,
  FormattedNumber,
  OverlineLabel,
  Table,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import { userHasFeatures } from "../../common/userHasFeatures";
import ComponentError from "../../components/ComponentError";
import MyExpenseStatus from "../../components/Expenses/MyExpenseStatus";
import Link from "../../components/Link";
import PersonalExpenseTag from "../../components/PersonalExpenseTag";
import { AUTH_DATE_LABEL } from "../../utils/constants";
import { ExpenseStatuses } from "../../utils/expense";
import featureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";

export const GET_MY_EXPENSES_SUMMARY = gql`
  query myExpenses($limit: Int, $status: String) {
    myExpenses(limit: $limit, status: $status) {
      items {
        ID
        dateTime
        merchant {
          ID
          name
          rawName
        }
        amount
        status
        isPersonal
        currencyCode
        parent {
          ID
        }
        splits {
          ID
        }
      }
    }
  }
`;

const { Unsubmitted, PendingSettlement, ReadyToSubmit } = ExpenseStatuses;

const { MOBILE } = MQBreakPoints;

const GrayCell = styled.span`
  color: ${Colors.monumental};
`;

const SplitExpenseTag = styled.div`
  font-size: 0.5rem;
  font-weight: 500;
  display: inline-block;
  padding: 0.125rem 0.25rem;
  border-radius: 4px;
  background-color: ${Colors.cool_gray};
  color: ${Colors.midnight};
  letter-spacing: 0;
`;

const MyExpenseStatusStyled = styled(MyExpenseStatus)`
  margin: 0 !important;
`;

const MyRecentExpenses = (props) => {
  const { currencyCode } = props;
  const { toggles } = useContext(AuthUserContext);
  const hasVirtualMultiCardFeatureFlag = userHasFeatures(toggles, [
    featureFlags.VIRTUAL_MULTI_CARD,
  ]);
  const renderLink = () => (
    <Link
      id="view-my-expenses-link"
      to={hasVirtualMultiCardFeatureFlag ? Routes.SPEND_EXPENSES : Routes.MYCARD_EXPENSES}
      arrowDirection="right"
    >
      See all Expenses
    </Link>
  );

  const columns = (isMobile) => {
    const cols = [
      {
        title: AUTH_DATE_LABEL,
        dataIndex: "dateTime",
        key: "dateTime",
        className: isMobile ? "wrap-text" : "",
        render: (val, rec) => {
          if (rec.status === ExpenseStatuses.PendingSettlement)
            return (
              <GrayCell>
                <Date date={val} mode="vertical" />
              </GrayCell>
            );
          return <Date date={val} mode="vertical" />;
        },
      },
      {
        title: "Merchant",
        dataIndex: "merchant.name",
        key: "merchant",
        className: "wrap-text",
        render: (val, rec) => {
          const isSplit = rec.splits && rec.splits.length > 0;
          const actions = [];
          if (rec.isPersonal) actions.push(<PersonalExpenseTag>PERSONAL</PersonalExpenseTag>);
          if (isSplit) actions.push(<SplitExpenseTag>SPLIT</SplitExpenseTag>);
          const overline = (
            <OverlineLabel
              label={
                <Ellipsis lines={1} tooltip={rec.merchant?.rawName}>
                  {val ?? "Add merchant"}
                </Ellipsis>
              }
              text={<Actions items={actions} gutter="0.25rem" />}
              styleText={{ fontSize: "0.75rem" }}
            />
          );
          if (rec.status === ExpenseStatuses.PendingSettlement) {
            return <GrayCell>{overline}</GrayCell>;
          }
          return overline;
        },
      },
      {
        title: "Amount",
        dataIndex: "amount",
        key: "amount",
        align: "right",
        render: (val, rec) => {
          if (rec.status === ExpenseStatuses.PendingSettlement) {
            return (
              <GrayCell>
                <FormattedNumber value={val} currencyCode={currencyCode} />
              </GrayCell>
            );
          }
          return <FormattedNumber value={val} currencyCode={currencyCode} />;
        },
      },
      {
        title: "Status",
        dataIndex: "status",
        key: "status",
        align: "right",
        render: (val, rec) => {
          const isPreSubmitted = val === ExpenseStatuses.Submitted && !rec.isTransactionSettled;
          const status = isPreSubmitted ? ExpenseStatuses.PendingSettlement : val;
          return (
            <MyExpenseStatusStyled status={status} requiresAttention={rec.requiresAttention} />
          );
        },
      },
    ];
    return cols.filter(({ hideOnSmall = false }) => !(isMobile && hideOnSmall));
  };

  return (
    <Query
      query={GET_MY_EXPENSES_SUMMARY}
      variables={{
        limit: 10,
        status: `${Unsubmitted},${PendingSettlement},${ReadyToSubmit}`,
      }}
      fetchPolicy="network-only"
    >
      {({ loading, error, data = {} }) => {
        const { myExpenses } = data || {};
        if (error) return <ComponentError size="large" />;
        return (
          <Card loading={loading}>
            <MediaQuery {...MOBILE}>
              {(isMobile) => (
                <Table
                  id="my-current-expenses-table"
                  dataSource={myExpenses?.items || []}
                  columns={columns(isMobile)}
                  rowKey="ID"
                  title="Recent activity"
                  showHeader={false}
                  loading={loading}
                  footer={renderLink}
                  emptyStateParams={{
                    description: "No expenses yet",
                    styling: { marginTop: "2rem" },
                  }}
                />
              )}
            </MediaQuery>
          </Card>
        );
      }}
    </Query>
  );
};

MyRecentExpenses.propTypes = {
  currencyCode: PropTypes.string,
};

export default MyRecentExpenses;
