import React, { useState } from 'react';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import {
  AdaptiveCapacity,
  FindingReviewStatus,
  OrganizationalFinding,
  OrganizationState,
} from '../types/organization';
import { EvidenceLinks } from './EvidenceLinks';

interface InsightsViewProps {
  state: OrganizationState;
  onUpdateFindingStatus: (findingId: string, status: FindingReviewStatus) => void;
  onConvertToIntervention: (finding: OrganizationalFinding) => void;
  onInspectMessage: (messageId: string) => void;
  onGoToIntervention: () => void;
}

const CAPACITY_META: {
  id: 'all' | AdaptiveCapacity;
  label: string;
  definition: string;
}[] = [
  {
    id: 'all',
    label: 'All Capacities',
    definition: 'Complete Adaptive Persistence & EMCT structural analysis.',
  },
  {
    id: 'coordination',
    label: 'Coordination',
    definition: 'Ability of organizational components to align commitments, handoffs, and schedules.',
  },
  {
    id: 'adaptability',
    label: 'Adaptability',
    definition: 'Ability to modify procedures in response to feedback and shifting external realities.',
  },
  {
    id: 'robustness',
    label: 'Robustness',
    definition: 'Ability to absorb disruptions without single-controller or single-point failures.',
  },
  {
    id: 'acquisition',
    label: 'Acquisition',
    definition: 'Ability to obtain required external resources, information, and internal access.',
  },
];

