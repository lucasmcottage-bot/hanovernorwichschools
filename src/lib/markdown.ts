import { useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

export function useSanitizedMarkdown(content: string): string {
  return useMemo(() => {
    const html = marked.parse(content, { async: false, gfm: true, breaks: true }) as string;
    return DOMPurify.sanitize(html);
  }, [content]);
}
