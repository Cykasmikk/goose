import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  PatchType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  patchDocument,
  type FileChild,
  type ParagraphChild,
} from 'docx';
import { marked, type Token, type Tokens } from 'marked';
import type { Report } from './reports';

const NUMBERING_REFERENCE = 'report-numbers';

const HEADINGS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
];

interface RunStyle {
  bold?: boolean;
  italics?: boolean;
  code?: boolean;
  strike?: boolean;
}

const decode = (value: string): string =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

const inlineRuns = (tokens: Token[] | undefined, style: RunStyle = {}): ParagraphChild[] =>
  (tokens ?? []).flatMap((token): ParagraphChild[] => {
    switch (token.type) {
      case 'strong':
        return inlineRuns((token as Tokens.Strong).tokens, { ...style, bold: true });
      case 'em':
        return inlineRuns((token as Tokens.Em).tokens, { ...style, italics: true });
      case 'del':
        return inlineRuns((token as Tokens.Del).tokens, { ...style, strike: true });
      case 'codespan':
        return [
          new TextRun({
            text: decode((token as Tokens.Codespan).text),
            font: 'Consolas',
            bold: style.bold,
            italics: style.italics,
          }),
        ];
      case 'link': {
        const link = token as Tokens.Link;
        return [
          new ExternalHyperlink({
            link: link.href,
            children: [new TextRun({ text: decode(link.text), style: 'Hyperlink' })],
          }),
        ];
      }
      case 'br':
        return [new TextRun({ break: 1 })];
      case 'text': {
        const inner = token as Tokens.Text;
        if (inner.tokens && inner.tokens.length > 0) return inlineRuns(inner.tokens, style);
        return [
          new TextRun({
            text: decode(inner.text),
            bold: style.bold,
            italics: style.italics,
            strike: style.strike,
          }),
        ];
      }
      default:
        return 'text' in token && typeof token.text === 'string'
          ? [new TextRun({ text: decode(token.text), bold: style.bold, italics: style.italics })]
          : [];
    }
  });

const listParagraphs = (list: Tokens.List, depth: number): Paragraph[] =>
  list.items.flatMap((item) => {
    const [first, ...rest] = item.tokens;
    const lead =
      first && (first.type === 'text' || first.type === 'paragraph')
        ? inlineRuns((first as Tokens.Text).tokens ?? [first])
        : [];
    const paragraph = new Paragraph({
      children: lead,
      ...(list.ordered
        ? { numbering: { reference: NUMBERING_REFERENCE, level: Math.min(depth, 2) } }
        : { bullet: { level: Math.min(depth, 2) } }),
    });
    const nested = rest.flatMap((child) =>
      child.type === 'list' ? listParagraphs(child as Tokens.List, depth + 1) : []
    );
    return [paragraph, ...nested];
  });

const cell = (tokens: Token[], header: boolean) =>
  new TableCell({
    children: [new Paragraph({ children: inlineRuns(tokens, { bold: header }) })],
  });

export const markdownToDocx = (markdown: string): FileChild[] =>
  marked.lexer(markdown).flatMap((token): FileChild[] => {
    switch (token.type) {
      case 'heading': {
        const heading = token as Tokens.Heading;
        return [
          new Paragraph({
            heading: HEADINGS[Math.min(heading.depth, 6) - 1],
            children: inlineRuns(heading.tokens),
          }),
        ];
      }
      case 'paragraph':
        return [new Paragraph({ children: inlineRuns((token as Tokens.Paragraph).tokens) })];
      case 'list':
        return listParagraphs(token as Tokens.List, 0);
      case 'blockquote':
        return (token as Tokens.Blockquote).tokens.map(
          (inner) =>
            new Paragraph({
              indent: { left: 567 },
              border: { left: { style: BorderStyle.SINGLE, size: 12, color: '999999', space: 8 } },
              children: inlineRuns('tokens' in inner ? (inner.tokens as Token[]) : [inner], {
                italics: true,
              }),
            })
        );
      case 'code':
        return (token as Tokens.Code).text
          .split('\n')
          .map(
            (line) => new Paragraph({ children: [new TextRun({ text: line, font: 'Consolas' })] })
          );
      case 'table': {
        const table = token as Tokens.Table;
        return [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                tableHeader: true,
                children: table.header.map((header) => cell(header.tokens, true)),
              }),
              ...table.rows.map(
                (row) => new TableRow({ children: row.map((entry) => cell(entry.tokens, false)) })
              ),
            ],
          }),
          new Paragraph({}),
        ];
      }
      case 'hr':
        return [
          new Paragraph({
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '999999', space: 1 } },
          }),
        ];
      default:
        return [];
    }
  });

const numbering = {
  config: [
    {
      reference: NUMBERING_REFERENCE,
      levels: [0, 1, 2].map((level) => ({
        level,
        format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN][level],
        text: `%${level + 1}.`,
        alignment: AlignmentType.START,
        style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
      })),
    },
  ],
};

const withoutTitle = (markdown: string): string => markdown.replace(/^\s*#\s+.+\n?/, '');

// A house Word template marks where content goes with {{title}}, {{date}} and
// {{body}}; everything else in it (headers, footers, markings, styles) is kept.
export const reportToDocx = async (report: Report, template?: Buffer): Promise<Buffer> => {
  const date = new Date().toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  if (template) {
    return patchDocument({
      outputType: 'nodebuffer',
      data: template,
      keepOriginalStyles: true,
      trimPlaceholders: true,
      numbering,
      patches: {
        title: { type: PatchType.PARAGRAPH, children: [new TextRun(report.title)] },
        date: { type: PatchType.PARAGRAPH, children: [new TextRun(date)] },
        body: { type: PatchType.DOCUMENT, children: markdownToDocx(withoutTitle(report.markdown)) },
      },
      properties: { title: report.title },
    });
  }
  const document = new Document({
    title: report.title,
    numbering,
    sections: [{ children: markdownToDocx(report.markdown) }],
  });
  return Packer.toBuffer(document);
};

const PRINT_CSS = `
  @page { size: A4; margin: 20mm; }
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #111; line-height: 1.45; }
  h1 { font-size: 20pt; margin: 0 0 12pt; }
  h2 { font-size: 14pt; margin: 18pt 0 6pt; }
  h3 { font-size: 12pt; margin: 14pt 0 4pt; }
  table { border-collapse: collapse; width: 100%; margin: 8pt 0; }
  th, td { border: 1px solid #999; padding: 4pt 6pt; text-align: left; vertical-align: top; }
  th { background: #eee; }
  blockquote { border-left: 3px solid #999; margin: 8pt 0; padding-left: 10pt; color: #333; }
  code, pre { font-family: Consolas, monospace; font-size: 10pt; }
  pre { background: #f4f4f4; padding: 8pt; white-space: pre-wrap; }
`;

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

// Raw HTML in the Markdown is shown as text; the PDF is rendered with scripts
// off, but escaping keeps model-written markup from changing the page at all.
export const reportToHtml = (report: Report): string => {
  const renderer = new marked.Renderer();
  renderer.html = ({ text }) => escapeHtml(text);
  const body = marked.parse(report.markdown, { async: false, renderer }) as string;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(
    report.title
  )}</title><style>${PRINT_CSS}</style></head><body>${body}</body></html>`;
};
