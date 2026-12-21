import { Moon, Plus, RefreshCw, Save, Sun, X } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import { Input, Select } from '@/src/components/ui/input';
import { useToast } from '@/src/components/ui/toast';
import { useApp } from '@/src/context/AppContext';
import { cn } from '@/src/lib/utils';
import { DEFAULT_SETTINGS } from '@/src/services/mockData';
import type { AppSettings } from '@/src/types';

export function SettingsPage() {
  const { settings, updateSettings, runtime, refreshRuntime } = useApp();
  const { notify } = useToast();

  const [draft, setDraft] = React.useState<AppSettings>(settings);
  const [newDir, setNewDir] = React.useState('');
  const [newFile, setNewFile] = React.useState('');

  React.useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(settings);

  const handleSave = () => {
    updateSettings(draft);
    notify({
      variant: 'success',
      title: 'Settings saved',
      description: 'Stored locally in your browser. No secrets or API keys are persisted.',
    });
  };

  const handleTestConnections = async () => {
    updateSettings(draft);
    const result = await refreshRuntime();
    notify({
      variant: result.backend === 'connected' || result.ollama === 'connected' ? 'success' : 'info',
      title: 'Connection check finished',
      description: `Backend: ${result.backend} · Ollama: ${result.ollama}`,
    });
  };

  const addExcludedDir = () => {
    const val = newDir.trim();
    if (!val || draft.excludedDirectories.includes(val)) return;
    setDraft((prev) => ({
      ...prev,
      excludedDirectories: [...prev.excludedDirectories, val],
    }));
    setNewDir('');
  };

  const removeExcludedDir = (dir: string) => {
    setDraft((prev) => ({
      ...prev,
      excludedDirectories: prev.excludedDirectories.filter((d) => d !== dir),
    }));
  };

  const addExcludedFile = () => {
    const val = newFile.trim();
    if (!val || draft.excludedFiles.includes(val)) return;
    setDraft((prev) => ({
      ...prev,
      excludedFiles: [...prev.excludedFiles, val],
    }));
    setNewFile('');
  };

  const removeExcludedFile = (pattern: string) => {
    setDraft((prev) => ({
      ...prev,
      excludedFiles: prev.excludedFiles.filter((f) => f !== pattern),
    }));
  };

  const handleThemeSelect = (theme: 'dark' | 'light') => {
    const updated = { ...draft, theme };
    setDraft(updated);
    updateSettings(updated);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-5 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Settings</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Configure your local backend endpoint, Ollama models, indexing exclusions, privacy,
            and appearance.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setDraft(DEFAULT_SETTINGS);
              notify({ variant: 'info', title: 'Defaults restored in form', description: 'Click Save changes to apply.' });
            }}
          >
            Reset defaults
          </Button>
          <Button size="sm" onClick={handleSave} disabled={!isDirty}>
            <Save className="h-3.5 w-3.5" />
            Save changes
          </Button>
        </div>
      </div>

      {/* Backend & Ollama runtime */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Backend & Ollama Runtime</CardTitle>
            <CardDescription>
              Local endpoints used for AST indexing, embeddings, and repository Q&A. No API keys
              are stored in the frontend.
            </CardDescription>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleTestConnections()}
          >
            <RefreshCw
              className={cn(
                'h-3.5 w-3.5',
                (runtime.backend === 'checking' || runtime.ollama === 'checking') && 'animate-spin'
              )}
            />
            Test connections
          </Button>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="backend-url" className="mb-1.5 block text-xs font-medium text-ink">
                Backend API address
              </label>
              <Input
                id="backend-url"
                value={draft.backendApiUrl}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, backendApiUrl: e.target.value }))
                }
                placeholder="http://127.0.0.1:8787"
                className="font-mono text-xs"
              />
              <p
                className={cn(
                  'mt-1.5 text-xs',
                  runtime.backend === 'connected' ? 'text-ok' : 'text-ink-muted'
                )}
              >
                {runtime.backend === 'connected' ? 'Connected' : 'Offline'} · {runtime.backendMessage}
              </p>
            </div>

            <div>
              <label htmlFor="ollama-url" className="mb-1.5 block text-xs font-medium text-ink">
                Ollama base URL
              </label>
              <Input
                id="ollama-url"
                value={draft.ollamaBaseUrl}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, ollamaBaseUrl: e.target.value }))
                }
                placeholder="http://127.0.0.1:11434"
                className="font-mono text-xs"
              />
              <p
                className={cn(
                  'mt-1.5 text-xs',
                  runtime.ollama === 'connected' ? 'text-ok' : 'text-ink-muted'
                )}
              >
                {runtime.ollama === 'connected' ? 'Connected' : 'Offline'} · {runtime.ollamaMessage}
              </p>
            </div>
          </div>

          <div className="grid gap-5 border-t border-line pt-5 sm:grid-cols-2">
            <div>
              <label htmlFor="chat-model" className="mb-1.5 block text-xs font-medium text-ink">
                Chat model
              </label>
              {runtime.availableModels.length > 0 ? (
                <Select
                  id="chat-model"
                  value={draft.chatModel}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, chatModel: e.target.value }))
                  }
                  className="font-mono text-xs"
                >
                  {!runtime.availableModels.includes(draft.chatModel) && draft.chatModel && (
                    <option value={draft.chatModel}>{draft.chatModel} (configured)</option>
                  )}
                  {runtime.availableModels.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  id="chat-model"
                  value={draft.chatModel}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, chatModel: e.target.value }))
                  }
                  placeholder="qwen2.5-coder:7b"
                  className="font-mono text-xs"
                />
              )}
              <p className="mt-1.5 text-xs text-ink-muted">
                Used by the AI Assistant for repository-grounded Q&A.
              </p>
            </div>

            <div>
              <label htmlFor="embed-model" className="mb-1.5 block text-xs font-medium text-ink">
                Embedding model
              </label>
              <Input
                id="embed-model"
                value={draft.embeddingModel}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, embeddingModel: e.target.value }))
                }
                placeholder="nomic-embed-text:latest"
                className="font-mono text-xs"
              />
              <p className="mt-1.5 text-xs text-ink-muted">
                Used by the backend to build local vector indices for code chunks.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Exclusions */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Excluded directories and files</CardTitle>
            <CardDescription>
              Patterns skipped during repository scanning, AST extraction, and embedding.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <label htmlFor="add-dir" className="mb-1.5 block text-xs font-medium text-ink">
              Excluded directories
            </label>
            <div className="flex gap-2">
              <Input
                id="add-dir"
                value={newDir}
                onChange={(e) => setNewDir(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addExcludedDir();
                  }
                }}
                placeholder="e.g. .next, vendor, tmp"
                className="font-mono text-xs"
              />
              <Button variant="secondary" size="md" onClick={addExcludedDir}>
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {draft.excludedDirectories.map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => removeExcludedDir(dir)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface-elevated px-2.5 py-1 font-mono text-xs text-ink-secondary hover:border-err/50 hover:text-err transition-colors cursor-pointer"
                  aria-label={`Remove ${dir}`}
                >
                  <span>{dir}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-line pt-5">
            <label htmlFor="add-file" className="mb-1.5 block text-xs font-medium text-ink">
              Excluded file patterns
            </label>
            <div className="flex gap-2">
              <Input
                id="add-file"
                value={newFile}
                onChange={(e) => setNewFile(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addExcludedFile();
                  }
                }}
                placeholder="e.g. *.pb.go, *.snap"
                className="font-mono text-xs"
              />
              <Button variant="secondary" size="md" onClick={addExcludedFile}>
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {draft.excludedFiles.map((pattern) => (
                <button
                  key={pattern}
                  type="button"
                  onClick={() => removeExcludedFile(pattern)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface-elevated px-2.5 py-1 font-mono text-xs text-ink-secondary hover:border-err/50 hover:text-err transition-colors cursor-pointer"
                  aria-label={`Remove ${pattern}`}
                >
                  <span>{pattern}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Privacy settings */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Privacy controls</CardTitle>
            <CardDescription>
              Keep source code analysis local and prevent accidental secret indexing.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-line p-0">
          <ToggleRow
            title="Local-only mode"
            description="Restrict backend and inference requests to loopback addresses (127.0.0.1 / localhost)."
            checked={draft.privacy.localOnlyMode}
            onChange={(checked) =>
              setDraft((prev) => ({
                ...prev,
                privacy: { ...prev.privacy, localOnlyMode: checked },
              }))
            }
          />
          <ToggleRow
            title="Disable telemetry"
            description="Do not emit analytics, crash reports, or usage metrics from the web UI."
            checked={draft.privacy.disableTelemetry}
            onChange={(checked) =>
              setDraft((prev) => ({
                ...prev,
                privacy: { ...prev.privacy, disableTelemetry: checked },
              }))
            }
          />
          <ToggleRow
            title="Exclude secret files before embedding"
            description="Instruct the backend indexer to skip .env files, private keys, and token stores."
            checked={draft.privacy.stripSecretsBeforeEmbedding}
            onChange={(checked) =>
              setDraft((prev) => ({
                ...prev,
                privacy: { ...prev.privacy, stripSecretsBeforeEmbedding: checked },
              }))
            }
          />
          <ToggleRow
            title="Confirm external network requests"
            description="Require explicit approval before pointing RepoPilot at a non-local backend host."
            checked={draft.privacy.confirmExternalRequests}
            onChange={(checked) =>
              setDraft((prev) => ({
                ...prev,
                privacy: { ...prev.privacy, confirmExternalRequests: checked },
              }))
            }
          />
        </CardContent>
      </Card>

      {/* Theme */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>
              Choose between the dark-first developer palette and light mode.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleThemeSelect('dark')}
              className={cn(
                'flex items-center gap-3 rounded-lg border p-4 text-left transition-colors cursor-pointer',
                draft.theme === 'dark'
                  ? 'border-accent bg-accent-subtle'
                  : 'border-line bg-surface-elevated hover:border-line-strong'
              )}
            >
              <Moon className="h-4 w-4 text-accent" />
              <div>
                <p className="text-sm font-medium text-ink">Dark theme</p>
                <p className="text-xs text-ink-muted">Deep navy and graphite developer canvas</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleThemeSelect('light')}
              className={cn(
                'flex items-center gap-3 rounded-lg border p-4 text-left transition-colors cursor-pointer',
                draft.theme === 'light'
                  ? 'border-accent bg-accent-subtle'
                  : 'border-line bg-surface-elevated hover:border-line-strong'
              )}
            >
              <Sun className="h-4 w-4 text-warn" />
              <div>
                <p className="text-sm font-medium text-ink">Light theme</p>
                <p className="text-xs text-ink-muted">High-contrast cool neutral light canvas</p>
              </div>
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="mt-0.5 text-xs text-ink-muted">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-label={title}
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer',
          checked
            ? 'border-accent bg-accent'
            : 'border-line-strong bg-surface-elevated'
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150',
            checked ? 'translate-x-6' : 'translate-x-1'
          )}
        />
      </button>
    </div>
  );
}
