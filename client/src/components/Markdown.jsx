import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Renders assistant text. Raw HTML is never rendered and remote images are dropped. */
export default function Markdown({ children }) {
  return <div className="prose-ai text-[#d3dcdd]"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{ img: () => null, a: ({ children: c, href }) => <a href={href} target="_blank" rel="noreferrer noopener">{c}</a> }}>{children}</ReactMarkdown></div>;
}
