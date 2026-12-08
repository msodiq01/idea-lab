export function isWithinEducationSessionWindow(
  startsAtValue: string | number | Date,
  durationMinutesValue: unknown,
  now = Date.now(),
): boolean {
  const startsAt = new Date(startsAtValue).getTime();
  const durationMinutes = Number(durationMinutesValue);
  if (
    !Number.isFinite(startsAt) ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes <= 0 ||
    !Number.isFinite(now)
  ) return false;

  const endsAt = startsAt + durationMinutes * 60_000;
  if (!Number.isFinite(endsAt)) return false;

  const opensAt = startsAt - 15 * 60_000;
  const closesAt = endsAt + 15 * 60_000;
  return now >= opensAt && now <= closesAt;
}
