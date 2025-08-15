import { useMemo } from "react";
import { DateTime } from "luxon";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import { useHistory } from "react-router-dom";

import { KPI } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import { userHasFeatures } from "../../common/userHasFeatures";
import { GET_TRIPS } from "../../services/graphql/queries";
import featureFlags from "../../utils/featureFlags";
import { constructRoute, MYCARD_TRIP_DETAILS, SPEND_TRIP_DETAILS } from "../../utils/routes";
import {
  AirplaneStyledIcon,
  CarStyledIcon,
  ColoredCell,
  DateGrayCell,
  FlexCellWrapper,
  LodgingStyledIcon,
  StyledTable,
} from "./styledComponents";

const statusColorMap = {
  Upcoming: Colors.jade_green,
  Ongoing: Colors.sunset_red,
  Completed: Colors.monumental,
};

const unSubmittedStatusMap = {
  unsubmitted: true,
  readyToSubmit: true,
};

const bookingIconsMap = {
  airfare: AirplaneStyledIcon,
  lodging: LodgingStyledIcon,
  vehicleRental: CarStyledIcon,
};

export const getUnSubmittedExpCount = (statuses) =>
  statuses.reduce((acc, status) => {
    if (unSubmittedStatusMap[status]) {
      acc++;
    }
    return acc;
  }, 0);

const MyTripsList = ({ authUser }) => {
  const history = useHistory();

  const hasVirtualMultiCardsFlag = useMemo(
    () => userHasFeatures(authUser.toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
    [authUser.toggles],
  );

  const { data, loading } = useQuery(GET_TRIPS, {
    fetchPolicy: "network-only",
    nextFetchPolicy: "cache-first",
    variables: {
      userid: authUser.ID,
      withExpenses: true,
      sort: "startDateTime|desc",
    },
  });

  const getDates = (row) => {
    const start = DateTime.fromISO(row.startDateTime).toFormat("DD");
    const end = DateTime.fromISO(row.endDateTime).toFormat("DD");
    return `${start} - ${end}`;
  };

  const renderBookingItems = (row) => {
    if (row?.expenses?.bookingTypes.length) {
      return row.expenses.bookingTypes.map((type, id) => {
        const Icon = bookingIconsMap[type];
        return <Icon key={row.ID + id} />;
      });
    }
    return null;
  };

  const renderNameCell = (value, row) => (
    <FlexCellWrapper>
      <span>{value}</span>
      <DateGrayCell>{getDates(row)}</DateGrayCell>
    </FlexCellWrapper>
  );

  const renderStatusCell = (value) => (
    <ColoredCell color={statusColorMap[value]}>{value}</ColoredCell>
  );

  const renderPurposeCell = (value, row) => (
    <FlexCellWrapper>
      <span>{value}</span>
      <span>{renderBookingItems(row)}</span>
    </FlexCellWrapper>
  );

  const renderExpenseCell = (value, row) => {
    if (!value) {
      return null;
    }
    const renderValue = value === 1 ? `${value} expense` : `${value} total expenses`;
    const quantityOfUnSubmitted = getUnSubmittedExpCount(row.expenses.statuses);
    return (
      <FlexCellWrapper>
        <span>{renderValue}</span>
        <DateGrayCell>{quantityOfUnSubmitted} unsubmitted</DateGrayCell>
      </FlexCellWrapper>
    );
  };

  const renderSpentCell = (value) => {
    if (!value) {
      return null;
    }
    return (
      <KPI>
        <KPI.Value
          value={value}
          numberFormat={{ currencyCode: "USD" }}
          styling={{
            fontSize: "1.125rem",
            textAlign: "right",
            fontWeight: 500,
          }}
        />
      </KPI>
    );
  };

  const getColumns = () => [
    {
      title: "Trips",
      dataIndex: "name",
      key: "name",
      render: renderNameCell,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: renderStatusCell,
    },
    {
      title: "Purpose",
      dataIndex: "purpose",
      key: "purpose",
      render: renderPurposeCell,
    },
    {
      title: "# Of expenses",
      dataIndex: "expenses.expenseCount",
      key: "expenses",
      render: renderExpenseCell,
    },
    {
      title: "Spent",
      dataIndex: "expenses.spent",
      key: "spent",
      render: renderSpentCell,
    },
  ];

  return (
    <StyledTable
      id="my-trips-table"
      dataSource={data?.trips || []}
      columns={getColumns()}
      rowKey="ID"
      loading={loading}
      emptyStateParams={{
        description: "No trips yet",
        styling: { marginTop: "2rem" },
      }}
      onRow={({ ID }) => ({
        onClick: () =>
          history.push(
            constructRoute(hasVirtualMultiCardsFlag ? SPEND_TRIP_DETAILS : MYCARD_TRIP_DETAILS, {
              id: ID,
            }),
          ),
      })}
    />
  );
};

MyTripsList.propTypes = {
  authUser: PropTypes.object.isRequired,
};

export default withAuthUser(MyTripsList);
