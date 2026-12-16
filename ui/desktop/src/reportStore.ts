import fs from 'node:fs';
import path from 'node:path';
import { parseReport, parseReportTemplate, type Report, type ReportTemplate } from './reports';

export interface ReportTemplateEntry extends ReportTemplate {
  hasWordTemplate: boolean;
}

export const loadReportTemplates = (flavorDir: string | null): ReportTemplateEntry[] => {
  if (!flavorDir) return [];
  const dir = path.join(flavorDir, 'reports');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .flatMap((name) => {
      try {
        const template = parseReportTemplate(
          JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))
        );
        if (!template) return [];
        const hasWordTemplate =
          !!template.wordTemplate && fs.existsSync(path.join(dir, template.wordTemplate));
        return [{ ...template, hasWordTemplate }];
      } catch {
        return [];
      }
    });
};

export const readWordTemplate = (
  flavorDir: string | null,
  template: ReportTemplate | undefined
): Buffer | undefined => {
  if (!flavorDir || !template?.wordTemplate) return undefined;
  const file = path.join(flavorDir, 'reports', template.wordTemplate);
  return fs.existsSync(file) ? fs.readFileSync(file) : undefined;
};

const reportFile = (dir: string, id: string) => path.join(dir, `${id}.json`);

export const listReports = (dir: string): Report[] => {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => {
      try {
        const report = parseReport(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')));
        return report ? [report] : [];
      } catch {
        return [];
      }
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

export const getReport = (dir: string, id: string): Report | null =>
  listReports(dir).find((report) => report.id === id) ?? null;

export const saveReport = (dir: string, candidate: unknown): Report => {
  const report = parseReport(candidate);
  if (!report) throw new Error('Invalid report');
  const saved = { ...report, updatedAt: new Date().toISOString() };
  fs.mkdirSync(dir, { recursive: true });
  const temp = `${reportFile(dir, saved.id)}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(saved, null, 2));
  fs.renameSync(temp, reportFile(dir, saved.id));
  return saved;
};

export const deleteReport = (dir: string, id: string): void => {
  const report = getReport(dir, id);
  if (report) fs.rmSync(reportFile(dir, report.id), { force: true });
};
