import {
  AlertCircle,
  BotMessageSquare,
  Check,
  Copy,
  ExternalLink,
  FileCode2,
  Loader2,
  RotateCcw,
  Send,
  Settings,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AssistantEmptyState } from '@/src/components/assistant/AssistantEmptyState';
import { ChatMessageItem } from '@/src/components/assistant/ChatMessageItem';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/feedback';
import { Textarea } from '@/src/components/ui/input';
import { useToast } from '@/src/components/ui/toast';
import { useApp } from '@/src/context/AppContext';
import { cn } from '@/src/lib/utils';
import { getArchitectureGraph } from '@/src/services/architectureService';
import {
  askRepositoryAssistant,
  clearConversation,
  getSuggestedQuestions,
  loadConversation,
  saveConversation,
} from '@/src/services/repoService';
import type { ChatMessage, SourceCitation } from '@/src/types';

export function AssistantPage() {
  const { activeRepo, settings, runtime, setAddRepoModalOpen } = useApp();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [streamingMessage, setStreamingMessage] = React.useState<ChatMessage | null>(null);
  const [input, setInput] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);
  const [loadingStage, setLoadingStage] = React.useState<'indexing' | 'streaming'>('indexing');
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = React.useState<string | null>(null);
  const [simulateErrorNext, setSimulateErrorNext] = React.useState(false);
  const [inspectedCitation, setInspectedCitation] = React.useState<SourceCitation | null>(null);
  const [copiedInspectorCode, setCopiedInspectorCode] = React.useState(false);

  const abortRef = React.useRef<AbortController | null>(null);
  const bottomRef = React.useRef<HTMLDivElement>(null);

  const suggestions = React.useMemo(
    () => (activeRepo ? getSuggestedQuestions(activeRepo.id) : []),
    [activeRepo]
  );

  React.useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreamingMessage(null);
    setIsSending(false);
    setInspectedCitation(null);

    if (!activeRepo) {
      setMessages([]);
      return;
    }
    setMessages(loadConversation(activeRepo.id));
    setErrorBanner(null);
    setLastFailedQuestion(null);
  }, [activeRepo]);

  // Support pre-filled question from Architecture Explorer
  React.useEffect(() => {
    const q = searchParams.get('q');
    if (q) {
      setInput(q);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingMessage?.content, isSending]);

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (streamingMessage && streamingMessage.content.trim() && activeRepo) {
      const partial: ChatMessage = {
        ...streamingMessage,
        modelName: `${streamingMessage.modelName ?? 'Assistant'} · stopped`,
      };
      const updated = [...messages, partial];
      setMessages(updated);
      saveConversation(activeRepo.id, updated);
    }
    setStreamingMessage(null);
    setIsSending(false);
  };

  const handleSend = async (rawQuestion?: string) => {
    const question = (rawQuestion ?? input).trim();
    if (!question || !activeRepo || isSending) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    saveConversation(activeRepo.id, nextHistory);
    if (!rawQuestion) setInput('');
    setErrorBanner(null);
    setLastFailedQuestion(null);
    setLoadingStage('indexing');
    setIsSending(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const placeholderId = `stream-${Date.now()}`;
    const shouldSimulateError = simulateErrorNext;
    if (shouldSimulateError) setSimulateErrorNext(false);

    try {
      const response = await askRepositoryAssistant({
        repository: activeRepo,
        question,
        history: nextHistory,
        settings,
        backendConnected: runtime.backend === 'connected',
        simulateError: shouldSimulateError,
        signal: controller.signal,
        onChunk: (partialText) => {
          setLoadingStage('streaming');
          setStreamingMessage({
            id: placeholderId,
            role: 'assistant',
            origin: runtime.backend === 'connected' ? 'backend' : 'mock',
            modelName:
              runtime.backend === 'connected'
                ? settings.chatModel
                : 'Offline preview (no citations)',
            timestamp: new Date().toISOString(),
            content: partialText,
            sources: [],
          });
        },
      });

      const updated = [...nextHistory, response];
      setMessages(updated);
      saveConversation(activeRepo.id, updated);
      setStreamingMessage(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Unexpected error while querying assistant.';
      setStreamingMessage(null);
      setErrorBanner(message);
      setLastFailedQuestion(question);
    } finally {
      abortRef.current = null;
      setIsSending(false);
    }
  };

  const handleClear = () => {
    if (!activeRepo) return;
    abortRef.current?.abort();
    setStreamingMessage(null);
    setIsSending(false);
    setInspectedCitation(null);
    clearConversation(activeRepo.id);
    setMessages(loadConversation(activeRepo.id));
    setErrorBanner(null);
    setLastFailedQuestion(null);
    notify({
      variant: 'info',
      title: 'Conversation reset',
      description: `Cleared history for ${activeRepo.name}.`,
    });
  };

  const handleJumpToModule = (filePath: string) => {
    if (!activeRepo) return;
    const graph = getArchitectureGraph(activeRepo.id);
    const match = graph?.nodes.find(
      (n) =>
        n.filePath === filePath ||
        filePath.includes(n.label) ||
        n.filePath.includes(filePath)
    );
    navigate(match ? `/architecture?node=${encodeURIComponent(match.id)}` : '/architecture');
  };

  const handleCopyInspectorCode = async () => {
    if (!inspectedCitation) return;
    try {
      await navigator.clipboard.writeText(inspectedCitation.snippet);
      setCopiedInspectorCode(true);
      window.setTimeout(() => setCopiedInspectorCode(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!activeRepo) {
    return (
      <div className="p-6 lg:p-8">
        <EmptyState
          icon={<BotMessageSquare className="h-5 w-5" />}
          title="Select a repository to start asking questions"
          description="RepoPilot scopes assistant conversations, source evidence, and code previews to your active repository."
          action={<Button onClick={() => setAddRepoModalOpen(true)}>Add repository</Button>}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-line bg-surface px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-ink">AI Assistant</h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            <span className="font-mono text-ink-secondary">{activeRepo.name}</span>
            {' · '}
            {runtime.backend === 'connected'
              ? `Live backend · ${settings.chatModel}`
              : 'Backend offline · New queries return zero fabricated citations'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSimulateErrorNext((prev) => !prev)}
            className={cn(
              'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
              simulateErrorNext
                ? 'border-err/40 bg-err-subtle text-err'
                : 'border-line bg-surface-elevated text-ink-muted hover:text-ink'
            )}
          >
            {simulateErrorNext ? 'Next send will fail' : 'Test error state'}
          </button>
          <Button variant="secondary" size="sm" onClick={handleClear}>
            <Trash2 className="h-3.5 w-3.5" />
            Reset chat
          </Button>
        </div>
      </div>

      {/* Main chat + optional side evidence inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Scrollable transcript */}
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-3xl space-y-5">
              {runtime.backend !== 'connected' && (
                <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-xs text-ink-secondary sm:flex-row sm:items-center sm:justify-between">
                  <p>
                    <strong className="font-medium text-ink">Offline mode:</strong> Source
                    excerpts cannot be read without a connected backend at{' '}
                    <code className="font-mono text-ink">{settings.backendApiUrl}</code>. Explanations
                    are clearly separated from evidence, and no citations are fabricated.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/settings')}
                    className="inline-flex shrink-0 items-center gap-1 font-medium text-accent hover:underline whitespace-nowrap cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Settings
                  </button>
                </div>
              )}

              {messages.length === 0 && !streamingMessage ? (
                <AssistantEmptyState
                  repository={activeRepo}
                  suggestions={suggestions}
                  backendConnected={runtime.backend === 'connected'}
                  onSelectQuestion={(q) => void handleSend(q)}
                />
              ) : (
                <>
                  {messages.map((msg) => (
                    <ChatMessageItem
                      key={msg.id}
                      message={msg}
                      selectedCitationId={inspectedCitation?.id}
                      onSelectCitation={setInspectedCitation}
                      onJumpToModule={handleJumpToModule}
                    />
                  ))}

                  {streamingMessage && (
                    <ChatMessageItem
                      message={streamingMessage}
                      isStreaming
                      onSelectCitation={setInspectedCitation}
                      onJumpToModule={handleJumpToModule}
                    />
                  )}
                </>
              )}

              {/* Pre-stream loading state */}
              {isSending && loadingStage === 'indexing' && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-5 py-4 text-sm text-ink-secondary">
                  <span className="flex items-center gap-3">
                    <Loader2 className="h-4 w-4 animate-spin text-accent shrink-0" />
                    <span>
                      {runtime.backend === 'connected'
                        ? `Retrieving relevant chunks and querying ${settings.chatModel}…`
                        : 'Preparing offline response (verifying no fabricated citations)…'}
                    </span>
                  </span>
                  <Button variant="ghost" size="sm" onClick={handleStop}>
                    <Square className="h-3 w-3" />
                    Stop
                  </Button>
                </div>
              )}

              {/* Error state */}
              {errorBanner && (
                <div
                  role="alert"
                  className="flex flex-col gap-3 rounded-lg border border-err/40 bg-err-subtle px-5 py-4 text-sm sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex items-start gap-2.5 text-err">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-medium">Assistant request failed</p>
                      <p className="mt-0.5 text-xs text-err/90">{errorBanner}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {lastFailedQuestion && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleSend(lastFailedQuestion)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Retry
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setErrorBanner(null)}
                      aria-label="Dismiss error"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Suggested follow-ups */}
              {messages.length > 0 && suggestions.length > 0 && !isSending && (
                <div className="pt-1">
                  <p className="mb-2 text-xs font-medium text-ink-muted">Suggested questions</p>
                  <div className="flex flex-wrap gap-2">
                    {suggestions.slice(0, 3).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void handleSend(q)}
                        className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:border-accent hover:text-ink cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </div>

          {/* Composer */}
          <div className="border-t border-line bg-surface px-4 py-3.5 sm:px-6 lg:px-8">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="mx-auto max-w-3xl space-y-2"
            >
              <div className="flex items-end gap-2.5">
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={`Ask about ${activeRepo.name} architecture, functions, or dependencies…`}
                  className="min-h-[44px] max-h-36 resize-none py-2.5"
                  rows={1}
                />
                {isSending ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleStop}
                    className="h-[44px] px-4"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>Stop</span>
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    disabled={!input.trim()}
                    className="h-[44px] px-4"
                  >
                    <Send className="h-4 w-4" />
                    <span>Send</span>
                  </Button>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                <span>Enter to send · Shift+Enter for new line</span>
                <span className="font-mono truncate">
                  {runtime.backend === 'connected' ? settings.chatModel : 'Offline preview'}
                </span>
              </div>
            </form>
          </div>
        </div>

        {/* Optional desktop Source Evidence Preview pane */}
        {inspectedCitation && (
          <aside
            aria-label="Source evidence inspector"
            className="hidden h-full w-[380px] shrink-0 flex-col border-l border-line bg-surface xl:flex"
          >
            <div className="flex items-start justify-between gap-2 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-accent">Evidence inspector</p>
                <p className="mt-1 break-all font-mono text-xs font-semibold text-ink">
                  {inspectedCitation.filePath}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                  Lines {inspectedCitation.startLine}–{inspectedCitation.endLine}
                  {inspectedCitation.symbolName ? ` · ${inspectedCitation.symbolName}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedCitation(null)}
                aria-label="Close evidence inspector"
                className="rounded-md p-1 text-ink-muted hover:bg-surface-hover hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <div className="rounded-md border border-line bg-surface-elevated px-3.5 py-2.5 text-xs">
                <p className="font-medium text-ink">
                  {inspectedCitation.origin === 'backend'
                    ? 'Verified backend citation'
                    : 'Sample UI preview (not read from disk)'}
                </p>
                <p className="mt-1 leading-relaxed text-ink-muted">
                  {inspectedCitation.relevanceNote}
                </p>
              </div>

              <div className="overflow-hidden rounded-md border border-line bg-canvas">
                <div className="flex items-center justify-between border-b border-line bg-surface-elevated px-3 py-2 text-[11px] text-ink-muted">
                  <span className="inline-flex items-center gap-1.5 font-mono">
                    <FileCode2 className="h-3.5 w-3.5 text-accent" />
                    Excerpt
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyInspectorCode()}
                    className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                  >
                    {copiedInspectorCode ? (
                      <>
                        <Check className="h-3 w-3 text-ok" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-xs leading-relaxed">
                    <tbody>
                      {inspectedCitation.snippet.split('\n').map((line, i) => (
                        <tr key={i}>
                          <td className="select-none w-11 border-r border-line px-2.5 py-0.5 text-right text-[11px] text-ink-muted tabular-nums">
                            {inspectedCitation.startLine + i}
                          </td>
                          <td className="whitespace-pre px-3 py-0.5 text-ink-secondary">
                            {line || ' '}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="border-t border-line p-4">
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => handleJumpToModule(inspectedCitation.filePath)}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open module in Architecture Explorer
              </Button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
