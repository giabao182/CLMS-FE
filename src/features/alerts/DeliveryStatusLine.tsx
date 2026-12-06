import type { DeliveryStatus } from '../../shared/api/types'
import { deliveryStatusText } from './deliveryStatus'

export function DeliveryStatusLine({ delivery }: { delivery: DeliveryStatus }) {
  return <p className="muted">{deliveryStatusText(delivery)}</p>
}
