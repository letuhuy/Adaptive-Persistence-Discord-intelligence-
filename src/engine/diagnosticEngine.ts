import {
  ArchitectureDimensionSummary,
  AskMessage,
  DecisionRecord,
  DiscordMessage,
  Intervention,
  OrganizationalFinding,
  OrganizationState,
  OrgTask,
  Participant,
  Project,
  SemanticAtom,
} from '../types/organization';
import {
  buildAtlasFromState,
  INITIAL_ATOMS,
  INITIAL_DECISIONS,
  INITIAL_INTERVENTIONS,
  INITIAL_MESSAGES,
  INITIAL_PROJECTS,
  INITIAL_TASKS,
  PARTICIPANTS,
  SIMULATED_WAVE_MESSAGES,
  SIMULATION_DELTAS,
} from '../data/simulatedDataset';
import {
  INITIAL_PREFERENCE_ATOMS,
  INITIAL_WORK_WITH_ME_PROFILES,
} from '../data/workWithMeDataset';
import {
  INITIAL_CONFLICT_ATOMS,
  INITIAL_CONFLICT_COUNTERFACTUALS,
  INITIAL_CONFLICT_DRAFTS,
  INITIAL_CONFLICTS,
  INITIAL_PARTICIPANT_MEDIATION_ATOMS,
} from '../data/mediatorDataset';

export function getActiveBlockerIds(task: OrgTask, allTasks: OrgTask[]): string[] {
  return task.blockedByTaskIds.filter((bid) => {
    const dep = allTasks.find((t) => t.id === bid);
    return dep ? dep.status !== 'completed' : false;
  });
}

export function isTaskEffectivelyBlocked(task: OrgTask, allTasks: OrgTask[]): boolean {
  if (task.status === 'completed') return false;
  return task.status === 'blocked' || getActiveBlockerIds(task, allTasks).length > 0;
}

export function computeRecommendedToday(
  tasks: OrgTask[],
  decisions: DecisionRecord[],
  findings: OrganizationalFinding[],
  simulationApplied: boolean
): OrganizationState['recommendedToday'] {
  const recs: OrganizationState['recommendedToday'] = [];

  const unclaimed = tasks.filter(
    (t) => t.status !== 'completed' && (!t.confirmedOwnerId || t.ownershipType !== 'accepted_commitment')
  );
  if (unclaimed.length > 0) {
    recs.push({
      id: 'rec_unclaimed',
      title: `Confirm owners for ${unclaimed.length} unconfirmed or unclaimed task${unclaimed.length > 1 ? 's' : ''}`,
      rationale: unclaimed.map((t) => t.title).join('; '),
      targetTab: 'tasks',
      sourceMessageIds: Array.from(new Set(unclaimed.flatMap((t) => t.sourceMessageIds))),
    });
  }

  const priorityConflict = decisions.find((d) => d.id === 'DEC-006' && d.status === 'unresolved');
  if (priorityConflict) {
    recs.push({
      id: 'rec_priority',
      title: simulationApplied
        ? 'Resolve Dec 21 layout collision (Alder & Press Annual Report PDF vs Issue 14 grid)'
        : 'Arbitrate Nadia’s Dec 21–22 priority between Issue 14 grid and Annual Report',
      rationale: simulationApplied
        ? 'Alder & Press freight cutoff moved Annual Report print PDF to Dec 21 EOD, colliding directly with the Issue 14 master grid.'
        : 'Nadia has both flagship deliverables due within 24 hours without an agreed precedence rule.',
      targetTab: 'decisions',
      sourceMessageIds: simulationApplied ? ['MSG-023', 'MSG-036'] : ['MSG-023'],
    });
  }

  const approvalBottleneck = findings.find(
    (f) => f.id === 'FND-ROB-01' && f.reviewStatus !== 'resolved'
  );
  if (approvalBottleneck) {
    recs.push({
      id: 'rec_approval',
      title: 'Clear the 4 stalled Issue 14 teaser cards and decide on social sign-off delegation',
      rationale: 'Distribution has waited 3 days for Sam’s approval on draft teaser cards.',
      targetTab: 'insights',
      sourceMessageIds: ['MSG-025', 'MSG-026', 'MSG-027'],
    });
  }

  const missingResources = tasks.filter(
    (t) => t.status !== 'completed' && t.missingResources.length > 0
  );
  if (missingResources.length > 0) {
    recs.push({
      id: 'rec_resources',
      title: `Unblock ${missingResources.length} resource-constrained task${missingResources.length > 1 ? 's' : ''}`,
      rationale: missingResources.flatMap((t) => t.missingResources).slice(0, 3).join(' · '),
      targetTab: 'tasks',
      sourceMessageIds: Array.from(new Set(missingResources.flatMap((t) => t.sourceMessageIds))),
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'rec_nominal',
      title: 'Monitor active Issue 14 & Annual Report milestones',
      rationale: 'All requested work has confirmed ownership and active resource paths.',
      targetTab: 'tasks',
      sourceMessageIds: ['MSG-003'],
    });
  }

  return recs.slice(0, 4);
}

