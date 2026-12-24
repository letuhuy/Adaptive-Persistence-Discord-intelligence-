import {
  AdaptiveCapacity,
  ConflictAssessment,
  ConflictAtom,
  ConflictDimensionKey,
  ConflictDimensionScore,
  DiscordMessage,
  EditableDiscordDraft,
  MediationCapacityRating,
  MediationCounterfactualAction,
  MediationPriority,
  OrganizationState,
  Participant,
  ParticipantMediationAtom,
  ParticipantMediationAtomKind,
  PreferenceAtom,
  PrivateReflectionSession,
  QualitativeRating,
  SharedAlignmentSynthesis,
} from '../types/organization';
import { getAdvisorPermittedPreferences } from './advisorEngine';

const SEVERE_ESCALATION_PATTERNS = [
  /\bharass(ment|ing|ed)?\b/i,
  /\bdiscriminat(e|ion|ing)\b/i,
  /\bretaliat(e|ion|ing)\b/i,
  /\bthreat(en|ening|s)?\b/i,
  /\bintimida(te|tion|ting)\b/i,
  /\bslur(s)?\b/i,
  /\bunsafe environment\b/i,
  /\babuse\b/i,
];

export function detectSafetyEscalation(text: string): boolean {
  return SEVERE_ESCALATION_PATTERNS.some((rx) => rx.test(text));
}

export function computeOverallPriorityFromDimensions(
  dimensions: ConflictAssessment['dimensions'],
  isConstructive: boolean,
  escalationRequired?: boolean
): MediationPriority {
  if (escalationRequired) return 'urgent';
  if (isConstructive) return 'not_warranted';
  const numericScores = (Object.values(dimensions) as { score: ConflictDimensionScore }[])
    .map((d) => d.score)
    .filter((s): s is 0 | 1 | 2 | 3 | 4 => typeof s === 'number');
  if (numericScores.length === 0) return 'low';
  const max = Math.max(...numericScores);
  const avg = numericScores.reduce<number>((a, b) => a + b, 0) / numericScores.length;
  const urgency = dimensions.resolution_urgency.score;
  if (max >= 4 && (avg >= 3 || urgency === 4)) return 'urgent';
  if (max >= 3 || avg >= 2.2) return 'high';
  if (avg >= 1.2) return 'moderate';
  return 'low';
}

export function getPermittedConflictPreferences(
  state: OrganizationState,
  participantIds: string[]
): PreferenceAtom[] {
  // Reuses strict non-private gate from Advisor engine:
  // never includes sharingPermission === 'private' or rejected/disabled items.
  return getAdvisorPermittedPreferences(state.preferenceAtoms, state.workWithMeProfiles).filter(
    (p: PreferenceAtom) => participantIds.includes(p.participantId)
  );
}

export function getSharedMediationAtoms(
  atoms: ParticipantMediationAtom[],
  conflictId: string
): ParticipantMediationAtom[] {
  return atoms.filter(
    (a) =>
      a.conflictId === conflictId &&
      a.confirmedByParticipant &&
      a.sharingPermission === 'shared_with_alignment'
  );
}

/**
 * Analyzes newly arrived custom Discord messages (MSG-U...) alongside existing conflicts.
 * Distinguishes constructive disagreements from harmful conflicts, never flags brevity/silence alone,
 * and triggers Human/HR escalation for harassment, threats, discrimination, or retaliation.
 */
