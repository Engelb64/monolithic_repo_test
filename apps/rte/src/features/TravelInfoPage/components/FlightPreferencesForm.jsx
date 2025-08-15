import PropTypes from "prop-types";
import styled from "styled-components";

import { Checkbox, Divider, Form } from "@core/ui-legacy";

import DataSelector from "../../../components/DataSelector";
import {
  AIRLINE_PREFERENCE,
  ALLIANCE_PREFERENCE,
  CABIN_CLASS,
  CABIN_CLASS_NAMES,
  CHANGEABLE,
  FLAT_BED,
  FLIGHT_DURATION,
  IN_SEAT_POWER,
  MEAL_PREFERENCES,
  PREFERRED_SEAT,
  REFUNDABLE,
  SEAT_POSITIONS,
  STOPS_PREFERENCE,
  WIFI,
} from "../constants";
import { Block, MarginLessBlock, Title } from "./styledComponents";

const CheckboxStyled = styled(Checkbox)`
  margin-bottom: 0.5rem !important;
`;
const WideDataSelector = styled(DataSelector)`
  max-width: 21.875rem !important;
`;
const PreferredSeat = styled(WideDataSelector)`
  margin-top: 0.25rem;
  margin-bottom: 0.5rem !important;
`;
const DividerStyled = styled(Divider)`
  margin: 1rem 0;
`;

