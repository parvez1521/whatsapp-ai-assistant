# Business holiday schedules

Holiday records are scoped to a business and organization. Owners and administrators can add, edit, remove, and view upcoming holidays at **Settings → Holidays**. Each record has a date, name, optional description, active flag, full-day closure or special opening/closing times, and optional annual recurrence. Annual recurrence matches the business-local month and day.

The operating-hours runtime reads the business timezone and active holiday records. A full-day closure overrides normal hours. Partial holiday hours replace the normal schedule for that date. The date match is performed against the business-local calendar date, so UTC day boundaries and daylight-saving transitions do not shift the configured holiday. Existing overnight-hour handling remains in the normal hours evaluator.

The `BusinessHoliday` table has a unique business/date key, a tenant/date lookup index, and database checks for time format and closure-versus-hours consistency. RLS is enabled and forced. Runtime access is tenant scoped. Worker access is read only. Restricted-role integration tests cover owner writes, worker reads, an agent write denial, and a different tenant seeing no records. Unit tests cover annual recurrence, full closures, partial hours, daylight-saving cases, invalid zones, and overnight schedules.

If operating-hours configuration cannot be loaded or its timezone is invalid, runtime evaluation returns unknown instead of assuming the business is open or closed.
