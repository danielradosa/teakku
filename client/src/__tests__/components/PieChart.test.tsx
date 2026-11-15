import '@/lang'
import { cloneElement, isValidElement, type ComponentProps, type ReactNode } from 'react'
import { render } from '@testing-library/react'
import TeaTypePieChart from '@/components/PieChart'
import type { Tea } from '@/types/Tea'

// jsdom lays nothing out, so ResponsiveContainer would measure 0 x 0 and draw
// no chart: hand the chart a fixed size instead. The slices' entry animation
// never ends in jsdom, and the labels are drawn only after it: turn it off.
vi.mock('recharts', async importOriginal => {
    const actual = await importOriginal<typeof import('recharts')>()
    return {
        ...actual,
        ResponsiveContainer: ({ children }: { children: ReactNode }) =>
            isValidElement<{ width?: number; height?: number }>(children)
                ? cloneElement(children, { width: 400, height: 260 })
                : null,
        Pie: (props: ComponentProps<typeof actual.Pie>) => <actual.Pie {...props} isAnimationActive={false} />,
    }
})

function tea(id: string, type: string): Tea {
    return { id, name: id, type: type as Tea['type'], inventory: '', updated_at: '2026-11-01T00:00:00.000Z' }
}

describe('the dashboard tea-type chart', () => {
    it('draws red and pu-erh slices and labels in their own colours, and an unknown type in the neutral fallback', () => {
        const { container } = render(
            <TeaTypePieChart teas={[tea('a', 'red'), tea('b', 'puerh'), tea('c', 'puerh'), tea('d', 'green'), tea('e', 'black')]} />
        )

        const sliceFills = [...container.querySelectorAll('.recharts-pie-sector path')].map(p => p.getAttribute('fill'))
        expect.soft(sliceFills).toEqual(['#C86B2A', '#4A2F1B', '#9BD77D', '#ccc'])

        const labelFills = Object.fromEntries(
            [...container.querySelectorAll('text')].map(text => [text.textContent, text.getAttribute('fill')])
        )
        expect.soft(labelFills).toEqual({
            'red (1)': '#C86B2A',
            'puerh (2)': '#4A2F1B',
            'green (1)': '#9BD77D',
            'tea_tag_black (1)': '#ccc',
        })
    })
})
