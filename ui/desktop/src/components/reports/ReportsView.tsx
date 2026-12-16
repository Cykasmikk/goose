import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  ArrowLeft,
  FileDown,
  FilePlus2,
  FileText,
  MessageSquare,
  NotebookPen,
  Save,
  Trash2,
} from 'lucide-react';
import { MainPanelLayout } from '../Layout/MainPanelLayout';
import { ScrollArea } from '../ui/scroll-area';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import MarkdownContent from '../MarkdownContent';
import { useNavigation } from '../../hooks/useNavigation';
import { createSession } from '../../sessions';
import { encodeRecipe, type Recipe } from '../../recipe';
import { getInitialWorkingDir } from '../../utils/workingDir';
import { AppEvents } from '../../constants/events';
import { toastError, toastSuccess } from '../../toasts';
import { errorMessage } from '../../utils/conversionUtils';
import { isRecipeDeclined } from '../../acp/errors';
import {
  newReportId,
  reportRecipe,
  reportSkeleton,
  titleFromMarkdown,
  type Report,
} from '../../reports';
import type { ReportTemplateEntry } from '../../reportStore';
import { defineMessages, useIntl } from '../../i18n';

const i18n = defineMessages({
  title: { id: 'reports.title', defaultMessage: 'Reports' },
  description: {
    id: 'reports.description',
    defaultMessage:
      'Draft a report with goose from a template, then edit it here and export to Word or PDF.',
  },
  templates: { id: 'reports.templates', defaultMessage: 'Start from a template' },
  noTemplates: {
    id: 'reports.noTemplates',
    defaultMessage: 'No report templates are set up for this workspace.',
  },
  draftWithGoose: { id: 'reports.draftWithGoose', defaultMessage: 'Draft with goose' },
  blank: { id: 'reports.blank', defaultMessage: 'Write it myself' },
  wordTemplate: { id: 'reports.wordTemplate', defaultMessage: 'House Word template' },
  library: { id: 'reports.library', defaultMessage: 'Your reports' },
  emptyLibrary: {
    id: 'reports.emptyLibrary',
    defaultMessage: 'Nothing here yet. In a chat, use "Save to Reports" under a reply to keep it.',
  },
  updated: { id: 'reports.updated', defaultMessage: 'Updated {date}' },
  back: { id: 'reports.back', defaultMessage: 'All reports' },
  save: { id: 'reports.save', defaultMessage: 'Save' },
  saved: { id: 'reports.saved', defaultMessage: 'Report saved' },
  exportWord: { id: 'reports.exportWord', defaultMessage: 'Word' },
  exportPdf: { id: 'reports.exportPdf', defaultMessage: 'PDF' },
  exported: { id: 'reports.exported', defaultMessage: 'Exported to {path}' },
  delete: { id: 'reports.delete', defaultMessage: 'Delete' },
  titleLabel: { id: 'reports.titleLabel', defaultMessage: 'Title' },
  edit: { id: 'reports.edit', defaultMessage: 'Markdown' },
  preview: { id: 'reports.preview', defaultMessage: 'Preview' },
  failed: { id: 'reports.failed', defaultMessage: 'Something went wrong' },
  newTitle: { id: 'reports.newTitle', defaultMessage: 'New {template}' },
});