export function runDeterministicDiagnostics(
  tasks: OrgTask[],
  decisions: DecisionRecord[],
  messages: DiscordMessage[],
  existingFindings: OrganizationalFinding[] = [],
  simulationApplied = false
): {
  findings: OrganizationalFinding[];
  architecture: ArchitectureDimensionSummary[];
} {
  const prevStatusMap = new Map(existingFindings.map((f) => [f.id, f.reviewStatus]));
  const prevInterventionMap = new Map(
    existingFindings.map((f) => [f.id, f.linkedInterventionId])
  );

  const activeTasks = tasks.filter((t) => t.status !== 'completed');
  const unclaimedTasks = activeTasks.filter(
    (t) => !t.confirmedOwnerId || t.ownershipType !== 'accepted_commitment'
  );
  const blockedTasks = activeTasks.filter((t) => isTaskEffectivelyBlocked(t, tasks));
  const samApprovalTasks = activeTasks.filter((t) => t.approvalRequiredById === 'sam');
  const nadiaTasks = activeTasks.filter((t) => t.confirmedOwnerId === 'nadia');
  const unresolvedProposals = decisions.filter(
    (d) => d.category === 'proposal' && d.status === 'unresolved'
  );
  const missingResourceTasks = activeTasks.filter((t) => t.missingResources.length > 0);

  const findings: OrganizationalFinding[] = [];

  // 1. COORDINATION: Unclaimed requests & unconfirmed proposals
  if (unclaimedTasks.length > 0) {
    const id = 'FND-COO-01';
    const prevStatus = prevStatusMap.get(id);
    findings.push({
      id,
      title: 'Unclaimed or unconfirmed operational requests lacking committed ownership',
      description: `${unclaimedTasks.length} active task${unclaimedTasks.length > 1 ? 's' : ''} (${unclaimedTasks.map((t) => t.title).join('; ')}) lack explicit owner acceptance despite impending publication and board deadlines.`,
      capacity: 'coordination',
      architectureDimension: 'information_authority',
      evidenceMessageIds: Array.from(new Set(unclaimedTasks.flatMap((t) => t.sourceMessageIds))),
      consequences:
        'Requests risk silently stalling between teams because requesters assume follow-through while overloaded peers assume someone else accepted.',
      recommendedIntervention:
        'Explicitly confirm or reassign ownership for every open request during daily channel triage, rather than leaving requests implicit.',
      epistemicStatus: 'observed',
      reviewStatus: prevStatus && prevStatus !== 'resolved' ? prevStatus : 'unreviewed',
      severity: unclaimedTasks.length >= 2 ? 'high' : 'moderate',
      origin: 'deterministic',
      relatedTaskIds: unclaimedTasks.map((t) => t.id),
    });
  } else {
    const id = 'FND-COO-01';
    const prevStatus = prevStatusMap.get(id);
    findings.push({
      id,
      title: 'Operational requests resolved through explicit ownership',
      description:
        'All active tasks and operational requests now have confirmed owners across Editorial, Expeditions, Annual Report, and Distribution.',
      capacity: 'coordination',
      architectureDimension: 'information_authority',
      evidenceMessageIds: ['MSG-018', 'MSG-019', 'MSG-030'],
      consequences:
        'Reduces ambiguity between requestors and executors ahead of Dec 21–23 delivery windows.',
      recommendedIntervention:
        'Maintain explicit acceptance replies ("I’ll own X by DATE") as a standard channel norm.',
      epistemicStatus: 'observed',
      reviewStatus: prevStatus === 'dismissed' ? 'dismissed' : 'resolved',
      severity: 'watch',
      origin: 'deterministic',
    });
  }

  // 2. COORDINATION: Competing deadlines & missing priority arbitration on Nadia
  if (nadiaTasks.length >= 2) {
    const id = 'FND-COO-02';
    const hasPriorityDecision = decisions.find((d) => d.id === 'DEC-006')?.status === 'accepted';
    findings.push({
      id,
      title: simulationApplied
        ? 'Same-day deadline collision on Visual Layout Lead (Dec 21)'
        : 'Unarbitrated priority conflict across Issue 14 and Annual Report',
      description: simulationApplied
        ? 'Alder & Press moved the Annual Report print-ready PDF deadline to Dec 21 EOD (MSG-036), placing it on the exact same day as Nadia’s Issue 14 broadsheet grid commitment (MSG-022).'
        : 'Nadia holds simultaneous layout ownership for Issue 14 broadsheet grid (Dec 21) and the Annual Report proof (Dec 22) with no explicit priority rule if upstream inputs slip.',
      capacity: 'coordination',
      architectureDimension: 'interdependence',
      evidenceMessageIds: simulationApplied
        ? ['MSG-020', 'MSG-022', 'MSG-023', 'MSG-036']
        : ['MSG-020', 'MSG-022', 'MSG-023'],
      consequences:
        'Without explicit priority sequencing, layout delays cascade unpredictably into both the board packet / print freight window and Issue 14 typesetting.',
      recommendedIntervention:
        'Establish an immediate priority order: freeze Issue 14 grid refinement until the Dec 21 Annual Report print PDF clears the vendor freight cutoff.',
      epistemicStatus: 'observed',
      reviewStatus: hasPriorityDecision ? 'resolved' : prevStatusMap.get(id) ?? 'unreviewed',
      severity: 'high',
      origin: 'deterministic',
      relatedTaskIds: nadiaTasks.map((t) => t.id),
      relatedPersonIds: ['nadia'],
    });
  }

  // 3. COORDINATION: Cross-project dependency chain blocking downstream work
  if (blockedTasks.length > 0) {
    const id = 'FND-COO-03';
    findings.push({
      id,
      title: `${blockedTasks.length} downstream task${blockedTasks.length > 1 ? 's' : ''} currently blocked by upstream handoffs`,
      description: `Blocked work includes: ${blockedTasks.map((t) => t.title).join(', ')}.`,
      capacity: 'coordination',
      architectureDimension: 'interdependence',
      evidenceMessageIds: Array.from(new Set(blockedTasks.flatMap((t) => t.sourceMessageIds))),
      consequences:
        'Downstream contributors (especially Design and Distribution) sit idle or face compressed turnarounds right before holiday and print cutoffs.',
      recommendedIntervention:
        'Decouple template preparation from final text/data drops (e.g., use placeholder data boxes for Annual Report spreads and draft social copy from finalized Essay 1 & 2).',
      epistemicStatus: 'observed',
      reviewStatus: prevStatusMap.get(id) ?? 'unreviewed',
      severity: blockedTasks.length >= 3 ? 'high' : 'moderate',
      origin: 'deterministic',
      relatedTaskIds: blockedTasks.map((t) => t.id),
    });
  }

  // 4. ROBUSTNESS: Centralized approval authority on Managing Editor
  const centralizationRatio = activeTasks.length > 0 ? samApprovalTasks.length / activeTasks.length : 0;
  const socialRuleDelegated =
    simulationApplied ||
    decisions.find((d) => d.id === 'DEC-004')?.status === 'accepted';
  if (!socialRuleDelegated && centralizationRatio >= 0.45) {
    const id = 'FND-ROB-01';
    findings.push({
      id,
      title: 'Excessive centralization of approval authority in Managing Editor',
      description: `${samApprovalTasks.length} of ${activeTasks.length} active tasks require Sam’s personal sign-off under the standing rule (MSG-013), stalling four Issue 14 social teaser cards for 3 days while Sam also manages Essay 4 developmental edits.`,
      capacity: 'robustness',
      architectureDimension: 'centralization',
      evidenceMessageIds: ['MSG-006', 'MSG-013', 'MSG-025', 'MSG-026', 'MSG-027'],
      consequences:
        'When editorial leadership absorbs routine distribution approvals, minor queues freeze external communications and starve substantive developmental editing.',
      recommendedIntervention:
        'Delegate routine social media graphics and teaser captions to Distribution (Devon), reserving Managing Editor sign-off for cover artwork and final print proofs.',
      epistemicStatus: 'observed',
      reviewStatus: prevStatusMap.get(id) ?? 'unreviewed',
      severity: 'high',
      origin: 'deterministic',
      relatedPersonIds: ['sam', 'devon'],
    });
  } else if (socialRuleDelegated) {
    const id = 'FND-ROB-01';
    const prevStatus = prevStatusMap.get(id);
    findings.push({
      id,
      title: 'Approval centralization partially relieved via Distribution delegation',
      description:
        'Routine social media asset and caption approvals have been delegated to Devon, releasing the stalled Issue 14 teaser queue. Cover and print proofs still route to Sam.',
      capacity: 'robustness',
      architectureDimension: 'centralization',
      evidenceMessageIds: simulationApplied
        ? ['MSG-013', 'MSG-025', 'MSG-034', 'MSG-035']
        : ['MSG-013', 'MSG-025', 'MSG-026'],
      consequences:
        'Restores distribution cadence and reduces Managing Editor queue congestion, though peer copy/design sign-off (DEC-003) remains pending.',
      recommendedIntervention:
        'Monitor social asset quality over the first Issue 14 campaign week and evaluate extending peer sign-off to minor copy/layout fixes.',
      epistemicStatus: 'observed',
      reviewStatus: prevStatus === 'dismissed' ? 'dismissed' : 'resolved',
      severity: 'watch',
      origin: 'deterministic',
      relatedPersonIds: ['sam', 'devon'],
    });
  }

  // 5. ROBUSTNESS: Single point of failure in Visual Design & Layout
  {
    const id = 'FND-ROB-02';
    findings.push({
      id,
      title: 'Single-controller vulnerability in visual layout capacity',
      description:
        'Nadia is the sole visual designer responsible for both Issue 14 broadsheet layout and Annual Report typesetting, with no secondary design backup documented.',
      capacity: 'robustness',
      architectureDimension: 'modularity',
      evidenceMessageIds: ['MSG-012', 'MSG-020', 'MSG-022', 'MSG-023'],
      consequences:
        'Any illness, credential delay, or late upstream asset simultaneously stalls Analogue’s flagship editorial issue and board reporting.',
      recommendedIntervention:
        'Cross-train an editorial or freelance production layout backup for standardized broadsheet templates and separate print-proof timelines by at least 72 hours.',
      epistemicStatus: 'inferred',
      reviewStatus: prevStatusMap.get(id) ?? 'unreviewed',
      severity: 'moderate',
      origin: 'deterministic',
      relatedPersonIds: ['nadia'],
    });
  }

  // 6. ADAPTABILITY: Unresolved workflow improvement proposals
  if (unresolvedProposals.length > 0) {
    const id = 'FND-ADA-01';
    findings.push({
      id,
      title: `${unresolvedProposals.length} workflow improvement proposal${unresolvedProposals.length > 1 ? 's' : ''} deferred under deadline pressure`,
      description: `Team members proposed concrete process reforms (${unresolvedProposals.map((p) => p.title).join('; ')}), yet governance changes remain deferred (MSG-027).`,
      capacity: 'adaptability',
      architectureDimension: 'feedback_loops',
      evidenceMessageIds: Array.from(
        new Set([...unresolvedProposals.flatMap((p) => p.sourceMessageIds), 'MSG-027'])
      ),
      consequences:
        'Deferring process adaptation whenever deadlines tighten traps the organization in the exact bottlenecks causing those deadline crunches.',
      recommendedIntervention:
        'Time-box a 15-minute trial of peer copy/design sign-off on non-cover spreads during Issue 14 production and review results post-launch.',
      epistemicStatus: 'observed',
      reviewStatus: prevStatusMap.get(id) ?? 'unreviewed',
      severity: 'moderate',
      origin: 'deterministic',
    });
  }

  // 7. ADAPTABILITY: Schedule drift & post-revision feedback loop (AI-assisted hypothesis style)
  {
    const id = 'FND-ADA-02';
    findings.push({
      id,
      title: 'Missing early-warning buffer for external contributor & vendor schedule shifts',
      description: simulationApplied
        ? 'Both Dr. Rostova’s 5-day essay revision (MSG-015) and Alder & Press’s 24-hour earlier print freight cutoff (MSG-036) arrived reactively rather than through scheduled milestone checkpoints.'
        : 'Essay 3 shifted by 5 days (Dec 18 to Dec 23) when an external contributor requested extra time, leaving downstream pull-quote extraction exposed.',
      capacity: 'adaptability',
      architectureDimension: 'feedback_loops',
      evidenceMessageIds: simulationApplied ? ['MSG-015', 'MSG-036'] : ['MSG-015', 'MSG-024'],
      consequences:
        'Downstream layout and social distribution plans are coupled directly to optimistic external dates without shock buffers.',
      recommendedIntervention:
        'Introduce a mandatory T-7 day contributor and print-vendor confirmation checkpoint with pre-drafted fallback content slots.',
      epistemicStatus: 'inferred',
      reviewStatus: prevStatusMap.get(id) ?? 'unreviewed',
      severity: 'watch',
      origin: 'ai_hypothesis',
    });
  }

  // 8. ACQUISITION: Missing resources & restricted credentials/folders
  if (missingResourceTasks.length > 0 || simulationApplied) {
    const id = 'FND-ACQ-01';
    if (!simulationApplied) {
      findings.push({
        id,
        title: 'Restricted internal access and uncollected external contributor inputs',
        description:
          'Three acquisition gaps directly stall production: Nadia lacks Google Drive access to Expeditions photos while 2 fellows’ photos are missing (MSG-011, MSG-012); analytics login is locked to Julian’s legacy account (MSG-021); and Dr. Rostova’s agreement & bio are missing (MSG-016).',
        capacity: 'acquisition',
        architectureDimension: 'information_authority',
        evidenceMessageIds: ['MSG-011', 'MSG-012', 'MSG-016', 'MSG-021'],
        consequences:
          'Work cannot proceed even when internal staff have time, creating artificial waits caused by permission hygiene and late contributor onboarding.',
        recommendedIntervention:
          'Move Drive folders and analytics portals to role-based team groups rather than personal accounts, and require signed agreements + bios at draft submission.',
        epistemicStatus: 'observed',
        reviewStatus: prevStatusMap.get(id) ?? 'unreviewed',
        severity: 'high',
        origin: 'deterministic',
        relatedTaskIds: missingResourceTasks.map((t) => t.id),
      });
    } else {
      findings.push({
        id,
        title: 'Internal access gaps resolved; external print-stock freight constraint emerged',
        description:
          'Analytics credentials (MSG-029), Expeditions high-res photos & folder permissions (MSG-031), and Dr. Rostova’s signed paperwork (MSG-033) were acquired. However, Alder & Press imposed a tighter archival paper-stock cutoff (Dec 21 EOD, MSG-036).',
        capacity: 'acquisition',
        architectureDimension: 'information_authority',
        evidenceMessageIds: ['MSG-029', 'MSG-031', 'MSG-033', 'MSG-036'],
        consequences:
          'Internal resource friction cleared, but external physical supply constraints now compress the Annual Report layout turnaround.',
        recommendedIntervention:
          'Confirm paper-stock reservation with Alder & Press immediately and lock Annual Report print PDF scope by Dec 20 evening.',
        epistemicStatus: 'observed',
        reviewStatus: prevStatusMap.get(id) ?? 'unreviewed',
        severity: 'moderate',
        origin: 'deterministic',
      });
    }
  }

  // Re-attach linked intervention IDs if present
  for (const f of findings) {
    const linked = prevInterventionMap.get(f.id);
    if (linked) {
      f.linkedInterventionId = linked;
    }
  }

  const architecture: ArchitectureDimensionSummary[] = [
    {
      dimension: 'centralization',
      label: 'Centralization of decision-making',
      assessment: socialRuleDelegated
        ? 'Previously heavily centralized around Samira Patel across copy, layout, and social graphics. Delegation of routine social approvals to Devon (MSG-034) shifts Analogue toward tiered editorial authority while retaining central sign-off on print proofs.'
        : 'Highly centralized: standing rule (MSG-013) routes every layout, social card, and caption through Samira Patel, creating a visible approval bottleneck while Sam also holds Essay 4 developmental review.',
      evidenceMessageIds: socialRuleDelegated
        ? ['MSG-013', 'MSG-025', 'MSG-034']
        : ['MSG-013', 'MSG-025', 'MSG-027'],
      epistemicStatus: 'observed',
    },
    {
      dimension: 'modularity',
      label: 'Modularity and autonomy of teams',
      assessment:
        'Low operational modularity across Design and Distribution: although Editorial, Expeditions, and Distribution operate in separate channels, they converge onto a single visual designer (Nadia) and shared sign-off gates.',
      evidenceMessageIds: ['MSG-020', 'MSG-022', 'MSG-023', 'MSG-024'],
      epistemicStatus: 'inferred',
    },
    {
      dimension: 'interdependence',
      label: 'Interdependence between projects',
      assessment:
        'Tight cross-project coupling: Expeditions field interviews and photos feed the Annual Report; Issue 14 essay pull-quotes feed Distribution’s launch kit; and both Issue 14 and Annual Report compete for Nadia’s layout window.',
      evidenceMessageIds: ['MSG-009', 'MSG-010', 'MSG-023', 'MSG-024'],
      epistemicStatus: 'observed',
    },
    {
      dimension: 'information_authority',
      label: 'Distribution of information and authority',
      assessment: simulationApplied
        ? 'Access bottlenecks around Google Drive media and analytics credentials were resolved via role-based sharing (MSG-029, MSG-031), aligning technical permissions with task responsibility.'
        : 'Asymmetric authority and credential silos: Julian holds legacy analytics credentials (MSG-021), Marcus controls the Expeditions media folder permissions (MSG-012), and executors lack access needed to fulfill requests.',
      evidenceMessageIds: simulationApplied
        ? ['MSG-012', 'MSG-021', 'MSG-029', 'MSG-031']
        : ['MSG-012', 'MSG-019', 'MSG-021'],
      epistemicStatus: 'observed',
    },
    {
      dimension: 'feedback_loops',
      label: 'Presence or absence of feedback loops',
      assessment: simulationApplied
        ? 'Partial feedback closure observed: Distribution’s escalation of a 3-day approval delay led directly to a revised governance rule (MSG-034). Editorial peer-review reform (MSG-014) remains unclosed.'
        : 'Open-loop adaptation: staff surface operational friction in Discord (MSG-014, MSG-023, MSG-026), yet reforms are deferred under schedule pressure (MSG-027) without formal experiments or evaluation criteria.',
      evidenceMessageIds: simulationApplied
        ? ['MSG-014', 'MSG-025', 'MSG-027', 'MSG-034']
        : ['MSG-014', 'MSG-023', 'MSG-026', 'MSG-027'],
      epistemicStatus: 'observed',
    },
  ];

  return { findings, architecture };
}

