# Teacher weekly availability — implementation contract

## Purpose
Allow teachers to declare recurring weekly windows in which they may be available to teach. This is not a booked-lesson calendar.

## Calendar model
- Seven weekdays are presented in Uzbek.
- Time zone is explicitly shown as `Asia/Tashkent` (UTC+05:00) for the Uzbekistan-first MVP.
- Each weekday can have up to six availability intervals.
- Intervals use 24-hour local wall-clock values.
- Intervals must have both a start and end time; end must be later than start.
- Intervals on the same weekday may not overlap.
- Overnight intervals are not supported in this initial editor; users should split their availability across the relevant weekdays in a later date-aware scheduling design.

## UX and validation
- Add/remove intervals per weekday.
- Empty weekdays remain clearly marked as having no availability.
- Invalid and overlapping intervals are marked and announced.
- Do not allow another interval to be added while an existing interval on that weekday is incomplete or invalid.
- Summary reports only the number of declared days and intervals, not booked lessons or student counts.

## Persistence and scope boundaries
- Availability remains in page memory only.
- No Supabase calls, private profile reads, or profile writes.
- This step does not create lesson bookings, resolve booking conflicts, generate recurring calendar events, or notify students.
- Time-zone conversion, daylight-saving behavior for future international expansion, date-specific exceptions, and server-side conflict checking require a separate trusted scheduling implementation and staging tests.

## Acceptance criteria
1. All seven weekdays are available.
2. The time zone is visible and unambiguous.
3. Start/end values must be valid and end later than start.
4. Same-day intervals cannot overlap.
5. A weekday supports up to six intervals.
6. Intervals can be added and removed accessibly.
7. No data is persisted or sent to Supabase.