export default function ReportsView() {
  const intl = useIntl();
  const setView = useNavigation();
  const [searchParams, setSearchParams] = useSearchParams();
  const openId = searchParams.get('open');
  const [templates, setTemplates] = useState<ReportTemplateEntry[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [editing, setEditing] = useState<Report | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [nextTemplates, nextReports] = await Promise.all([
      window.electron.listReportTemplates(),
      window.electron.listReports(),
    ]);
    setTemplates(nextTemplates);
    setReports(nextReports);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!openId) {
      setEditing(null);
      return;
    }
    void window.electron.getReport(openId).then((report) => {
      setEditing(report);
      setDirty(false);
    });
  }, [openId]);

  const open = (id: string | null) => setSearchParams(id ? { open: id } : {});

  const fail = (error: unknown) =>
    toastError({ title: intl.formatMessage(i18n.failed), msg: errorMessage(error) });

  const draftWithGoose = async (template: ReportTemplateEntry) => {
    setBusy(true);
    try {
      const recipe = reportRecipe(template) as Recipe;
      await window.electron.recordRecipeHash(recipe);
      const session = await createSession(getInitialWorkingDir(), {
        recipeDeeplink: await encodeRecipe(recipe),
      });
      window.dispatchEvent(new CustomEvent(AppEvents.SESSION_CREATED, { detail: { session } }));
      setView('pair', { disableAnimation: true, resumeSessionId: session.id });
    } catch (error) {
      if (!isRecipeDeclined(error)) fail(error);
    } finally {
      setBusy(false);
    }
  };

  const startBlank = async (template: ReportTemplateEntry) => {
    try {
      const title = intl.formatMessage(i18n.newTitle, { template: template.name });
      const report = await window.electron.saveReport({
        id: newReportId(),
        title,
        templateId: template.id,
        markdown: reportSkeleton(template, title),
        updatedAt: new Date().toISOString(),
      });
      await load();
      open(report.id);
    } catch (error) {
      fail(error);
    }
  };

  const save = async (): Promise<Report | null> => {
    if (!editing) return null;
    try {
      const saved = await window.electron.saveReport(editing);
      setEditing(saved);
      setDirty(false);
      await load();
      return saved;
    } catch (error) {
      fail(error);
      return null;
    }
  };

  const exportAs = async (format: 'docx' | 'pdf') => {
    const saved = dirty ? await save() : editing;
    if (!saved) return;
    try {
      const path = await window.electron.exportReport(saved.id, format);
      if (path) toastSuccess({ title: intl.formatMessage(i18n.exported, { path }) });
    } catch (error) {
      fail(error);
    }
  };

  const remove = async () => {
    if (!editing) return;
    await window.electron.deleteReport(editing.id);
    await load();
    open(null);
  };

  const templateNames = useMemo(
    () => new Map(templates.map((template) => [template.id, template.name])),
    [templates]
  );

  if (editing) {
    return (
      <MainPanelLayout>
        <div className="flex flex-1 min-h-0 flex-col px-8 pt-12 pb-6 gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" className="gap-2" onClick={() => open(null)}>
              <ArrowLeft className="h-4 w-4" />
              {intl.formatMessage(i18n.back)}
            </Button>
            <div className="ml-auto flex items-center gap-2">
              <Button size="sm" className="gap-2" disabled={!dirty} onClick={() => void save()}>
                <Save className="h-4 w-4" />
                {intl.formatMessage(i18n.save)}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => void exportAs('docx')}
              >
                <FileDown className="h-4 w-4" />
                {intl.formatMessage(i18n.exportWord)}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => void exportAs('pdf')}
              >
                <FileDown className="h-4 w-4" />
                {intl.formatMessage(i18n.exportPdf)}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={intl.formatMessage(i18n.delete)}
                onClick={() => void remove()}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-text-secondary">
              {intl.formatMessage(i18n.titleLabel)}
            </span>
            <Input
              value={editing.title}
              maxLength={200}
              onChange={(event) => {
                setEditing({ ...editing, title: event.target.value });
                setDirty(true);
              }}
            />
          </label>

          <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-2">
            <section className="flex min-h-0 flex-col gap-1">
              <span className="text-xs text-text-secondary">{intl.formatMessage(i18n.edit)}</span>
              <textarea
                value={editing.markdown}
                spellCheck
                onChange={(event) => {
                  const markdown = event.target.value;
                  setEditing({
                    ...editing,
                    markdown,
                    title: editing.title || titleFromMarkdown(markdown),
                  });
                  setDirty(true);
                }}
                className="min-h-[320px] flex-1 resize-none rounded-lg border border-border-primary bg-background-primary p-3 font-mono text-sm text-text-primary"
              />
            </section>
            <section className="flex min-h-0 flex-col gap-1">
              <span className="text-xs text-text-secondary">
                {intl.formatMessage(i18n.preview)}
              </span>
              <ScrollArea className="min-h-[320px] flex-1 rounded-lg border border-border-primary bg-background-primary p-4">
                <MarkdownContent content={editing.markdown} />
              </ScrollArea>
            </section>
          </div>
        </div>
      </MainPanelLayout>
    );
  }

  return (
    <MainPanelLayout>
      <div className="flex-1 flex flex-col min-h-0">
        <div className="px-8 pb-6 pt-16 page-transition">
          <h1 className="text-4xl font-light mb-1">{intl.formatMessage(i18n.title)}</h1>
          <p className="text-sm text-text-secondary">{intl.formatMessage(i18n.description)}</p>
        </div>

        <div className="flex-1 min-h-0 px-8">
          <ScrollArea className="h-full">
            <h2 className="mb-3 text-sm font-medium text-text-secondary">
              {intl.formatMessage(i18n.templates)}
            </h2>
            {templates.length === 0 ? (
              <p className="mb-8 text-sm text-text-secondary">
                {intl.formatMessage(i18n.noTemplates)}
              </p>
            ) : (
              <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {templates.map((template) => (
                  <article
                    key={template.id}
                    data-testid="report-template"
                    className="flex flex-col gap-3 rounded-xl border border-border-primary bg-background-primary p-4"
                  >
                    <header className="flex items-start gap-3">
                      <NotebookPen className="mt-0.5 h-5 w-5 shrink-0 text-text-secondary" />
                      <div className="min-w-0">
                        <h3 className="text-base text-text-primary">{template.name}</h3>
                        {template.description && (
                          <p className="text-sm text-text-secondary">{template.description}</p>
                        )}
                      </div>
                    </header>
                    <ol className="list-decimal space-y-0.5 pl-9 text-xs text-text-secondary">
                      {template.sections.map((section) => (
                        <li key={section.heading}>{section.heading}</li>
                      ))}
                    </ol>
                    {template.hasWordTemplate && (
                      <span className="self-start rounded border border-border-primary px-1.5 py-0.5 text-[11px] text-text-secondary">
                        {intl.formatMessage(i18n.wordTemplate)}
                      </span>
                    )}
                    <footer className="mt-auto flex flex-wrap gap-2 pt-1">
                      <Button
                        size="sm"
                        className="gap-2"
                        disabled={busy}
                        onClick={() => void draftWithGoose(template)}
                      >
                        <MessageSquare className="h-4 w-4" />
                        {intl.formatMessage(i18n.draftWithGoose)}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={() => void startBlank(template)}
                      >
                        <FilePlus2 className="h-4 w-4" />
                        {intl.formatMessage(i18n.blank)}
                      </Button>
                    </footer>
                  </article>
                ))}
              </div>
            )}

            <h2 className="mb-3 text-sm font-medium text-text-secondary">
              {intl.formatMessage(i18n.library)}
            </h2>
            {reports.length === 0 ? (
              <p className="pb-8 text-sm text-text-secondary">
                {intl.formatMessage(i18n.emptyLibrary)}
              </p>
            ) : (
              <ul className="divide-y divide-border-primary rounded-xl border border-border-primary pb-0 mb-8">
                {reports.map((report) => (
                  <li key={report.id}>
                    <button
                      type="button"
                      data-testid="report-row"
                      onClick={() => open(report.id)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-background-secondary"
                    >
                      <FileText className="h-4 w-4 shrink-0 text-text-secondary" />
                      <span className="min-w-0 flex-1 truncate text-sm text-text-primary">
                        {report.title}
                      </span>
                      {report.templateId && templateNames.get(report.templateId) && (
                        <span className="text-xs text-text-secondary">
                          {templateNames.get(report.templateId)}
                        </span>
                      )}
                      <span className="text-xs text-text-secondary">
                        {intl.formatMessage(i18n.updated, {
                          date: new Date(report.updatedAt).toLocaleDateString(),
                        })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </ScrollArea>
        </div>
      </div>
    </MainPanelLayout>
  );
}
