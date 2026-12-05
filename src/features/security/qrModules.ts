import { create } from 'qrcode'

export interface QrModules {
  size: number
  dark: boolean[]
}

export function qrModules(text: string): QrModules {
  const { modules } = create(text, { errorCorrectionLevel: 'M' })
  return { size: modules.size, dark: Array.from(modules.data, (module) => module === 1) }
}
