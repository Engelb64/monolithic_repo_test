import gql from "graphql-tag";
import { cloneDeep } from "lodash";
import { useMutation } from "react-apollo";

import { BUBBLE_FRAGMENT, EVALUATED_EXPENSE_FORM_FRAGMENT } from "../services/graphql/fragments";
import { GET_EXPENSE } from "../services/graphql/queries";

export const UPDATE_BOOKING = gql`
  mutation updateBooking($expenseID: ID!, $input: [BookingUpdateInput], $bookingID: ID) {
    updateBooking(expenseID: $expenseID, input: $input, bookingID: $bookingID) {
      ID
      booking {
        ID
        type
        isUnmanaged
        platform
        sourceIDs {
          sourceName
          locked
          sourceID {
            ID
            orgID
          }
        }
        tmc {
          hasTMC
          tmcName
        }
        transaction {
          hasLevel2
          isSettled
        }
        airfare {
          flightLegs {
            airlineName
            arrivalTime
            carrierCode
            destinationAirportCode
            destinationAirportName
            departureTime
            flightDuration
            flightNumber
            originAirportCode
            originAirportName
            serviceClassCode
            serviceClassName
            travelDate
            departureDate
            arrivalDate
          }
          issueDate
          issuingCarrierName
          passengerName
          ticketNumber
          travelAgencyName
        }
        vehicleRental {
          checkoutDate
          rentalAgreementNumber
          customerServiceNumber
          rentalLocationCity
          rentalLocationState
          rentalLocationCountry
          rentalLocationID
          rentalClassID
          rentalClassName
          rentalRateIndicator
          rentalRate
          renterName
          programCode
          returnCity
          returnState
          returnCountry
          returnDate
          returnLocationID
          totalMiles
          rentalCompany
        }
        hotel {
          folioName
          arrivalDate
          departureDate
          roomRate
          roomTax
          propertyPhoneNumber
          customerServiceNumber
          renterName
          merchantName
          checkInDate
          checkOutDate
          checkInTime
          checkOutTime
          address {
            address
            address1
            address2
            city
            country
            postalCode
            state
          }
        }
        expenseID
      }
      form {
        ...EvaluatedExpenseFormFragment
      }
      bubbles {
        ...BubbleFragment
      }
    }
  }
  ${EVALUATED_EXPENSE_FORM_FRAGMENT}
  ${BUBBLE_FRAGMENT}
`;

export const AIRPORT_SEARCH = gql`
  query airportsSearch($input: String) {
    airportsSearch(input: $input) {
      code
      name
      iso_country
      municipality
    }
  }
`;

export const useUpdateBooking = (id, prioritizeRole) => {
  const [updateBooking] = useMutation(UPDATE_BOOKING, {
    update: (proxy, res) => {
      const query = {
        query: GET_EXPENSE,
        variables: {
          id,
          prioritizeRole,
        },
      };
      const cache = proxy.readQuery({
        ...query,
      });
      const expense = cloneDeep(cache?.expense);
      const updatedBooking = res?.data?.updateBooking?.booking;
      const bubbles = res?.data?.updateBooking?.bubbles;
      const evaluatedForm = res?.data?.updateBooking?.form;
      if (updatedBooking && expense.fields?.travel?.booking) {
        expense.fields.travel.booking = updatedBooking;
      }
      if (evaluatedForm && expense?.form) {
        expense.form = evaluatedForm;
      }
      if (bubbles && expense?.bubbles) {
        expense.bubbles = bubbles;
      }
      proxy.writeQuery({
        ...query,
        data: { expense },
      });
    },
  });

  return {
    updateBooking: (props) => {
      const input = { ...props };
      input.variables = { ...input.variables, expenseID: id };
      return updateBooking(input);
    },
  };
};
