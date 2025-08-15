import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Form } from "@core/ui-legacy";

import { COUNTRIES } from "../../common/useTravelInfo";
import { AIRPORT_SEARCH } from "../../common/useUpdateBooking";
import DataSelector from "../DataSelector";

const { Field } = Form;

const DivStyled = styled.div`
  .ant-select-selection {
    height: 3.5rem !important;
    width: 100% !important;
  }

  .ant-select-selection-selected-value {
    padding-top: 0.25rem;
  }

  .ant-select-selection__placeholder {
    padding-top: 0.5rem;
    height: 3.5rem;
  }
`;

const OriginAirportCodeField = ({
  form,
  property,
  onChange,
  flightLeg,
  isRequired,
  isDisabled,
}) => {
  const { data: countriesData } = useQuery(COUNTRIES, {
    fetchPolicy: "cache-first",
  });

  const getSubText = (value) => {
    const country = countriesData?.countries?.find((c) => c.isoCode === value.iso_country)?.name;
    return `${value.municipality}, ${country || value.iso_country}`;
  };

  const id = property + flightLeg?.bookingIndex + flightLeg?.index;
  const initialValue = flightLeg?.originAirportCode;
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    serverSearchKey: "input",
    query: AIRPORT_SEARCH,
    isServerMode: true,
    queryDataField: "airportsSearch",
    optionKey: "code",
    optionValue: "name",
    placeholder: "Select airport",
    variables: { input: initialValue },
    isNotCallEmptyQuery: !initialValue,
    "data-testid": property,
    formatSubtext: getSubText,
    onSelect: (code, options) => {
      const selectedValue = options?.find((a) => a.code === code);
      if (selectedValue.code && selectedValue.code !== flightLeg?.originAirportCode) {
        onChange([
          {
            op: "add",
            path: `/airfare/${flightLeg.bookingIndex}/flightLegs/${flightLeg.index}/originAirportCode`,
            value: selectedValue.code,
          },
          {
            op: "add",
            path: `/airfare/${flightLeg.bookingIndex}/flightLegs/${flightLeg.index}/originAirportName`,
            value: selectedValue.name,
          },
        ]);
      }
    },
  };

  return (
    <DivStyled>
      <Field
        as={DataSelector}
        options={{
          id,
          rules: [
            {
              required: isRequired,
              message: "Please fill the departure airport",
            },
          ],
          initialValue,
        }}
        item={{
          label: "Departure airport",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

OriginAirportCodeField.defaultProps = {
  isDisabled: false,
};

OriginAirportCodeField.propTypes = {
  form: PropTypes.object,
  onChange: PropTypes.func,
  property: PropTypes.string,
  flightLeg: PropTypes.object,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
};

export default OriginAirportCodeField;
