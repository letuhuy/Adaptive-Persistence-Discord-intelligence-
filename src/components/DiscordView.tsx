import React, { useEffect, useState } from 'react';
import { Hash, Search, Send, Sparkles, Upload, RefreshCw, AlertCircle } from 'lucide-react';
import {
  ChannelName,
  DiscordMessage,
  OperatingMode,
  Participant,
} from '../types/organization';

interface DiscordViewProps {
  messages: DiscordMessage[];
  participants: Participant[];
  highlightedMessageId: string | null;
  operatingMode: OperatingMode;
  liveAiAvailable: boolean;
  isAnalyzing: boolean;
  analysisError: string | null;
  analysisMethodLabel: string;
  onAddMessage: (channel: ChannelName, authorId: string, content: string) => void;
  onBulkImportMessages: (rawText: string, defaultChannel: ChannelName) => number;
  onAnalyzeConversations: () => void;
  onClearHighlight: () => void;
}

const CHANNELS: ('All' | ChannelName)[] = [
  'All',
  '#general',
  '#analogue-press',
  '#expeditions',
  '#annual-report',
  '#distribution',
];

export const DiscordView: React.FC<DiscordViewProps> = ({
  messages,
  participants,
  highlightedMessageId,
  operatingMode,
  liveAiAvailable,
  isAnalyzing,
  analysisError,
  analysisMethodLabel,
  onAddMessage,
  onBulkImportMessages,
  onAnalyzeConversations,
  onClearHighlight,
}) => {
  const [selectedChannel, setSelectedChannel] = useState<'All' | ChannelName>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [composeChannel, setComposeChannel] = useState<ChannelName>('#analogue-press');
  const [composeAuthor, setComposeAuthor] = useState<string>('sam');
  const [composeText, setComposeText] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkImportNotice, setBulkImportNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!highlightedMessageId) return;
    setSelectedChannel('All');
    setSearchQuery('');
    const timer = window.setTimeout(() => {
      document
        .getElementById(`discord-${highlightedMessageId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [highlightedMessageId]);

  const filteredMessages = messages.filter((msg) => {
    if (selectedChannel !== 'All' && msg.channel !== selectedChannel) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const author = participants.find((p) => p.id === msg.authorId);
      const matches =
        msg.content.toLowerCase().includes(q) ||
        msg.id.toLowerCase().includes(q) ||
        msg.channel.toLowerCase().includes(q) ||
        (author?.name.toLowerCase().includes(q) ?? false);
      if (!matches) return false;
    }
    return true;
  });

  const handleComposeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeText.trim()) return;
    onAddMessage(composeChannel, composeAuthor, composeText.trim());
    setComposeText('');
  };

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkText.trim()) return;
    const count = onBulkImportMessages(
      bulkText,
      selectedChannel === 'All' ? '#general' : selectedChannel
    );
    setBulkText('');
    setShowBulkPaste(false);
    setBulkImportNotice(`Appended ${count} message${count === 1 ? '' : 's'}. Click "Reanalyze conversations" to update the organizational model.`);
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#E5DFD3]">
        <div>
          <p className="text-xs text-[#78716C]">
            Simulated Workplace Stream · {messages.length} total messages · Mode: {analysisMethodLabel}
          </p>
          <h1 className="font-serif text-2xl font-normal text-[#1C1917] mt-1">
            Discord Conversation Log
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowBulkPaste((v) => !v)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#E5DFD3] hover:border-[#1B4332] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{showBulkPaste ? 'Hide bulk paste' : 'Paste conversation log'}</span>
          </button>

          <button
            type="button"
            onClick={onAnalyzeConversations}
            disabled={isAnalyzing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isAnalyzing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>
              {isAnalyzing
                ? 'Analyzing conversations…'
                : operatingMode === 'live'
                ? 'Analyze with Gemini AI'
                : 'Reanalyze conversations'}
            </span>
          </button>
        </div>
      </div>

      {/* Live AI status / error alerts */}
      {operatingMode === 'live' && !liveAiAvailable && (
        <div className="p-4 bg-[#FEF3C7]/50 border border-[#D97706]/40 rounded-md flex items-start gap-3 text-xs text-[#92400E]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Live AI mode selected, but Gemini API key is not configured on the server.</span>{' '}
            Add <span className="font-mono">GEMINI_API_KEY</span> in Settings &gt; Secrets or switch back to Demo mode in the workspace bar. We will not silently simulate AI analysis.
          </div>
        </div>
      )}

      {analysisError && (
        <div className="p-4 bg-[#FEE2E2]/50 border border-[#991B1B]/30 rounded-md flex items-start gap-3 text-xs text-[#991B1B]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>{analysisError}</div>
        </div>
      )}

      {bulkImportNotice && (
        <div className="p-3 bg-[#F4EFE6] border border-[#D6CEBE] rounded-md flex items-center justify-between text-xs text-[#1C1917]">
          <span>{bulkImportNotice}</span>
          <button
            type="button"
            onClick={() => setBulkImportNotice(null)}
            className="text-[#78716C] hover:text-[#1C1917] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Bulk Paste Drawer */}
      {showBulkPaste && (
        <form
          onSubmit={handleBulkSubmit}
          className="bg-white border border-[#E5DFD3] rounded-md p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-base font-medium text-[#1C1917]">
              Paste Additional Discord Conversations
            </h2>
            <span className="text-xs text-[#78716C]">
              Format: <span className="font-mono">[#channel] Author: message</span> or one line per message
            </span>
          </div>
          <textarea
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            rows={4}
            placeholder={`[#annual-report] Devon: I can pull the Q3-Q4 readership stats by Friday.\n[#analogue-press] Claire: Essay 2 copy edit is wrapped and ready for Nadia.`}
            className="w-full p-3 text-xs font-mono bg-[#FBF9F5] border border-[#E5DFD3] rounded-md focus:outline-none focus:border-[#1B4332]"
          />
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowBulkPaste(false)}
              className="px-3 py-1.5 text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-md cursor-pointer"
            >
              Append messages to stream
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Channels Rail + Message Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Channel Sidebar */}
        <aside className="lg:col-span-3 bg-white border border-[#E5DFD3] rounded-md p-3 space-y-1">
          <div className="px-2 py-1.5 text-xs font-medium text-[#78716C]">Channels</div>
          {CHANNELS.map((ch) => {
            const count =
              ch === 'All'
                ? messages.length
                : messages.filter((m) => m.channel === ch).length;
            const active = selectedChannel === ch;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => {
                  setSelectedChannel(ch);
                  onClearHighlight();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-xs rounded-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1B4332] text-[#FBF9F5] font-medium'
                    : 'text-[#57534E] hover:bg-[#F4EFE6] hover:text-[#1C1917]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  {ch !== 'All' && <Hash className="w-3.5 h-3.5 opacity-70 shrink-0" />}
                  <span>{ch === 'All' ? 'All channels' : ch.replace('#', '')}</span>
                </span>
                <span className={`font-mono tabular-nums ${active ? 'text-[#FBF9F5]/80' : 'text-[#78716C]'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Stream & Composer */}
        <div className="lg:col-span-9 space-y-4">
          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search messages, participants, or source IDs (e.g. MSG-018)…"
              className="w-full pl-10 pr-4 py-2.5 text-xs bg-white border border-[#E5DFD3] rounded-md focus:outline-none focus:border-[#1B4332]"
            />
          </div>

          {highlightedMessageId && (
            <div className="flex items-center justify-between px-4 py-2 bg-[#F4EFE6] border border-[#D6CEBE] rounded-md text-xs">
              <span>
                Highlighting cited message{' '}
                <span className="font-mono font-medium text-[#1B4332]">
                  {highlightedMessageId}
                </span>
              </span>
              <button
                type="button"
                onClick={onClearHighlight}
                className="text-[#57534E] hover:text-[#1C1917] underline cursor-pointer"
              >
                Clear highlight
              </button>
            </div>
          )}

          {/* Message List */}
          <div className="bg-white border border-[#E5DFD3] rounded-md divide-y divide-[#EAE4D9]">
            {filteredMessages.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#78716C]">
                No messages match the current channel or search filter.
              </div>
            ) : (
              filteredMessages.map((msg) => {
                const author = participants.find((p) => p.id === msg.authorId);
                const isHighlighted = highlightedMessageId === msg.id;
                const replyMsg = msg.replyToId
                  ? messages.find((m) => m.id === msg.replyToId)
                  : null;

                return (
                  <div
                    key={msg.id}
                    id={`discord-${msg.id}`}
                    className={`p-4 transition-colors ${
                      isHighlighted ? 'bg-[#1B4332]/8' : 'hover:bg-[#FBF9F5]'
                    }`}
                  >
                    {replyMsg && (
                      <div className="mb-2 pl-12 text-[11px] text-[#78716C] truncate">
                        Replying to <span className="font-mono">{replyMsg.id}</span>:{' '}
                        “{replyMsg.content}”
                      </div>
                    )}
                    <div className="flex items-start gap-3">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-medium text-[#FBF9F5] shrink-0 mt-0.5"
                        style={{ backgroundColor: author?.avatarColor ?? '#57534E' }}
                      >
                        {author?.initials ?? '??'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-sm font-semibold text-[#1C1917]">
                              {author?.name ?? msg.authorId}
                            </span>
                            <span className="text-xs text-[#78716C]">
                              {author?.role}
                            </span>
                            <span aria-hidden="true" className="text-[#D6CEBE]">·</span>
                            <span className="font-mono text-xs text-[#1B4332]">
                              {msg.channel}
                            </span>
                            <span aria-hidden="true" className="text-[#D6CEBE]">·</span>
                            <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
                              {msg.displayTime}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#78716C]">
                            {msg.isCasual && (
                              <span className="text-[#78716C]">Casual</span>
                            )}
                            {msg.isSimulatedWave && (
                              <span className="text-[#1B4332] font-medium">Wave 2</span>
                            )}
                            <span className="text-[#1C1917] font-medium">{msg.id}</span>
                          </div>
                        </div>
                        <p className="text-sm text-[#1C1917] leading-relaxed mt-1">
                          {msg.content}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Add Single Message Composer */}
          <form
            onSubmit={handleComposeSubmit}
            className="bg-white border border-[#E5DFD3] rounded-md p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-medium text-[#57534E]">Post simulated message as:</span>
              <select
                value={composeAuthor}
                onChange={(e) => setComposeAuthor(e.target.value)}
                className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md text-xs text-[#1C1917]"
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.role})
                  </option>
                ))}
              </select>
              <span className="text-[#78716C]">in</span>
              <select
                value={composeChannel}
                onChange={(e) => setComposeChannel(e.target.value as ChannelName)}
                className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md font-mono text-xs text-[#1C1917]"
              >
                {CHANNELS.filter((c) => c !== 'All').map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={composeText}
                onChange={(e) => setComposeText(e.target.value)}
                placeholder={`Message ${composeChannel}…`}
                className="flex-1 px-3.5 py-2 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-md focus:outline-none focus:border-[#1B4332]"
              />
              <button
                type="submit"
                disabled={!composeText.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] disabled:opacity-40 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
