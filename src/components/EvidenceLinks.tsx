import React from 'react';

interface EvidenceLinksProps {
  messageIds: string[];
  onInspectMessage: (messageId: string) => void;
  label?: string;
}

export const EvidenceLinks: React.FC<EvidenceLinksProps> = ({
  messageIds,
  onInspectMessage,
  label = 'Evidence',
}) => {
  if (!messageIds || messageIds.length === 0) {
    return (
      <span className="text-xs text-[#78716C] italic">No direct message citation</span>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#57534E]">
      {label && <span className="text-[#78716C]">{label}:</span>}
      {messageIds.map((id, index) => (
        <React.Fragment key={id}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspectMessage(id);
            }}
            className="font-mono text-[11px] tabular-nums text-[#1B4332] underline decoration-[#1B4332]/30 underline-offset-2 hover:decoration-[#1B4332] hover:text-[#14532D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#1B4332]"
            title={`Inspect Discord source ${id}`}
          >
            {id}
          </button>
          {index < messageIds.length - 1 && (
            <span aria-hidden="true" className="text-[#D6CEBE]">
              /
            </span>
          )}
        </React.Fragment>
      ))}
    </span>
  );
};