export function detectConflictsFromMessages(state: OrganizationState): {
  conflicts: ConflictAssessment[];
  conflictAtoms: ConflictAtom[];
} {
  const conflicts = [...state.conflicts];
  const conflictAtoms = [...state.conflictAtoms];

  const customMessages = state.messages.filter((m) => m.id.startsWith('MSG-U'));
  if (customMessages.length === 0) {
    return { conflicts, conflictAtoms };
  }

  // Group unindexed custom messages by channel
  const indexedMsgIds = new Set(conflicts.flatMap((c) => c.supportingMessageIds));
  const unindexed = customMessages.filter((m) => !indexedMsgIds.has(m.id) && !m.isCasual);
  if (unindexed.length === 0) {
    return { conflicts, conflictAtoms };
  }

  const byChannel = new Map<string, DiscordMessage[]>();
  for (const m of unindexed) {
    const arr = byChannel.get(m.channel) ?? [];
    arr.push(m);
    byChannel.set(m.channel, arr);
  }

  const mapChannelToProject = (ch: string) =>
    ch === '#annual-report'
      ? 'proj_annual_report'
      : ch === '#expeditions'
      ? 'proj_expeditions'
      : ch === '#distribution'
      ? 'proj_distribution'
      : 'proj_issue14';

  for (const [channel, msgs] of byChannel.entries()) {
    const combined = msgs.map((m) => m.content).join(' ');
    const lower = combined.toLowerCase();
    const projectId = mapChannelToProject(channel);
    const participantIds = Array.from(new Set(msgs.map((m) => m.authorId)));
    const latestMsg = msgs[msgs.length - 1];

    const hasSafetyRisk = detectSafetyEscalation(combined);
    const hasTensionMarkers =
      /\b(frustrat|unfair|overload|contradict|never agreed|impossible|rebuilt|stop|block|disagree|conflict|escalat|ignore|burnout|rushed|incompatible|deadline|equity|budget|unclear)\b/i.test(
        lower
      );
    const hasConstructiveResolution =
      /\b(fair point|good catch|makes sense|let me test|happy to try|agreed)\b/i.test(lower) &&
      !hasSafetyRisk &&
      !/\b(frustrat|unfair|burnout|incompatible|escalat)\b/i.test(lower);

    if (!hasSafetyRisk && !hasTensionMarkers && !hasConstructiveResolution) {
      // Do not turn neutral status updates or brief replies into conflicts
      continue;
    }

    // Try attaching to an existing open conflict in the same project first (unless safety risk)
    const matchingExistingIdx = !hasSafetyRisk
      ? conflicts.findIndex(
          (c) =>
            !c.isConstructiveNonConflict &&
            c.resolutionStatus !== 'dismissed' &&
            c.projectIds.includes(projectId)
        )
      : -1;

    if (matchingExistingIdx >= 0 && !hasConstructiveResolution) {
      const target = conflicts[matchingExistingIdx];
      const mergedMsgs = Array.from(
        new Set([...target.supportingMessageIds, ...msgs.map((m) => m.id)])
      );
      const mergedActors = Array.from(new Set([...target.participantIds, ...participantIds]));
      conflicts[matchingExistingIdx] = {
        ...target,
        latestActivityAt: latestMsg.timestamp,
        supportingMessageIds: mergedMsgs,
        participantIds: mergedActors,
        neutralDescription: `${target.neutralDescription} Recent channel activity (${msgs.map((m) => m.id).join(', ')}) added further context.`,
      };
      continue;
    }

    const newConflictId = `CONF-U${String(conflicts.length + 1).padStart(2, '0')}`;
    const newAtomId = `CATOM-U${String(conflictAtoms.length + 1).padStart(2, '0')}`;

    const isConstructive = hasConstructiveResolution && !hasSafetyRisk;
    const baseScore: ConflictDimensionScore = hasSafetyRisk
      ? 4
      : isConstructive
      ? 0
      : participantIds.length >= 2
      ? 2
      : 'insufficient_evidence';

    const makeDim = (
      dimension: ConflictDimensionKey,
      label: string,
      score: ConflictDimensionScore,
      explanation: string
    ) => ({
      dimension,
      label,
      score,
      explanation,
      evidenceMessageIds: msgs.map((m) => m.id),
      uncertaintyNote:
        score === 'insufficient_evidence'
          ? 'Single-message signal; observe replies or invite voluntary clarification before escalating.'
          : 'Based solely on observable Discord messages; verify context directly with participants.',
    });

    const dimensions: ConflictAssessment['dimensions'] = {
      intensity: makeDim(
        'intensity',
        'Intensity',
        hasSafetyRisk ? 4 : isConstructive ? 0 : 2,
        hasSafetyRisk
          ? 'Severe workplace safety or conduct concern detected requiring formal human escalation.'
          : isConstructive
          ? 'Collaborative disagreement with mutual respect.'
          : `Observable tension or misalignment expressed in ${msgs.map((m) => m.id).join(', ')}.`
      ),
      persistence: makeDim(
        'persistence',
        'Persistence',
        isConstructive ? 0 : 1,
        isConstructive
          ? 'Resolved constructively within the same exchange.'
          : 'Newly surfaced in recent channel messages; duration still unfolding.'
      ),
      operational_impact: makeDim(
        'operational_impact',
        'Operational impact',
        hasSafetyRisk ? 4 : isConstructive ? 0 : baseScore,
        isConstructive
          ? 'Constructive trade-off supports deliverable quality.'
          : `Touches active ${channel} workflows and team coordination.`
      ),
      escalation_risk: makeDim(
        'escalation_risk',
        'Escalation risk',
        hasSafetyRisk ? 4 : isConstructive ? 0 : 2,
        hasSafetyRisk
          ? 'Cannot be handled through peer communication tips; requires human HR/leadership process.'
          : isConstructive
          ? 'Low escalation risk.'
          : 'Could deepen without timely clarification of expectations.'
      ),
      resolution_urgency: makeDim(
        'resolution_urgency',
        'Resolution urgency',
        hasSafetyRisk ? 4 : isConstructive ? 0 : 2,
        hasSafetyRisk
          ? 'Immediate human safety/HR review required.'
          : isConstructive
          ? 'Mediation not warranted.'
          : 'Worth clarifying gently in the next work window.'
      ),
    };

    const newConflict: ConflictAssessment = {
      id: newConflictId,
      title: hasSafetyRisk
        ? `Human Escalation Required (${channel})`
        : isConstructive
        ? `Constructive disagreement in ${channel}`
        : `Emerging coordination tension in ${channel}`,
      neutralDescription: hasSafetyRisk
        ? `Messages in ${channel} (${msgs.map((m) => m.id).join(', ')}) indicate potential harassment, discrimination, threats, or retaliation. Automated mediation is suspended in favor of direct human HR/leadership review.`
        : isConstructive
        ? `Participants in ${channel} exchanged differing viewpoints constructively and converged toward a practical next step.`
        : `Recent conversation in ${channel} (${msgs.map((m) => m.id).join(', ')}) surfaced competing expectations, workload pressure, or boundary strain.`,
      conflictType: isConstructive
        ? 'constructive_disagreement'
        : lower.includes('budget') || lower.includes('cost')
        ? 'resource_budget'
        : lower.includes('deadline') || lower.includes('priority')
        ? 'priority_deadline'
        : 'responsibility_workload',
      participantIds,
      projectIds: [projectId],
      detectedAt: msgs[0].timestamp,
      latestActivityAt: latestMsg.timestamp,
      supportingMessageIds: msgs.map((m) => m.id),
      supportingAtomIds: [newAtomId],
      underlyingFactors: hasSafetyRisk
        ? ['Potential workplace conduct or safety boundary breach requiring impartial human oversight.']
        : ['Newly emerging workflow friction detected in Discord; verify missing context before acting.'],
      dimensions,
      overallPriority: computeOverallPriorityFromDimensions(dimensions, isConstructive, hasSafetyRisk),
      priorityRationale: hasSafetyRisk
        ? 'Severe conduct/safety markers trigger mandatory human escalation.'
        : isConstructive
        ? 'Constructive disagreement—mediation is not warranted.'
        : 'Provisional assessment pending participant context.',
      isConstructiveNonConflict: isConstructive,
      escalationRequiredHumanProcess: hasSafetyRisk,
      escalationNotice: hasSafetyRisk
        ? 'This situation involves potential harassment, threats, discrimination, or retaliation. Automated peer mediation is inappropriate here—escalate immediately to designated leadership, HR, or an impartial human facilitator.'
        : undefined,
      resolutionStatus: isConstructive ? 'not_warranted' : 'detected',
      recommendedNextSteps: hasSafetyRisk
        ? ['Do not use automated Discord drafts; initiate confidential human HR/leadership safety protocol immediately.']
        : isConstructive
        ? ['No mediation needed.']
        : ['Invite participants to share optional private perspectives and confirm whether formal mediation is desired.'],
      perspectiveHypotheses: [],
      mediationPlanSteps: [],
    };

    conflicts.unshift(newConflict);
    conflictAtoms.unshift({
      id: newAtomId,
      conflictId: newConflictId,
      participantIds,
      projectIds: [projectId],
      entityIds: [],
      conflictType: newConflict.conflictType,
      observableStatement: latestMsg.content,
      sourceMessageIds: msgs.map((m) => m.id),
      timestamp: latestMsg.timestamp,
      epistemicStatus: 'explicit',
      uncertainty: 'Newly extracted from recent Discord messages; awaiting confirmation.',
      validity: 'active',
      resolutionStatus: newConflict.resolutionStatus,
      relatedAtomIds: [],
    });
  }

  return { conflicts, conflictAtoms };
}

