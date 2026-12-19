# Booking availability engine

## Current state

The business timezone is stored, but working days/hours are free text. Workflow booking nodes create or update a pending `BookingRequest`; they do not confirm an appointment. There is no structured schedule, duration/buffer, blocked-date calendar, timezone slot calculator, conflict check, concurrency lock, or calendar-provider adapter.

Staff confirmation remains a separate action in the bookings area. Workflow summaries expose `confirmationRequired: true` and do not claim that a request is an appointment confirmation.

## Required before availability can be offered

Persist structured business schedule and exceptions, calculate candidate slots in the business timezone with DST-aware rules, and serialize conflict checks/confirmation in a transaction. Keep requests distinct from confirmed appointments. No external calendar synchronization is implemented.
