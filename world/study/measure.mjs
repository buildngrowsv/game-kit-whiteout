export const game = "whiteout";

export function measure({ hz, stops }, { tick, number, rows, round }) {
  const [a, b] = rows(stops, 2, 2);
  number(hz, 1);
  const coastSteps = stops.map(stop => tick(stop.brake, tick(stop.lift)) - stop.lift);
  const mixedSurfaceSeconds = stops.map(({ iceEntry }) => {
    if (rows(iceEntry, 0, 4).length === 0) return 0;
    // All four wheels must enter before the interval can be closed.
    rows(iceEntry, 4, 4).forEach((t, i) => tick(t, iceEntry[i - 1] ?? 0));
    return round((iceEntry[3] - iceEntry[0]) / hz, 3);
  });
  return {
    delaySeconds: round((b.brake - a.brake) / hz, 3),
    speedChangeMps: round(number(b.speedMps, 0) - number(a.speedMps, 0)),
    extraBrakingM: round(number(b.brakingM, 0) - number(a.brakingM, 0)),
    stationChangeM: round(number(b.stationM) - number(a.stationM)),
    coastSteps,
    mixedSurfaceSeconds,
  };
}
