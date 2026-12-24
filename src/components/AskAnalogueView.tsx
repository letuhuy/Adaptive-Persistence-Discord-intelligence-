import React, { useState } from 'react';
import { Send, AlertCircle, RefreshCw } from 'lucide-react';
import { AskMessage, OperatingMode, OrganizationState } from '../types/organization';
import { answerDemoQuestion } from '../engine/diagnosticEngine';
import { EvidenceLinks } from './EvidenceLinks';

interface AskAnalogueViewProps {
  state: OrganizationState;
  operatingMode: OperatingMode;
  liveAiAvailable: boolean;
  onInspectMessage: (messageId: string) => void;
}

const STARTER_QUESTIONS = [
  'What should we prioritize today?',
  'What is preventing us from publishing the annual report?',
  'Which tasks have no confirmed owner?',
  'What is Sam waiting for?',
  'Which deadlines are at risk?',
  'What happens if the annual report is delayed?',
  'Where is decision-making excessively centralized?',
  'What organizational improvements have been proposed but not implemented?',
  'How could we improve coordination between editorial and distribution teams?',
];

export const AskAnalogueView: React.FC<AskAnalogueViewProps> = ({
  state,
  operatingMode,
  liveAiAvailable,
  onInspectMessage,
}) => {
  const [thread, setThread] = useState<AskMessage[]>([
    {
      id: 'ask_welcome',
      role: 'assistant',
      content:
        'Ask any question about Analogue’s active projects, unclaimed requests, bottlenecks, governance rules, or schedule risks. Every response cites source Discord messages and distinguishes directly observed facts from analytical inference.',
      citedMessageIds: [],
      mode: operatingMode,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isLoading) return;

    const userMsg: AskMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: trimmed,
      citedMessageIds: [],
      mode: operatingMode,
      timestamp: new Date().toISOString(),
    };
    setThread((prev) => [...prev, userMsg]);
    setInput('');
    setErrorMsg(null);

    if (operatingMode === 'demo') {
      const demoRes = answerDemoQuestion(trimmed, state);
      setThread((prev) => [
        ...prev,
        {
          id: `assistant_${Date.now()}`,
          role: 'assistant',
          ...demoRes,
          timestamp: new Date().toISOString(),
        },
      ]);
      return;
    }

    // Live AI mode
    if (!liveAiAvailable) {
      setErrorMsg(
        'Live AI mode requires a configured GEMINI_API_KEY in Settings > Secrets. Switch to Demo mode to query the deterministic organizational graph, or configure the key to use Gemini.'
      );
      return;
    }

    setIsLoading(true);
    try {
      const stateSummary = {
        projects: state.projects,
        tasks: state.tasks,
        decisions: state.decisions,
        findings: state.findings.map((f) => ({
          id: f.id,
          capacity: f.capacity,
          title: f.title,
          description: f.description,
          evidenceMessageIds: f.evidenceMessageIds,
        })),
        simulationApplied: state.simulationApplied,
      };

      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          stateSummary,
          messages: state.messages,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Ask Analogue request failed');
      }

      setThread((prev) => [
        ...prev,
        {
          id: `assistant_${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          citedMessageIds: Array.isArray(data.citedMessageIds) ? data.citedMessageIds : [],
          evidenceItems: Array.isArray(data.evidenceItems) ? data.evidenceItems : [],
          inferenceItems: Array.isArray(data.inferenceItems) ? data.inferenceItems : [],
          mode: 'live',
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Gemini API.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuestion(input);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-5 border-b border-[#E5DFD3]">
        <p className="text-xs text-[#78716C]">
          Evidence-Grounded Organizational Query · Mode:{' '}
          {operatingMode === 'live' ? 'Live Gemini AI' : 'Demo Deterministic Synthesis'}
        </p>
        <h1 className="font-serif text-2xl font-normal text-[#1C1917] mt-1">
          Ask Analogue
        </h1>
      </div>

      {/* Starter Prompt Buttons */}
      <div className="bg-white border border-[#E5DFD3] rounded-md p-4 space-y-2.5">
        <div className="text-xs font-medium text-[#78716C]">
          Suggested organizational inquiries
        </div>
        <div className="flex flex-wrap gap-2">
          {STARTER_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => submitQuestion(q)}
              disabled={isLoading}
              className="px-3 py-1.5 text-xs text-[#1C1917] bg-[#FBF9F5] border border-[#E5DFD3] hover:border-[#1B4332] hover:text-[#1B4332] rounded-md transition-colors cursor-pointer text-left"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-[#FEE2E2]/50 border border-[#991B1B]/30 rounded-md flex items-start gap-3 text-xs text-[#991B1B]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>{errorMsg}</div>
        </div>
      )}

      {/* Conversation Thread */}
      <div className="bg-white border border-[#E5DFD3] rounded-md divide-y divide-[#EAE4D9]">
        {thread.map((msg) => (
          <div
            key={msg.id}
            className={`p-5 ${msg.role === 'user' ? 'bg-[#F4EFE6]/50' : 'bg-white'}`}
          >
            <div className="flex items-center justify-between text-xs text-[#78716C] mb-2">
              <span className="font-semibold text-[#1C1917]">
                {msg.role === 'user' ? 'You' : 'Analogue Intelligence'}
              </span>
              <span className="font-mono text-[11px]">
                {msg.role === 'assistant'
                  ? msg.mode === 'live'
                    ? 'Gemini Live Synthesis'
                    : 'Graph & Evidence Synthesis'
                  : 'Query'}
              </span>
            </div>

            <div className="text-sm text-[#1C1917] leading-relaxed whitespace-pre-line max-w-3xl">
              {msg.content}
            </div>

            {msg.role === 'assistant' &&
              ((msg.evidenceItems && msg.evidenceItems.length > 0) ||
                (msg.inferenceItems && msg.inferenceItems.length > 0)) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-3 border-t border-[#EAE4D9] text-xs">
                  {msg.evidenceItems && msg.evidenceItems.length > 0 && (
                    <div>
                      <div className="font-semibold text-[#14532D] mb-1">
                        Directly Observed Evidence
                      </div>
                      <ul className="space-y-1 text-[#57534E]">
                        {msg.evidenceItems.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {msg.inferenceItems && msg.inferenceItems.length > 0 && (
                    <div>
                      <div className="font-semibold text-[#92400E] mb-1">
                        Analytical Inference
                      </div>
                      <ul className="space-y-1 text-[#57534E]">
                        {msg.inferenceItems.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

            {msg.citedMessageIds.length > 0 && (
              <div className="mt-3 pt-2 border-t border-[#EAE4D9]">
                <EvidenceLinks
                  messageIds={msg.citedMessageIds}
                  onInspectMessage={onInspectMessage}
                  label="Cited Discord sources"
                />
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="p-5 flex items-center gap-2 text-xs text-[#57534E]">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#1B4332]" />
            <span>Synthesizing answer from organizational graph and Discord logs…</span>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={handleFormSubmit}
        className="bg-white border border-[#E5DFD3] rounded-md p-3 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about priorities, blockers, unclaimed tasks, centralization, or schedule risks…"
          className="flex-1 px-3 py-2 text-sm bg-[#FBF9F5] border border-[#E5DFD3] rounded-md focus:outline-none focus:border-[#1B4332]"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] disabled:opacity-40 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Ask</span>
        </button>
      </form>
    </div>
  );
};