const REVIEW_STATUS_OPTIONS: { value: FindingReviewStatus; label: string }[] = [
  { value: 'unreviewed', label: 'Unreviewed' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'in_intervention', label: 'In Intervention' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];

export const InsightsView: React.FC<InsightsViewProps> = ({
  state,
  onUpdateFindingStatus,
  onConvertToIntervention,
  onInspectMessage,
  onGoToIntervention,
}) => {
  const [selectedCapacity, setSelectedCapacity] = useState<'all' | AdaptiveCapacity>('all');
  const [showResolved, setShowResolved] = useState(true);

  const visibleFindings = state.findings.filter((f) => {
    if (selectedCapacity !== 'all' && f.capacity !== selectedCapacity) return false;
    if (!showResolved && (f.reviewStatus === 'resolved' || f.reviewStatus === 'dismissed')) {
      return false;
    }
    return true;
  });

  const activeCapacityInfo = CAPACITY_META.find((c) => c.id === selectedCapacity)!;

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="pb-5 border-b border-[#E5DFD3]">
        <p className="text-xs text-[#78716C]">
          Adaptive Persistence Framework · Informed by Evolutionary Multi-Controller Theory (EMCT)
        </p>
        <h1 className="font-serif text-2xl font-normal text-[#1C1917] mt-1">
          Organizational Insights & Structural Architecture
        </h1>
        <p className="text-sm text-[#57534E] mt-2 max-w-3xl leading-relaxed">
          Diagnoses recurring coordination, adaptability, robustness, and acquisition patterns directly from conversation evidence without assigning arbitrary numerical scores or blaming individuals.
        </p>
      </div>

      {/* Capacity Filter Tabs */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAE4D9]/70 rounded-md">
            {CAPACITY_META.map((cap) => {
              const count =
                cap.id === 'all'
                  ? state.findings.length
                  : state.findings.filter((f) => f.capacity === cap.id).length;
              const active = selectedCapacity === cap.id;
              return (
                <button
                  key={cap.id}
                  type="button"
                  onClick={() => setSelectedCapacity(cap.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#1C1917]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {cap.label} <span className="font-mono tabular-nums opacity-70">({count})</span>
                </button>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#57534E] cursor-pointer">
            <input
              type="checkbox"
              checked={showResolved}
              onChange={(e) => setShowResolved(e.target.checked)}
              className="accent-[#1B4332]"
            />
            <span>Include resolved findings</span>
          </label>
        </div>

        <p className="text-xs text-[#57534E] italic">{activeCapacityInfo.definition}</p>

        {/* Findings List */}
        <div className="space-y-5">
          {visibleFindings.length === 0 ? (
            <div className="p-8 bg-white border border-[#E5DFD3] rounded-md text-center text-xs text-[#78716C]">
              No findings match the current capacity and review filters.
            </div>
          ) : (
            visibleFindings.map((finding) => {
              const linkedInt = finding.linkedInterventionId
                ? state.interventions.find((i) => i.id === finding.linkedInterventionId)
                : null;
              const isResolved = finding.reviewStatus === 'resolved';

              return (
                <article
                  key={finding.id}
                  className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4"
                >
                  {/* Top metadata line (unboxed) + review controls */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EAE4D9]">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                      <span
                        className={`font-semibold uppercase tracking-wider ${
                          isResolved
                            ? 'text-[#14532D]'
                            : finding.severity === 'high'
                            ? 'text-[#991B1B]'
                            : 'text-[#92400E]'
                        }`}
                      >
                        {finding.capacity} capacity
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">
                        {finding.epistemicStatus === 'observed'
                          ? 'Directly observed'
                          : 'Analytical inference'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {finding.origin === 'deterministic'
                          ? 'Deterministic diagnostic rule'
                          : 'AI-assisted hypothesis'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <select
                        aria-label={`Review status for ${finding.title}`}
                        value={finding.reviewStatus}
                        onChange={(e) =>
                          onUpdateFindingStatus(finding.id, e.target.value as FindingReviewStatus)
                        }
                        className="px-2.5 py-1 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm text-[#1C1917]"
                      >
                        {REVIEW_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      {linkedInt ? (
                        <button
                          type="button"
                          onClick={onGoToIntervention}
                          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-[#14532D] bg-[#14532D]/8 border border-[#14532D]/25 rounded-sm hover:bg-[#14532D]/15 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Tracked ({linkedInt.id})</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onConvertToIntervention(finding)}
                          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <span>Convert to intervention</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Title & Description */}
                  <div>
                    <h2 className="font-serif text-lg font-medium text-[#1C1917]">
                      {finding.title}
                    </h2>
                    <p className="text-sm text-[#1C1917]/90 leading-relaxed mt-1.5">
                      {finding.description}
                    </p>
                  </div>

                  {/* Consequences & Recommended Intervention */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                    <div>
                      <div className="text-xs font-semibold text-[#78716C] mb-1">
                        Possible systemic consequences
                      </div>
                      <p className="text-xs text-[#57534E] leading-relaxed">
                        {finding.consequences}
                      </p>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[#1B4332] mb-1">
                        Recommended process intervention
                      </div>
                      <p className="text-xs text-[#1C1917] leading-relaxed">
                        {finding.recommendedIntervention}
                      </p>
                    </div>
                  </div>

                  {/* Source Discord Evidence */}
                  <div className="pt-3 border-t border-[#EAE4D9]">
                    <EvidenceLinks
                      messageIds={finding.evidenceMessageIds}
                      onInspectMessage={onInspectMessage}
                      label="Supporting Discord evidence"
                    />
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* Organizational Architecture Assessment */}
      <section className="space-y-4">
        <div className="border-b border-[#E5DFD3] pb-2">
          <h2 className="font-serif text-xl font-medium text-[#1C1917]">
            Organizational Architecture Assessment
          </h2>
          <p className="text-xs text-[#57534E] mt-1">
            Structural evaluation of control distribution, team modularity, project coupling, and feedback closure.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {state.architecture.map((dim) => (
            <div
              key={dim.dimension}
              className="bg-white border border-[#E5DFD3] rounded-md p-5 space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#1C1917]">{dim.label}</span>
                <span className="text-[#78716C] capitalize">{dim.epistemicStatus}</span>
              </div>
              <p className="text-xs text-[#57534E] leading-relaxed">{dim.assessment}</p>
              <div className="pt-2 border-t border-[#EAE4D9]">
                <EvidenceLinks
                  messageIds={dim.evidenceMessageIds}
                  onInspectMessage={onInspectMessage}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
