import { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import { MainPanelLayout } from '../Layout/MainPanelLayout';
import { ScrollArea } from '../ui/scroll-area';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { useNavigation } from '../../hooks/useNavigation';
import { createSession } from '../../sessions';
import { encodeRecipe, type Recipe } from '../../recipe';
import { getInitialWorkingDir } from '../../utils/workingDir';
import { AppEvents } from '../../constants/events';
import { toastError } from '../../toasts';
import { errorMessage } from '../../utils/conversionUtils';
import { isRecipeDeclined } from '../../acp/errors';
import {
  personaInitials,
  personaRecipe,
  uniquePersonaId,
  type Persona,
  type PersonaEntry,
} from '../../personas';
import { defineMessages, useIntl } from '../../i18n';

const i18n = defineMessages({
  title: { id: 'personas.title', defaultMessage: 'Personas' },
  description: {
    id: 'personas.description',
    defaultMessage: 'Start a chat with an assistant set up for a particular job.',
  },
  newPersona: { id: 'personas.new', defaultMessage: 'New persona' },
  chat: { id: 'personas.chat', defaultMessage: 'Chat' },
  shared: { id: 'personas.shared', defaultMessage: 'Shared' },
  yours: { id: 'personas.yours', defaultMessage: 'Yours' },
  empty: {
    id: 'personas.empty',
    defaultMessage: 'No personas yet. Create one to get started.',
  },
  edit: { id: 'personas.edit', defaultMessage: 'Edit' },
  delete: { id: 'personas.delete', defaultMessage: 'Delete' },
  editorTitleNew: { id: 'personas.editorTitleNew', defaultMessage: 'New persona' },
  editorTitleEdit: { id: 'personas.editorTitleEdit', defaultMessage: 'Edit persona' },
  nameLabel: { id: 'personas.nameLabel', defaultMessage: 'Name' },
  roleLabel: { id: 'personas.roleLabel', defaultMessage: 'What it helps with' },
  instructionsLabel: {
    id: 'personas.instructionsLabel',
    defaultMessage: 'Instructions: how it should behave, what it knows, what to avoid',
  },
  startersLabel: {
    id: 'personas.startersLabel',
    defaultMessage: 'Suggested openers, one per line',
  },
  save: { id: 'personas.save', defaultMessage: 'Save' },
  cancel: { id: 'personas.cancel', defaultMessage: 'Cancel' },
  startFailed: { id: 'personas.startFailed', defaultMessage: 'Could not start the chat' },
  saveFailed: { id: 'personas.saveFailed', defaultMessage: 'Could not save the persona' },
});

const PALETTE = ['#6fb3ec', '#9a3fc8', '#3fae8c', '#e0a03a', '#d1605d', '#7b8fd8'];

const colorFor = (persona: Persona): string =>
  persona.color ??
  PALETTE[[...persona.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % PALETTE.length];

interface Draft {
  id?: string;
  name: string;
  role: string;
  instructions: string;
  starters: string;
}

const emptyDraft: Draft = { name: '', role: '', instructions: '', starters: '' };

export default function PersonasView() {
  const intl = useIntl();
  const setView = useNavigation();
  const [personas, setPersonas] = useState<PersonaEntry[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPersonas(await window.electron.listPersonas());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const startChat = async (persona: PersonaEntry, opener?: string) => {
    setBusyId(persona.id);
    try {
      const recipe = personaRecipe(persona) as Recipe;
      // The person chose this persona (or wrote it), so the recipe consent prompt
      // would only ask them to approve their own choice.
      await window.electron.recordRecipeHash(recipe);
      const session = await createSession(getInitialWorkingDir(), {
        recipeDeeplink: await encodeRecipe(recipe),
      });
      window.dispatchEvent(new CustomEvent(AppEvents.SESSION_CREATED, { detail: { session } }));
      setView('pair', {
        disableAnimation: true,
        resumeSessionId: session.id,
        initialMessage: opener ? { msg: opener, images: [] } : undefined,
      });
    } catch (error) {
      if (isRecipeDeclined(error)) return;
      toastError({ title: intl.formatMessage(i18n.startFailed), msg: errorMessage(error) });
    } finally {
      setBusyId(null);
    }
  };

  const save = async () => {
    if (!draft) return;
    const persona: Persona = {
      id:
        draft.id ??
        uniquePersonaId(
          draft.name,
          personas.map((entry) => entry.id)
        ),
      name: draft.name.trim(),
      role: draft.role.trim(),
      instructions: draft.instructions.trim(),
      starters: draft.starters
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    };
    try {
      setPersonas(await window.electron.savePersona(persona));
      setDraft(null);
    } catch (error) {
      toastError({ title: intl.formatMessage(i18n.saveFailed), msg: errorMessage(error) });
    }
  };

  const remove = async (persona: PersonaEntry) => {
    setPersonas(await window.electron.deletePersona(persona.id));
  };

  const canSave = !!draft && draft.name.trim() !== '' && draft.instructions.trim() !== '';

  return (
    <MainPanelLayout>
      <div className="flex-1 flex flex-col min-h-0">
        <div className="px-8 pb-8 pt-16">
          <div className="flex justify-between items-center mb-1 page-transition">
            <h1 className="text-4xl font-light">{intl.formatMessage(i18n.title)}</h1>
            <Button
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
              onClick={() => setDraft(emptyDraft)}
            >
              <Plus className="w-4 h-4" />
              {intl.formatMessage(i18n.newPersona)}
            </Button>
          </div>
          <p className="text-sm text-text-secondary">{intl.formatMessage(i18n.description)}</p>
        </div>

        <div className="flex-1 min-h-0 px-8">
          <ScrollArea className="h-full">
            {personas.length === 0 ? (
              <div className="flex flex-col items-center gap-3 pt-12 text-text-secondary">
                <UsersRound className="h-10 w-10" />
                <p>{intl.formatMessage(i18n.empty)}</p>
              </div>
            ) : (
              <div className="grid gap-4 pb-8 sm:grid-cols-2 xl:grid-cols-3">
                {personas.map((persona) => (
                  <article
                    key={persona.id}
                    data-testid="persona-card"
                    className="flex flex-col gap-3 rounded-xl border border-border-primary bg-background-primary p-4"
                  >
                    <header className="flex items-start gap-3">
                      <span
                        aria-hidden
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-text-inverse"
                        style={{ background: colorFor(persona) }}
                      >
                        {personaInitials(persona.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-base text-text-primary">{persona.name}</h3>
                          <span className="rounded border border-border-primary px-1.5 py-0.5 text-[11px] text-text-secondary">
                            {intl.formatMessage(
                              persona.source === 'shared' ? i18n.shared : i18n.yours
                            )}
                          </span>
                        </div>
                        {persona.role && (
                          <p className="line-clamp-2 text-sm text-text-secondary">{persona.role}</p>
                        )}
                      </div>
                    </header>

                    {persona.starters.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {persona.starters.slice(0, 3).map((starter) => (
                          <button
                            key={starter}
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => void startChat(persona, starter)}
                            className="rounded-full border border-border-primary px-3 py-1 text-left text-xs text-text-secondary hover:bg-background-secondary hover:text-text-primary"
                          >
                            {starter}
                          </button>
                        ))}
                      </div>
                    )}

                    <footer className="mt-auto flex items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        className="gap-2"
                        disabled={busyId !== null}
                        onClick={() => void startChat(persona)}
                      >
                        <MessageSquare className="h-4 w-4" />
                        {intl.formatMessage(i18n.chat)}
                      </Button>
                      {persona.source === 'user' && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={intl.formatMessage(i18n.edit)}
                            onClick={() =>
                              setDraft({
                                id: persona.id,
                                name: persona.name,
                                role: persona.role,
                                instructions: persona.instructions,
                                starters: persona.starters.join('\n'),
                              })
                            }
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={intl.formatMessage(i18n.delete)}
                            onClick={() => void remove(persona)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </footer>
                  </article>
                ))}
              </div>
            )}
          </ScrollArea>
        </div>
      </div>

      <Dialog open={!!draft} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="sm:max-w-[640px]">
          <DialogHeader>
            <DialogTitle>
              {intl.formatMessage(draft?.id ? i18n.editorTitleEdit : i18n.editorTitleNew)}
            </DialogTitle>
          </DialogHeader>
          {draft && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs text-text-secondary">
                  {intl.formatMessage(i18n.nameLabel)}
                </span>
                <Input
                  value={draft.name}
                  maxLength={80}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-text-secondary">
                  {intl.formatMessage(i18n.roleLabel)}
                </span>
                <Input
                  value={draft.role}
                  maxLength={200}
                  onChange={(event) => setDraft({ ...draft, role: event.target.value })}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-text-secondary">
                  {intl.formatMessage(i18n.instructionsLabel)}
                </span>
                <textarea
                  value={draft.instructions}
                  rows={8}
                  onChange={(event) => setDraft({ ...draft, instructions: event.target.value })}
                  className="w-full rounded-md border border-border-primary bg-background-primary p-2 text-sm text-text-primary"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-text-secondary">
                  {intl.formatMessage(i18n.startersLabel)}
                </span>
                <textarea
                  value={draft.starters}
                  rows={3}
                  onChange={(event) => setDraft({ ...draft, starters: event.target.value })}
                  className="w-full rounded-md border border-border-primary bg-background-primary p-2 text-sm text-text-primary"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" onClick={() => setDraft(null)}>
                  {intl.formatMessage(i18n.cancel)}
                </Button>
                <Button disabled={!canSave} onClick={() => void save()}>
                  {intl.formatMessage(i18n.save)}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </MainPanelLayout>
  );
}
