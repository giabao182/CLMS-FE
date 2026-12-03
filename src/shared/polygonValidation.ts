import type { Point, Geofence } from './api/types'
type Coordinate = Point
type Polygon = Extract<Geofence, { type: 'POLYGON' }>
type PlanePoint = { x: bigint; y: bigint };
type Boundary = [PlanePoint, PlanePoint, PlanePoint, PlanePoint];

const maxCoordinateDecimalPlaces = 324;
const unitsPerDegree = 10n ** BigInt(maxCoordinateDecimalPlaces);
const halfTurn = 180n * unitsPerDegree;
const fullTurn = 2n * halfTurn;
const pole = 90n * unitsPerDegree;



function scaledDecimal(value: number): bigint {
  const [coefficient, exponent = '0'] = value.toString().split('e');
  const [whole, fraction = ''] = coefficient.split('.');
  const power = maxCoordinateDecimalPlaces + Number(exponent) - fraction.length;
  return BigInt(whole + fraction) * 10n ** BigInt(power);
}

function planePoint({ lon, lat }: Coordinate): PlanePoint {
  return { x: scaledDecimal(lon), y: scaledDecimal(lat) };
}

function longitudeDisplacement(from: PlanePoint, to: PlanePoint): bigint {
  const delta = to.x - from.x;
  if (delta > halfTurn) return delta - fullTurn;
  if (delta < -halfTurn) return delta + fullTurn;
  return delta;
}

function unwrap({ points }: Polygon): Boundary | undefined {
  const [a, b, c, d] = points.map(planePoint);
  const ab = longitudeDisplacement(a, b);
  const bc = longitudeDisplacement(b, c);
  const cd = longitudeDisplacement(c, d);
  const da = longitudeDisplacement(d, a);
  if (
    [ab, bc, cd, da].some(
      (delta) => delta === halfTurn || delta === -halfTurn,
    ) ||
    ab + bc + cd + da !== 0n
  ) {
    return undefined;
  }
  return [
    a,
    { x: a.x + ab, y: b.y },
    { x: a.x + ab + bc, y: c.y },
    { x: a.x + ab + bc + cd, y: d.y },
  ];
}

function orientation(a: PlanePoint, b: PlanePoint, c: PlanePoint): bigint {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function between(value: bigint, first: bigint, last: bigint): boolean {
  return (first <= value && value <= last) || (last <= value && value <= first);
}

function inSegmentBounds(
  a: PlanePoint,
  b: PlanePoint,
  point: PlanePoint,
): boolean {
  return between(point.x, a.x, b.x) && between(point.y, a.y, b.y);
}

function intersects(
  a: PlanePoint,
  b: PlanePoint,
  c: PlanePoint,
  d: PlanePoint,
): boolean {
  const abc = orientation(a, b, c);
  const abd = orientation(a, b, d);
  const cda = orientation(c, d, a);
  const cdb = orientation(c, d, b);
  return (
    (abc * abd < 0n && cda * cdb < 0n) ||
    (abc === 0n && inSegmentBounds(a, b, c)) ||
    (abd === 0n && inSegmentBounds(a, b, d)) ||
    (cda === 0n && inSegmentBounds(c, d, a)) ||
    (cdb === 0n && inSegmentBounds(c, d, b))
  );
}

export function validPolygon(polygon: Polygon): boolean {
  if (
    polygon.points.length !== 4 ||
    polygon.points.some(
      ({ lat, lon }) =>
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        lat < -90 ||
        lat > 90 ||
        lon < -180 ||
        lon > 180,
    )
  ) {
    return false;
  }
  const boundary = unwrap(polygon);
  if (!boundary || boundary.some(({ y }) => y === pole || y === -pole)) {
    return false;
  }
  if (
    new Set(boundary.map(({ x, y }) => `${x},${y}`)).size !== boundary.length
  ) {
    return false;
  }

  const [a, b, c, d] = boundary;
  const corners = [
    [d, a, b],
    [a, b, c],
    [b, c, d],
    [c, d, a],
  ] as const;
  return (
    !intersects(a, b, c, d) &&
    !intersects(b, c, d, a) &&
    corners.every(
      ([before, middle, after]) =>
        orientation(before, middle, after) !== 0n ||
        inSegmentBounds(before, after, middle),
    ) &&
    orientation(a, b, c) + orientation(a, c, d) !== 0n
  );
}

