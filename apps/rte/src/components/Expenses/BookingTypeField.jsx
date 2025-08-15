import { useMemo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Avatar, Form, Select } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AirplaneIcon from "../../assets/imgs/airplane.svg?react";
import CarIcon from "../../assets/imgs/car.svg?react";
import HotelIcon from "../../assets/imgs/lodging.svg?react";
import NoneIcon from "../../assets/imgs/not_a_booking.svg?react";
import { BookingType } from "../Booking/types";

const AirplaneTypeIcon = styled(AirplaneIcon)`
  transform: rotate(-90deg);
  margin-right: 0.25rem;
  margin-bottom: 0.25rem;
  color: ${Colors.midnight};
  width: 1rem;
`;

const CarTypeIcon = styled(CarIcon)`
  margin-bottom: 0.25rem;
  margin-right: 0.25rem;
  color: ${Colors.midnight};
  width: 1rem;
`;

const HotelTypeIcon = styled(HotelIcon)`
  margin-bottom: 0.25rem;
  margin-right: 0.25rem;
  color: ${Colors.midnight};
  width: 1rem;
`;

const NoneTypeIcon = styled(NoneIcon)`
  margin-bottom: 0.25rem;
  margin-right: 0.25rem;
  color: ${Colors.midnight};
  width: 1rem;
`;

const { Field } = Form;

const errMsg = "Select a booking type";

const BookingTypeField = ({ form, onChange, value, field, canEdit }) => {
  const { id, initialValue, children } = useMemo(() => {
    if (!field) {
      return {};
    }

    return {
      id: `${field.property}-${field.ID}`,
      initialValue: value,
      children: (field?.values ?? []).map((v) => {
        let Icon;
        switch (v.ID) {
          case "airfare":
            Icon = AirplaneTypeIcon;
            break;
          case "hotel":
            Icon = HotelTypeIcon;
            break;
          case "vehicleRental":
            Icon = CarTypeIcon;
            break;
          case "none":
            Icon = NoneTypeIcon;
            break;
          default:
            break;
        }
        return (
          <Select.Option value={v.ID} key={v.ID}>
            {Icon ? <Icon /> : null}
            {v.name}
          </Select.Option>
        );
      }),
    };
  }, [value, field]);

  const element = {
    size: "large",
    allowClear: false,
    disabled: !field?.isEnabled,
    placeholder: "Select a booking type",
    "data-testid": id,
    onChange,
    children,
  };

  if (!canEdit || !field?.isEnabled) {
    let label = "";
    let Icon = null;

    switch (initialValue) {
      case BookingType.airfare:
        label = "Airfare";
        Icon = AirplaneTypeIcon;
        break;
      case BookingType.hotel:
        label = "Lodging";
        Icon = HotelTypeIcon;
        break;
      case BookingType.vehicleRental:
        label = "Car Rental";
        Icon = CarTypeIcon;
        break;
      case BookingType.none:
      case BookingType.unknown:
        break;
      default:
        break;
    }

    if (!Icon) {
      return "None booking type";
    }

    return (
      <Avatar
        icon={<Icon />}
        label={label}
        header="Booking type"
        styleHeader={{
          fontSize: "0.75rem",
          fontWeight: 375,
        }}
        styleLabel={{
          fontSize: "0.875rem",
          fontWeight: 600,
        }}
        styleAvatar={{
          background: "transparent",
          border: `1px solid ${Colors.midnight}`,
        }}
      />
    );
  }
  return (
    <div>
      <Field
        as={Select}
        options={{
          id,
          rules: [
            {
              required: field?.isRequired,
              message: errMsg,
            },
            {
              validator: (rule, value, callback) => {
                if (field?.isRequired && value === "none") {
                  callback(errMsg);
                } else {
                  callback();
                }
              },
            },
          ],
          initialValue,
        }}
        item={{
          label: field?.name,
          form,
        }}
        element={element}
      />
    </div>
  );
};

BookingTypeField.propTypes = {
  form: PropTypes.object,
  onChange: PropTypes.func,
  value: PropTypes.string,
  field: PropTypes.object,
  canEdit: PropTypes.bool,
};

export default BookingTypeField;
