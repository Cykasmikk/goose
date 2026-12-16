// Reports are Markdown documents people write with goose's help. A report
// template (shipped by admins in flavors/<id>/reports/<template>.json, with an
// optional Word template beside it) fixes the headings and the guidance for each
// section; drafting with goose turns the template into a recipe chat, and the
// result is saved to the person's report library to edit and export.

export interface ReportSection {
  heading: string;
  guidance: string;
}

export interface ReportTemplate {
  id: string;
  name: string;
  description: string;
  instructions: string;
  sections: ReportSection[];
  wordTemplate?: string;
}

export interface Report {
  id: string;
  title: string;
  templateId?: string;
  markdown: string;
  updatedAt: string;
}

const ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const WORD_TEMPLATE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,120}\.docx$/;
const MAX_MARKDOWN = 2_000_000;

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max).trim() : '';

export const parseReportTemplate = (value: unknown): ReportTemplate | null => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== 'string' || !ID.test(raw.id)) return null;
  const name = text(raw.name, 120);
  if (!name) return null;
  const sections = Array.isArray(raw.sections)
    ? raw.sections.flatMap((section) => {
        if (typeof section !== 'object' || section === null) return [];
        const entry = section as Record<string, unknown>;
        const heading = text(entry.heading, 200);
        return heading ? [{ heading, guidance: text(entry.guidance, 2000) }] : [];
      })
    : [];
  if (sections.length === 0) return null;
  const wordTemplate =
    typeof raw.wordTemplate === 'string' && WORD_TEMPLATE.test(raw.wordTemplate)
      ? raw.wordTemplate
      : undefined;
  return {
    id: raw.id,
    name,
    description: text(raw.description, 400),
    instructions: text(raw.instructions, 20_000),
    sections,
    wordTemplate,
  };
};

export const parseReport = (value: unknown): Report | null => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== 'string' || !ID.test(raw.id)) return null;
  if (typeof raw.markdown !== 'string' || raw.markdown.length > MAX_MARKDOWN) return null;
  const title = text(raw.title, 200) || 'Untitled report';
  const templateId =
    typeof raw.templateId === 'string' && ID.test(raw.templateId) ? raw.templateId : undefined;
  const updatedAt =
    typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))
      ? raw.updatedAt
      : new Date(0).toISOString();
  return { id: raw.id, title, templateId, markdown: raw.markdown, updatedAt };
};

export const newReportId = (now: Date = new Date()): string =>
  `report-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const reportSkeleton = (template: ReportTemplate, title: string): string =>
  [
    `# ${title}`,
    ...template.sections.map((section) =>
      section.guidance ? `## ${section.heading}\n\n_${section.guidance}_` : `## ${section.heading}`
    ),
  ].join('\n\n') + '\n';

export const reportRecipe = (template: ReportTemplate) => ({
  version: '1.0.0',
  title: template.name,
  description: template.description || template.name,
  instructions: [
    `You help the user write a "${template.name}" report.`,
    template.instructions,
    'The finished report must be Markdown and use exactly these sections, in this order, as level two headings:',
    ...template.sections.map(
      (section, index) =>
        `${index + 1}. ${section.heading}${section.guidance ? `: ${section.guidance}` : ''}`
    ),
    'Start with a level one heading for the title. Ask the user for anything you need that they have not given you before drafting, one short question at a time. Never invent facts, names, dates or figures; mark anything unknown as [TBC].',
    'When the draft is ready, present the whole report in a single message so the user can save it to Reports.',
  ]
    .filter(Boolean)
    .join('\n\n'),
  activities: [`Start a new ${template.name}`, 'Turn my notes into this report'],
});

export const titleFromMarkdown = (markdown: string, fallback = 'Untitled report'): string => {
  const heading = /^#\s+(.+)$/m.exec(markdown)?.[1]?.trim();
  return heading ? heading.slice(0, 200) : fallback;
};

export const safeFileName = (title: string): string =>
  title
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9 ._-]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100) || 'report';
