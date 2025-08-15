import { memo, useMemo } from "react";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Avatar, Collapse, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AirplaneIcon from "../../assets/imgs/airplane.svg?react";
import FlightLegDetails from "./FlightLegDetails";

const { Panel } = Collapse;

const CollapseStyled = styled(Collapse)`
  .ant-collapse-item {
    border-bottom: none !important;
  }

  .ant-collapse-content > .ant-collapse-content-box {
    padding-bottom: 0.75rem;
  }

  .ant-collapse-header {
    padding-left: 1rem !important;

    i {
      left: 0 !important;
    }
  }

  background-color: transparent !important;
`;

const PanelStyled = styled(Panel)`
  margin-bottom: 2rem;

  .ant-collapse-header {
    font-weight: 700;
  }
`;

const AirplaneTypeIcon = styled(AirplaneIcon)`
  transform: rotate(-45deg);
  margin-bottom: 0.25rem;
  color: ${Colors.midnight};
  width: 15px;
`;

const BookedOn = styled(OverlineLabel)`
  margin-top: 1rem;
`;

const AirfareBookingDetails = ({ bookingDetails }) => {
  const groupedByDate = useMemo(
    () =>
      bookingDetails?.flightLegs.reduce((acc, leg) => {
        const key = leg.travelDate;
        if (acc[key]) {
          acc[key].push(leg);
        } else {
          acc[key] = [leg];
        }
        return acc;
      }, {}),
    [bookingDetails],
  );

  if (!bookingDetails) return null;

  return (
    <div data-testid="airfare-booking-details">
      <CollapseStyled accordion bordered={false} defaultActiveKey={["1"]}>
        <PanelStyled header="Booking Details" key="1" forceRender>
          <Avatar
            icon={<AirplaneTypeIcon />}
            label="Airfare"
            header="Booking type"
            styleHeader={{
              fontSize: "0.75rem",
              fontWeight: "normal",
            }}
            styleLabel={{
              fontSize: "0.875rem",
            }}
            styleAvatar={{
              background: "transparent",
              border: `1px solid ${Colors.midnight}`,
            }}
          />
          <BookedOn
            label="Booked on"
            text={
              bookingDetails.issueDate
                ? moment(bookingDetails.issueDate).format("MMM DD, Y")
                : "N/A"
            }
            styleText={{
              fontSize: "0.875rem",
              marginBottom: "1rem",
            }}
            styleLabel={{
              fontSize: "0.75rem",
            }}
          />
          <OverlineLabel
            label="Travel agency"
            text={bookingDetails.travelAgencyName || "N/A"}
            styleText={{
              fontSize: "0.875rem",
              marginBottom: "1rem",
            }}
            styleLabel={{
              fontSize: "0.75rem",
            }}
          />
          <OverlineLabel
            label="Ticket number"
            text={bookingDetails.ticketNumber || "N/A"}
            styleText={{
              fontSize: "0.875rem",
              marginBottom: "1rem",
            }}
            styleLabel={{
              fontSize: "0.75rem",
            }}
          />
          <OverlineLabel
            label="Issuing carrier"
            text={bookingDetails.issuingCarrierName || "N/A"}
            styleText={{
              fontSize: "0.875rem",
              marginBottom: "1rem",
            }}
            styleLabel={{
              fontSize: "0.75rem",
            }}
          />
          {Object.keys(groupedByDate).map((key) => (
            <OverlineLabel
              key={key}
              label={key ? moment(key).format("MMM DD, Y") : "N/A"}
              text={groupedByDate[key].map((leg) => (
                <FlightLegDetails
                  bookingDetails={bookingDetails}
                  leg={leg}
                  key={`${leg.flightNumber}-${leg.travelDate}`}
                />
              ))}
              styleLabel={{
                fontSize: "0.75rem",
                fontWeight: "700",
                marginBottom: "1rem",
              }}
            />
          ))}
        </PanelStyled>
      </CollapseStyled>
    </div>
  );
};

AirfareBookingDetails.propTypes = {
  bookingDetails: PropTypes.object,
};

export default memo(AirfareBookingDetails);