/**
 * Implicit ACT Group Matrix conversational prompt generator (Demo mode fallback).
 * Asks 1-2 thoughtful questions at a time without mentioning "matrix", "quadrant", or clinical jargon.
 */
export function buildAdaptiveReflectionStep(
  conflict: ConflictAssessment,
  session: PrivateReflectionSession | undefined,
  participant: Participant,
  latestInput: string,
  action: 'start' | 'answer' | 'skip',
  state: OrganizationState
): {
  replyMessage: string;
  nextStage: PrivateReflectionSession['currentStage'];
  provisionalAtoms: Omit<ParticipantMediationAtom, 'id' | 'createdAt'>[];
} {
  const stage = session?.currentStage ?? 'notice_situation';
  const permittedPrefs = getPermittedConflictPreferences(state, [participant.id]);
  const prefHint = permittedPrefs[0]?.statement;

  if (action === 'start') {
    const contextNote = prefHint
      ? ` Given your stated working style (${prefHint}), feel free to note whether any boundary felt overlooked.`
      : '';
    return {
      replyMessage: `This space is private to you (${participant.shortName})—nothing leaves it unless you explicitly choose to share an item.\n\nLooking strictly at what unfolded around "${conflict.title}":\n1. From your vantage point, what specifically happened—and what concerns you most right now?\n2. What information might you still be missing about how the others are seeing it?${contextNote}`,
      nextStage: 'notice_situation',
      provisionalAtoms: [],
    };
  }

  // Extract provisional private atoms from participant's response (unconfirmed until user edits/confirms)
  const provisionalAtoms: Omit<ParticipantMediationAtom, 'id' | 'createdAt'>[] = [];
  const trimmed = latestInput.trim();
  if (action === 'answer' && trimmed) {
    const lower = trimmed.toLowerCase();
    let kind: ParticipantMediationAtomKind = 'concern';
    if (stage === 'clarify_values' || /\b(integrity|fair|respect|honest|quality|trust|care|depth|reliability|sustainability)\b/i.test(lower)) {
      kind = 'value';
    } else if (stage === 'notice_inner' || /\b(feel|frustrat|anxious|tired|defensive|overwhelmed|hesitant|tense)\b/i.test(lower)) {
      kind = 'thought_feeling';
    } else if (stage === 'committed_action' || /\b(want|outcome|agree|propose|commit|written|deadline|lock)\b/i.test(lower)) {
      kind = 'desired_outcome';
    }

    provisionalAtoms.push({
      conflictId: conflict.id,
      participantId: participant.id,
      atomKind: kind,
      statement: trimmed.length > 180 ? `${trimmed.slice(0, 177)}…` : trimmed,
      confirmedByParticipant: false,
      sharingPermission: 'private',
      sourceContext: `Private reflection (${stage.replace(/_/g, ' ')})`,
    });
  }

  const stageOrder: PrivateReflectionSession['currentStage'][] = [
    'notice_situation',
    'notice_inner',
    'clarify_values',
    'examine_workability',
    'committed_action',
  ];
  const idx = stageOrder.indexOf(stage);
  const nextStage = stageOrder[Math.min(idx + 1, stageOrder.length - 1)];

  if (nextStage === 'notice_inner') {
    return {
      replyMessage: `${action === 'skip' ? 'Skipped that question—no problem.' : 'Thank you for naming that clearly.'}\n\nIf you’d like to notice what is showing up internally (totally optional):\n1. What thoughts or feelings feel sharpest for you here—and what are you worried might happen if this pattern repeats?\n2. Do you notice an urge to defend yourself, pull back, or reply immediately?`,
      nextStage,
      provisionalAtoms,
    };
  }

  if (nextStage === 'clarify_values') {
    return {
      replyMessage: `Separating our enduring principles from immediate deliverables can clarify room to maneuver (for example, *editorial honesty* is a value you can hold across many formats, whereas *hitting Friday at 5pm* is a specific goal).\n\n1. What matters most to you in how you show up as a colleague here?\n2. What is genuinely non-negotiable for you, and what parts of the schedule or format feel negotiable?`,
      nextStage,
      provisionalAtoms,
    };
  }

  if (nextStage === 'examine_workability') {
    return {
      replyMessage: `Sometimes an immediate reaction brings brief relief—or a firm boundary protects sustainable work—while other responses gradually make collaboration harder.\n\n1. Looking at how everyone has been responding so far, what seems to be helping you move toward what you care about—and what seems to be keeping the team stuck?\n2. How might one of the other colleagues describe this same bottleneck?`,
      nextStage,
      provisionalAtoms,
    };
  }

  return {
    replyMessage: `Thank you. Thinking about the next small, workable step:\n1. What would a constructive outcome look like over the next 24–48 hours—both for the work and for how you work together?\n2. Feel free to review the captured notes on the right: edit or delete anything inaccurate, keep sensitive notes private, and mark only the items you want included in Shared Alignment.`,
    nextStage: 'committed_action',
    provisionalAtoms,
  };
}

