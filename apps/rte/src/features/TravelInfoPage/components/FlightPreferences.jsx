import { useEffect, useState } from "react";
import { capitalize } from "lodash";
import PropTypes from "prop-types";

import { Form, Notifier } from "@core/ui-legacy";

import { useUpdateTravelPrefs } from "../../../common/useTravelInfo";
import {
  AIRLINE_PREFERENCE,
  ALLIANCE_PREFERENCE,
  CABIN_CLASS,
  CABIN_CLASS_NAMES,
  CHANGEABLE,
  FLAT_BED,
  FLIGHT_PREFERENCE,
  IN_SEAT_POWER,
  MEAL_PREFERENCES,
  PREFERRED_SEAT,
  REFUNDABLE,
  SEAT_AMENITY_TYPES,
  SEAT_POSITIONS,
  STOPS_PREFERENCE,
  WIFI,
} from "../constants";
import CancelModal from "./CancelModal";
import FlightPreferencesForm from "./FlightPreferencesForm";
import { Block, ButtonCancel, ButtonEdit, ButtonUpdate, Title } from "./styledComponents";

const FlightPreferences = ({
  form,
  data,
  isEditMode,
  setEditMode,
  airlines,
  userID,
  preferencesTypes,
  addChangesCallback,
}) => {
  const [isShowCancelDialog, setShowCancelDialog] = useState(false);

  const { updateTravelPrefs, loading } = useUpdateTravelPrefs(userID);
  const airPref = data?.airPref;
  const seatLocationUpTo3 = airPref?.seatLocationPrefs?.find(
    (pref) => pref.maxFlightDurationInHours === 3,
  );
  const seatLocationUpTo6 = airPref?.seatLocationPrefs?.find(
    (pref) => pref.maxFlightDurationInHours === 6,
  );
  const seatLocationOver6 = airPref?.seatLocationPrefs?.find(
    (pref) => pref.maxFlightDurationInHours === 12,
  );

  useEffect(() => {
    addChangesCallback(() => form.isFieldsTouched(), FLIGHT_PREFERENCE);
  }, []);

  const onSubmit = (e, isCancelMode) => {
    form.validateFields(async (err, values) => {
      if (isCancelMode || !err) {
        const fareTypes = [];
        if (values[CHANGEABLE]) fareTypes.push(CHANGEABLE);
        if (values[REFUNDABLE]) fareTypes.push(REFUNDABLE);

        const seatAmenityTypes = [];
        if (values[FLAT_BED]) seatAmenityTypes.push(FLAT_BED);
        if (values[WIFI]) seatAmenityTypes.push(WIFI);
        if (values[IN_SEAT_POWER]) seatAmenityTypes.push(IN_SEAT_POWER);

        const getSeatLocationPrefs = () =>
          [3, 6, 12].map((h) => {
            const cabins = [];
            if (values[`${h}_${CABIN_CLASS.economy}`]) cabins.push(CABIN_CLASS.economy);
            if (values[`${h}_${CABIN_CLASS.premium_economy}`])
              cabins.push(CABIN_CLASS.premium_economy);
            if (values[`${h}_${CABIN_CLASS.business}`]) cabins.push(CABIN_CLASS.business);
            if (values[`${h}_${CABIN_CLASS.first}`]) cabins.push(CABIN_CLASS.first);

            let position = values[`${h}_${PREFERRED_SEAT}`];
            if (!position || !position?.length) {
              position = SEAT_POSITIONS.UNKNOWN_POSITION;
            } else if (
              position.includes(preferencesTypes.seatLocations[0].ID) &&
              position.includes(preferencesTypes.seatLocations[1].ID)
            ) {
              position = SEAT_POSITIONS.AISLE_OR_WINDOW;
            } else {
              [position] = position;
            }

            return {
              cabins,
              isBulkHeadPref: !!values[`${h}_bulkhead_seats`],
              maxFlightDurationInHours: h,
              position,
            };
          });

        try {
          const request = {
            spotnana: {
              preferences: {
                airPref: {
                  airlinePrefs: [
                    {
                      airlines: values[AIRLINE_PREFERENCE] ?? null,
                    },
                  ],
                  alliancePref: values[ALLIANCE_PREFERENCE]?.length
                    ? {
                        alliances: values[ALLIANCE_PREFERENCE],
                      }
                    : null,
                  farePref: fareTypes.length
                    ? {
                        fareTypes,
                      }
                    : null,
                  mealPref:
                    values[MEAL_PREFERENCES] && values[MEAL_PREFERENCES].length
                      ? {
                          inclMealPrefs: values[MEAL_PREFERENCES],
                        }
                      : null,
                  numStopPref: values[STOPS_PREFERENCE]
                    ? {
                        numOfStops: Number(values[STOPS_PREFERENCE]),
                      }
                    : null,
                  seatAmenityPref: seatAmenityTypes.length
                    ? {
                        seatAmenityTypes,
                      }
                    : null,
                  seatLocationPrefs: getSeatLocationPrefs(),
                },
              },
            },
          };

          if (!form.isFieldsTouched()) {
            setEditMode(false);
            return;
          }
          if (isCancelMode) {
            setShowCancelDialog(true);
            return;
          }

          await updateTravelPrefs({
            variables: {
              input: request,
            },
          });

          Notifier.notification({
            type: "success",
            message: "Changes saved",
            description: "Flight preferences have been saved.",
          });
          setEditMode(false);
        } catch {
          Notifier.notification({
            type: "error",
            message: "Changes save",
            description: "Flight preferences have not been saved.",
          });
        }
      }
    });
  };

  const onOk = () => setShowCancelDialog(false);

  const onDiscardChanges = () => {
    setEditMode(false);
    setShowCancelDialog(false);
  };

  const onClickCancel = () => {
    onSubmit(null, true);
  };

  const getAction = () =>
    isEditMode ? (
      <ButtonCancel
        id="cancel-trav-prefs-btn"
        data-testid="cancel-trav-prefs-btn"
        type="quaternary"
        onClick={onClickCancel}
      >
        Cancel
      </ButtonCancel>
    ) : (
      <ButtonEdit
        id="edit-trav-prefs-btn"
        data-testid="edit-trav-prefs-btn"
        type="quaternary"
        onClick={() => setEditMode(true)}
      >
        Edit
      </ButtonEdit>
    );

  const getBlockValue = (value, text, emptyText) => (
    <Block>
      <Block.Title>{text}</Block.Title>
      <Block.Value isDisabled={!value}>{value || emptyText || `Not provided`}</Block.Value>
    </Block>
  );

  const getFlightsPrefsText = (seatLocation) => {
    if (!seatLocation) return "";

    const rows = [];
    if (seatLocation.cabins?.length) {
      rows.push(
        <div key="cabins">
          {seatLocation.cabins.map((cab) => CABIN_CLASS_NAMES[cab]).join(", ")}
        </div>,
      );
    }
    if (seatLocation.isBulkHeadPref) {
      rows.push(<div key="isBulkHeadPref">Prefer bulkhead seats</div>);
    }
    if (seatLocation.position && seatLocation.position !== SEAT_POSITIONS.UNKNOWN_POSITION) {
      rows.push(
        <div key="position">
          {capitalize(seatLocation.position.split("_").join(" ").concat(" seat"))}
        </div>,
      );
    }
    return rows.length ? rows : "";
  };

  return (
    <>
      <Title>
        <Title.Text>Flights</Title.Text>
        {getAction()}
      </Title>
      <Form id="flights">
        {isEditMode ? (
          <FlightPreferencesForm
            form={form}
            data={airPref}
            airlines={airlines}
            preferencesTypes={preferencesTypes}
          />
        ) : (
          <>
            {getBlockValue(
              preferencesTypes.numOfStops?.find(
                (num) => Number(num.ID) === airPref?.numStopPref?.numOfStops,
              )?.name,
              "Flight preferences",
              "No preference",
            )}
            {getBlockValue(
              airPref?.alliancePref?.alliances
                ? airPref?.alliancePref?.alliances
                    .map(
                      (al) =>
                        preferencesTypes.alliances?.find((alliance) => alliance.ID === al)?.name,
                    )
                    .join(", ")
                : "",
              "Flight alliance",
            )}
            {getBlockValue(airPref?.airlinePrefs?.[0]?.airlines?.join(", "), "Preferred airlines")}
            {getBlockValue(
              getFlightsPrefsText(seatLocationUpTo3),
              "Flights up to 3 hours preference",
            )}
            {getBlockValue(
              getFlightsPrefsText(seatLocationUpTo6),
              "Flights up to 6 hours preference",
            )}
            {getBlockValue(
              getFlightsPrefsText(seatLocationOver6),
              "Flights above 6 hours preference",
            )}
            {getBlockValue(
              airPref?.seatAmenityPref?.seatAmenityTypes
                ?.map((val) => SEAT_AMENITY_TYPES[val])
                ?.join(", "),
              "Seat amenities",
            )}
            {getBlockValue(
              airPref?.mealPref?.inclMealPrefs
                ?.map(
                  (code) => preferencesTypes.inclMealPrefs?.find((meal) => meal.ID === code)?.name,
                )
                ?.join(", "),
              "Meals - Preferred food",
              "No preference",
            )}
            {getBlockValue(
              airPref?.farePref?.fareTypes?.map((val) => capitalize(val))?.join(", "),
              "Fare attributes",
            )}
          </>
        )}
      </Form>
      {isEditMode ? (
        <ButtonUpdate
          id="update-trav-prefs-btn"
          data-testid="update-trav-prefs-btn"
          type="primary"
          size="large"
          onClick={onSubmit}
          loading={loading}
        >
          Update
        </ButtonUpdate>
      ) : null}
      <CancelModal isVisible={isShowCancelDialog} onCancel={onDiscardChanges} onOk={onOk} />
    </>
  );
};

FlightPreferences.propTypes = {
  form: PropTypes.object,
  data: PropTypes.object,
  isEditMode: PropTypes.bool,
  setEditMode: PropTypes.func.isRequired,
  airlines: PropTypes.array,
  userID: PropTypes.string,
  preferencesTypes: PropTypes.object,
};

export default Form.create({})(FlightPreferences);
