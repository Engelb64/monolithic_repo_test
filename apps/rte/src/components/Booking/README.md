# Booking Component(s)

A set of components to manage booking objects

## BookingField

A bridge between PolicyFormDecorator and Underlying Booking Component

## BookingSection

A bridge between PolicyFormDecorator and underlying BookingComponent. Given a Booking Section, display a special Section.

## Booking

Booking component. A componeent to manage a booking.

## AirfareBooking

Encapsulate UI and logic specific to bookings with type 'airfare'

### AirfareBookingMatchItem

Booking match item specific to Airfare

### AirfareBookingDetails

Details of an airfare booking

## VehicleRentalBooking

Encapsulate UI and logic specific to bookings with type 'vehicleRental'. Currently display only funcitonality.

## LodgingBooking

NOT IMPLEMENTED - Should encapsulate UI and logic specific to bookings with type 'hotel' (TBD if renamed 'lodging')

## StyledComponents

Bucket to hold styled components within the directory.

## TMCBookingMatcher

Component that fetches and lists possible Bookings to Match with this expense
