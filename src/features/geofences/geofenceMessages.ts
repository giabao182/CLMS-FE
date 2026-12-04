import { ApiError, errorText } from '../../shared/api/client.ts'

export const rejectedGeofence = 'The server rejected this geofence. Use a radius greater than 0 meters, or four distinct points '
  + 'that enclose an area without crossing or touching edges. Points at a pole and edges spanning 180° of longitude are not allowed.'
export const monitoringNeedsGeofence = 'Save a geofence before turning monitoring on.'

const hasStatus = (failure: unknown, status: number) => failure instanceof ApiError && failure.status === status

export const saveFailureText = (failure: unknown) => hasStatus(failure, 400) ? rejectedGeofence : errorText(failure)
export const monitoringFailureText = (failure: unknown) => hasStatus(failure, 409) ? monitoringNeedsGeofence : errorText(failure)