export function buildReflectionSummary(
  conflict: ConflictAssessment,
  session: PrivateReflectionSession | undefined,
  participantAtoms: ParticipantMediationAtom[]
): string {
  const userTurns = (session?.turns ?? []).filter((t) => t.role === 'participant' && !t.skipped);
  const mine = participantAtoms.filter((a) => a.conflictId === conflict.id);
  const values = mine.filter((a) => a.atomKind === 'value').map((a) => a.statement);
  const concerns = mine.filter((a) => a.atomKind === 'concern').map((a) => a.statement);
  const desired = mine.filter((a) => a.atomKind === 'desired_outcome').map((a) => a.statement);

  const lines: string[] = [
    `Private Reflection Summary (${conflict.title}) — kept private unless you mark specific items shared:`,
  ];
  if (userTurns.length > 0) {
    lines.push(`• Reflected across ${userTurns.length} response${userTurns.length === 1 ? '' : 's'}.`);
  }
  if (values.length > 0) {
    lines.push(`• Core values noted: ${values.join('; ')}`);
  }
  if (concerns.length > 0) {
    lines.push(`• Specific concerns: ${concerns.join('; ')}`);
  }
  if (desired.length > 0) {
    lines.push(`• Desired workable outcome: ${desired.join('; ')}`);
  }
  if (values.length === 0 && concerns.length === 0 && desired.length === 0) {
    lines.push('• No specific items saved yet—add or confirm points below whenever ready.');
  }
  return lines.join('\n');
}

