import React, { useEffect } from 'react';
import { X, ArrowUpRight } from 'lucide-react';
import { DiscordMessage, Participant } from '../types/organization';

interface EvidenceDrawerProps {
  messageId: string | null;
  messages: DiscordMessage[];
  participants: Participant[];
  onClose: () => void;
  onJumpToDiscord: (messageId: string) => void;
}

export const EvidenceDrawer: React.FC<EvidenceDrawerProps> = ({
  messageId,
  messages,
  participants,
  onClose,
  onJumpToDiscord,
}) => {
  useEffect(() => {
    if (!messageId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [messageId, onClose]);

  if (!messageId) return null;

  const message = messages.find((m) => m.id === messageId);
  const author = message
    ? participants.find((p) => p.id === message.authorId)
    : undefined;
  const replyTarget = message?.replyToId
    ? messages.find((m) => m.id === message.replyToId)
    : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/20 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Source evidence ${messageId}`}
    >
      <div
        className="w-full max-w-md bg-[#FBF9F5] border-l border-[#E5DFD3] h-full flex flex-col justify-between p-6 overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-[#E5DFD3]">
            <div>
              <p className="text-xs text-[#78716C]">Source Evidence</p>
              <h3 className="font-mono text-base font-medium text-[#1C1917] tabular-nums">
                {messageId}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-[#57534E] hover:text-[#1C1917] hover:bg-[#F4EFE6] rounded-md transition-colors cursor-pointer"
              aria-label="Close evidence drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {message ? (
            <div className="mt-6 space-y-5">
              <div className="flex items-center gap-3">
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-medium text-[#FBF9F5] shrink-0"
                  style={{ backgroundColor: author?.avatarColor ?? '#57534E' }}
                >
                  {author?.initials ?? '??'}
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#1C1917]">
                    {author?.name ?? message.authorId}
                  </div>
                  <div className="text-xs text-[#78716C] flex items-center gap-2">
                    <span>{author?.role ?? 'Participant'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{message.channel}</span>
                  </div>
                </div>
              </div>

              <div className="text-xs text-[#78716C] font-mono tabular-nums">
                Timestamp: {message.displayTime}
                {message.isSimulatedWave ? ' · Simulated Wave 2' : ''}
              </div>

              {replyTarget && (
                <div className="p-3 bg-[#F4EFE6] border border-[#E5DFD3] rounded-md text-xs text-[#57534E]">
                  <span className="font-mono text-[#78716C]">Replying to {replyTarget.id}:</span>{' '}
                  “{replyTarget.content.slice(0, 120)}
                  {replyTarget.content.length > 120 ? '…' : ''}”
                </div>
              )}

              <div className="p-4 bg-white border border-[#E5DFD3] rounded-md">
                <p className="text-[15px] leading-relaxed text-[#1C1917]">
                  {message.content}
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-6 p-4 bg-[#F4EFE6] border border-[#E5DFD3] rounded-md text-sm text-[#57534E]">
              Message <span className="font-mono">{messageId}</span> is not present in the current channel log. It may have been reset or excluded.
            </div>
          )}
        </div>

        {message && (
          <div className="pt-4 border-t border-[#E5DFD3] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onJumpToDiscord(message.id);
                onClose();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Inspect in Discord thread</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