export function createInitialOrganizationState(): OrganizationState {
  const messages = [...INITIAL_MESSAGES];
  const tasks = INITIAL_TASKS.map((t) => ({ ...t, deadlineHistory: [...t.deadlineHistory] }));
  const decisions = INITIAL_DECISIONS.map((d) => ({ ...d, history: [...d.history] }));
  const { nodes, edges } = buildAtlasFromState(tasks, decisions, false);
  const { findings, architecture } = runDeterministicDiagnostics(
    tasks,
    decisions,
    messages,
    [],
    false
  );
  // Link initial interventions to findings
  const interventions = INITIAL_INTERVENTIONS.map((i) => ({ ...i }));
  for (const intv of interventions) {
    const f = findings.find((x) => x.id === intv.sourceFindingId);
    if (f) {
      f.linkedInterventionId = intv.id;
      f.reviewStatus = 'in_intervention';
    }
  }

  return {
    messages,
    participants: PARTICIPANTS,
    projects: INITIAL_PROJECTS,
    tasks,
    atoms: INITIAL_ATOMS,
    decisions,
    nodes,
    edges,
    findings,
    architecture,
    interventions,
    workWithMeProfiles: INITIAL_WORK_WITH_ME_PROFILES.map((p) => ({
      ...p,
      templateData: { ...p.templateData },
      temporaryStatus: { ...p.temporaryStatus },
      versions: [...p.versions],
    })),
    preferenceAtoms: INITIAL_PREFERENCE_ATOMS.map((a) => ({ ...a })),
    advisorAnalyses: [],
    conflictAtoms: INITIAL_CONFLICT_ATOMS.map((c) => ({ ...c })),
    participantMediationAtoms: INITIAL_PARTICIPANT_MEDIATION_ATOMS.map((p) => ({ ...p })),
    conflicts: INITIAL_CONFLICTS.map((c) => ({ ...c })),
    privateReflections: [],
    conflictCounterfactuals: { ...INITIAL_CONFLICT_COUNTERFACTUALS },
    conflictMessageDrafts: INITIAL_CONFLICT_DRAFTS.map((d) => ({ ...d })),
    simulationApplied: false,
    simulationDeltas: [],
    lastAnalyzedAt: '2026-12-17T10:05:00Z',
    analysisMethod: 'demo_precomputed',
    recommendedToday: computeRecommendedToday(tasks, decisions, findings, false),
  };
}

