import { Info } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/src/components/ui/button';
import { Dialog } from '@/src/components/ui/dialog';
import { Input, Select, Textarea } from '@/src/components/ui/input';
import { useToast } from '@/src/components/ui/toast';
import { useApp } from '@/src/context/AppContext';

export function AddRepositoryModal() {
  const { addRepoModalOpen, setAddRepoModalOpen, addRepository, runtime } = useApp();
  const { notify } = useToast();

  const [localPath, setLocalPath] = React.useState('');
  const [name, setName] = React.useState('');
  const [defaultBranch, setDefaultBranch] = React.useState('main');
  const [primaryLanguage, setPrimaryLanguage] = React.useState('TypeScript');
  const [description, setDescription] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const resetForm = () => {
    setLocalPath('');
    setName('');
    setDefaultBranch('main');
    setPrimaryLanguage('TypeScript');
    setDescription('');
    setError(null);
  };

  const handleClose = () => {
    setAddRepoModalOpen(false);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = localPath.trim();
    if (!trimmed) {
      setError('Enter a local repository directory path (for example ~/projects/my-repo).');
      return;
    }
    if (trimmed.length < 3 || !/[\\/]/.test(trimmed)) {
      setError('Provide a valid directory path containing at least one slash.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await addRepository({
        name,
        localPath: trimmed,
        description,
        defaultBranch,
        primaryLanguage,
      });

      notify({
        variant: created.origin === 'backend' ? 'success' : 'info',
        title: `Registered ${created.name}`,
        description:
          created.origin === 'backend'
            ? 'Registered in RepoPilot backend. Trigger indexing to parse symbols and dependency graph.'
            : 'Marked as pending verification until a RepoPilot backend confirms indexing.',
      });

      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register repository.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={addRepoModalOpen}
      onClose={handleClose}
      title="Add Local Repository"
      description="Register a Git repository directory on disk for analysis and architecture indexing."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-md border border-line bg-surface-elevated p-3 text-xs text-ink-secondary">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p>
            {runtime.backend === 'connected'
              ? 'Backend connected. Newly registered repositories will remain pending until the indexing worker completes.'
              : 'No local backend is connected. Repositories added here are stored locally in the UI and marked unverified — RepoPilot will not claim they are indexed.'}
          </p>
        </div>

        <div>
          <label htmlFor="repo-path" className="mb-1.5 block text-xs font-medium text-ink">
            Local repository path <span className="text-err">*</span>
          </label>
          <Input
            id="repo-path"
            value={localPath}
            onChange={(e) => {
              setLocalPath(e.target.value);
              if (error) setError(null);
            }}
            placeholder="/Users/dev/code/open-source-project"
            className="font-mono text-xs"
          />
          {error && <p className="mt-1.5 text-xs text-err">{error}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="repo-name" className="mb-1.5 block text-xs font-medium text-ink">
              Display name
            </label>
            <Input
              id="repo-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Auto-detected from folder"
            />
          </div>
          <div>
            <label htmlFor="repo-branch" className="mb-1.5 block text-xs font-medium text-ink">
              Default branch
            </label>
            <Input
              id="repo-branch"
              value={defaultBranch}
              onChange={(e) => setDefaultBranch(e.target.value)}
              placeholder="main"
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div>
          <label htmlFor="repo-lang" className="mb-1.5 block text-xs font-medium text-ink">
            Primary language
          </label>
          <Select
            id="repo-lang"
            value={primaryLanguage}
            onChange={(e) => setPrimaryLanguage(e.target.value)}
          >
            <option value="TypeScript">TypeScript</option>
            <option value="JavaScript">JavaScript</option>
            <option value="Go">Go</option>
            <option value="Rust">Rust</option>
            <option value="Python">Python</option>
            <option value="Java">Java</option>
            <option value="C++">C++</option>
            <option value="Other">Other</option>
          </Select>
        </div>

        <div>
          <label htmlFor="repo-desc" className="mb-1.5 block text-xs font-medium text-ink">
            Notes / description
          </label>
          <Textarea
            id="repo-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief note about this repository's purpose or areas you plan to explore."
            className="min-h-[72px]"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <Button variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit">Register repository</Button>
        </div>
      </form>
    </Dialog>
  );
}
