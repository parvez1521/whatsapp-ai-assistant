# Booking automation nodes

## Available

- **Create booking request** reuses the existing `BookingRequest` model. Current conversation context supplies customer name and phone. Optional service, preferred date text, preferred time text, and staff note are stored. Replays update the latest open request for the conversation or phone.
- **Update booking request** updates the latest request linked to the current conversation. It can update request fields and status (`NEW`, `CONTACTED`, `CLOSED`). It fails permanently if no linked request exists.

Every record remains a pending staff-confirmation request. Automation cannot set `CONFIRMED`; the booking service has no calendar availability interface, business hours are free text, and no scheduling/locking service exists. Date/time remain customer-supplied text. The engine does not invent availability or claim appointment confirmation.

## Still open

Required fields are not business-configurable; the editor does not collect missing values in a multi-turn form; there is no timezone-aware slot check, calendar integration, concurrent availability lock, booking assignment, or internal notification action. Staff confirmation remains in the bookings dashboard.
