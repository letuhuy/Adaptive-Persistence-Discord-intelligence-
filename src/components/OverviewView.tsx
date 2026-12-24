import React, { useState } from 'react';
import { Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { DecisionRecord, DiscordMessage, OrganizationState, TabId } from '../types/organization';
import { getActiveBlockerIds, isTaskEffectivelyBlocked } from '../engine/diagnosticEngine';
import { EvidenceLinks } from './EvidenceLinks';

interface OverviewViewProps {
  state: OrganizationState;
  onNavigateTab: (tab: TabId) => void;
  onInspectMessage: (messageId: string) => void;
  onSelectProjectFilter: (projectId: string) => void;
}

type PriorityLevel = 'urgent' | 'attention' | 'normal' | 'done';

const PRIORITY_STYLES: Record<
  PriorityLevel,
  { badge: string; rank: number }
> = {
  urgent: {
    badge: 'bg-[#FEE2E2] text-[#991B1B]',
    rank: 0,
  },
  attention: {
    badge: 'bg-[#FEF3C7] text-[#92400E]',
    rank: 1,
  },
  normal: {
    badge: 'bg-[#1B4332]/10 text-[#14532D]',
    rank: 2,
  },
  done: {
    badge: 'bg-[#EAE4D9] text-[#57534E]',
    rank: 3,
  },
};

function mapDecisionToProjectId(decision: DecisionRecord, messages: DiscordMessage[]): string {
  if (decision.id === 'DEC-004') return 'proj_distribution';
  if (decision.id === 'DEC-006' || decision.id === 'DEC-007') return 'proj_annual_report';
  const msg = messages.find((m) => decision.sourceMessageIds.includes(m.id));
  if (msg?.channel === '#annual-report') return 'proj_annual_report';
  if (msg?.channel === '#expeditions') return 'proj_expeditions';
  if (msg?.channel === '#distribution') return 'proj_distribution';
  return 'proj_issue14';
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  state,
  onNavigateTab,
  onInspectMessage,
  onSelectProjectFilter,
}) => {
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'urgent' | 'attention'>('all');
  const [showCompleted, setShowCompleted] = useState(true);
  const [showSimDetails, setShowSimDetails] = useState(false);

  const completedTasks = state.tasks.filter((t) => t.status === 'completed');
  const outstandingTasks = state.tasks.filter((t) => t.status !== 'completed');
  const blockedTasks = outstandingTasks.filter((t) =>
    isTaskEffectivelyBlocked(t, state.tasks)
  );
  const unconfirmedTasks = outstandingTasks.filter(
    (t) => !t.confirmedOwnerId || t.ownershipType !== 'accepted_commitment'
  );

  const getParticipant = (id: string | null) =>
    state.participants.find((p) => p.id === id) ?? null;

  return (
    <div className="space-y-6">
      {/* Compact Header & Filter Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E5DFD3]">
        <div>
          <h1 className="font-serif text-2xl font-normal text-[#1C1917]">
            Projects Overview
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#57534E] mt-1 tabular-nums">
            <span>{state.projects.length} projects</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#991B1B] font-medium">
              {blockedTasks.length} urgent / blocked
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#92400E] font-medium">
              {unconfirmedTasks.length} unconfirmed owners
            </span>
            <span aria-hidden="true">·</span>
            <span>{outstandingTasks.length} outstanding</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#14532D]">{completedTasks.length} completed</span>
          </div>
        </div>

        {/* Priority Filter & Completed Toggle */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-[#57534E] cursor-pointer">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
              className="accent-[#1B4332]"
            />
            <span>Show completed</span>
          </label>

          <div className="inline-flex items-center p-1 bg-[#EAE4D9]/70 rounded-md text-xs">
            <button
              type="button"
              onClick={() => setPriorityFilter('all')}
              className={`px-3 py-1.5 rounded-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                priorityFilter === 'all'
                  ? 'bg-white text-[#1C1917]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              All cards
            </button>
            <button
              type="button"
              onClick={() => setPriorityFilter('urgent')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                priorityFilter === 'urgent'
                  ? 'bg-white text-[#991B1B]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626]" />
              <span>Urgent</span>
            </button>
            <button
              type="button"
              onClick={() => setPriorityFilter('attention')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                priorityFilter === 'attention'
                  ? 'bg-white text-[#92400E]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-xs bg-[#D97706]" />
              <span>Needs Attention</span>
            </button>
          </div>
        </div>
      </div>

      {/* Compact Collapsible Simulation Notice when Wave 2 is active */}
      {state.simulationApplied && (
        <div className="bg-[#F4EFE6] border border-[#D6CEBE] rounded-md px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#14532D] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Wave 2 Discord activity applied ({state.simulationDeltas.length} updates across ownership, permissions, approvals & deadlines).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowSimDetails((v) => !v)}
              className="text-[#1B4332] font-medium underline cursor-pointer"
            >
              {showSimDetails ? 'Hide changes' : 'View what changed'}
            </button>
          </div>
          {showSimDetails && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 pt-3 border-t border-[#D6CEBE]">
              {state.simulationDeltas.map((d, i) => (
                <div key={i} className="bg-white border border-[#E5DFD3] rounded-sm p-3 space-y-1">
                  <div className="font-semibold text-[#1C1917]">{d.label}</div>
                  <p className="text-[#57534E] leading-relaxed">{d.detail}</p>
                  <EvidenceLinks
                    messageIds={d.sourceMessageIds}
                    onInspectMessage={onInspectMessage}
                    label="Source"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Trello-Style Board Grouped by Project */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-start">
        {state.projects.map((proj) => {
          const projTasks = state.tasks.filter((t) => t.projectId === proj.id);
          const doneCount = projTasks.filter((t) => t.status === 'completed').length;
          const pct = projTasks.length > 0 ? Math.round((doneCount / projTasks.length) * 100) : 0;

          const taskCards = projTasks.map((t) => {
            let priority: PriorityLevel = 'normal';
            let label = 'Active';
            const activeBlockerIds = getActiveBlockerIds(t, state.tasks);

            if (t.status === 'completed') {
              priority = 'done';
              label = 'Completed';
            } else if (t.status === 'blocked' || activeBlockerIds.length > 0) {
              priority = 'urgent';
              label = t.status === 'blocked' ? 'Urgent · Blocked' : 'Urgent · Dependency';
            } else if (!t.confirmedOwnerId || t.ownershipType === 'unclaimed_request') {
              priority = 'attention';
              label = 'Unclaimed Request';
            } else if (t.ownershipType === 'proposed_only') {
              priority = 'attention';
              label = 'Needs Confirmation';
            } else if (t.deadline && t.deadline <= '2026-12-19') {
              priority = 'attention';
              label = 'Due Soon';
            } else if (t.status === 'in_review') {
              priority = 'normal';
              label = 'In Review';
            }

            return {
              id: t.id,
              priority,
              label,
              title: t.title,
              deadline: t.deadline,
              revisedFrom:
                t.deadlineHistory.length > 0
                  ? t.deadlineHistory[t.deadlineHistory.length - 1].previousDate
                  : null,
              owner: getParticipant(t.confirmedOwnerId ?? t.proposedOwnerId),
              isUnconfirmedOwner: !t.confirmedOwnerId || t.ownershipType !== 'accepted_commitment',
              messageIds: t.sourceMessageIds.slice(0, 2),
              targetTab: 'tasks' as TabId,
            };
          });

          const decisionCards = state.decisions
            .filter(
              (d) => d.status === 'unresolved' && mapDecisionToProjectId(d, state.messages) === proj.id
            )
            .map((d) => ({
              id: d.id,
              priority: 'attention' as PriorityLevel,
              label: d.category === 'proposal' ? 'Unresolved Proposal' : 'Decision Needed',
              title: d.title,
              deadline: null as string | null,
              revisedFrom: null as string | null,
              owner: getParticipant(d.proposedById),
              isUnconfirmedOwner: false,
              messageIds: d.sourceMessageIds.slice(0, 2),
              targetTab: 'decisions' as TabId,
            }));

          const allProjectCards = [...taskCards, ...decisionCards]
            .filter((card) => {
              if (!showCompleted && card.priority === 'done') return false;
              if (priorityFilter === 'urgent') return card.priority === 'urgent';
              if (priorityFilter === 'attention') return card.priority === 'attention';
              return true;
            })
            .sort((a, b) => PRIORITY_STYLES[a.priority].rank - PRIORITY_STYLES[b.priority].rank);

          return (
            <section
              key={proj.id}
              className="bg-[#F4EFE6] border border-[#E5DFD3] rounded-lg p-3 space-y-3"
            >
              {/* Project List Header */}
              <div className="px-1 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProjectFilter(proj.id);
                      onNavigateTab('tasks');
                    }}
                    className="text-left font-serif text-[15px] font-medium text-[#1C1917] hover:text-[#1B4332] transition-colors cursor-pointer leading-snug"
                  >
                    {proj.name}
                  </button>
                  <span className="font-mono text-[11px] text-[#57534E] tabular-nums shrink-0 mt-0.5">
                    {doneCount}/{projTasks.length}
                  </span>
                </div>

                {/* Progress Bar & Milestone */}
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-[#E5DFD3] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1B4332] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#78716C] truncate" title={proj.nextMilestoneLabel}>
                    <span className="font-mono text-[#57534E] mr-1">{proj.nextMilestoneDate}</span>
                    {proj.nextMilestoneLabel}
                  </div>
                </div>
              </div>

              {/* Project Cards */}
              <div className="space-y-2.5">
                {allProjectCards.length === 0 ? (
                  <div className="bg-white/70 border border-[#E5DFD3] rounded-md p-4 text-xs text-[#78716C] text-center">
                    No matching cards in this project.
                  </div>
                ) : (
                  allProjectCards.map((card) => (
                    <div
                      key={card.id}
                      onClick={() => {
                        if (card.targetTab === 'tasks') {
                          onSelectProjectFilter(proj.id);
                        }
                        onNavigateTab(card.targetTab);
                      }}
                      className={`bg-white border border-[#E5DFD3] rounded-md p-3.5 space-y-2.5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition-colors cursor-pointer ${
                        card.priority === 'urgent'
                          ? 'hover:border-[#DC2626]/60'
                          : card.priority === 'attention'
                          ? 'hover:border-[#D97706]/60'
                          : 'hover:border-[#1B4332]/60'
                      }`}
                    >
                      {/* Colored Trello Label + Due Date */}
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[11px] font-semibold ${PRIORITY_STYLES[card.priority].badge}`}
                        >
                          {card.priority === 'urgent' && <AlertCircle className="w-3 h-3" />}
                          <span>{card.label}</span>
                        </span>
                        {card.deadline && (
                          <span
                            className={`font-mono text-[11px] tabular-nums inline-flex items-center gap-1 ${
                              card.priority === 'urgent' ? 'text-[#991B1B]' : 'text-[#57534E]'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            <span>{card.deadline}</span>
                          </span>
                        )}
                      </div>

                      {/* Card Title */}
                      <div
                        className={`text-sm font-medium leading-snug ${
                          card.priority === 'done'
                            ? 'text-[#78716C] line-through'
                            : 'text-[#1C1917]'
                        }`}
                      >
                        {card.title}
                      </div>

                      {card.revisedFrom && (
                        <div className="text-[11px] text-[#92400E] font-mono tabular-nums">
                          Revised from {card.revisedFrom}
                        </div>
                      )}

                      {/* Card Footer: Citation + Owner Avatar */}
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#F4EFE6] text-[11px] text-[#78716C]">
                        <div onClick={(e) => e.stopPropagation()}>
                          <EvidenceLinks
                            messageIds={card.messageIds}
                            onInspectMessage={onInspectMessage}
                            label=""
                          />
                        </div>
                        {card.owner ? (
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-medium text-[#FBF9F5] shrink-0 ${
                              card.isUnconfirmedOwner ? 'opacity-65' : ''
                            }`}
                            style={{ backgroundColor: card.owner.avatarColor }}
                            title={
                              card.isUnconfirmedOwner
                                ? `Proposed: ${card.owner.name}`
                                : card.owner.name
                            }
                          >
                            {card.owner.initials}
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#92400E] font-medium">Unassigned</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
