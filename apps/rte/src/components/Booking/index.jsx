import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { isEmpty, isEqual } from "lodash";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";

import { Avatar, Divider, Modal, Notifier, Skeleton } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import { useUpdateBooking } from "../../common/useUpdateBooking";
import { DETACH_BOOKING, GET_BOOKING } from "../../services/graphql/queries";
import { SECTION_PROPERTY } from "../../utils/constants";
import featureFlags from "../../utils/featureFlags";
import { getTravelPartnerInfo } from "../../utils/travel";
import ComponentError from "../ComponentError";
import MessageField from "../ExpenseDetails/MessageField";
import BookingPlatformField from "../Expenses/BookingPlatformField";
import BookingTypeField from "../Expenses/BookingTypeField";
import AirfareBooking from "./AirfareBooking/index";
import HotelBooking from "./HotelBooking";
import { skeletonProps } from "./skeleton";
import { AirplaneTypeIcon, CarTypeIcon, HotelTypeIcon, SpinStyled } from "./StyledComponents";
import TMCBookingMatcher from "./TMCBookingMatcher";
import { BookingType } from "./types";
import VehicleRentalBooking from "./VehicleRentalBooking/index";

const Booking = ({
  isOOP,
  fields,
  booking,
  userRole,
  spenderID,
  expenseID,
  loadBooking,
  organization,
  transactionDetails,
  merchant,
  platform,
  tmcEnabled,
  tripContextEnabled,
  isBookingToggleEnabled,
  isBookingMatchingEnabled,
  isBookingFormVisible,
}) => {
  const {
    setLoadingFields = () => {},
    form,
    canEdit,
    setNeedRefetchExpense,
  } = useContext(ExpenseDetailsContext);

  // TODO: CV3-24012 We need update (airfare/hotel/vehicleRental) form on transaction detail data (amount, merchant, transactionDate) update
  const { amount, createdDateTime } = transactionDetails;
  const formRef = useRef(form);
  const bookingTypeRef = useRef(booking?.type);
  useEffect(() => {
    if (bookingTypeRef.current) {
      formRef.current.resetFields([SECTION_PROPERTY[booking?.type]]);
    }
  }, [merchant, amount, createdDateTime]);

  const { data, loading, error } = useQuery(GET_BOOKING, {
    variables: {
      bookingID: booking?.ID,
    },
    skip: !loadBooking || !booking?.ID,
  });
  const { toggles } = useContext(AuthUserContext);
  const hasManualBookingMatching = userHasFeatures(toggles, [featureFlags.BOOKING_MATCHING]);

  const { updateBooking } = useUpdateBooking(expenseID, userRole);

  const [internalBooking, setInternalBooking] = useState({ ...booking });
  const [isAttachLoading, setAttachLoading] = useState(false);

  const [detachBookingFromExpense, { loading: isDetachLoading }] = useMutation(DETACH_BOOKING);

  const attachBooking = useCallback(
    async (bookingID) => {
      try {
        setAttachLoading(true);
        await updateBooking({
          variables: {
            input: [
              {
                op: "add",
                path: "/expenseID",
                value: expenseID,
              },
            ],
            bookingID,
          },
        });

        setAttachLoading(false);
        Notifier.notification({
          type: "success",
          message: "Update booking",
          description: `Booking updated successfully!`,
        });
      } catch (e) {
        let errorMsg = "Failed to update. Please try again.";
        if ((e?.message || "").includes("already attached")) {
          errorMsg = "The booking you are trying to attach is already attached to an expense.";
        }
        setAttachLoading(false);
        Notifier.notification({
          type: "error",
          message: "Update booking",
          description: errorMsg,
        });
      }
    },
    [updateBooking, expenseID],
  );

  const detachBooking = useCallback(
    async (bookingID, sourceName) => {
      try {
        await detachBookingFromExpense({
          variables: {
            bookingID,
            sourceName,
          },
        }).then(({ data: d }) => {
          // update the booking and refetch to get evaluated form
          setInternalBooking(d.detachBooking);
          setNeedRefetchExpense(true);
        });
        Notifier.notification({
          type: "success",
          message: "Update booking",
          description: `Booking updated successfully!`,
        });
      } catch {
        const errorMsg = "Failed to update. Please try again.";
        Notifier.notification({
          type: "error",
          message: "Update booking",
          description: errorMsg,
        });
      }
    },
    [detachBookingFromExpense, setNeedRefetchExpense],
  );

  const [
    bookingTypeField,
    messageField,
    tmcMatcherField,
    platformField,
    bookingSection,
    isUnmanaged,
    hasLevel2,
    hasTMC,
  ] = useMemo(
    () => [
      // BookingTypeField
      fields.find((item) => item.property === "fields.travel.booking.type"),
      // Waiting for Data Message
      fields?.find(
        (item) => item.type === "Message" && item.property === "message.travel.waitForL2Airfare",
      ) ?? {},
      // TMCBookingMatcher message
      fields?.find((item) => item.property === "message.travel.bookingDataIncomplete"),
      // Booking Platform
      fields?.find((item) => item.property === "fields.travel.booking.platform"),
      // Booking Section
      fields?.find((item) => item.property === "fields.travel.booking"),
      booking?.isUnmanaged,
      booking?.transaction?.hasLevel2,
      booking?.tmc?.hasTMC,
    ],
    [fields, booking],
  );

  // Needed for pre-forms driven & pre-forms config migration
  const shouldShowReadOnly = useMemo(
    () =>
      bookingSection?.enabled ||
      // TODO: remove this after https://centerid.atlassian.net/browse/CV3-22696
      (hasLevel2 && isUnmanaged) ||
      !hasManualBookingMatching ||
      (hasTMC && hasLevel2) ||
      // TODO: remove tmcMatcherField check after https://centerid.atlassian.net/browse/CV3-23073
      (!tmcMatcherField?.isVisible && !messageField?.isVisible && !isUnmanaged),
    [
      hasLevel2,
      isUnmanaged,
      hasManualBookingMatching,
      hasTMC,
      tmcMatcherField,
      messageField,
      bookingSection,
    ],
  );

  const updateBookingType = useCallback(
    async (value) => {
      if (!bookingTypeField) {
        // NO-OP, we have no field, so we won't be updating any field
        return;
      }
      try {
        // let ExpenseDetails know we are doing an operation
        setLoadingFields({
          type: "add",
          payload: bookingTypeField.property,
        });
        await updateBooking({
          variables: {
            input: {
              op: "replace",
              path: "/type",
              value,
            },
          },
        }).finally(() => {
          setLoadingFields({
            type: "remove",
            payload: bookingTypeField.property,
          });
        });
      } catch {
        Notifier.notification({
          type: "error",
          message: "Changes save",
          description: "Booking info has not been updated.",
        });
        // reset form
        form.setFieldsValue({
          [bookingTypeField?.property]: internalBooking.type,
        });
      }
    },
    [bookingTypeField, form, internalBooking.type, setLoadingFields, updateBooking],
  );

  /**
   * Get appropriate display for BookingTypeField
   */
  const getBookingType = useCallback(
    (label, Icon) => {
      if (bookingTypeField && isBookingMatchingEnabled) {
        // Booking Type may be editable depending on config
        return (
          <BookingTypeField
            form={form}
            onChange={updateBookingType}
            value={internalBooking.type}
            field={bookingTypeField}
            canEdit={canEdit}
          />
        );
      }
      if (Icon) {
        // old style read-only display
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
      // fall through
      return "None booking type";
    },
    [
      bookingTypeField,
      canEdit,
      form,
      internalBooking.type,
      isBookingMatchingEnabled,
      updateBookingType,
    ],
  );

  /**
   * Get appropriate display for BookingTypeField
   */
  const getBookingPlatform = useCallback(() => {
    if (platformField?.isVisible) {
      return <BookingPlatformField value={platform} field={platformField} />;
    }
  }, [platform, platformField]);

  const revertToExternal = useCallback(async () => {
    if (booking?.tmc?.hasTMC) {
      Modal.fn({
        title: "Connected TMC Booking",
        content: (
          <div>
            This expense has already been matched to a TMC booking. You can not mark a matched
            expense as external.
          </div>
        ),
      });
      return false;
    }
    const isExternal = true;
    try {
      await updateBooking({
        variables: {
          input: [
            {
              op: "add",
              path: "/isUnmanaged",
              value: isExternal,
            },
          ],
        },
      });
      Notifier.notification({
        type: "success",
        message: "Update booking",
        description: `Booking updated successfully!`,
      });
      return true;
    } catch {
      Notifier.notification({
        type: "error",
        message: "Update booking",
        description: "Failed to update booking. Please try again.",
      });
      return false;
    }
  }, [booking, updateBooking]);

  const travelPartner = getTravelPartnerInfo(organization);
  const tmcInfo = isEmpty(travelPartner) ? null : travelPartner;

  if (loading) {
    return <SpinStyled type="loading" />;
  }

  if (error) {
    return <ComponentError error={error} />;
  }

  if (data && !isEqual(data.booking, internalBooking)) {
    // we loaded our booking, instead of getting passed it, so set our state
    setInternalBooking(data.booking);
    // update internalBooking from props booking if exists
  } else if (!data && booking && !isEqual(booking, internalBooking)) {
    setInternalBooking({ ...booking });
  }

  if (!internalBooking) {
    return null;
  }

  const bookingProps = {
    booking: internalBooking,
    tmcInfo,
    spenderID,
    attachBooking,
    detachBooking,
    updateBooking,
    fields,
    merchant,
    isOOP,
    tmcEnabled,
    transactionDetails,
    isBookingToggleEnabled,
    shouldShowReadOnly,
  };

  const getWrapper = (label, Icon, Component) => (
    <>
      {tripContextEnabled ? <Divider /> : <></>}
      <>{getBookingType(label, Icon)}</>
      <>{getBookingPlatform(label, Icon)}</>

      <Skeleton loading={isDetachLoading || isAttachLoading} active paragraph={skeletonProps}>
        <MessageField field={messageField} />
        {isBookingFormVisible && Component ? (
          <Component {...bookingProps} key={internalBooking.ID} />
        ) : null}
        {
          /*  Field needs to be present, if it is, the component will use to determine to hide or not */
          tmcEnabled && tmcMatcherField && (
            <TMCBookingMatcher
              field={tmcMatcherField}
              isOOP={isOOP}
              tmcName={tmcInfo?.name || "spotnana"}
              booking={booking}
              attachBooking={attachBooking}
              revertToExternal={revertToExternal}
              transactionDetails={transactionDetails}
            />
          )
        }
      </Skeleton>
    </>
  );

  switch (internalBooking.type) {
    case BookingType.airfare:
      return getWrapper("Airfare", AirplaneTypeIcon, AirfareBooking);
    case BookingType.hotel:
      return getWrapper("Lodging", HotelTypeIcon, HotelBooking);
    case BookingType.vehicleRental:
      return getWrapper("Car Rental", CarTypeIcon, VehicleRentalBooking);
    case BookingType.none:
    case BookingType.unknown:
      return getWrapper(null);
    default:
      // TODO: Do we need an "unknown booking" state, where we can generate new?
      return null;
  }
};

Booking.propTypes = {
  isOOP: PropTypes.bool,
  fields: PropTypes.array,
  booking: PropTypes.object,
  userRole: PropTypes.string,
  expenseID: PropTypes.string,
  spenderID: PropTypes.string,
  loadBooking: PropTypes.bool,
  organization: PropTypes.object,
  merchant: PropTypes.object,
  platform: PropTypes.string,
  tmcEnabled: PropTypes.bool,
  transactionDetails: PropTypes.object,
  tripContextEnabled: PropTypes.bool,
  isBookingToggleEnabled: PropTypes.bool,
  isBookingMatchingEnabled: PropTypes.bool,
  isBookingFormVisible: PropTypes.bool,
};

Booking.defaultProps = {
  loadBooking: false,
  tmcEnabled: false,
};

export default Booking;