/**
 * Builds Shared Alignment strictly from explicitly shared, confirmed participant atoms
 * and permitted non-private organizational context. Never accesses private reflections.
 */
export function buildSharedAlignmentSynthesis(
  conflict: ConflictAssessment,
  state: OrganizationState
): SharedAlignmentSynthesis {
  const sharedAtoms = getSharedMediationAtoms(state.participantMediationAtoms, conflict.id);
  const privateCount = state.participantMediationAtoms.filter(
    (a) => a.conflictId === conflict.id && a.sharingPermission === 'private'
  ).length;
  const participatingSharedIds = Array.from(new Set(sharedAtoms.map((a) => a.participantId)));
  const permittedPrefs = getPermittedConflictPreferences(state, conflict.participantIds);

  const sharedValues = sharedAtoms
    .filter((a) => a.atomKind === 'value')
    .map((a) => {
      const name = state.participants.find((p) => p.id === a.participantId)?.shortName ?? a.participantId;
      return `${name}: ${a.statement}`;
    });

  const differingPriorities = sharedAtoms
    .filter((a) => a.atomKind === 'concern' || a.atomKind === 'desired_outcome')
    .map((a) => {
      const name = state.participants.find((p) => p.id === a.participantId)?.shortName ?? a.participantId;
      return `${name} (${a.atomKind.replace(/_/g, ' ')}): ${a.statement}`;
    });

  const practicalConstraints = [
    ...permittedPrefs
      .filter((p) => p.kind === 'firm_boundary' || p.kind === 'temporary_constraint' || p.importance === 'essential')
      .map((p) => {
        const name = state.participants.find((m) => m.id === p.participantId)?.shortName ?? p.participantId;
        return `${name} (${p.kind.replace(/_/g, ' ')}): ${p.statement}`;
      }),
    ...conflict.underlyingFactors.slice(0, 2),
  ];

  // Genuine conflicts of interest vs potential misunderstandings
  const isBudgetOrDeadline =
    conflict.conflictType === 'resource_budget' ||
    conflict.conflictType === 'priority_deadline' ||
    conflict.conflictType === 'editorial_standards';

  const potentialMisunderstandings = [
    conflict.perspectiveHypotheses.length > 0
      ? 'Participants may have interpreted urgent deadlines or channel pushback as disregard for quality or colleagues, when observable messages show competing operational pressures.'
      : 'Absent explicit criteria in writing, brief channel messages can leave collaborators guessing unspoken expectations.',
  ];

  const genuineConflictsOfInterest = isBudgetOrDeadline
    ? [
        conflict.id === 'CONF-ISSUE1'
          ? 'Genuine trade-off: preserving expanded prose depth takes either page space or revision time that directly competes with Friday’s fixed print/proofreading window.'
          : conflict.id === 'CONF-BUDGET'
          ? 'Genuine scarcity: the remaining $3,200 Q1 pool cannot simultaneously fund full bilingual stipends and 120gsm stock upgrades without external offset or scope split.'
          : 'Genuine capacity constraint: two fixed deadlines compete for the same contributor’s studio hours without additional bandwidth.',
      ]
    : ['Trade-off between central editorial assurance speed and autonomous team execution cadence.'];

  const mutuallyAcceptableArrangements =
    conflict.id === 'CONF-ISSUE1'
      ? [
          'Lock one concise written brief (word/page budget + audience framing) by EOD rather than holding an exclusionary 3pm call.',
          'Deliver critical editorial suggestions privately in doc margins before finalizing copy lock.',
          'Give Nina an explicit, non-moving copy-freeze timestamp protecting proofreading time.',
        ]
      : conflict.recommendedNextSteps.length > 0
      ? conflict.recommendedNextSteps
      : ['Document explicit decision ownership and timing asynchronously before taking further action.'];

  return {
    conflictId: conflict.id,
    generatedAt: new Date().toISOString(),
    participatingSharedIds,
    pendingPrivateCount: privateCount,
    sharedValuesAndObjectives:
      sharedValues.length > 0
        ? sharedValues
        : [
            'No participant has shared private values yet—once contributors mark items "Share to Shared Alignment", shared themes will appear here.',
          ],
    differingPerspectivesAndPriorities:
      differingPriorities.length > 0
        ? differingPriorities
        : conflict.perspectiveHypotheses.map(
            (h) => `${h.participantName} (tentative hypothesis): ${h.tentativePerspectiveHypothesis}`
          ),
    practicalConstraints,
    potentialMisunderstandings,
    genuineConflictsOfInterest,
    mutuallyAcceptableArrangements,
    note: 'Built exclusively from participant-confirmed shared items and permitted Work-with-Me preferences. Unshared private reflections are never included.',
  };
}