const FlightPreferencesForm = ({ form, data, airlines, preferencesTypes }) => {
  const getCabinPrefs = (title, hours) => {
    const currentSeatPref = data?.seatLocationPrefs?.find(
      (pref) => pref.maxFlightDurationInHours === hours,
    );
    let positions;

    if (currentSeatPref?.position === SEAT_POSITIONS.AISLE_OR_WINDOW) {
      positions = preferencesTypes.seatLocations.map((s) => s.ID);
    } else {
      positions =
        currentSeatPref?.position && currentSeatPref?.position !== SEAT_POSITIONS.UNKNOWN_POSITION
          ? [currentSeatPref?.position]
          : [];
    }

    return (
      <Block>
        <Title.Subtitle>{title}</Title.Subtitle>
        <Title.Description>Preferred cabin class:</Title.Description>
        <Form.Field
          as={CheckboxStyled}
          options={{
            id: `${hours}_${CABIN_CLASS.economy}`,
            valuePropName: "checked",
            initialValue: !!currentSeatPref?.cabins?.includes(CABIN_CLASS.economy),
          }}
          item={{
            form,
          }}
          element={{
            disabled: false,
            children: CABIN_CLASS_NAMES[CABIN_CLASS.economy],
          }}
        />
        <Form.Field
          as={CheckboxStyled}
          options={{
            id: `${hours}_${CABIN_CLASS.premium_economy}`,
            valuePropName: "checked",
            initialValue: currentSeatPref?.cabins?.includes(CABIN_CLASS.premium_economy),
          }}
          item={{
            form,
          }}
          element={{
            disabled: false,
            children: CABIN_CLASS_NAMES[CABIN_CLASS.premium_economy],
          }}
        />
        <Form.Field
          as={CheckboxStyled}
          options={{
            id: `${hours}_${CABIN_CLASS.business}`,
            valuePropName: "checked",
            initialValue: currentSeatPref?.cabins?.includes(CABIN_CLASS.business),
          }}
          item={{
            form,
          }}
          element={{
            disabled: false,
            children: CABIN_CLASS_NAMES[CABIN_CLASS.business],
          }}
        />
        <Form.Field
          as={CheckboxStyled}
          options={{
            id: `${hours}_${CABIN_CLASS.first}`,
            valuePropName: "checked",
            initialValue: currentSeatPref?.cabins?.includes(CABIN_CLASS.first),
          }}
          item={{
            form,
          }}
          element={{
            disabled: false,
            children: CABIN_CLASS_NAMES[CABIN_CLASS.first],
          }}
        />
        <Form.Field
          as={PreferredSeat}
          options={{
            id: `${hours}_${PREFERRED_SEAT}`,
            initialValue: positions,
          }}
          item={{
            label: "Preferred seat",
            required: false,
            form,
          }}
          element={{
            allowClear: true,
            placeholder: "Select seat",
            size: "large",
            mode: "multiple",
            children: preferencesTypes.seatLocations,
            "data-testid": `${hours}_${PREFERRED_SEAT}`,
          }}
        />
        <Form.Field
          as={CheckboxStyled}
          options={{
            id: `${hours}_bulkhead_seats`,
            valuePropName: "checked",
            initialValue: currentSeatPref?.isBulkHeadPref,
          }}
          item={{
            form,
          }}
          element={{
            disabled: false,
            children: "Prefer bulkhead seats",
          }}
        />
      </Block>
    );
  };

  return (
    <>
      <Block>
        <Form.Field
          as={WideDataSelector}
          options={{
            id: STOPS_PREFERENCE,
            initialValue: data?.numStopPref?.numOfStops?.toString() ?? null,
          }}
          item={{
            label: "Flight preferences",
            required: false,
            form,
          }}
          element={{
            allowClear: true,
            placeholder: "No preference",
            size: "large",
            children: preferencesTypes.numOfStops,
            "data-testid": STOPS_PREFERENCE,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={WideDataSelector}
          options={{
            id: ALLIANCE_PREFERENCE,
            initialValue: data?.alliancePref?.alliances ?? null,
          }}
          item={{
            label: "Flight alliance",
            required: false,
            form,
          }}
          element={{
            allowClear: true,
            mode: "multiple",
            placeholder: "No preference",
            size: "large",
            children: preferencesTypes.alliances,
            "data-testid": ALLIANCE_PREFERENCE,
          }}
        />
      </Block>
      <Block>
        <Form.Field
          as={WideDataSelector}
          options={{
            id: AIRLINE_PREFERENCE,
            initialValue: data?.airlinePrefs?.[0]?.airlines,
          }}
          item={{
            label: "Preferred airlines",
            required: false,
            form,
          }}
          element={{
            allowClear: true,
            mode: "multiple",
            placeholder: "Select preferred airlines",
            size: "large",
            children: airlines?.map((airline) => ({
              ID: airline.airlineName,
              name: airline.airlineName,
            })),
            "data-testid": AIRLINE_PREFERENCE,
          }}
        />
      </Block>

      {getCabinPrefs("Flights up to 3 hours preference", FLIGHT_DURATION.upTo3h)}
      {getCabinPrefs("Flights up to 6 hours preference", FLIGHT_DURATION.upTo6h)}
      {getCabinPrefs("Flights above 6 hours preference", FLIGHT_DURATION.over6h)}

      <DividerStyled />
      <MarginLessBlock>
        <Title.Description>Seat amenities:</Title.Description>
        <Form.Field
          as={CheckboxStyled}
          options={{
            id: WIFI,
            valuePropName: "checked",
            initialValue: data?.seatAmenityPref?.seatAmenityTypes?.includes(WIFI),
          }}
          item={{
            form,
          }}
          element={{
            disabled: false,
            children: "Wi-fi",
          }}
        />
        <Form.Field
          as={CheckboxStyled}
          options={{
            id: FLAT_BED,
            valuePropName: "checked",
            initialValue: data?.seatAmenityPref?.seatAmenityTypes?.includes(FLAT_BED),
          }}
          item={{
            form,
          }}
          element={{
            disabled: false,
            children: "Flatbed",
          }}
        />
        <Form.Field
          as={CheckboxStyled}
          options={{
            id: IN_SEAT_POWER,
            valuePropName: "checked",
            initialValue: data?.seatAmenityPref?.seatAmenityTypes?.includes(IN_SEAT_POWER),
          }}
          item={{
            form,
          }}
          element={{
            disabled: false,
            children: "In-seat power",
          }}
        />
      </MarginLessBlock>
      <MarginLessBlock>
        <Form.Field
          as={WideDataSelector}
          options={{
            id: MEAL_PREFERENCES,
            initialValue: data?.mealPref?.inclMealPrefs,
          }}
          item={{
            label: "Meals - Preferred food",
            required: false,
            form,
          }}
          element={{
            allowClear: true,
            mode: "multiple",
            placeholder: "Select food preference",
            size: "large",
            children: preferencesTypes.inclMealPrefs,
            "data-testid": MEAL_PREFERENCES,
          }}
        />
      </MarginLessBlock>
      <Block>
        <Title.DescriptionBlock>Fare attributes:</Title.DescriptionBlock>
        <Form.Field
          as={CheckboxStyled}
          options={{
            id: CHANGEABLE,
            valuePropName: "checked",
            initialValue: data?.farePref?.fareTypes?.includes(CHANGEABLE),
          }}
          item={{
            form,
          }}
          element={{
            disabled: false,
            children: "Changeable",
          }}
        />
        <Form.Field
          as={CheckboxStyled}
          options={{
            id: REFUNDABLE,
            valuePropName: "checked",
            initialValue: data?.farePref?.fareTypes?.includes(REFUNDABLE),
          }}
          item={{
            form,
          }}
          element={{
            disabled: false,
            children: "Refundable",
          }}
        />
      </Block>
    </>
  );
};

FlightPreferencesForm.propTypes = {
  form: PropTypes.object,
  data: PropTypes.object,
  airlines: PropTypes.array,
  preferencesTypes: PropTypes.shape({
    alliances: PropTypes.array,
    inclMealPrefs: PropTypes.array,
    numOfStops: PropTypes.array,
    seatLocations: PropTypes.array,
  }),
};

export default FlightPreferencesForm;
