import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import {
  DecisionCategory,
  DecisionStatus,
  OrganizationState,
} from '../types/organization';
import { getTeamVisiblePreferences } from '../engine/advisorEngine';
import { EvidenceLinks } from './EvidenceLinks';

interface DecisionsMemoryViewProps {
  state: OrganizationState;
  onUpdateDecisionStatus: (decisionId: string, status: DecisionStatus, note?: string) => void;
  onInspectMessage: (messageId: string) => void;
}

const CATEGORY_LABELS: Record<DecisionCategory, string> = {
  decision: 'Decision',
  proposal: 'Proposal',
  rule: 'Governance Rule',
  rule_change: 'Rule Change',
};

export const DecisionsMemoryView: React.FC<DecisionsMemoryViewProps> = ({
  state,
  onUpdateDecisionStatus,
  onInspectMessage,
}) => {
  const [filterStatus, setFilterStatus] = useState<'all' | DecisionStatus>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | DecisionCategory>('all');
  const [showAtomsLedger, setShowAtomsLedger] = useState(false);
  const [showConflictAtomsLedger, setShowConflictAtomsLedger] = useState(false);

  const getParticipantName = (id: string | null) =>
    state.participants.find((p) => p.id === id)?.name ?? 'Unspecified';

  const filteredDecisions = state.decisions.filter((d) => {
    if (filterStatus !== 'all' && d.status !== filterStatus) return false;
    if (filterCategory !== 'all' && d.category !== filterCategory) return false;
    return true;
  });

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="pb-5 border-b border-[#E5DFD3]">
        <p className="text-xs text-[#78716C]">
          Institutional Memory · Proposals vs Accepted Decisions · Historical Rule Evolution
        </p>
        <h1 className="font-serif text-2xl font-normal text-[#1C1917] mt-1">
          Decisions & Institutional Memory
        </h1>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAE4D9]/70 rounded-md">
          {(['all', 'accepted', 'unresolved', 'superseded'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filterStatus === st
                  ? 'bg-white text-[#1C1917]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {st === 'all' ? 'All states' : st}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by record category"
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value as 'all' | DecisionCategory)}
          className="px-3 py-1.5 text-xs bg-white border border-[#E5DFD3] rounded-md text-[#1C1917]"
        >
          <option value="all">All categories</option>
          <option value="decision">Decisions</option>
          <option value="proposal">Unresolved & accepted proposals</option>
          <option value="rule">Standing governance rules</option>
          <option value="rule_change">Rule changes</option>
        </select>
      </div>

      {/* Decisions & Rules Register */}
      <div className="space-y-5">
        {filteredDecisions.length === 0 ? (
          <div className="p-8 bg-white border border-[#E5DFD3] rounded-md text-center text-xs text-[#78716C]">
            No records match the selected status or category filter.
          </div>
        ) : (
          filteredDecisions.map((record) => (
            <article
              key={record.id}
              className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EAE4D9]">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-[#78716C] tabular-nums">{record.id}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#1C1917]">
                    {CATEGORY_LABELS[record.category]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-semibold uppercase tracking-wider ${
                      record.status === 'accepted'
                        ? 'text-[#14532D]'
                        : record.status === 'unresolved'
                        ? 'text-[#92400E]'
                        : 'text-[#78716C]'
                    }`}
                  >
                    {record.status}
                  </span>
                </div>

                {record.status === 'unresolved' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDecisionStatus(
                          record.id,
                          'accepted',
                          'Accepted via Decisions & Institutional Memory register.'
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept decision</span>
                    </button>
                  </div>
                )}
              </div>

              <div>
                <h2 className="font-serif text-lg font-medium text-[#1C1917]">
                  {record.title}
                </h2>
                <p className="text-sm text-[#1C1917]/90 leading-relaxed mt-1.5">
                  {record.summary}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="font-semibold text-[#78716C]">Rationale: </span>
                  <span className="text-[#57534E] leading-relaxed">{record.rationale}</span>
                </div>
                <div className="text-[#57534E] space-y-1">
                  <div>
                    <span className="font-semibold text-[#78716C]">Proposed by: </span>
                    <span>{getParticipantName(record.proposedById)}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#78716C]">Decided by: </span>
                    <span>
                      {record.decidedById ? getParticipantName(record.decidedById) : 'Not yet decided'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Chronological Institutional Memory Trail */}
              {record.history.length > 0 && (
                <div className="pt-3 border-t border-[#EAE4D9] space-y-2">
                  <div className="text-xs font-semibold text-[#78716C]">
                    Evolution over time
                  </div>
                  <ul className="space-y-1.5">
                    {record.history.map((h, idx) => (
                      <li
                        key={idx}
                        className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-xs bg-[#FBF9F5] px-3 py-2 rounded-sm border border-[#EAE4D9]"
                      >
                        <div>
                          <span className="font-mono text-[11px] text-[#78716C] mr-2 tabular-nums">
                            {h.date}
                          </span>
                          <span className="text-[#1C1917]">{h.note}</span>
                        </div>
                        <EvidenceLinks
                          messageIds={[h.sourceMessageId]}
                          onInspectMessage={onInspectMessage}
                          label=""
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-2">
                <EvidenceLinks
                  messageIds={record.sourceMessageIds}
                  onInspectMessage={onInspectMessage}
                  label="Source conversations"
                />
              </div>
            </article>
          ))
        )}
      </div>

      {/* Collapsible Semantic Atoms Ledger (9-stage extraction transparency) */}
      <section className="bg-white border border-[#E5DFD3] rounded-md">
        <button
          type="button"
          onClick={() => setShowAtomsLedger((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-[#FBF9F5] transition-colors cursor-pointer"
        >
          <div>
            <h2 className="font-serif text-lg font-medium text-[#1C1917]">
              Extracted Semantic Organizational Atoms ({state.atoms.length})
            </h2>
            <p className="text-xs text-[#57534E] mt-0.5">
              Inspect the atomic goals, commitments, requests, dependencies, rules, resources, problems, proposals, and outcomes parsed from Discord.
            </p>
          </div>
          {showAtomsLedger ? (
            <ChevronUp className="w-4 h-4 text-[#57534E]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#57534E]" />
          )}
        </button>

        {showAtomsLedger && (
          <div className="border-t border-[#E5DFD3] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5DFD3] bg-[#F4EFE6]/60 text-xs text-[#57534E]">
                  <th className="py-2.5 px-4 font-medium">ID</th>
                  <th className="py-2.5 px-4 font-medium">Atom Type</th>
                  <th className="py-2.5 px-4 font-medium">Epistemic</th>
                  <th className="py-2.5 px-4 font-medium">Title & Summary</th>
                  <th className="py-2.5 px-4 font-medium">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D9] text-xs">
                {state.atoms.map((atom) => (
                  <tr key={atom.id} className="hover:bg-[#FBF9F5] align-top">
                    <td className="py-3 px-4 font-mono text-[#78716C] tabular-nums whitespace-nowrap">
                      {atom.id}
                    </td>
                    <td className="py-3 px-4 capitalize font-medium text-[#1C1917] whitespace-nowrap">
                      {atom.type}
                    </td>
                    <td className="py-3 px-4 capitalize text-[#57534E] whitespace-nowrap">
                      {atom.epistemicStatus}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#1C1917]">{atom.title}</div>
                      <div className="text-[#57534E] mt-0.5">{atom.summary}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <EvidenceLinks
                        messageIds={atom.sourceMessageIds}
                        onInspectMessage={onInspectMessage}
                        label=""
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Team-Visible Preference Atoms Ledger (Private preferences strictly hidden) */}
      <section className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-3">
        <div>
          <h2 className="font-serif text-lg font-medium text-[#1C1917]">
            Shared Working Preferences Ledger ({getTeamVisiblePreferences(state.preferenceAtoms).length})
          </h2>
          <p className="text-xs text-[#57534E] mt-0.5">
            Active team-visible & Advisor-permitted Preference Atoms from Work-with-Me profiles. Private items remain strictly hidden.
          </p>
        </div>

        <div className="divide-y divide-[#EAE4D9] border border-[#E5DFD3] rounded-sm text-xs">
          {getTeamVisiblePreferences(state.preferenceAtoms)
            .filter((p) => p.confirmationStatus !== 'rejected' && p.validity !== 'expired')
            .slice(0, 12)
            .map((pref) => (
              <div key={pref.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FBF9F5]/60">
                <div>
                  <span className="font-semibold text-[#1C1917]">
                    {getParticipantName(pref.participantId)}
                  </span>
                  <span className="font-mono text-[11px] text-[#78716C] mx-2">
                    {pref.id} · {pref.kind.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[#1C1917]">{pref.statement}</span>
                </div>
                <span className="font-mono text-[11px] text-[#57534E] shrink-0">
                  {pref.sharingPermission === 'advisor_permitted' ? 'Advisor-permitted' : 'Team-visible'}
                </span>
              </div>
            ))}
        </div>
      </section>

      {/* Collapsible Conflict Atoms Ledger (Strictly excludes private participant reflections) */}
      <section className="bg-white border border-[#E5DFD3] rounded-md">
        <button
          type="button"
          onClick={() => setShowConflictAtomsLedger((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-[#FBF9F5] transition-colors cursor-pointer"
        >
          <div>
            <h2 className="font-serif text-lg font-medium text-[#1C1917]">
              Extracted Conflict Atoms ({state.conflictAtoms.length})
            </h2>
            <p className="text-xs text-[#57534E] mt-0.5">
              Observable disagreements, incompatible expectations, and contested authority boundaries traced to Discord. Private Mediator reflections are strictly excluded.
            </p>
          </div>
          {showConflictAtomsLedger ? (
            <ChevronUp className="w-4 h-4 text-[#57534E]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#57534E]" />
          )}
        </button>

        {showConflictAtomsLedger && (
          <div className="border-t border-[#E5DFD3] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5DFD3] bg-[#F4EFE6]/60 text-xs text-[#57534E]">
                  <th className="py-2.5 px-4 font-medium">Atom / Conflict</th>
                  <th className="py-2.5 px-4 font-medium">Type & Status</th>
                  <th className="py-2.5 px-4 font-medium">Observable Statement & Uncertainty</th>
                  <th className="py-2.5 px-4 font-medium">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D9] text-xs">
                {state.conflictAtoms.map((catom) => (
                  <tr key={catom.id} className="hover:bg-[#FBF9F5] align-top">
                    <td className="py-3 px-4 font-mono text-[#78716C] tabular-nums whitespace-nowrap">
                      <div>{catom.id}</div>
                      <div className="text-[11px] text-[#57534E]">{catom.conflictId}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="capitalize font-medium text-[#1C1917]">
                        {catom.conflictType.replace(/_/g, ' ')}
                      </div>
                      <div className="text-[11px] text-[#78716C]">
                        {catom.epistemicStatus} · {catom.resolutionStatus.replace(/_/g, ' ')}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[#1C1917]">{catom.observableStatement}</div>
                      <div className="text-[11px] text-[#78716C] mt-0.5">
                        Uncertainty: {catom.uncertainty}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <EvidenceLinks
                        messageIds={catom.sourceMessageIds}
                        onInspectMessage={onInspectMessage}
                        label=""
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