export function applySimulatedWave(prev: OrganizationState): OrganizationState {
  if (prev.simulationApplied) return prev;

  const existingIds = new Set(prev.messages.map((m) => m.id));
  const messages = [
    ...prev.messages,
    ...SIMULATED_WAVE_MESSAGES.filter((m) => !existingIds.has(m.id)),
  ];

  const tasks: OrgTask[] = prev.tasks.map((t) => {
    if (t.id === 'task_engagement_stats') {
      return {
        ...t,
        proposedOwnerId: 'devon',
        confirmedOwnerId: 'devon',
        ownershipType: 'accepted_commitment',
        deadline: '2026-12-19',
        deadlineHistory: [
          ...t.deadlineHistory,
          {
            previousDate: t.deadline || '2026-12-20',
            newDate: '2026-12-19',
            reason: 'Devon committed to delivering stats to Nadia by Dec 19 after receiving analytics access.',
            sourceMessageId: 'MSG-030',
            recordedAt: '2026-12-17T11:18:00Z',
          },
        ],
        status: 'in_progress',
        blockedReason: null,
        missingResources: [],
        sourceMessageIds: Array.from(new Set([...t.sourceMessageIds, 'MSG-029', 'MSG-030'])),
      };
    }
    if (t.id === 'task_grantee_photos') {
      return {
        ...t,
        status: 'completed',
        blockedReason: null,
        missingResources: [],
        sourceMessageIds: Array.from(new Set([...t.sourceMessageIds, 'MSG-031'])),
      };
    }
    if (t.id === 'task_annual_report_layout') {
      return {
        ...t,
        deadline: '2026-12-21',
        deadlineHistory: [
          ...t.deadlineHistory,
          {
            previousDate: t.deadline || '2026-12-22',
            newDate: '2026-12-21',
            reason: 'Print vendor Alder & Press winter paper-stock freight cutoff requires PDF by Dec 21 EOD.',
            sourceMessageId: 'MSG-036',
            recordedAt: '2026-12-17T14:20:00Z',
          },
        ],
        status: 'in_progress',
        blockedByTaskIds: ['task_engagement_stats'],
        blockedReason: 'Grantee photos arrived and layout started; waiting only on Devon’s engagement stats table for final two spreads.',
        missingResources: ['Engagement statistics table (expected Dec 19)'],
        sourceMessageIds: Array.from(new Set([...t.sourceMessageIds, 'MSG-031', 'MSG-032', 'MSG-036'])),
      };
    }
    if (t.id === 'task_essay4_dev') {
      return {
        ...t,
        status: 'completed',
        sourceMessageIds: Array.from(new Set([...t.sourceMessageIds, 'MSG-033'])),
      };
    }
    if (t.id === 'task_essay4_copy') {
      return {
        ...t,
        status: 'in_progress',
        blockedByTaskIds: [],
        blockedReason: null,
        sourceMessageIds: Array.from(new Set([...t.sourceMessageIds, 'MSG-033'])),
      };
    }
    if (t.id === 'task_essay3') {
      return {
        ...t,
        status: 'in_progress',
        blockedReason: 'Signed agreement and bio received; awaiting Dr. Rostova’s revised climate data section by Dec 23.',
        missingResources: [],
        sourceMessageIds: Array.from(new Set([...t.sourceMessageIds, 'MSG-033'])),
      };
    }
    if (t.id === 'task_teaser_cards') {
      return {
        ...t,
        status: 'completed',
        blockedReason: null,
        approvalRequiredById: 'devon',
        sourceMessageIds: Array.from(new Set([...t.sourceMessageIds, 'MSG-034', 'MSG-035'])),
      };
    }
    if (t.id === 'task_social_launch_kit') {
      return {
        ...t,
        deadline: '2026-12-22',
        approvalRequiredById: 'devon',
        status: 'in_progress',
        blockedByTaskIds: ['task_essay3', 'task_essay4_copy'],
        blockedReason: 'Teaser approvals unblocked; pull-quotes from Essays 3 & 4 still pending final copy.',
        sourceMessageIds: Array.from(new Set([...t.sourceMessageIds, 'MSG-034', 'MSG-035'])),
      };
    }
    return t;
  });

  const projects: Project[] = prev.projects.map((p) => {
    if (p.id === 'proj_annual_report') {
      return {
        ...p,
        nextMilestoneDate: '2026-12-21',
        nextMilestoneLabel: 'Print-ready Annual Report PDF for Alder & Press freight cutoff',
        sourceMessageIds: Array.from(new Set([...p.sourceMessageIds, 'MSG-032', 'MSG-036'])),
      };
    }
    return p;
  });

  const decisions: DecisionRecord[] = prev.decisions.map((d) => {
    if (d.id === 'DEC-002') {
      return {
        ...d,
        status: 'superseded',
        summary: 'Superseded for social assets: Sam retains approval over Issue 14 cover and Annual Report print proofs; routine social assets delegated to Devon.',
        history: [
          ...d.history,
          {
            date: 'Dec 17 · 13:40',
            note: 'Revised by Sam in #distribution—routine social approvals delegated to Devon.',
            sourceMessageId: 'MSG-034',
          },
        ],
        sourceMessageIds: Array.from(new Set([...d.sourceMessageIds, 'MSG-034'])),
      };
    }
    if (d.id === 'DEC-004') {
      return {
        ...d,
        category: 'rule_change',
        status: 'accepted',
        decidedById: 'sam',
        history: [
          ...d.history,
          {
            date: 'Dec 17 · 13:40',
            note: 'Accepted by Sam: routine social media graphics and teaser captions delegated to Devon.',
            sourceMessageId: 'MSG-034',
          },
          {
            date: 'Dec 17 · 13:52',
            note: 'Devon immediately approved 4 pending teaser cards and scheduled wave 1.',
            sourceMessageId: 'MSG-035',
          },
        ],
        sourceMessageIds: Array.from(new Set([...d.sourceMessageIds, 'MSG-034', 'MSG-035'])),
      };
    }
    return d;
  });

  // Add new vendor deadline record
  decisions.push({
    id: 'DEC-007',
    title: 'Annual Report print-ready PDF deadline moved to Dec 21 EOD (Alder & Press)',
    category: 'decision',
    status: 'accepted',
    summary: 'External print vendor winter paper-stock freight cutoff requires print-ready Annual Report PDF one day earlier (Dec 21 EOD).',
    rationale: 'Missing Dec 21 EOD pushes physical Annual Report printing into January.',
    proposedById: 'julian',
    decidedById: 'julian',
    timestamp: '2026-12-17T14:20:00Z',
    history: [
      {
        date: 'Dec 17 · 14:20',
        note: 'Reported by Julian in #general from Alder & Press vendor notice.',
        sourceMessageId: 'MSG-036',
      },
    ],
    sourceMessageIds: ['MSG-036'],
  });

  const newAtoms: SemanticAtom[] = [
    ...prev.atoms,
    {
      id: 'ATOM-017',
      type: 'commitment',
      title: 'Devon commits to Q3–Q4 engagement statistics by Dec 19',
      summary: 'After Julian provisioned analytics access, Devon accepted ownership of the engagement stats table.',
      epistemicStatus: 'explicit',
      sourceMessageIds: ['MSG-029', 'MSG-030'],
      actorIds: ['julian', 'devon'],
      timestamp: '2026-12-17T11:18:00Z',
    },
    {
      id: 'ATOM-018',
      type: 'outcome',
      title: 'Kyoto & Oaxaca photos uploaded and Drive access granted',
      summary: 'Marcus uploaded the missing field photos and gave Nadia editor access, unblocking photo spreads.',
      epistemicStatus: 'explicit',
      sourceMessageIds: ['MSG-031', 'MSG-032'],
      actorIds: ['marcus', 'nadia'],
      timestamp: '2026-12-17T12:05:00Z',
    },
    {
      id: 'ATOM-019',
      type: 'rule',
      title: 'Delegated social media approval rule',
      summary: 'Sam delegated routine social media graphics and teaser captions to Devon while keeping cover & print proofs.',
      epistemicStatus: 'explicit',
      sourceMessageIds: ['MSG-034', 'MSG-035'],
      actorIds: ['sam', 'devon'],
      timestamp: '2026-12-17T13:40:00Z',
    },
    {
      id: 'ATOM-020',
      type: 'problem',
      title: 'Vendor paper-stock freight cutoff tightens Annual Report deadline to Dec 21',
      summary: 'Alder & Press requires print-ready PDF by Dec 21 EOD, colliding with Nadia’s Issue 14 grid date.',
      epistemicStatus: 'explicit',
      sourceMessageIds: ['MSG-036'],
      actorIds: ['julian'],
      timestamp: '2026-12-17T14:20:00Z',
    },
  ];

  const interventions: Intervention[] = prev.interventions.map((i) => {
    if (i.id === 'INT-001') {
      return {
        ...i,
        status: 'evaluated_improved',
        subsequentEvidence: 'Sam formally delegated routine social approvals in MSG-034; Devon approved all 4 stalled teaser cards within 12 minutes (MSG-035).',
        subsequentMessageIds: ['MSG-034', 'MSG-035'],
        observedOutcome: 'Approval queue cleared immediately; Devon committed to Dec 22 full launch kit.',
      };
    }
    if (i.id === 'INT-002') {
      return {
        ...i,
        status: 'evaluated_improved',
        subsequentEvidence: 'Julian granted Devon admin access to the analytics portal (MSG-029); Devon claimed the statistics pull within 8 minutes (MSG-030).',
        subsequentMessageIds: ['MSG-029', 'MSG-030'],
        observedOutcome: 'Credential bottleneck removed and engagement statistics moved into active execution.',
      };
    }
    return i;
  });

  const { nodes, edges } = buildAtlasFromState(tasks, decisions, true, prev.preferenceAtoms);
  const { findings, architecture } = runDeterministicDiagnostics(
    tasks,
    decisions,
    messages,
    prev.findings,
    true
  );

  const updatedConflicts = prev.conflicts.map((c) => {
    if (c.id === 'CONF-APPROVAL' && c.resolutionStatus !== 'dismissed' && c.resolutionStatus !== 'disputed') {
      return {
        ...c,
        latestActivityAt: '2026-12-17T13:52:00Z',
        supportingMessageIds: Array.from(new Set([...c.supportingMessageIds, 'MSG-034', 'MSG-035'])),
        resolutionStatus: 'operational_resolved' as const,
        overallPriority: 'low' as const,
        priorityRationale:
          'Operational queue unblocked via Sam’s delegation to Devon (MSG-034, MSG-035); confirm whether editorial peer sign-off (DEC-003) and interpersonal closure are also settled.',
      };
    }
    if (c.id === 'CONF-WORKLOAD-CRED' && c.resolutionStatus !== 'dismissed' && c.resolutionStatus !== 'disputed') {
      return {
        ...c,
        latestActivityAt: '2026-12-17T11:18:00Z',
        supportingMessageIds: Array.from(new Set([...c.supportingMessageIds, 'MSG-029', 'MSG-030'])),
        resolutionStatus: 'operational_resolved' as const,
        overallPriority: 'low' as const,
        priorityRationale:
          'Julian provisioned analytics access (MSG-029) and Devon accepted ownership (MSG-030), resolving the operational block; verify workload sustainability.',
      };
    }
    if (c.id === 'CONF-LAYOUT-CAP' && c.resolutionStatus !== 'dismissed' && c.resolutionStatus !== 'disputed') {
      return {
        ...c,
        latestActivityAt: '2026-12-17T14:20:00Z',
        supportingMessageIds: Array.from(new Set([...c.supportingMessageIds, 'MSG-036'])),
        overallPriority: 'urgent' as const,
        priorityRationale:
          'Alder & Press freight cutoff moved Annual Report PDF to Dec 21 EOD (MSG-036), creating a same-day collision with Nadia’s Issue 14 grid.',
      };
    }
    return c;
  });

  return {
    ...prev,
    messages,
    projects,
    tasks,
    atoms: newAtoms,
    decisions,
    nodes,
    edges,
    findings,
    architecture,
    interventions,
    conflicts: updatedConflicts,
    simulationApplied: true,
    simulationDeltas: SIMULATION_DELTAS,
    lastAnalyzedAt: '2026-12-17T14:25:00Z',
    analysisMethod: 'deterministic_recompute',
    recommendedToday: computeRecommendedToday(tasks, decisions, findings, true),
  };
}

