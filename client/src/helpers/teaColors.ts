import type { TeaType } from '@/types/Tea'

/** The dashboard chart's colour for each tea type: exactly the types of types/Tea.ts. */
export const TEA_TYPE_COLORS: Record<TeaType, string> = {
    green: '#9BD77D',
    purple: '#8B6F9C',
    red: '#C86B2A',
    white: '#e8e8e8ff',
    yellow: '#F4D36B',
    puerh: '#4A2F1B',
    oolong: '#A28D5B',
}

/** The neutral colour of a type the map does not hold (a record from elsewhere may carry any string). */
export const TEA_TYPE_COLOR_FALLBACK = '#ccc'

export function teaTypeColor(type: string): string {
    return Object.hasOwn(TEA_TYPE_COLORS, type) ? TEA_TYPE_COLORS[type as TeaType] : TEA_TYPE_COLOR_FALLBACK
}