function buildGenericCounterfactuals(
  conflict: ConflictAssessment,
  state: OrganizationState
): MediationCounterfactualAction[] {
  const mkCap = (
    capacity: AdaptiveCapacity,
    rating: QualitativeRating,
    explanation: string
  ): MediationCapacityRating => ({
    capacity,
    rating,
    explanation,
    evidenceMessageIds: conflict.supportingMessageIds.slice(0, 2),
  });

  const permittedPrefs = getPermittedConflictPreferences(state, conflict.participantIds);
  const prefNote =
    permittedPrefs.length > 0
      ? `Checks against ${permittedPrefs.length} permitted Work-with-Me preference(s).`
      : 'No public Work-with-Me preferences documented; proceed with explicit consent check.';

  return [
    {
      id: `CF-${conflict.id}-BASE`,
      conflictId: conflict.id,
      title: 'Continue current communication pattern without explicit reset',
      categoryLabel: 'Baseline / inaction',
      isCurrentPatternBaseline: true,
      description: 'Leave roles, boundaries, or trade-offs implicit while pushing ahead on immediate tasks.',
      immediateConsequences: 'Avoids an immediate pause, but ambiguity persists in channel threads.',
      longerTermConsequences: 'Likely recurrence of stalled queues, duplicate work, or quiet disengagement.',
      relationshipAndWellBeingImpact: 'Places strain on whoever absorbs unstated trade-offs.',
      valuesAndWorkWithMeCompatibility: prefNote,
      uncertainties: ['Whether participants silently absorb friction or stall further.'],
      capacityEvaluations: [
        mkCap('coordination', 'negative', 'Leaves ambiguity in handoffs and ownership.'),
        mkCap('adaptability', 'negative', 'Repeats unresolved tension without learning.'),
        mkCap('robustness', 'negative', 'Increases risk of late deadline collision.'),
        mkCap('acquisition', 'uncertain', 'Misses opportunity to clarify missing constraints.'),
      ],
      recommendedMessageDraftIds: [],
    },
    {
      id: `CF-${conflict.id}-ASYNC`,
      conflictId: conflict.id,
      title: 'Clarify scope, decision authority & trade-offs asynchronously in writing',
      categoryLabel: 'Written clarification & boundary respect',
      description:
        'Send a brief written summary noting shared goals, naming exact constraints, and proposing a concrete deadline or priority order.',
      immediateConsequences: 'Creates a single reference everyone can review without scheduling disruption.',
      longerTermConsequences: 'Establishes durable decision memory and reduces recurring misunderstandings.',
      relationshipAndWellBeingImpact: 'Lowers friction by validating constraints without blame.',
      valuesAndWorkWithMeCompatibility: `Aligns with async and concise communication preferences. ${prefNote}`,
      uncertainties: ['May need 1–2 quick follow-up checks to verify edge cases.'],
      capacityEvaluations: [
        mkCap('coordination', 'positive', 'Clarifies who owns the next step and by when.'),
        mkCap('adaptability', 'positive', 'Turns ad-hoc tension into an explicit workflow adjustment.'),
        mkCap('robustness', 'positive', 'Protects team bandwidth by setting realistic bounds.'),
        mkCap('acquisition', 'positive', 'Records constraints cleanly in organizational memory.'),
      ],
      recommendedMessageDraftIds: [`DRAFT-${conflict.id}-01`],
    },
    {
      id: `CF-${conflict.id}-RENEGOTIATE`,
      conflictId: conflict.id,
      title: 'Renegotiate timeline / workload or hold a brief facilitated check-in',
      categoryLabel: 'Scope & workload adjustment',
      description:
        'Propose pausing a competing deliverable, redistributing work modularly, or inviting an impartial human facilitator if trade-offs remain stuck.',
      immediateConsequences: 'Surfaces real resource trade-offs explicitly rather than forcing hidden overtime.',
      longerTermConsequences: 'Improves workload fairness and psychological safety.',
      relationshipAndWellBeingImpact: 'Protects firm working-hour boundaries and shared trust.',
      valuesAndWorkWithMeCompatibility: prefNote,
      uncertainties: ['Requires stakeholder agreement on which lower-priority deliverable moves.'],
      capacityEvaluations: [
        mkCap('coordination', 'positive', 'Explicitly rebalances load across contributors.'),
        mkCap('adaptability', 'positive', 'Adapts schedule realistically to constraint signals.'),
        mkCap('robustness', 'positive', 'Prevents single-point burnout under tight deadlines.'),
        mkCap('acquisition', 'neutral', 'Surfaces true capacity limits for future planning.'),
      ],
      recommendedMessageDraftIds: [`DRAFT-${conflict.id}-02`],
    },
  ];
}

