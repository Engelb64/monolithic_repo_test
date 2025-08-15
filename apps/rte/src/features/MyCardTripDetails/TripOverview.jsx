import { DateTime } from "luxon";
import PropTypes from "prop-types";

import { KPI } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { getUnSubmittedExpCount } from "../MyCardTripsPage/MyTripsList";
import {
  FlexColumn,
  FlexRow,
  GrayCell,
  OverviewBox,
  PageTitleWithBorder,
} from "./styledComponents";

export const TripOverview = ({ trip }) => {
  const getDatesString = (trip) => {
    const start = DateTime.fromISO(trip.startDateTime).toFormat("DD");
    const end = DateTime.fromISO(trip.endDateTime).toFormat("DD");
    return `${start} - ${end}`;
  };

  const renderStatuses = (trip) => {
    const count = trip.expenses.expenseCount;
    const counterString = count === 1 ? `${count} expense` : `${count} total expenses`;
    const quantityOfUnSubmitted = getUnSubmittedExpCount(trip.expenses.statuses);
    return (
      <>
        <span>{counterString}</span>
        <GrayCell>{quantityOfUnSubmitted} unsubmitted</GrayCell>
      </>
    );
  };

  const renderSpentKPI = (trip) => (
    <KPI>
      <KPI.Value
        value={trip.expenses.spent}
        numberFormat={{ currencyCode: "USD" }}
        styling={{
          fontSize: "1.75rem",
          fontWeight: 375,
          lineHeight: "2rem",
        }}
      />
      <KPI.Label
        label="Total spend"
        styling={{
          color: Colors.monumental,
          fontSize: "0.75rem",
        }}
      />
    </KPI>
  );

  if (!trip) {
    return null;
  }

  return (
    <>
      <PageTitleWithBorder>Trip Overview</PageTitleWithBorder>
      <FlexRow>
        <OverviewBox>
          <FlexColumn>
            <span style={{ fontWeight: 600 }}>Dates</span>
            <span>{getDatesString(trip)}</span>
          </FlexColumn>
          <FlexColumn>
            <span style={{ fontWeight: 600 }}>Trip Purpose</span>
            <span>{trip.purpose}</span>
          </FlexColumn>
        </OverviewBox>
        {trip.expenses && (
          <OverviewBox>
            <FlexColumn>{renderSpentKPI(trip)}</FlexColumn>
            <FlexColumn>{renderStatuses(trip)}</FlexColumn>
          </OverviewBox>
        )}
      </FlexRow>
    </>
  );
};

TripOverview.propTypes = {
  trip: PropTypes.object,
};
