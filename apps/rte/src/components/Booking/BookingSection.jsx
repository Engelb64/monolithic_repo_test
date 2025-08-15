/**
 * This is a facade to wraper BookingComponent as a Section
 * It may have consequences all of the way down the component chain, as children/grandchildren
 */
import { useContext, useMemo } from "react";
import PropTypes from "prop-types";

import { RoleCode } from "@core/access-checker";

import Booking from ".";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import { BookingPlatform } from "../../utils/constants";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import featureFlags from "../../utils/featureFlags";
import { SectionByBookingType } from "./types";

const BookingSection = ({ expense, field, authUser }) => {
  const { fields } = field;
  const { prioritizeRole, tmcEnabled } = useContext(ExpenseDetailsContext);
  const { ID, merchant, isOOP, amount, dateTime, userID } = expense;
  const booking = expense?.fields?.travel?.booking;
  const org = authUser.organization;
  const transactionDetails = {
    mcc: merchant?.categoryCode || null,
    amount: expense?.fields?.forex?.billingCurrency?.amountRaw || amount || null,
    createdDateTime: dateTime || null,
  };

  const bookingType = booking?.type;
  const isBookingFormVisible = useMemo(() => {
    const sectionName = SectionByBookingType[bookingType];
    const formSection = fields?.find(
      (item) => item?.name?.toLowerCase() === sectionName?.toLowerCase(),
    );
    return formSection?.isVisible || false;
  }, [fields, bookingType]);

  const tripContextEnabled = userHasFeatures(authUser.toggles, [featureFlags.EXPENSE_TRIP_CONTEXT]);

  const isTravelerEnabled = userHasFeatures(authUser.toggles, [featureFlags.TRAVELER]);

  const isBookingToggleEnabled = useIsUserEntitledTo({
    roles: [RoleCode.TM, RoleCode.travelArranger, RoleCode.traveler],
  });

  const isBookingMatchingEnabled = userHasFeatures(authUser.toggles, [
    featureFlags.BOOKING_MATCHING,
  ]);

  return (
    <Booking
      isOOP={isOOP}
      fields={fields || []}
      booking={booking}
      expenseID={ID}
      spenderID={userID}
      platform={booking?.platform ?? BookingPlatform.external}
      organization={org}
      userRole={prioritizeRole}
      merchant={merchant}
      tmcEnabled={tmcEnabled}
      transactionDetails={transactionDetails}
      tripContextEnabled={tripContextEnabled}
      isBookingToggleEnabled={isBookingToggleEnabled && isTravelerEnabled}
      isBookingMatchingEnabled={isBookingMatchingEnabled}
      isBookingFormVisible={isBookingFormVisible}
    />
  );
};

BookingSection.propTypes = {
  authUser: PropTypes.object,
  expense: PropTypes.object.isRequired,
  field: PropTypes.object.isRequired,
};

export default withAuthUser(BookingSection);
