# Teacher lesson formats — implementation contract

## Supported lesson formats
The teacher may select one or more distinct formats:
- **Individual lesson:** one learner; no group capacity field.
- **Group lesson:** 2–30 learners; capacity is configurable.
- **Open lesson:** 5–100 attendees; capacity is configurable for a public demonstration, masterclass, or open session.

## Per-format settings
- Duration is selected independently for each format.
- Delivery mode is selected independently: online, offline, or hybrid.
- Group and open lesson capacity are independent values.
- Removing a format removes its in-memory settings. Re-selecting it uses defaults.

## UX and accessibility
- Format choices are separate toggle buttons with pressed state.
- Only selected formats expose their settings.
- Each field has a visible label and a unique ID.
- Selection count and empty state are announced through polite live regions.
- Layout collapses to one column on narrow screens.

## Persistence and safety boundaries
- This is a UI preview only. Selection and settings are held in page memory.
- No Supabase call, private profile read, or profile write is allowed in this step.
- Do not show a saved/success state.
- Real schedule availability, time-zone handling, recurring slots, booking conflicts, and lesson pricing are intentionally not part of this step. They require a separate schedule and booking contract plus staging validation.

## Acceptance criteria
1. Individual, group, and open formats can be selected independently.
2. Individual lessons do not expose group capacity.
3. Group capacity is bounded to 2–30.
4. Open lesson capacity is bounded to 5–100.
5. Duration and delivery mode are configurable per selected format.
6. Selection state is accessible and responsive.
7. No profile persistence or private profile access occurs.
