import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { patchDetector } from 'docx';
import {
  parseReport,
  parseReportTemplate,
  reportRecipe,
  reportSkeleton,
  safeFileName,
  titleFromMarkdown,
} from './reports';
import { reportToDocx, reportToHtml } from './reportExport';
import {
  deleteReport,
  getReport,
  listReports,
  loadReportTemplates,
  readWordTemplate,
  saveReport,
} from './reportStore';

const officeDir = path.join(__dirname, 'flavors', 'office');

const sample = {
  id: 'report-1',
  title: 'Weekly update',
  markdown: [
    '# Weekly update',
    '## Bottom line',
    'Things are **mostly** on track, with *one* risk and `code`.',
    '- first\n  - nested',
    '1. step one\n2. step two',
    '| Action | Owner |\n| --- | --- |\n| Fix it | Sam |',
    '> quoted',
    '<script>alert(1)</script>',
  ].join('\n\n'),
  updatedAt: '2026-12-16T00:00:00.000Z',
};

describe('report templates', () => {
  it('parses the shipped templates and finds the Word template', () => {
    const templates = loadReportTemplates(officeDir);
    const sitrep = templates.find((template) => template.id === 'situation-report');
    expect(sitrep?.sections.length).toBeGreaterThan(3);
    expect(sitrep?.hasWordTemplate).toBe(true);
    expect(templates.find((template) => template.id === 'meeting-minutes')?.hasWordTemplate).toBe(
      false
    );
  });

  it('rejects templates without sections or with an unsafe Word file name', () => {
    expect(parseReportTemplate({ id: 'x', name: 'X', sections: [] })).toBeNull();
    expect(
      parseReportTemplate({
        id: 'x',
        name: 'X',
        sections: [{ heading: 'A' }],
        wordTemplate: '../../evil.docx',
      })?.wordTemplate
    ).toBeUndefined();
  });

  it('builds a skeleton and a recipe that list every section', () => {
    const template = parseReportTemplate({
      id: 't',
      name: 'Brief',
      sections: [
        { heading: 'Purpose', guidance: 'Why' },
        { heading: 'Detail', guidance: '' },
      ],
    })!;
    expect(reportSkeleton(template, 'My brief')).toBe(
      '# My brief\n\n## Purpose\n\n_Why_\n\n## Detail\n'
    );
    expect(reportRecipe(template).instructions).toContain('1. Purpose: Why');
  });
});

describe('report helpers', () => {
  it('reads titles and makes safe file names', () => {
    expect(titleFromMarkdown('intro\n# Real title\n')).toBe('Real title');
    expect(titleFromMarkdown('no heading')).toBe('Untitled report');
    expect(safeFileName('Q4: risks / issues?')).toBe('Q4 risks issues');
  });

  it('validates reports', () => {
    expect(parseReport(sample)?.title).toBe('Weekly update');
    expect(parseReport({ ...sample, id: '../x' })).toBeNull();
    expect(parseReport({ ...sample, markdown: 5 })).toBeNull();
  });
});

describe('report store', () => {
  it('saves, lists, reads and deletes reports', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reports-'));
    const saved = saveReport(dir, sample);
    expect(saved.updatedAt).not.toBe(sample.updatedAt);
    expect(listReports(dir).map((report) => report.id)).toEqual(['report-1']);
    expect(getReport(dir, 'report-1')?.markdown).toBe(sample.markdown);
    deleteReport(dir, 'report-1');
    expect(listReports(dir)).toEqual([]);
    expect(() => saveReport(dir, { id: 'bad id' })).toThrow();
  });
});

describe('report export', () => {
  it('writes a Word document from Markdown', async () => {
    const buffer = await reportToDocx(parseReport(sample)!);
    expect(buffer.subarray(0, 2).toString()).toBe('PK');
  });

  it('fills the house Word template placeholders', async () => {
    const template = loadReportTemplates(officeDir).find(
      (entry) => entry.id === 'situation-report'
    );
    const data = readWordTemplate(officeDir, template)!;
    expect(await patchDetector({ data })).toEqual(
      expect.arrayContaining(['title', 'date', 'body'])
    );
    const buffer = await reportToDocx(parseReport(sample)!, data);
    expect(await patchDetector({ data: buffer })).toEqual([]);
  });

  it('renders print HTML with raw HTML escaped', () => {
    const html = reportToHtml(parseReport(sample)!);
    expect(html).toContain('<h2>Bottom line</h2>');
    expect(html).toContain('<table>');
    expect(html).not.toContain('<script>');
  });
});
