/**
 * Sun position from the NOAA solar calculator equations
 * (https://gml.noaa.gov/grad/solcalc/calcdetails.html).
 *
 * Mental model: the Earth's tilt and orbit decide WHERE in the sky the sun is
 * for a given instant. Three numbers do the work:
 *   - declination: how far north/south of the equator the sun is today (±23.44°)
 *   - equation of time: how early/late the real sun runs vs. clock noon (±16 min)
 *   - hour angle: how far the Earth has turned since local solar noon (15° per hour)
 * Latitude + declination + hour angle → elevation (height) and azimuth (compass direction).
 */

export interface SunPosition {
  /** Degrees above the horizon, refraction-corrected. Negative = below the horizon. */
  elevation: number;
  /** Compass degrees clockwise from north (90 = east, 180 = south, 270 = west). */
  azimuth: number;
  /** Declination in degrees (handy for docs/knobs). */
  declination: number;
  /** Equation of time in minutes. */
  equationOfTime: number;
}

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Julian century from J2000.0 for an instant. */
export function julianCentury(date: Date): number {
  const jd = date.getTime() / 86400000 + 2440587.5;
  return (jd - 2451545) / 36525;
}

export function sunPosition(date: Date, latDeg: number, lonDeg: number): SunPosition {
  const T = julianCentury(date);

  // Geometry of the orbit
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360; // mean longitude
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T); // mean anomaly
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T); // orbit eccentricity
  const C =
    Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T) +
    Math.sin(rad(3 * M)) * 0.000289; // equation of center
  const trueLong = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const appLong = trueLong - 0.00569 - 0.00478 * Math.sin(rad(omega));

  // Tilt of the Earth's axis
  const meanObliq = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const obliq = meanObliq + 0.00256 * Math.cos(rad(omega));

  const declination = deg(Math.asin(Math.sin(rad(obliq)) * Math.sin(rad(appLong))));

  const y = Math.tan(rad(obliq / 2)) ** 2;
  const equationOfTime =
    4 *
    deg(
      y * Math.sin(2 * rad(L0)) -
        2 * e * Math.sin(rad(M)) +
        4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) -
        0.5 * y * y * Math.sin(4 * rad(L0)) -
        1.25 * e * e * Math.sin(2 * rad(M)),
    );

  // Where the Earth has turned to: true solar time → hour angle
  const utcMinutes =
    date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60 + date.getUTCMilliseconds() / 60000;
  let trueSolarTime = (utcMinutes + equationOfTime + 4 * lonDeg) % 1440;
  if (trueSolarTime < 0) trueSolarTime += 1440;
  const hourAngle = trueSolarTime / 4 < 0 ? trueSolarTime / 4 + 180 : trueSolarTime / 4 - 180;

  // Height of the sun
  const cosZenith =
    Math.sin(rad(latDeg)) * Math.sin(rad(declination)) +
    Math.cos(rad(latDeg)) * Math.cos(rad(declination)) * Math.cos(rad(hourAngle));
  const zenith = deg(Math.acos(Math.min(1, Math.max(-1, cosZenith))));
  const geomElevation = 90 - zenith;

  // Compass direction of the sun
  const azDenom = Math.cos(rad(latDeg)) * Math.sin(rad(zenith));
  let azimuth: number;
  if (Math.abs(azDenom) < 1e-9) {
    azimuth = latDeg > 0 ? 180 : 0;
  } else {
    const cosAz =
      (Math.sin(rad(latDeg)) * Math.cos(rad(zenith)) - Math.sin(rad(declination))) / azDenom;
    const a = deg(Math.acos(Math.min(1, Math.max(-1, cosAz))));
    azimuth = hourAngle > 0 ? (a + 180) % 360 : (540 - a) % 360;
  }

  return {
    elevation: geomElevation + refraction(geomElevation),
    azimuth,
    declination,
    equationOfTime,
  };
}

/** NOAA's atmospheric refraction approximation (degrees). Air bends low sunlight upward. */
export function refraction(elev: number): number {
  if (elev > 85) return 0;
  const te = Math.tan(rad(elev));
  let arcsec: number;
  if (elev > 5) arcsec = 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5;
  else if (elev > -0.575)
    arcsec = 1735 + elev * (-518.2 + elev * (103.4 + elev * (-12.79 + elev * 0.711)));
  else arcsec = -20.774 / te;
  return arcsec / 3600;
}

export type SunPhase = 'night' | 'twilight' | 'golden' | 'day';

/** Civil twilight ends at -6°; "golden hour" is the low sun band 0..6°. */
export function sunPhase(elevation: number): SunPhase {
  if (elevation < -6) return 'night';
  if (elevation < 0) return 'twilight';
  if (elevation < 6) return 'golden';
  return 'day';
}
