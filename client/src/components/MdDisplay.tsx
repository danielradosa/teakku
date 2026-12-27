import React from 'react'
import DOMPurify from 'dompurify'
import { marked } from 'marked'

interface MarkdownDisplayProps {
    content: string
}

// Markdown lets raw HTML through, and notes are stored text: without the
// sanitizer a script in one would run with the reader's session.
function toSafeHtml(content: string): string {
    return DOMPurify.sanitize(marked.parse(content || '', { async: false }))
}

const MdDisplay: React.FC<MarkdownDisplayProps> = ({ content }) => {
    return (
        <div
            className="markdown-body"
            dangerouslySetInnerHTML={{ __html: toSafeHtml(content) }}
        />
    )
}

export default MdDisplay
