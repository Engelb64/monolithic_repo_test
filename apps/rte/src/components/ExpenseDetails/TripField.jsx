import { useContext, useEffect, useState } from "react";
import { get, isEmpty } from "lodash";
import { DateTime } from "luxon";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Form, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import { GET_TRIP, GET_TRIPS } from "../../services/graphql/queries";
import featureFlags from "../../utils/featureFlags";
import DataSelector from "../DataSelector";
import TripModal from "../Expenses/TripModal";
import ReadOnlyField from "../ReadOnlyField";

const { Field } = Form;

const DivStyled = styled.div`
  display: flex;
  flex-direction: row;

  .ant-form-item-no-colon label {
    opacity: 1 !important;
  }

  .ant-select-selection {
    height: 3.5rem !important;
  }

  .ant-select-selection-selected-value {
    padding-top: 0.25rem;
  }

  .ant-select-selection__placeholder {
    padding-top: 0.5rem;
    height: 3.5rem;
  }

  .ant-form-item {
    width: calc(50% - 1.5rem) !important;
    min-width: 27.1875rem !important;
  }
`;

const ReadOnlySubText = styled.div`
  font-size: 0.75em;
  color: ${Colors.monumental};
`;

const EditTripButtonWrapper = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  margin-top: 0.75rem;
  margin-left: 0.75rem;
`;

const EditTripButton = styled.span`
  color: ${Colors.link_blue};
  border-bottom: 1px solid ${Colors.link_blue};
  cursor: pointer;

  :active {
    color: ${Colors.classic_blue};
    border-color: ${Colors.classic_blue};
  }
`;

const TripField = ({ expense, field, isFieldUpdating }) => {
  const { isRequired = false, property, name } = field ?? {};
  const [modalType, setModalType] = useState(null);
  const [isTripModalVisible, setTripModalVisibility] = useState(false);
  const [trip, setTrip] = useState(null);
  const [tripOptions, setTripOptions] = useState([]);
  const tripID = get(expense, property);
  const travelerID = get(expense, "fields.travel.travelerID");
  const { form, canEdit, updateExpense } = useContext(ExpenseDetailsContext);
  const authUser = useContext(AuthUserContext);

  const isShowTripModal = !userHasFeatures(authUser.toggles, [featureFlags.TRIPS_HUB]);

  const { data: tripData, loading: tripDataLoading } = useQuery(GET_TRIP, {
    variables: {
      tripID,
    },
    fetchPolicy: "network-only",
    skip: !tripID,
  });

  let isTravelerDelegate = false;
  if (travelerID !== authUser.ID) {
    const expenseDelegateOf = new Set(authUser.delegateOf?.map((item) => item.ID));
    isTravelerDelegate = expenseDelegateOf.has(travelerID);
  }

  const { data: allTripsData } = useQuery(GET_TRIPS, {
    variables: {
      userid: expense.userID,
      search: false,
    },
    fetchPolicy: "cache-and-network",
  });

  const { data: tripsData } = useQuery(GET_TRIPS, {
    variables: {
      userid: expense.userID,
      search: true,
    },
    fetchPolicy: "network-only",
  });

  const onCreateTripActionClick = () => {
    setModalType("create");
    setTripModalVisibility(true);
  };

  const actionTxt = "+ Create a New Trip";
  const actions = [
    {
      label: actionTxt,
      disabled: false,
      onSelect: onCreateTripActionClick,
    },
  ];

  useEffect(() => {
    if (tripData?.trip) {
      tripData.trip.subText = formatTripDates(tripData.trip);
      setTrip(tripData.trip);
    }
  }, [tripData]);

  useEffect(() => {
    setTripOptions(
      tripsData?.trips.map((trip) => ({
        ...trip,
        subText: formatTripDates(trip),
      })),
    );
  }, [tripsData]);

  const setTripFieldValue = (value) => {
    form.setFieldsValue({
      "fields.travel.tripID": value,
    });
  };

  const formatTripDates = (trip) => {
    const startYear = DateTime.fromISO(trip.startDateTime).year;
    const endYear = DateTime.fromISO(trip.endDateTime).year;
    const startDateFormatted = DateTime.fromISO(trip.startDateTime, {
      zone: "utc",
    }).toFormat(`MMM d ${startYear === endYear ? "" : "yyyy"}`);
    const endDateFormatted = DateTime.fromISO(trip.endDateTime, {
      zone: "utc",
    }).toFormat("MMM d yyyy");

    const formattedTripDates = `${startDateFormatted} - ${endDateFormatted}`;
    return formattedTripDates;
  };

  const initialValue = trip;

  if (!canEdit) {
    // value is ID, so don't show anything if no name to show
    const getText = () => {
      let text = "";
      if (tripDataLoading) {
        text = <Spin size="small" spinning loadingOutlined blur />;
      } else if (trip?.name) {
        text = (
          <>
            <div>{trip.name}</div>
            <ReadOnlySubText>{trip.subText}</ReadOnlySubText>
          </>
        );
      }
      return text;
    };
    return (
      <ReadOnlyField label={field?.name} required={field?.isRequired || false} text={getText()} />
    );
  }

  const onTripModalClose = () => {
    setModalType(null);
    setTripModalVisibility(false);
  };

  const onEditTripButtonClick = () => {
    setModalType("edit");
    setTripModalVisibility(true);
  };

  return (
    <>
      <TripModal
        expense={expense}
        field={field}
        modalType={modalType}
        visible={isTripModalVisible}
        onClose={onTripModalClose}
        trip={trip}
        setTrip={setTrip}
        formatTripDates={formatTripDates}
        setTripFieldValue={setTripFieldValue}
        dataLoading={isFieldUpdating || tripDataLoading}
      />
      <DivStyled>
        <Field
          as={DataSelector}
          options={{
            actionOptions: isShowTripModal && actions,
            id: property,
            initialValue,
            rules: [
              {
                required: isRequired,
                message: "Required field",
              },
            ],
          }}
          item={{
            label: name,
            text: initialValue,
            form,
          }}
          element={{
            actionOptions: actions,
            disabled: travelerID !== authUser.ID && !isTravelerDelegate,
            size: "large",
            allowClear: !isRequired,
            notFoundContentWithAction: "No trips yet",
            scrollableAreaId: property,
            placeholder: "Choose a trip",
            // show the selected option in the dropdown if not already included
            children:
              trip && tripOptions && !tripOptions.includes(trip)
                ? [...tripOptions, trip]
                : tripOptions,
            query: GET_TRIPS,
            variables: { userid: expense.userID, search: true },
            queryDataField: "trips",
            serverSearchKey: "name",
            fetchPolicy: "cache-and-network",
            totalValuesSize: allTripsData?.trips?.length,
            onSelect: (value) => {
              if (value === initialValue || value === actionTxt) return;
              updateExpense(field, expense.ID, { [property]: value });
            },
            formatSubtext: formatTripDates,
          }}
        />
        {isShowTripModal &&
          (!isEmpty(trip) || isFieldUpdating) &&
          (travelerID === authUser.ID || isTravelerDelegate) && (
            <EditTripButtonWrapper onClick={onEditTripButtonClick}>
              <EditTripButton>Edit trip</EditTripButton>
            </EditTripButtonWrapper>
          )}
      </DivStyled>
    </>
  );
};

TripField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
};

export default TripField;
