import { memo } from "react";
import { lowerCase, startCase } from "lodash";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Avatar, Collapse, Icon, OverlineLabel } from "@core/ui-legacy";

import OneWayIcon from "../../assets/imgs/one-way.svg?react";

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

const FirstRow = styled(OverlineLabel)`
  margin-top: 1rem;
`;

const PickupDropOff = styled.div`
  font-size: 0.75rem;
  font-weight: normal;
`;

const FlexRow = styled.div`
  display: flex;
  justify-content: flex-start;
`;

const OneWayIconStyled = styled(OneWayIcon)`
  margin: 0.75rem 1rem;
`;

const CarRentalBookingDetails = ({ bookingDetails }) => {
  const formatLocation = (city, state, country) =>
    `${startCase(lowerCase(city))}, ${state}, ${country}`;

  const toPhoneNumber = (phone) => {
    if (!phone) {
      return "N/A";
    }
    // TODO: probably need to account for more variations +18005555555 etc
    if (phone.length === 7) {
      phone = phone.replace(/(\d{3})(\d{4})/, "$1-$2");
    } else if (phone.length === 10) {
      phone = phone.replace(/(\d{3})(\d{3})(\d{4})/, "($1) $2-$3");
    }
    // don't recognize format, just display as is, ie assume preformatted
    return phone;
  };

  const renderDetails = () => (
    <OverlineLabel
      label="One way rental"
      text={
        <FlexRow>
          <div>
            <div>
              {formatLocation(
                bookingDetails.rentalLocationCity,
                bookingDetails.rentalLocationState,
                bookingDetails.rentalLocationCountry,
              )}
            </div>
            <PickupDropOff>
              Pickup:{" "}
              {bookingDetails.checkoutDate
                ? moment(bookingDetails.checkoutDate).format("MMM DD, Y")
                : "N/A"}
            </PickupDropOff>
          </div>
          <div>
            <OneWayIconStyled />
          </div>
          <div>
            <div>
              {formatLocation(
                bookingDetails.returnCity,
                bookingDetails.returnState,
                bookingDetails.returnCountry,
              )}
            </div>
            <PickupDropOff>
              Dropoff:{" "}
              {bookingDetails.returnDate
                ? moment(bookingDetails.returnDate).format("MMM DD, Y")
                : "N/A"}
            </PickupDropOff>
          </div>
        </FlexRow>
      }
      styleText={{
        fontSize: "1.125rem",
        marginBottom: "1rem",
      }}
      styleLabel={{
        fontSize: "0.75rem",
      }}
    />
  );

  if (!bookingDetails) return null;

  return (
    <div data-testid="rental-booking-details">
      <CollapseStyled accordion bordered={false} defaultActiveKey={["1"]}>
        <PanelStyled header="Booking Details" key="1" forceRender>
          <Avatar
            icon={<Icon type="car" theme="filled" />}
            label="Car Rental"
            header="Booking type"
            styleHeader={{
              fontSize: "0.75rem",
              fontWeight: "normal",
            }}
            styleLabel={{
              fontSize: "0.875rem",
            }}
          />
          <FirstRow
            label="Renter name"
            text={startCase(lowerCase(bookingDetails.renterName)) || "N/A"}
            styleText={{
              fontSize: "0.875rem",
              marginBottom: "1rem",
            }}
            styleLabel={{
              fontSize: "0.75rem",
            }}
          />
          <OverlineLabel
            label="Rental agreement number"
            text={bookingDetails.rentalAgreementNumber || "N/A"}
            styleText={{
              fontSize: "0.875rem",
              marginBottom: "1rem",
            }}
            styleLabel={{
              fontSize: "0.75rem",
            }}
          />
          <OverlineLabel
            label="Car class"
            text={bookingDetails.rentalClassName || bookingDetails.rentalClassID || "N/A"}
            styleText={{
              fontSize: "0.875rem",
              marginBottom: "1rem",
            }}
            styleLabel={{
              fontSize: "0.75rem",
            }}
          />
          <OverlineLabel
            label="Customer service number"
            text={
              <a href={`tel:${bookingDetails.customerServiceNumber}`}>
                {toPhoneNumber(bookingDetails.customerServiceNumber)}
              </a>
            }
            styleText={{
              fontSize: "0.875rem",
              marginBottom: "1rem",
            }}
            styleLabel={{
              fontSize: "0.75rem",
            }}
          />
          {renderDetails()}
        </PanelStyled>
      </CollapseStyled>
    </div>
  );
};

CarRentalBookingDetails.propTypes = {
  bookingDetails: PropTypes.shape({
    returnState: PropTypes.string,
    rentalRate: PropTypes.number,
    rentalLocationCountry: PropTypes.string,
    rentalLocationCity: PropTypes.string,
    returnCountry: PropTypes.string,
    rentalClassID: PropTypes.string,
    rentalClassName: PropTypes.string,
    rentalAgreementNumber: PropTypes.string,
    rentalLocationState: PropTypes.string,
    returnDate: PropTypes.string,
    checkoutDate: PropTypes.string,
    customerServiceNumber: PropTypes.string,
    returnCity: PropTypes.string,
    rentalRateIndicator: PropTypes.string,
    renterName: PropTypes.string,
    returnLocationID: PropTypes.string,
  }),
};

export default memo(CarRentalBookingDetails);
