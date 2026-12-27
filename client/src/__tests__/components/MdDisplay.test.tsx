import { render } from '@testing-library/react'
import MdDisplay from '@/components/MdDisplay'

const html = (content: string) => render(<MdDisplay content={content} />).container.querySelector('.markdown-body')!

it('renders what the toolbar writes: bold, italic, headings and lists', () => {
    const body = html('## Second steep\n\n**Malty**, a bit *sweet*\n\n- honey\n- cocoa')
    expect(body.querySelector('h2')).toHaveTextContent('Second steep')
    expect(body.querySelector('strong')).toHaveTextContent('Malty')
    expect(body.querySelector('em')).toHaveTextContent('sweet')
    expect(body.querySelectorAll('li')).toHaveLength(2)
})

it('keeps ordinary links', () => {
    expect(html('[shop](https://example.com/tea)').querySelector('a')).toHaveAttribute('href', 'https://example.com/tea')
})

it.each([
    ['a script', '<script>window.stolen = 1</script>'],
    ['an event handler', '<img src="x" onerror="window.stolen = 1">'],
    ['a javascript: link', '[tap](javascript:window.stolen=1)'],
    ['an SVG that runs code', '<svg onload="window.stolen = 1"><circle r="1" /></svg>'],
    ['an embedded page', '<iframe src="https://example.com"></iframe>'],
])('drops %s from a note', (_, content) => {
    const body = html(`before ${content} after`)
    expect(body.querySelector('script, iframe')).toBeNull()
    expect(body.innerHTML).not.toMatch(/onerror|onload|javascript:/i)
    expect(body).toHaveTextContent(/before.*after/)
})

it('shows nothing for an empty note', () => {
    expect(html('')).toBeEmptyDOMElement()
})
