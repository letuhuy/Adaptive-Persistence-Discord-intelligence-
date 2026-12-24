import React, { useState } from 'react';
import { X } from 'lucide-react';
import { OrganizationState } from '../types/organization';
import { EvidenceLinks } from './EvidenceLinks';
import { isTaskEffectivelyBlocked } from '../engine/diagnosticEngine';

interface OrganizationalAtlasViewProps {
  state: OrganizationState;
  onInspectMessage: (messageId: string) => void;
}

interface RadialDialProps {
  value: number; // 0 to 100
  centerText: string;
  subCenterText?: string;
  strokeColor: string;
  size?: number;
  strokeWidth?: number;
}

const RadialDial: React.FC<RadialDialProps> = ({
  value,
  centerText,
  subCenterText,
  strokeColor,
  size = 112,
  strokeWidth = 9,
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#EAE4D9"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-lg font-medium text-[#1C1917] tabular-nums leading-none">
          {centerText}
        </span>
        {subCenterText && (
          <span className="font-mono text-[10px] text-[#78716C] tabular-nums mt-1">
            {subCenterText}
          </span>
        )}
      </div>
    </div>
  );
};

export const OrganizationalAtlasView: React.FC<OrganizationalAtlasViewProps> = ({
  state,
  onInspectMessage,
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const getParticipantName = (id: string | null) =>
    state.participants.find((p) => p.id === id)?.shortName ?? 'Unassigned';

  // Flow System Dials (derived strictly from live counts)
  const activeTasks = state.tasks.filter((t) => t.status !== 'completed');
  const confirmedActive = activeTasks.filter(
    (t) => Boolean(t.confirmedOwnerId) && t.ownershipType === 'accepted_commitment'
  );
  const unblockedActive = activeTasks.filter(
    (t) => !isTaskEffectivelyBlocked(t, state.tasks)
  );
  const nonCentralApproval = activeTasks.filter((t) => t.approvalRequiredById !== 'sam');
  const resolvedDecisions = state.decisions.filter((d) => d.status !== 'unresolved');
  const socialDelegated =
    state.simulationApplied ||
    state.decisions.find((d) => d.id === 'DEC-004')?.status === 'accepted';

  const ownershipPct =
    activeTasks.length > 0 ? Math.round((confirmedActive.length / activeTasks.length) * 100) : 100;
  const unblockedPct =
    activeTasks.length > 0 ? Math.round((unblockedActive.length / activeTasks.length) * 100) : 100;
  const decentralizationPct =
    activeTasks.length > 0 ? Math.round((nonCentralApproval.length / activeTasks.length) * 100) : 100;
  const decisionPct =
    state.decisions.length > 0
      ? Math.round((resolvedDecisions.length / state.decisions.length) * 100)
      : 100;

  const unclaimedTitles = activeTasks
    .filter((t) => !t.confirmedOwnerId || t.ownershipType !== 'accepted_commitment')
    .map((t) => t.title);
  const blockedTitles = activeTasks
    .filter((t) => isTaskEffectivelyBlocked(t, state.tasks))
    .map((t) => t.title);
  const unresolvedDecisionTitles = state.decisions
    .filter((d) => d.status === 'unresolved')
    .map((d) => d.title);

  const flowConditionDials = [
    {
      id: 'flow_ownership',
      title: 'Confirmed Ownership',
      pct: ownershipPct,
      centerText: `${ownershipPct}%`,
      subCenterText: `${confirmedActive.length}/${activeTasks.length} active`,
      color: ownershipPct < 80 ? '#D97706' : '#1B4332',
      explanation:
        unclaimedTitles.length > 0
          ? `${unclaimedTitles.length} active task${unclaimedTitles.length > 1 ? 's' : ''} still lack confirmed ownership: ${unclaimedTitles.slice(0, 2).join('; ')}.`
          : 'All active tasks across every channel have explicit, confirmed owners.',
      messageIds: Array.from(
        new Set(
          activeTasks
            .filter((t) => !t.confirmedOwnerId || t.ownershipType !== 'accepted_commitment')
            .flatMap((t) => t.sourceMessageIds)
        )
      ).slice(0, 3),
    },
    {
      id: 'flow_unblocked',
      title: 'Unblocked Flow',
      pct: unblockedPct,
      centerText: `${unblockedPct}%`,
      subCenterText: `${unblockedActive.length}/${activeTasks.length} clear`,
      color: unblockedPct < 70 ? '#DC2626' : unblockedPct < 90 ? '#D97706' : '#1B4332',
      explanation:
        blockedTitles.length > 0
          ? `${blockedTitles.length} task${blockedTitles.length > 1 ? 's' : ''} stalled on upstream handoffs or missing inputs: ${blockedTitles.slice(0, 2).join('; ')}.`
          : 'Zero active tasks are blocked by upstream dependencies or missing assets.',
      messageIds: Array.from(
        new Set(
          activeTasks
            .filter((t) => isTaskEffectivelyBlocked(t, state.tasks))
            .flatMap((t) => t.sourceMessageIds)
        )
      ).slice(0, 3),
    },
    {
      id: 'flow_decentralized',
      title: 'Distributed Approvals',
      pct: decentralizationPct,
      centerText: `${decentralizationPct}%`,
      subCenterText: `${nonCentralApproval.length}/${activeTasks.length} independent`,
      color: decentralizationPct < 55 ? '#DC2626' : '#1B4332',
      explanation:
        activeTasks.length - nonCentralApproval.length > 0
          ? `${activeTasks.length - nonCentralApproval.length} of ${activeTasks.length} active tasks still route through Samira Patel for sign-off.`
          : 'Approvals are distributed across editorial, design, and distribution leads.',
      messageIds: socialDelegated
        ? state.simulationApplied
          ? ['MSG-013', 'MSG-034']
          : ['MSG-013', 'MSG-026']
        : ['MSG-013', 'MSG-025'],
    },
    {
      id: 'flow_decisions',
      title: 'Decision Closure',
      pct: decisionPct,
      centerText: `${decisionPct}%`,
      subCenterText: `${resolvedDecisions.length}/${state.decisions.length} resolved`,
      color: decisionPct < 70 ? '#D97706' : '#1B4332',
      explanation:
        unresolvedDecisionTitles.length > 0
          ? `${unresolvedDecisionTitles.length} governance or priority question${unresolvedDecisionTitles.length > 1 ? 's' : ''} remain open: ${unresolvedDecisionTitles.slice(0, 2).join('; ')}.`
          : 'All recorded organizational decisions and proposals have been resolved.',
      messageIds: Array.from(
        new Set(
          state.decisions
            .filter((d) => d.status === 'unresolved')
            .flatMap((d) => d.sourceMessageIds)
        )
      ).slice(0, 3),
    },
  ];

  const selectedProject = selectedProjectId
    ? state.projects.find((p) => p.id === selectedProjectId) ?? null
    : null;
  const selectedProjectTasks = selectedProject
    ? state.tasks.filter((t) => t.projectId === selectedProject.id)
    : [];

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="pb-5 border-b border-[#E5DFD3]">
        <p className="text-xs text-[#78716C]">
          Visual Progress & Flow Dials · Calculated from Live Task & Decision Counts
        </p>
        <h1 className="font-serif text-2xl font-normal text-[#1C1917] mt-1">
          Organizational Flows
        </h1>
      </div>

      {/* Section 1: Project Progress Dials */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-lg font-medium text-[#1C1917]">
            Current Project Progress & Involvement
          </h2>
          <span className="text-xs text-[#78716C]">Click any project dial to inspect tasks</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {state.projects.map((proj) => {
            const projTasks = state.tasks.filter((t) => t.projectId === proj.id);
            const done = projTasks.filter((t) => t.status === 'completed').length;
            const blocked = projTasks.filter((t) =>
              isTaskEffectivelyBlocked(t, state.tasks)
            ).length;
            const unowned = projTasks.filter(
              (t) =>
                t.status !== 'completed' &&
                (!t.confirmedOwnerId || t.ownershipType !== 'accepted_commitment')
            ).length;
            const pct = projTasks.length > 0 ? Math.round((done / projTasks.length) * 100) : 0;

            const dialColor =
              blocked >= 2 ? '#DC2626' : blocked === 1 || unowned > 0 ? '#D97706' : '#1B4332';

            const leadName = getParticipantName(proj.leadId);
            const teamNames = proj.participantIds
              .map((pid) => getParticipantName(pid))
              .join(', ');

            const explanationParts: string[] = [];
            explanationParts.push(`${done} of ${projTasks.length} steps complete.`);
            if (blocked > 0) {
              explanationParts.push(`${blocked} blocked step${blocked > 1 ? 's' : ''} slowing flow.`);
            }
            if (unowned > 0) {
              explanationParts.push(`${unowned} request${unowned > 1 ? 's' : ''} awaiting owner.`);
            }
            if (blocked === 0 && unowned === 0 && done < projTasks.length) {
              explanationParts.push('Remaining tasks are actively progressing.');
            }

            const isSelected = selectedProjectId === proj.id;

            return (
              <div
                key={proj.id}
                onClick={() =>
                  setSelectedProjectId(isSelected ? null : proj.id)
                }
                className={`bg-white border rounded-lg p-5 flex flex-col items-center text-center space-y-4 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#1B4332] ring-1 ring-[#1B4332]'
                    : 'border-[#E5DFD3] hover:border-[#1B4332]/60'
                }`}
              >
                <RadialDial
                  value={pct}
                  centerText={`${pct}%`}
                  subCenterText={`${done}/${projTasks.length} done`}
                  strokeColor={dialColor}
                  size={120}
                  strokeWidth={10}
                />

                <div className="space-y-1.5">
                  <h3 className="font-serif text-base font-medium text-[#1C1917]">
                    {proj.name}
                  </h3>
                  <p className="text-xs text-[#57534E] leading-relaxed">
                    {explanationParts.join(' ')} Target:{' '}
                    <span className="font-mono tabular-nums text-[#1C1917]">
                      {proj.nextMilestoneDate}
                    </span>
                    .
                  </p>
                </div>

                <div className="w-full pt-3 border-t border-[#EAE4D9] text-[11px] text-[#78716C] space-y-1">
                  <div>
                    <span className="font-medium text-[#57534E]">Lead:</span> {leadName} ·{' '}
                    <span className="font-medium text-[#57534E]">Team:</span> {teamNames}
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <EvidenceLinks
                      messageIds={proj.sourceMessageIds.slice(0, 2)}
                      onInspectMessage={onInspectMessage}
                      label="Evidence"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Optional Expanded Task Breakdown when a Project Dial is clicked */}
        {selectedProject && (
          <div className="bg-[#F4EFE6] border border-[#D6CEBE] rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base font-medium text-[#1C1917]">
                {selectedProject.name} — Steps ({selectedProjectTasks.length})
              </h3>
              <button
                type="button"
                onClick={() => setSelectedProjectId(null)}
                className="p-1 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                aria-label="Close project detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {selectedProjectTasks.map((t) => (
                <div
                  key={t.id}
                  className="bg-white border border-[#E5DFD3] rounded-md p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-semibold uppercase text-[10px] ${
                        t.status === 'completed'
                          ? 'text-[#14532D]'
                          : t.status === 'blocked'
                          ? 'text-[#991B1B]'
                          : 'text-[#92400E]'
                      }`}
                    >
                      {t.status.replace('_', ' ')}
                    </span>
                    {t.deadline && (
                      <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
                        {t.deadline}
                      </span>
                    )}
                  </div>
                  <div className="font-medium text-[#1C1917]">{t.title}</div>
                  <div className="text-[#57534E]">
                    Owner:{' '}
                    {t.confirmedOwnerId && t.ownershipType === 'accepted_commitment'
                      ? getParticipantName(t.confirmedOwnerId)
                      : t.proposedOwnerId
                      ? `Proposed: ${getParticipantName(t.proposedOwnerId)}`
                      : 'Unclaimed'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Organizational Flow Condition Dials */}
      <section className="space-y-4">
        <h2 className="font-serif text-lg font-medium text-[#1C1917]">
          Workflow Health & Bottleneck Dials
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {flowConditionDials.map((dial) => (
            <div
              key={dial.id}
              className="bg-white border border-[#E5DFD3] rounded-lg p-5 flex flex-col items-center text-center space-y-4"
            >
              <RadialDial
                value={dial.pct}
                centerText={dial.centerText}
                subCenterText={dial.subCenterText}
                strokeColor={dial.color}
                size={112}
                strokeWidth={9}
              />
              <div className="space-y-1.5">
                <h3 className="font-sans text-sm font-semibold text-[#1C1917]">
                  {dial.title}
                </h3>
                <p className="text-xs text-[#57534E] leading-relaxed">
                  {dial.explanation}
                </p>
              </div>
              {dial.messageIds.length > 0 && (
                <div className="pt-2 border-t border-[#EAE4D9] w-full">
                  <EvidenceLinks
                    messageIds={dial.messageIds}
                    onInspectMessage={onInspectMessage}
                    label="Source"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: Participant Involvement & Completion Dials */}
      <section className="space-y-4">
        <h2 className="font-serif text-lg font-medium text-[#1C1917]">
          Participant Involvement & Task Progress
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {state.participants.map((person) => {
            const assigned = state.tasks.filter(
              (t) =>
                t.confirmedOwnerId === person.id ||
                (!t.confirmedOwnerId && t.proposedOwnerId === person.id)
            );
            const done = assigned.filter((t) => t.status === 'completed').length;
            const blocked = assigned.filter((t) =>
              isTaskEffectivelyBlocked(t, state.tasks)
            ).length;
            const approvalsHeld = state.tasks.filter(
              (t) => t.status !== 'completed' && t.approvalRequiredById === person.id
            ).length;
            const pct = assigned.length > 0 ? Math.round((done / assigned.length) * 100) : 0;

            const involvedProjectNames = state.projects
              .filter(
                (p) => p.leadId === person.id || p.participantIds.includes(person.id)
              )
              .map((p) => p.name);

            const color = blocked > 0 ? '#D97706' : '#1B4332';

            const summaryPieces: string[] = [];
            if (assigned.length > 0) {
              summaryPieces.push(
                `${assigned.length - done} active task${assigned.length - done === 1 ? '' : 's'}`
              );
              if (blocked > 0) summaryPieces.push(`${blocked} blocked`);
            } else {
              summaryPieces.push('Editorial & production contributor');
            }
            if (approvalsHeld > 0) summaryPieces.push(`${approvalsHeld} pending sign-off gates`);

            return (
              <div
                key={person.id}
                className="bg-white border border-[#E5DFD3] rounded-lg p-5 flex items-center gap-4"
              >
                <RadialDial
                  value={pct}
                  centerText={`${done}/${assigned.length}`}
                  subCenterText={`${pct}%`}
                  strokeColor={color}
                  size={84}
                  strokeWidth={7}
                />

                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-serif text-base font-medium text-[#1C1917] truncate">
                      {person.name}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#78716C]">{person.role}</div>
                  <p className="text-xs text-[#57534E] leading-relaxed">
                    {summaryPieces.join(' · ')}.{' '}
                    {involvedProjectNames.length > 0
                      ? `Active across ${involvedProjectNames.join(', ')}.`
                      : 'Active on Analogue Press Issue One.'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
