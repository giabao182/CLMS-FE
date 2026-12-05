import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const tokenFile = 'src/styles/tokens.css'

export const textPairs = [
  ['color-text', 'color-background'],
  ['color-text', 'color-surface'],
  ['color-text-muted', 'color-surface'],
  ['color-text-muted', 'color-background'],
  ['color-link', 'color-surface'],
  ['color-on-primary', 'color-primary'],
  ['color-on-primary', 'color-primary-hover'],
  ['color-text', 'color-surface-muted'],
  ['color-disabled-text', 'color-disabled'],
  ['color-inside', 'color-inside-soft'],
  ['color-outside', 'color-outside-soft'],
  ['color-unknown', 'color-unknown-soft'],
  ['color-off', 'color-off-soft'],
  ['color-info', 'color-info-soft'],
  ['color-outside', 'color-surface'],
  ['color-text', 'color-inside-soft'],
  ['color-text', 'color-outside-soft'],
  ['color-text', 'color-unknown-soft'],
  ['color-text', 'color-info-soft'],
  ['color-text-muted', 'color-surface-muted'],
  ['color-link', 'color-background'],
  ['color-link', 'color-inside-soft'],
  ['color-link', 'color-info-soft'],
]

export const nonTextPairs = [
  ['color-control-border', 'color-surface'],
  ['color-focus', 'color-surface'],
  ['color-focus', 'color-background'],
  ['color-primary', 'color-surface'],
  ['color-outside', 'color-outside-soft'],
  ['color-inside', 'color-inside-soft'],
  ['color-unknown', 'color-unknown-soft'],
  ['color-off', 'color-off-soft'],
  ['color-info', 'color-info-soft'],
  ['color-focus', 'color-inside-soft'],
  ['color-focus', 'color-info-soft'],
  ['color-primary', 'color-map-canvas'],
  ['color-map-marker-stale', 'color-map-canvas'],
  ['color-text', 'color-map-canvas'],
]

export async function readTokens(root) {
  const css = await readFile(join(root, tokenFile), 'utf8')
  return Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(([, name, value]) => [name, value]))
}

const channel = (value) => {
  const unit = value / 255
  return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4
}

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((start) => channel(parseInt(hex.slice(start, start + 2), 16)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}

export const rawColour = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/i
export const namedColour = /\b(?:white|black)\b/i
