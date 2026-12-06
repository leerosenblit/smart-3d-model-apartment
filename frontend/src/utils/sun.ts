// Where the sun is, for the 3D sun simulation (NOAA solar-position equations, accurate to a fraction of a degree).

/** Beer Ya'akov: the default site. */
export const SITE = { lat: 31.94, lon: 34.84 }

const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

/** Sun azimuth (degrees clockwise from true north) and elevation above the horizon (degrees) at a UTC instant. */
export function sunPosition(utc: Date, lat = SITE.lat, lon = SITE.lon): { azimuth: number; elevation: number } {
  const jd = utc.getTime() / 86400000 + 2440587.5
  const T = (jd - 2451545) / 36525
  const L0 = (((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360) + 360) % 360
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T)
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T)
  const C =
    Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T) + Math.sin(rad(3 * M)) * 0.000289
  const omega = 125.04 - 1934.136 * T
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(omega))
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60
  const eps = eps0 + 0.00256 * Math.cos(rad(omega))
  const decl = Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda)))
  const y = Math.tan(rad(eps / 2)) ** 2
  const eqTime =
    4 *
    deg(
      y * Math.sin(2 * rad(L0)) -
        2 * e * Math.sin(rad(M)) +
        4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) -
        0.5 * y * y * Math.sin(4 * rad(L0)) -
        1.25 * e * e * Math.sin(2 * rad(M)),
    )
  const minutes = utc.getUTCHours() * 60 + utc.getUTCMinutes() + utc.getUTCSeconds() / 60
  const tst = (((minutes + eqTime + 4 * lon) % 1440) + 1440) % 1440
  const ha = rad(tst / 4 - 180)
  const phi = rad(lat)
  const cosZen = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha)
  const elevation = 90 - deg(Math.acos(Math.max(-1, Math.min(1, cosZen))))
  const azimuth = (deg(Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi))) + 180 + 360) % 360
  return { azimuth, elevation }
}

/** Day of the month of the last Sunday of a month (month0: 0 = January). */
function lastSunday(year: number, month0: number): number {
  const last = new Date(Date.UTC(year, month0 + 1, 0))
  return last.getUTCDate() - last.getUTCDay()
}

/** Israel's clock offset from UTC: +3 in summer time (Friday before the last Sunday of March to the last Sunday of October), else +2. */
export function israelOffsetHours(year: number, month0: number, day: number, hour: number): number {
  const start = lastSunday(year, 2) - 2 // Friday, 02:00
  const end = lastSunday(year, 9) // Sunday, 02:00
  const t = month0 * 100 + day + hour / 100
  return t >= 200 + start + 0.02 && t < 900 + end + 0.02 ? 3 : 2
}

/** The UTC instant of an Israeli local date ("YYYY-MM-DD") and clock hour (e.g. 14.5 = 14:30). */
export function israelLocalToUtc(date: string, hour: number): Date {
  const [y, m, d] = date.split('-').map(Number)
  const off = israelOffsetHours(y, m - 1, d, hour)
  return new Date(Date.UTC(y, m - 1, d) + (hour - off) * 3600_000)
}

/**
 * Unit vector from the scene towards the sun in 3D world space (x = plan x, z = plan y, y up), for a plan whose north
 * is `northDeg` clockwise from its "up".
 */
export function sunDirection(azimuth: number, elevation: number, northDeg: number): [number, number, number] {
  const th = rad(azimuth + northDeg)
  const ce = Math.cos(rad(elevation))
  return [Math.sin(th) * ce, Math.sin(rad(elevation)), -Math.cos(th) * ce]
}

const COMPASS = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב']
/** Hebrew name of a compass bearing (8 points). */
export const compassName = (bearing: number): string => COMPASS[Math.round((((bearing % 360) + 360) % 360) / 45) % 8]

export const formatHour = (h: number): string => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`