export function getCounterfactualsForConflict(
  conflict: ConflictAssessment,
  state: OrganizationState
): MediationCounterfactualAction[] {
  const existing = state.conflictCounterfactuals[conflict.id];
  if (existing && existing.length > 0) return existing;
  return buildGenericCounterfactuals(conflict, state);
}

export function getDraftsForConflict(
  conflict: ConflictAssessment,
  state: OrganizationState
): EditableDiscordDraft[] {
  const existing = state.conflictMessageDrafts.filter((d) => d.conflictId === conflict.id);
  if (existing.length >= 3) return existing;

  const senderId = conflict.participantIds[0] ?? 'sam';
  const sender = state.participants.find((p) => p.id === senderId);
  const channel =
    state.messages.find((m) => conflict.supportingMessageIds.includes(m.id))?.channel ?? '#analogue-press';
  const names = conflict.participantIds
    .map((id) => state.participants.find((p) => p.id === id)?.shortName ?? id)
    .join(', ');

  const defaults: EditableDiscordDraft[] = [
    {
      id: `DRAFT-${conflict.id}-01`,
      conflictId: conflict.id,
      senderId,
      targetChannel: channel,
      recipientLabel: `${names} (${channel})`,
      toneLabel: 'Collaborative · Shared goals & clear question',
      text: `I want to make sure we protect both quality and realistic bandwidth on ${conflict.title.toLowerCase()}. Rather than letting expectations stay implicit, could we confirm in writing by today which single priority leads first and who owns the next handoff?`,
      originalText: `I want to make sure we protect both quality and realistic bandwidth on ${conflict.title.toLowerCase()}. Rather than letting expectations stay implicit, could we confirm in writing by today which single priority leads first and who owns the next handoff?`,
      groundedInValues: ['Shared clarity', 'Sustainable pacing'],
      respectedPreferences: getPermittedConflictPreferences(state, conflict.participantIds)
        .slice(0, 2)
        .map((p) => `${p.id}: ${p.statement}`),
      savedAsDraft: false,
      updatedAt: new Date().toISOString(),
    },
    {
      id: `DRAFT-${conflict.id}-02`,
      conflictId: conflict.id,
      senderId,
      targetChannel: channel,
      recipientLabel: `${names} (Direct 1-on-1 or thread)`,
      toneLabel: 'Direct · Concise boundary & options',
      text: `Quick check so nothing collides this week: right now ${conflict.recommendedNextSteps[0] ?? 'we need an explicit priority order'}. Can we pick option A (freeze current scope now) or option B (shift the secondary deadline by 48 hours) before 16:00?`,
      originalText: `Quick check so nothing collides this week: right now ${conflict.recommendedNextSteps[0] ?? 'we need an explicit priority order'}. Can we pick option A (freeze current scope now) or option B (shift the secondary deadline by 48 hours) before 16:00?`,
      groundedInValues: ['Explicit trade-offs', 'Respecting boundaries'],
      respectedPreferences: [],
      savedAsDraft: false,
      updatedAt: new Date().toISOString(),
    },
    {
      id: `DRAFT-${conflict.id}-03`,
      conflictId: conflict.id,
      senderId,
      targetChannel: channel,
      recipientLabel: `${sender?.shortName ?? 'Team'} alignment check`,
      toneLabel: 'Acknowledging · Written confirmation',
      text: `Appreciate everyone flagging the constraints early. To make sure we're working off the same brief, here is what I see locked vs still open—let me know if I missed anything critical before we finalize.`,
      originalText: `Appreciate everyone flagging the constraints early. To make sure we're working off the same brief, here is what I see locked vs still open—let me know if I missed anything critical before we finalize.`,
      groundedInValues: ['Transparency', 'Mutual respect'],
      respectedPreferences: [],
      savedAsDraft: false,
      updatedAt: new Date().toISOString(),
    },
  ];

  const merged = [...existing];
  for (const d of defaults) {
    if (!merged.some((x) => x.id === d.id)) merged.push(d);
  }
  return merged;
}

