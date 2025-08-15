import { get } from "lodash";
import PropTypes from "prop-types";

import AddToTripButton from "./AddToTripButton";
import RemoveFromTripButton from "./RemoveFromTripButton";

const TripIndicatorField = ({ expense, field }) => {
  const { property } = field ?? {};
  const isTrip = get(expense, property);

  return (
    <>
      {isTrip ? (
        <RemoveFromTripButton {...{ expense, field }} />
      ) : (
        <div style={{ marginBottom: 0, marginTop: "1.25rem" }}>
          <AddToTripButton {...{ expense, field }} />
        </div>
      )}
    </>
  );
};

TripIndicatorField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
};

export default TripIndicatorField;
