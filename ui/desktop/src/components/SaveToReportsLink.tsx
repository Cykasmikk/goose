import { useState } from 'react';
import { NotebookPen } from 'lucide-react';
import { useNavigate } from 'react-router';
import { newReportId, titleFromMarkdown } from '../reports';
import { toastError } from '../toasts';
import { errorMessage } from '../utils/conversionUtils';
import { defineMessages, useIntl } from '../i18n';

const i18n = defineMessages({
  save: { id: 'saveToReports.save', defaultMessage: 'Save to Reports' },
  failed: { id: 'saveToReports.failed', defaultMessage: 'Could not save to Reports' },
});

export default function SaveToReportsLink({ text }: { text: string }) {
  const intl = useIntl();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const report = await window.electron.saveReport({
        id: newReportId(),
        title: titleFromMarkdown(text),
        markdown: text,
        updatedAt: new Date().toISOString(),
      });
      navigate(`/reports?open=${encodeURIComponent(report.id)}`);
    } catch (error) {
      toastError({ title: intl.formatMessage(i18n.failed), msg: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <button
      type="button"
      disabled={saving}
      onClick={() => void save()}
      className="flex font-mono items-center gap-1 text-xs text-text-secondary hover:cursor-pointer hover:text-text-primary transition-all duration-200 opacity-0 group-hover:opacity-100 -translate-y-4 group-hover:translate-y-0"
    >
      <NotebookPen className="h-3 w-3" />
      <span>{intl.formatMessage(i18n.save)}</span>
    </button>
  );
}