export function transformDiscordDraft(
  draft: EditableDiscordDraft,
  mode: 'concise' | 'direct' | 'collaborative' | 'regenerate' | 'preview_consequences',
  conflict: ConflictAssessment,
  state: OrganizationState
): Partial<EditableDiscordDraft> {
  const permitted = getPermittedConflictPreferences(state, conflict.participantIds);
  const boundaryNote = permitted.find((p) => p.kind === 'firm_boundary');

  if (mode === 'concise') {
    const sentences = draft.text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const concise =
      sentences.length > 2
        ? `${sentences[0]} ${sentences[sentences.length - 1]}`
        : draft.text.replace(/Rather than [^,]+,\s*/i, '').replace(/honestly\s*/i, '').trim();
    return {
      text: concise,
      toneLabel: 'Concise · Scannable async ask',
      updatedAt: new Date().toISOString(),
    };
  }

  if (mode === 'direct') {
    return {
      text:
        conflict.id === 'CONF-ISSUE1'
          ? 'To protect Friday’s printer slot and the essay’s argument, let’s skip the 3pm call. Please confirm in writing by 17:00 which structural standard is locked and when Nina receives frozen copy.'
          : `To keep this unblocked: can we decide in writing by EOD on ${conflict.recommendedNextSteps[0]?.toLowerCase() ?? 'the priority sequence and owner'}? Once confirmed, we can lock execution cleanly.`,
      toneLabel: 'Direct · Decision-focused',
      updatedAt: new Date().toISOString(),
    };
  }

  if (mode === 'collaborative') {
    return {
      text:
        conflict.id === 'CONF-ISSUE1'
          ? "I value both the analytical integrity we're aiming for and keeping Nina's layout and proofreading window sustainable. Instead of squeezing into a 3pm call, could we align asynchronously on the exact 3–4 structural points needed by EOD and lock the copy window for Nina?"
          : `I appreciate the constraints everyone is balancing on ${conflict.title.toLowerCase()}. What feels like the cleanest written arrangement today that protects both our standards and each person’s workload?`,
      toneLabel: 'Collaborative · Mutual care & shared goals',
      updatedAt: new Date().toISOString(),
    };
  }

  if (mode === 'regenerate') {
    const altVersion =
      draft.text === draft.originalText
        ? `Quick async check so no one is left guessing: what matters most here is keeping quality intact without late rework. Could we confirm the exact lock criteria in one short note today so everyone can plan cleanly?`
        : draft.originalText;
    return {
      text: altVersion,
      toneLabel: 'Alternate phrasing · Non-accusatory',
      updatedAt: new Date().toISOString(),
    };
  }

  // preview_consequences
  const previewLines = [
    `Predicted immediate effect: Clarifies expectations asynchronously in ${draft.targetChannel} without putting colleagues on the spot in a public debate or unscheduled call.`,
    boundaryNote
      ? `Work-with-Me compatibility: Respects documented constraint (${boundaryNote.statement}).`
      : 'Work-with-Me compatibility: Uses neutral, non-accusatory phrasing compatible with async review.',
    `Caution / check: Verify that recipients see the exact time cutoff clearly and that no private reflection details were pasted manually.`,
  ];
  return {
    previewConsequencesText: previewLines.join(' '),
    updatedAt: new Date().toISOString(),
  };
}