export function answerDemoQuestion(
  question: string,
  state: OrganizationState
): Omit<AskMessage, 'id' | 'role' | 'timestamp'> {
  const q = question.toLowerCase();
  const findPersonName = (id: string | null) =>
    state.participants.find((p) => p.id === id)?.shortName ?? 'Unassigned';

  if (q.includes('prioritize') || q.includes('today')) {
    const recs = state.recommendedToday;
    const cited = Array.from(new Set(recs.flatMap((r) => r.sourceMessageIds)));
    return {
      content: `Based on the current organizational state, Analogue should prioritize ${recs.length} immediate actions today:\n\n${recs
        .map((r, i) => `${i + 1}. ${r.title} — ${r.rationale} [${r.sourceMessageIds.join(', ')}]`)
        .join('\n')}`,
      citedMessageIds: cited,
      evidenceItems: recs.map((r) => `${r.title} (${r.sourceMessageIds.join(', ')})`),
      inferenceItems: [
        'Prioritization weights upstream blockers that unlock multiple downstream deliverables (specifically Nadia’s layout capacity and unowned Annual Report data).',
      ],
      mode: 'demo',
    };
  }

  if (q.includes('annual report') && (q.includes('prevent') || q.includes('block') || q.includes('delay'))) {
    const arLayout = state.tasks.find((t) => t.id === 'task_annual_report_layout');
    const stats = state.tasks.find((t) => t.id === 'task_engagement_stats');
    const photos = state.tasks.find((t) => t.id === 'task_grantee_photos');
    const cited = Array.from(
      new Set([
        ...(arLayout?.sourceMessageIds ?? []),
        ...(stats?.sourceMessageIds ?? []),
        ...(photos?.sourceMessageIds ?? []),
      ])
    );

    if (q.includes('happens if') || q.includes('delayed')) {
      return {
        content: state.simulationApplied
          ? `If the Annual Report is delayed past Dec 21 EOD, Alder & Press’s winter paper-stock freight cutoff will be missed, pushing physical printing into January [MSG-036]. Additionally, Devon’s Annual Report promotional distribution depends on the finalized publication [MSG-024], and Nadia’s Issue 14 layout bandwidth remains entangled with Annual Report revisions [MSG-023].`
          : `If the Annual Report misses its Dec 22 board proof deadline [MSG-018], two downstream consequences follow: (1) board reporting slips right before the holidays, and (2) Nadia’s compressed schedule spills directly into Issue 14 broadsheet typesetting [MSG-023], jeopardizing the Jan 15 print/digital launch [MSG-003].`,
        citedMessageIds: cited,
        evidenceItems: state.simulationApplied
          ? [
              'Alder & Press requires print-ready PDF by Dec 21 EOD or printing slips to January [MSG-036].',
              'Nadia flagged direct collision between Issue 14 grid and Annual Report proof [MSG-023].',
            ]
          : [
              'Board proof is due Dec 22 [MSG-018].',
              'Issue 14 grid and Annual Report converge on Nadia on Dec 21–22 [MSG-023].',
            ],
        inferenceItems: [
          'Inferred cross-project spillover: because Nadia is the sole visual designer, any Annual Report slip directly consumes Issue 14 layout capacity.',
        ],
        mode: 'demo',
      };
    }

    const photosDone = photos?.status === 'completed';
    const statsDone = stats?.status === 'completed';
    const statsOwned = Boolean(stats?.confirmedOwnerId && stats.ownershipType === 'accepted_commitment');
    const blockers: string[] = [];
    if (!photosDone) {
      blockers.push('Expeditions photographs & access: Kyoto and Oaxaca fellows’ photos and Nadia’s Google Drive access remain unresolved [MSG-011, MSG-012].');
    }
    if (!statsDone) {
      blockers.push(
        statsOwned
          ? `Engagement statistics: ${findPersonName(stats?.confirmedOwnerId ?? null)} is working on the Q3–Q4 stats table (due ${stats?.deadline ?? 'TBD'}) [MSG-018, MSG-030].`
          : 'Engagement statistics: Nobody has accepted ownership of pulling Q3–Q4 readership stats [MSG-018, MSG-019], and analytics login is locked to Julian’s legacy credential [MSG-021].'
      );
    }

    return {
      content:
        blockers.length === 0
          ? `All upstream Annual Report inputs (grantee photos and Q3–Q4 engagement statistics) are now complete; layout execution (${arLayout?.status.replace('_', ' ') ?? 'in progress'}) faces only the ${state.simulationApplied ? 'Dec 21 EOD vendor cutoff [MSG-036]' : 'Dec 22 board proof deadline [MSG-018]'}.`
          : `${photosDone ? 'Expeditions photographs and Drive access have cleared [MSG-031], allowing Nadia to begin photo spreads [MSG-032]. ' : ''}Current items gating the Annual Report layout [MSG-020]:\n${blockers.map((b, i) => `${i + 1}. ${b}`).join('\n')}${state.simulationApplied ? '\nNote: Alder & Press moved the print PDF cutoff forward to Dec 21 EOD [MSG-036].' : ''}`,
      citedMessageIds: cited,
      evidenceItems: blockers.length > 0 ? blockers : ['Upstream photo and engagement stat inputs are complete.'],
      inferenceItems: [
        'Even once inputs arrive, Nadia’s simultaneous Dec 21 Issue 14 commitment creates an execution bottleneck [MSG-023].',
      ],
      mode: 'demo',
    };
  }

  if (q.includes('no confirmed owner') || q.includes('unowned') || q.includes('unclaimed')) {
    const unowned = state.tasks.filter(
      (t) => t.status !== 'completed' && (!t.confirmedOwnerId || t.ownershipType !== 'accepted_commitment')
    );
    const cited = Array.from(new Set(unowned.flatMap((t) => t.sourceMessageIds)));
    return {
      content:
        unowned.length === 0
          ? 'Every active task currently has a confirmed owner.'
          : `There ${unowned.length === 1 ? 'is 1 task' : `are ${unowned.length} tasks`} without a confirmed commitment:\n\n${unowned
              .map(
                (t) =>
                  `• ${t.title} — Status: ${t.status}, Requested by ${findPersonName(t.requesterId)}, Proposed: ${findPersonName(t.proposedOwnerId)} [${t.sourceMessageIds.join(', ')}]`
              )
              .join('\n')}`,
      citedMessageIds: cited,
      evidenceItems: unowned.map((t) => `${t.title} (${t.sourceMessageIds.join(', ')})`),
      inferenceItems: [
        'Per Analogue’s epistemic separation rule, requesting a task or being tentatively proposed does not count as accepted ownership.',
      ],
      mode: 'demo',
    };
  }

  if (q.includes('centralized') || q.includes('centralization')) {
    const samTasks = state.tasks.filter((t) => t.status !== 'completed' && t.approvalRequiredById === 'sam');
    const socialDelegated =
      state.simulationApplied ||
      state.decisions.find((d) => d.id === 'DEC-004')?.status === 'accepted';
    return {
      content: socialDelegated
        ? `Decision-making was heavily centralized in Samira Patel under MSG-013 (requiring personal sign-off on all layouts, social cards, and captions). Routine social approvals have now been delegated to Devon, relieving Distribution congestion—though ${samTasks.length} active deliverables (including print proofs and Issue 14 cover) still route through Sam, and Claire’s peer sign-off proposal [MSG-014] remains ${state.decisions.find((d) => d.id === 'DEC-003')?.status ?? 'unresolved'}.`
        : `Decision-making is excessively centralized around Managing Editor Samira Patel. Under standing rule MSG-013, ${samTasks.length} active tasks route through Sam for final approval. Four Issue 14 social teaser cards sat idle for 3 days awaiting Sam’s review [MSG-025], while Sam also holds the prerequisite developmental pass blocking Essay 4 [MSG-006, MSG-007].`,
      citedMessageIds: socialDelegated
        ? ['MSG-013', 'MSG-014', 'MSG-025', ...(state.simulationApplied ? ['MSG-034'] : ['MSG-026'])]
        : ['MSG-006', 'MSG-007', 'MSG-013', 'MSG-025', 'MSG-027'],
      evidenceItems: [
        'Standing rule requires Sam’s final approval on every layout, social graphic, and caption [MSG-013].',
        'Four teaser cards stalled 3 days awaiting Sam [MSG-025].',
      ],
      inferenceItems: [
        'Combining substantive editorial editing with routine social caption approvals creates a single-controller robustness bottleneck.',
      ],
      mode: 'demo',
    };
  }

  if (q.includes('sam') && q.includes('waiting')) {
    const e4DevDone = state.tasks.find((t) => t.id === 'task_essay4_dev')?.status === 'completed';
    const statsTask = state.tasks.find((t) => t.id === 'task_engagement_stats');
    return {
      content:
        state.simulationApplied || e4DevDone
          ? `Sam completed the Essay 4 developmental pass${state.simulationApplied ? ' and passed Dr. Rostova’s signed paperwork to Julian [MSG-033]' : ''}. Sam is currently waiting on: (1) Claire’s copy edits for Essay 2 (due Dec 19) [MSG-005], Essay 4 [MSG-007], and Essay 3 (revised to Dec 23) [MSG-015]; (2) Nadia’s Issue 14 cover/broadsheet grid [MSG-022] and Annual Report proof [${state.simulationApplied ? 'MSG-036' : 'MSG-018'}].`
          : `Sam is currently waiting on:\n• Dr. Elena Rostova’s revised Essay 3 section (deadline moved to Dec 23) [MSG-015] and signed contract/bio [MSG-016].\n• Claire’s Essay 2 copy edit (due Dec 19) [MSG-005].\n• ${statsTask?.confirmedOwnerId ? `${findPersonName(statsTask.confirmedOwnerId)}’s Q3–Q4 engagement statistics pull` : 'An owner to pull Q3–Q4 engagement statistics'} for the Dec 22 Annual Report board proof [MSG-018, MSG-019].\n• Nadia’s Issue 14 layout grid (Dec 21) and Annual Report proof (Dec 22) [MSG-022, MSG-023].`,
      citedMessageIds: state.simulationApplied
        ? ['MSG-005', 'MSG-015', 'MSG-022', 'MSG-033', 'MSG-036']
        : ['MSG-005', 'MSG-015', 'MSG-016', 'MSG-018', 'MSG-019', 'MSG-022', 'MSG-023'],
      evidenceItems: [
        'Essay 3 edit deadline moved to Dec 23 [MSG-015].',
        'Annual Report board proof requested by Sam for Dec 22 [MSG-018].',
      ],
      inferenceItems: e4DevDone
        ? ['With Essay 4 developmental review cleared, editorial bottlenecks shift to Essay 3 external revisions and Nadia’s Dec 21–22 layout capacity.']
        : ['Sam’s own uncompleted Essay 4 developmental pass is simultaneously blocking Claire’s downstream copy edit [MSG-007].'],
      mode: 'demo',
    };
  }

  if (q.includes('deadline') && q.includes('risk')) {
    const risky = state.tasks.filter(
      (t) =>
        t.status !== 'completed' &&
        (isTaskEffectivelyBlocked(t, state.tasks) ||
          t.status === 'requested' ||
          t.deadlineHistory.length > 0 ||
          t.id === 'task_issue14_grid')
    );
    const cited = Array.from(new Set(risky.flatMap((t) => t.sourceMessageIds)));
    return {
      content:
        risky.length === 0
          ? 'No active deadlines are currently flagged at risk.'
          : `At-risk deadlines based on current blockers and schedule collisions:\n\n${risky
              .map(
                (t) =>
                  `• ${t.title} (${t.deadline ?? 'No date'}) — ${t.blockedReason ?? 'Shares designer capacity during Dec 21–22 window'} [${t.sourceMessageIds.join(', ')}]`
              )
              .join('\n')}`,
      citedMessageIds: cited,
      evidenceItems: risky.map((t) => `${t.title}: ${t.deadline ?? 'unscheduled'} (${t.status})`),
      inferenceItems: [
        'Any delay in Annual Report inputs compresses Nadia’s Dec 21 Issue 14 broadsheet deadline.',
      ],
      mode: 'demo',
    };
  }

  if (q.includes('proposed') && q.includes('not implemented')) {
    const pending = state.decisions.filter((d) => d.category === 'proposal' && d.status === 'unresolved');
    const cited = Array.from(new Set(pending.flatMap((d) => d.sourceMessageIds)));
    return {
      content:
        pending.length === 0
          ? 'All recorded workflow proposals have now been decided.'
          : `Unimplemented organizational improvement proposals:\n\n${pending
              .map((d) => `• ${d.title}: ${d.summary} [${d.sourceMessageIds.join(', ')}]`)
              .join('\n')}`,
      citedMessageIds: cited,
      evidenceItems: pending.map((d) => `${d.title} (${d.sourceMessageIds.join(', ')})`),
      inferenceItems: [
        'Deferring workflow reforms until "deadlines clear" (MSG-027) leaves bottlenecks active during peak production.',
      ],
      mode: 'demo',
    };
  }

  if (q.includes('editorial') && q.includes('distribution')) {
    return {
      content: `Editorial and Distribution currently experience friction in two areas: (1) Devon needs pull-quotes and final subtitles from Essays 3 and 4 to build the social launch kit [MSG-024], and (2) editorial sign-off rules stalled four ready teaser cards for 3 days [MSG-025].\n\nRecommended coordination improvements:\n• Extract pull-quotes immediately from completed Essay 1 [MSG-004] and Essay 2 (Dec 19) [MSG-005] so social asset design doesn’t wait on Essay 3’s Dec 23 revision [MSG-015].\n• Maintain clear boundary delegation where Distribution approves routine teaser assets while Editorial reviews cover art and substantive essay excerpts [${state.simulationApplied ? 'MSG-034' : 'MSG-026'}].`,
      citedMessageIds: state.simulationApplied
        ? ['MSG-004', 'MSG-005', 'MSG-015', 'MSG-024', 'MSG-025', 'MSG-034']
        : ['MSG-004', 'MSG-005', 'MSG-015', 'MSG-024', 'MSG-025', 'MSG-026'],
      evidenceItems: [
        'Social kit blocked on Essay 3 & 4 pull-quotes [MSG-024].',
        'Teaser cards waited 3 days for approval [MSG-025].',
      ],
      inferenceItems: [
        'Staggering social asset creation by essay completion (1 & 2 first, 3 & 4 second) decouples Distribution from late external revisions.',
      ],
      mode: 'demo',
    };
  }

  // General fallback referencing live graph
  const openTasks = state.tasks.filter((t) => t.status !== 'completed');
  const blocked = openTasks.filter((t) => isTaskEffectivelyBlocked(t, state.tasks));
  return {
    content: `Across ${state.projects.length} active projects, Analogue currently has ${openTasks.length} outstanding tasks (${blocked.length} blocked) and ${state.decisions.filter((d) => d.status === 'unresolved').length} unresolved governance decisions. Key pressure points center on ${state.findings.slice(0, 2).map((f) => f.title.toLowerCase()).join(' and ')}. Try asking about priorities today, Annual Report blockers, unclaimed tasks, approval centralization, or editorial–distribution coordination.`,
    citedMessageIds: ['MSG-003', 'MSG-018', 'MSG-020', 'MSG-025', 'MSG-027'],
    evidenceItems: state.findings.slice(0, 2).map((f) => f.title),
    inferenceItems: ['Switch to Live AI mode (when Gemini API key is configured) for open-ended reasoning over custom messages.'],
    mode: 'demo',
  };
}
