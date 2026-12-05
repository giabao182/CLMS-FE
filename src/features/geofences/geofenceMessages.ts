import { ApiError, errorText } from '../../shared/api/client.ts'

export const rejectedGeofence = 'This allowed area cannot be saved. Use a radius greater than 0 meters, or four different points whose edges do not '
  + 'cross or touch. Points at the North or South Pole and edges that span half the globe are not allowed.'
export const monitoringNeedsGeofence = 'Save an allowed area before turning monitoring on.'

const hasStatus = (failure: unknown, status: number) => failure instanceof ApiError && failure.status === status

export const saveFailureText = (failure: unknown) => hasStatus(failure, 400) ? rejectedGeofence : errorText(failure)
export const monitoringFailureText = (failure: unknown) => hasStatus(failure, 409) ? monitoringNeedsGeofence : errorText(failure)
