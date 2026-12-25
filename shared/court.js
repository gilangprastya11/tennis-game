// Court geometry in metres. x = right, y = up, z = toward team 0's baseline.
// Team 0 plays on z > 0, team 1 on z < 0. The net is the plane z = 0.
export const COURT = {
  halfLength: 11.885,
  halfWidthSingles: 4.115,
  halfWidthDoubles: 5.485,
  service: 6.4,
  netCentre: 0.914,
  netPost: 1.07,
  postX: 6.4,
  boundX: 8.6, // players stay inside this
  boundZ: 17.2,
};
export const BALL_R = 0.09; // drawn and simulated larger than life so it reads on a TV

export const sideOf = (team) => (team === 0 ? 1 : -1);
export const halfWidth = (doubles) => (doubles ? COURT.halfWidthDoubles : COURT.halfWidthSingles);
export const netHeight = (x) =>
  COURT.netCentre + (COURT.netPost - COURT.netCentre) * Math.min(1, Math.abs(x) / COURT.postX);

const LINE = 0.06; // any touch of the line is in
export function inCourt(x, z, team, doubles) {
  const s = sideOf(team);
  return (
    z * s > 0 && Math.abs(z) <= COURT.halfLength + LINE + BALL_R && Math.abs(x) <= halfWidth(doubles) + LINE + BALL_R
  );
}
/** Service box on `team`'s side, where boxX is the sign of x inside the box. */
export function inServiceBox(x, z, team, boxX) {
  const s = sideOf(team);
  return (
    z * s > 0 &&
    Math.abs(z) <= COURT.service + LINE + BALL_R &&
    x * boxX >= -(LINE + BALL_R) &&
    Math.abs(x) <= COURT.halfWidthSingles + LINE + BALL_R
  );
}
