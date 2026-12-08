# Teacher language selection — implementation contract

## Purpose
Provide a clear language-selection step in the teacher profile preview, after the subject selector.

## Data compatibility
- Existing private teacher profile stores languages as a text field; this preview does not write to it.
- Language values are presented as a curated list with stable short codes in page memory only.
- This stage does not claim proficiency, certification, or fluency. Those need a separately designed profile field and validation contract.
- Do not silently infer proficiency from a selected language.

## Selection behavior
- Allow 1–10 unique language selections.
- Provide client-side search, selected chips, remove controls, and a clear selection count.
- Provide accessible pressed states, keyboard-operable buttons, visible focus, and an empty search result.
- The list is curated and localized in Uzbek for this preview. Expanding language coverage requires a deliberate catalogue decision.
- Keep language selection separate from teaching-subject selection.

## Privacy and persistence
- Selection remains in page memory only and is discarded when the page is reloaded.
- Do not call Supabase, query private teacher profile tables, or write any profile/public-projection row.
- Never display a save-success state until a trusted server write is implemented and staging-tested.

## Acceptance criteria
1. Language selection is separate from subject selection.
2. Search filters the curated list.
3. Duplicate selections are impossible and no more than ten items can be selected.
4. Selected items can be removed.
5. Keyboard and screen-reader states are available.
6. No persistence or private profile access occurs.
