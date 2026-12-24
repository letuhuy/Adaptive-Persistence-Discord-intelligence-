import {
  AdaptiveCapacity,
  AdvisorActionRequest,
  AdvisorAlternative,
  AdvisorAnalysisResult,
  AdvisorCapacityEvaluation,
  AdvisorComparisonRow,
  AdvisorFollowupMessage,
  AdvisorMemberImpact,
  CapacityWeights,
  OrganizationState,
  PreferenceAtom,
  PreferenceKind,
  QualitativeRating,
  WellBeingEstimateLevel,
  WorkWithMeProfile,
  WorkWithMeSectionKey,
  WorkWithMeTemplateData,
} from '../types/organization';
import { isTaskEffectivelyBlocked } from './diagnosticEngine';

export const DEFAULT_CAPACITY_WEIGHTS: CapacityWeights = {
  coordination: 1,
  adaptability: 1,
  robustness: 1,
  acquisition: 1,
};

/**
 * Strictly filters Preference Atoms permitted for Advisor reasoning:
 * - Participant profile must be enabled (voluntary participation)
 * - Sharing permission MUST be 'advisor_permitted' (strictly excludes 'private' and 'team_visible')
 * - Must be confirmed or edited by the owner ('unconfirmed' or 'rejected' are excluded)
 * - Must be active or temporary (non-expired, non-withdrawn)
 */
export function getAdvisorPermittedPreferences(
  preferenceAtoms: PreferenceAtom[],
  profiles: WorkWithMeProfile[],
  participantId?: string
): PreferenceAtom[] {
  const enabledIds = new Set(profiles.filter((p) => p.enabled).map((p) => p.participantId));
  return preferenceAtoms.filter((atom) => {
    if (participantId && atom.participantId !== participantId) return false;
    if (!enabledIds.has(atom.participantId)) return false;
    if (atom.sharingPermission !== 'advisor_permitted') return false;
    if (atom.validity === 'withdrawn' || atom.validity === 'expired') return false;
    if (atom.confirmationStatus !== 'confirmed' && atom.confirmationStatus !== 'edited') {
      return false;
    }
    return true;
  });
}

/**
 * Filters Preference Atoms visible to colleagues in Team Views (strictly excludes 'private').
 */
export function getTeamVisiblePreferences(
  preferenceAtoms: PreferenceAtom[],
  participantId?: string
): PreferenceAtom[] {
  return preferenceAtoms.filter((atom) => {
    if (participantId && atom.participantId !== participantId) return false;
    if (atom.sharingPermission === 'private') return false;
    if (atom.validity === 'withdrawn') return false;
    return true;
  });
}

/**
 * Extracts unconfirmed Preference Atom candidates from Work-with-Me text and template fields
 * for explicit user review before any recommendation is allowed to reference them.
 */
export function extractPreferencesDeterministic(
  profile: WorkWithMeProfile
): PreferenceAtom[] {
  const candidates: PreferenceAtom[] = [];
  const now = new Date().toISOString();
  const docTitle = profile.documentTitle || 'Work-with-Me Document';
  const perm =
    profile.defaultSharingPermission === 'private'
      ? 'team_visible'
      : profile.defaultSharingPermission;

  const pushCandidate = (
    category: WorkWithMeSectionKey,
    statement: string,
    sourcePassage: string,
    suggestedContext: string
  ) => {
    const clean = statement.trim();
    if (!clean || clean.length < 8) return;
    // Duplicate check against candidates already added
    if (candidates.some((c) => c.statement.toLowerCase() === clean.toLowerCase())) return;
    const lower = clean.toLowerCase();
    const isBoundary =
      lower.includes('never') ||
      lower.includes('firm boundary') ||
      lower.includes('offline') ||
      lower.includes('cannot') ||
      lower.includes('no overnight') ||
      lower.includes('must be private');
    const isTemp =
      lower.includes('temporary') ||
      lower.includes('this week') ||
      lower.includes('through dec');

    candidates.push({
      id: `PREF-${profile.participantId.toUpperCase()}-EXT-${candidates.length + 1}-${Date.now().toString(36).slice(-4)}`,
      participantId: profile.participantId,
      category,
      kind: 'unconfirmed_ai_interpretation',
      statement: clean.endsWith('.') ? clean : `${clean}.`,
      context:
        suggestedContext +
        (isBoundary
          ? ' (Detected boundary wording — please verify whether this is a firm boundary or flexible preference.)'
          : isTemp
          ? ' (Detected time-bound wording — please verify expiration or scope.)'
          : ''),
      importance: isBoundary ? 'essential' : 'medium',
      conditions: 'Extracted from uploaded/written document — verify conditions before confirming',
      sourceDocumentTitle: docTitle,
      sourcePassage: sourcePassage.slice(0, 220),
      createdAt: now,
      lastConfirmedAt: null,
      sharingPermission: perm,
      validity: isTemp ? 'temporary' : 'active',
      confirmationStatus: 'unconfirmed',
    });
  };

  // 1. Parse sentences/bullets from rawDocumentText
  if (profile.rawDocumentText.trim()) {
    const lines = profile.rawDocumentText
      .split(/\n+/)
      .map((l) => l.replace(/^[-*•#>\s]+/, '').trim())
      .filter((l) => l.length > 18 && !l.startsWith('Work-with-Me') && !l.startsWith('How to Work'));

    let currentCategory: WorkWithMeSectionKey = 'communication';
    for (const line of lines) {
      const l = line.toLowerCase();
      if (l.includes('communication') && line.length < 48) {
        currentCategory = 'communication';
        continue;
      }
      if ((l.includes('task') || l.includes('priorit') || l.includes('deadline')) && line.length < 48) {
        currentCategory = 'task_management';
        continue;
      }
      if ((l.includes('collaborat') || l.includes('delegat')) && line.length < 48) {
        currentCategory = 'collaboration';
        continue;
      }
      if ((l.includes('feedback') || l.includes('disagree')) && line.length < 48) {
        currentCategory = 'feedback';
        continue;
      }
      if ((l.includes('working condition') || l.includes('boundar') || l.includes('well-being')) && line.length < 48) {
        currentCategory = 'working_conditions';
        continue;
      }
      if ((l.includes('strength') || l.includes('development')) && line.length < 48) {
        currentCategory = 'strengths_development';
        continue;
      }

      // Infer section from keywords when prose is unheaded
      let inferredCat = currentCategory;
      if (l.includes('feedback') || l.includes('criticism') || l.includes('1-on-1') || l.includes('private')) {
        inferredCat = 'feedback';
      } else if (l.includes('weekend') || l.includes('evening') || l.includes('offline') || l.includes('hours') || l.includes('stress') || l.includes('overnight')) {
        inferredCat = 'working_conditions';
      } else if (l.includes('deadline') || l.includes('notice') || l.includes('priorit') || l.includes('autonomy')) {
        inferredCat = 'task_management';
      } else if (l.includes('channel') || l.includes('async') || l.includes('discord') || l.includes('concise')) {
        inferredCat = 'communication';
      }

      const sentences = line.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length >= 22);
      for (const s of sentences.slice(0, 2)) {
        pushCandidate(
          inferredCat,
          s,
          line,
          'AI interpretation extracted from document prose; review and confirm accuracy.'
        );
      }
    }
  }

  // 2. Also parse structured templateData fields if filled
  const t: WorkWithMeTemplateData = profile.templateData ?? {};
  const mapSection = (
    cat: WorkWithMeSectionKey,
    obj: Record<string, string | undefined> | undefined,
    labelPrefix: string
  ) => {
    if (!obj) return;
    for (const [k, val] of Object.entries(obj)) {
      if (val && val.trim().length >= 6) {
        pushCandidate(
          cat,
          `${labelPrefix} (${k.replace(/([A-Z])/g, ' $1').toLowerCase()}): ${val.trim()}`,
          val.trim(),
          'Extracted from guided questionnaire response.'
        );
      }
    }
  };

  mapSection('communication', t.communication, 'Communication');
  mapSection('task_management', t.taskManagement, 'Task management');
  mapSection('collaboration', t.collaboration, 'Collaboration');
  mapSection('feedback', t.feedback, 'Feedback');
  mapSection('working_conditions', t.workingConditions, 'Working conditions');
  mapSection('strengths_development', t.strengthsDevelopment, 'Strengths & development');

  return candidates.slice(0, 10);
}

const RATING_SCORE: Record<QualitativeRating, number> = {
  positive: 1,
  neutral: 0,
  uncertain: 0,
  negative: -1,
};

export function computeHeuristicApScore(
  ratings: Record<AdaptiveCapacity, QualitativeRating>,
  weights: CapacityWeights,
  forceInsufficient = false
): number | null {
  if (forceInsufficient) return null;
  const uncertainCount = (Object.values(ratings) as QualitativeRating[]).filter(
    (r) => r === 'uncertain'
  ).length;
  if (uncertainCount >= 2) return null;

  const totalW =
    weights.coordination + weights.adaptability + weights.robustness + weights.acquisition;
  if (totalW <= 0) return 0;

  const weighted =
    weights.coordination * RATING_SCORE[ratings.coordination] +
    weights.adaptability * RATING_SCORE[ratings.adaptability] +
    weights.robustness * RATING_SCORE[ratings.robustness] +
    weights.acquisition * RATING_SCORE[ratings.acquisition];

  return Number((weighted / totalW).toFixed(2));
}

export function recomputeAdvisorWeights(
  analysis: AdvisorAnalysisResult,
  newWeights: CapacityWeights
): AdvisorAnalysisResult {
  const originalRatings: Record<AdaptiveCapacity, QualitativeRating> = {
    coordination:
      analysis.originalCapacityEvaluations.find((c) => c.capacity === 'coordination')?.rating ??
      'uncertain',
    adaptability:
      analysis.originalCapacityEvaluations.find((c) => c.capacity === 'adaptability')?.rating ??
      'uncertain',
    robustness:
      analysis.originalCapacityEvaluations.find((c) => c.capacity === 'robustness')?.rating ??
      'uncertain',
    acquisition:
      analysis.originalCapacityEvaluations.find((c) => c.capacity === 'acquisition')?.rating ??
      'uncertain',
  };

  const updatedAlts = analysis.alternatives.map((alt) => ({
    ...alt,
    heuristicApScore: computeHeuristicApScore(
      alt.capacityRatings,
      newWeights,
      analysis.insufficientEvidenceToRank
    ),
  }));

  const originalAdverse = analysis.originalMemberImpacts.some(
    (m) => m.estimatedEffect === 'likely_adverse' || m.estimatedEffect === 'possibly_adverse'
  );

  const originalRow: AdvisorComparisonRow = {
    optionId: 'original',
    label: 'Original Proposed Action',
    isOriginal: true,
    ...originalRatings,
    memberWellBeing: analysis.originalMemberImpacts.some((m) => m.estimatedEffect === 'likely_adverse')
      ? 'negative'
      : analysis.originalMemberImpacts.some((m) => m.estimatedEffect === 'possibly_adverse')
      ? 'negative'
      : analysis.originalMemberImpacts.some((m) => m.estimatedEffect === 'likely_beneficial')
      ? 'positive'
      : 'neutral',
    objectiveAchievement:
      analysis.comparisonRows.find((r) => r.isOriginal)?.objectiveAchievement ?? 'neutral',
    heuristicApScore: computeHeuristicApScore(
      originalRatings,
      newWeights,
      analysis.insufficientEvidenceToRank
    ),
    hasSubstantialIndividualAdverseEffect: originalAdverse,
    adverseEffectSummary: analysis.comparisonRows.find((r) => r.isOriginal)?.adverseEffectSummary,
  };

  const altRows: AdvisorComparisonRow[] = updatedAlts.map((alt) => ({
    optionId: alt.id,
    label: alt.title,
    isOriginal: false,
    coordination: alt.capacityRatings.coordination,
    adaptability: alt.capacityRatings.adaptability,
    robustness: alt.capacityRatings.robustness,
    acquisition: alt.capacityRatings.acquisition,
    memberWellBeing: alt.memberWellBeingRating,
    objectiveAchievement: alt.objectiveAchievementRating,
    heuristicApScore: alt.heuristicApScore,
    hasSubstantialIndividualAdverseEffect: alt.hasSubstantialIndividualAdverseEffect,
    adverseEffectSummary: alt.adverseEffectWarning,
  }));

  return {
    ...analysis,
    weights: newWeights,
    alternatives: updatedAlts,
    comparisonRows: [originalRow, ...altRows],
  };
}

function deriveMemberImpactScoreSummary(impacts: AdvisorMemberImpact[]): QualitativeRating {
  if (impacts.some((m) => m.estimatedEffect === 'likely_adverse')) return 'negative';
  if (impacts.every((m) => m.estimatedEffect === 'insufficient_information')) return 'uncertain';
  if (impacts.some((m) => m.estimatedEffect === 'possibly_adverse')) return 'negative';
  if (impacts.some((m) => m.estimatedEffect === 'likely_beneficial' || m.estimatedEffect === 'possibly_beneficial')) {
    return 'positive';
  }
  return 'neutral';
}

export function runDemoAdvisorAnalysis(
  request: AdvisorActionRequest,
  state: OrganizationState,
  weights: CapacityWeights = DEFAULT_CAPACITY_WEIGHTS,
  scenarioId?: string
): AdvisorAnalysisResult {
  const permittedPrefs = getAdvisorPermittedPreferences(
    state.preferenceAtoms,
    state.workWithMeProfiles
  );
  const participantMap = new Map(state.participants.map((p) => [p.id, p]));
  const profileMap = new Map(state.workWithMeProfiles.map((p) => [p.participantId, p]));

  const textLower = request.proposedAction.toLowerCase();
  const inferredRecipients = new Set<string>(request.intendedRecipients);
  if (inferredRecipients.size === 0) {
    for (const p of state.participants) {
      if (
        textLower.includes(p.shortName.toLowerCase()) ||
        textLower.includes(p.name.toLowerCase())
      ) {
        inferredRecipients.add(p.id);
      }
    }
  }
  const primaryRecipientId = Array.from(inferredRecipients)[0] ?? 'sam';
  const primaryRecipient = participantMap.get(primaryRecipientId) ?? state.participants[0];

  // Live workload inspection per member
  const openTasksFor = (pid: string) =>
    state.tasks.filter(
      (t) =>
        t.status !== 'completed' &&
        (t.confirmedOwnerId === pid || t.approvalRequiredById === pid)
    );
  const blockedTasksFor = (pid: string) =>
    openTasksFor(pid).filter((t) => isTaskEffectivelyBlocked(t, state.tasks));

  const primaryTasks = openTasksFor(primaryRecipientId);
  const primaryPrefs = permittedPrefs.filter((a) => a.participantId === primaryRecipientId);
  const primaryProfile = profileMap.get(primaryRecipientId);

  const isUrgentTomorrow =
    request.urgency === 'urgent' ||
    textLower.includes('tomorrow') ||
    textLower.includes('tonight') ||
    textLower.includes('asap');
  const isGraphicsOrSocial =
    textLower.includes('graphic') ||
    textLower.includes('social') ||
    textLower.includes('teaser') ||
    textLower.includes('launch');
  const isFeedbackScenario =
    scenarioId === 'scen_difficult_feedback' ||
    (textLower.includes('weak') || textLower.includes('hash out') || textLower.includes('feedback') || textLower.includes('critique'));
  const isDeadlinePull =
    scenarioId === 'scen_deadline_shift' ||
    textLower.includes('earlier') ||
    textLower.includes('pull') ||
    textLower.includes('dec 20');
  const isDelegateApproval =
    scenarioId === 'scen_delegate_approval' ||
    (textLower.includes('delegate') && textLower.includes('approval'));
  const isAssignAnalytics =
    scenarioId === 'scen_assign_task' ||
    (primaryRecipientId === 'julian' && (textLower.includes('analytics') || textLower.includes('pull') || textLower.includes('stats')));
  const isCompetingPriorities =
    scenarioId === 'scen_competing_priorities' ||
    (textLower.includes('overtime') && textLower.includes('grid'));
  const isMandatoryStandup =
    scenarioId === 'scen_new_procedure' ||
    textLower.includes('standup') ||
    textLower.includes('mandatory') ||
    textLower.includes('every morning');

  // Identify project(s) in scope
  const relevantProject =
    request.relevantProjectId !== 'none'
      ? state.projects.find((p) => p.id === request.relevantProjectId)
      : undefined;
  const projectsInScope = (relevantProject ? [relevantProject] : state.projects.slice(0, 2)).map((p) => {
    const pTasks = state.tasks.filter((t) => t.projectId === p.id && t.status !== 'completed');
    const pBlocked = pTasks.filter((t) => isTaskEffectivelyBlocked(t, state.tasks));
    return {
      id: p.id,
      name: p.name,
      statusSummary: `${pTasks.length} open task(s), ${pBlocked.length} blocked · Next milestone: ${p.nextMilestoneLabel} (${p.nextMilestoneDate})`,
    };
  });

  // Collect relevant active commitments & blockers
  const activeCommitmentsAndDeadlines = state.tasks
    .filter(
      (t) =>
        t.status !== 'completed' &&
        (inferredRecipients.has(t.confirmedOwnerId ?? '') ||
          inferredRecipients.has(t.approvalRequiredById ?? '') ||
          t.projectId === request.relevantProjectId ||
          t.confirmedOwnerId === 'nadia' ||
          t.confirmedOwnerId === 'devon')
    )
    .slice(0, 6)
    .map(
      (t) =>
        `${t.title} (${participantMap.get(t.confirmedOwnerId ?? '')?.shortName ?? 'Unconfirmed'}, due ${t.deadline ?? 'TBD'}, status: ${t.status.replace('_', ' ')})`
    );

  const dependenciesAndBlockers = state.tasks
    .filter((t) => t.status !== 'completed' && (t.blockedReason || t.missingResources.length > 0))
    .slice(0, 5)
    .map((t) => `${t.title}: ${t.blockedReason || t.missingResources.join(', ')}`);

  const governanceConstraints = state.decisions
    .filter((d) => d.category === 'rule' || d.category === 'proposal' || d.status === 'unresolved')
    .slice(0, 4)
    .map((d) => `[${d.id} · ${d.status}] ${d.title}`);

  // Determine relevant permitted preferences across impacted team members
  const involvedIds = new Set<string>([...inferredRecipients]);
  if (isGraphicsOrSocial) {
    involvedIds.add('sam');
    involvedIds.add('devon');
    involvedIds.add('nadia');
  }
  const relevantPrefAtoms = permittedPrefs.filter((a) => involvedIds.has(a.participantId));
  const referencedPrefsOut = relevantPrefAtoms.map((a) => ({
    atomId: a.id,
    participantId: a.participantId,
    participantName: participantMap.get(a.participantId)?.name ?? a.participantId,
    kind: a.kind,
    statement: a.statement,
  }));

  const buildEvidenceList = (pid: string, msgIds: string[]) => {
    const out: AdvisorMemberImpact['evidenceSources'] = [];
    for (const mid of msgIds.slice(0, 3)) {
      out.push({ type: 'discord', refId: mid, label: `Discord ${mid}` });
    }
    for (const a of permittedPrefs.filter((p) => p.participantId === pid).slice(0, 2)) {
      out.push({ type: 'preference_atom', refId: a.id, label: `Pref ${a.id}` });
    }
    const ts = profileMap.get(pid)?.temporaryStatus;
    if (ts?.active) {
      out.push({ type: 'temporary_status', refId: pid, label: `Temp status (${ts.workloadAdjustment})` });
    }
    return out;
  };

  // CASE A: Launch graphics urgent tomorrow morning (Matches Example Demonstration & dynamically respects recipient/workload!)
  if (isGraphicsOrSocial && isUrgentTomorrow && !isDelegateApproval) {
    const samDevDone = state.tasks.find((t) => t.id === 'task_essay4_dev')?.status === 'completed';
    const teaserDone = state.tasks.find((t) => t.id === 'task_teaser_cards')?.status === 'completed';
    const socialRuleDelegated =
      state.simulationApplied || state.decisions.find((d) => d.id === 'DEC-004')?.status === 'accepted';
    const samEveningPref = permittedPrefs.find((p) => p.id === 'PREF-SAM-01');
    const nadiaBoundaryPref = permittedPrefs.find((p) => p.id === 'PREF-NAD-01');
    const devonCapPref = permittedPrefs.find((p) => p.id === 'PREF-DEV-02');

    // Member impacts change dynamically depending on WHO the user directed this urgent ask to (Sam vs Nadia vs Devon)!
    const directImpact: AdvisorMemberImpact =
      primaryRecipientId === 'nadia'
        ? {
            participantId: 'nadia',
            participantName: 'Nadia Chen',
            involvementRole: 'direct',
            estimatedEffect: nadiaBoundaryPref ? 'likely_adverse' : 'possibly_adverse',
            affectedDimensions: [
              'Workload and time pressure',
              'Predictability and recovery time',
              'Clarity of expectations',
            ],
            explanation: `Nadia already holds competing Dec 21–22 layout commitments (Issue 14 grid + Annual Report) with ${openTasksFor('nadia').length} active tasks.${nadiaBoundaryPref ? ' Her confirmed Work-with-Me firm boundary explicitly rejects unplanned overnight or next-morning visual turnarounds.' : ' No overnight firm boundary is active in her advisor-permitted preferences, though live layout congestion remains severe.'}`,
            uncertaintyNotes: 'Exact hours spent so far on Annual Report spreads are not logged in Discord.',
            evidenceSources: buildEvidenceList('nadia', ['MSG-022', 'MSG-023']),
          }
        : primaryRecipientId === 'devon'
        ? {
            participantId: 'devon',
            participantName: 'Devon Okafor',
            involvementRole: 'direct',
            estimatedEffect: teaserDone ? 'possibly_beneficial' : 'possibly_adverse',
            affectedDimensions: [
              'Autonomy and agency',
              'Clarity of expectations',
              'Workload and time pressure',
            ],
            explanation: devonCapPref
              ? `Devon handles template-based social cards directly (PREF-DEV-02), so routing execution to Devon fits role strengths. However, ${socialRuleDelegated ? 'while social approval has been delegated' : 'under MSG-013/MSG-025 Sam still holds approval over captions/graphics'} and Essays 3 & 4 pull-quotes remain incomplete.`
              : `Devon owns social distribution, but overnight turnaround depends on unblocked Essay 3/4 quotes and approval rules.`,
            uncertaintyNotes: 'Uncertain how many teaser variants beyond the 4 completed cards are expected by tomorrow morning.',
            evidenceSources: buildEvidenceList('devon', ['MSG-024', 'MSG-025']),
          }
        : {
            participantId: 'sam',
            participantName: 'Samira Patel',
            involvementRole: 'direct',
            estimatedEffect: samEveningPref ? 'likely_adverse' : 'possibly_adverse',
            affectedDimensions: [
              'Workload and time pressure',
              'Predictability and recovery time',
              'Manageability of cognitive and emotional demands',
            ],
            explanation: `Requesting finished social graphics by tomorrow morning targets Managing Editor Sam, who ${samDevDone ? 'cleared Essay 4 dev pass' : 'still holds Essay 4 developmental edits blocking Claire [MSG-006, MSG-007]'} and acts as approver on ${openTasksFor('sam').length} active items.${samEveningPref ? ' Her confirmed boundary protects evenings after 18:30 (PREF-SAM-01) and requests 24–48h notice (PREF-SAM-03).' : ' (Sam’s evening boundary is currently not advisor-permitted/active, so impact stems primarily from live editorial workload.)'}`,
            uncertaintyNotes: 'Whether "social media graphics" refers to approving Devon’s 4 existing teaser cards or designing net-new launch kit artwork.',
            evidenceSources: buildEvidenceList('sam', ['MSG-006', 'MSG-013', 'MSG-025']),
          };

    const indirectImpacts: AdvisorMemberImpact[] = [];
    if (primaryRecipientId !== 'nadia') {
      indirectImpacts.push({
        participantId: 'nadia',
        participantName: 'Nadia Chen',
        involvementRole: 'indirect',
        estimatedEffect: 'possibly_adverse',
        affectedDimensions: ['Workload and time pressure', 'Fairness of allocation'],
        explanation:
          'If Sam delegates graphic creation onto Nadia overnight, it collides directly with Nadia’s Dec 21 Issue 14 grid and Dec 21/22 Annual Report deadlines [MSG-023] and violates her overnight boundary.',
        uncertaintyNotes: 'Depends on whether Sam asks Nadia or uses Devon’s already-drafted cards.',
        evidenceSources: buildEvidenceList('nadia', ['MSG-022', 'MSG-023']),
      });
    }
    if (primaryRecipientId !== 'devon') {
      indirectImpacts.push({
        participantId: 'devon',
        participantName: 'Devon Okafor',
        involvementRole: 'indirect',
        estimatedEffect: 'possibly_adverse',
        affectedDimensions: ['Autonomy and agency', 'Clarity of expectations'],
        explanation:
          'Bypassing Distribution to ask Sam directly for social graphics reinforces the exact approval bottleneck Devon flagged in MSG-025/026.',
        uncertaintyNotes: 'Devon already drafted 4 teaser cards three days ago that may meet launch needs.',
        evidenceSources: buildEvidenceList('devon', ['MSG-024', 'MSG-025', 'MSG-026']),
      });
    }
    indirectImpacts.push({
      participantId: 'claire',
      participantName: 'Claire Lindqvist',
      involvementRole: 'indirect',
      estimatedEffect: samDevDone ? 'no_clear_effect' : 'possibly_adverse',
      affectedDimensions: ['Predictability and recovery time', 'Workload and time pressure'],
      explanation: samDevDone
        ? 'Claire’s Essay 4 copy edit is unblocked, so Sam absorbing social tasks tomorrow morning does not stall Claire’s copy pass.'
        : 'Every hour Sam spends on overnight social graphics further delays Sam’s Essay 4 developmental pass, keeping Claire blocked [MSG-007].',
      uncertaintyNotes: 'Claire’s Essay 2 copy edit closes Dec 19 [MSG-005].',
      evidenceSources: buildEvidenceList('claire', ['MSG-007']),
    });

    const originalImpacts = [directImpact, ...indirectImpacts];
    const originalCapacities: AdvisorCapacityEvaluation[] = [
      {
        capacity: 'coordination',
        rating: 'negative',
        explanation:
          'Creates misaligned responsibility and priority ambiguity: Sam is Editorial lead, four teaser cards already exist from Devon [MSG-025], and overnight urgency bypasses Essay 4 & Annual Report priority agreements.',
        multiScaleEffects: {
          individual: `${primaryRecipient.shortName} faces sudden schedule displacement and evening pressure.`,
          collaborators: 'Devon and Claire remain uncertain whether teasers or Essay 4 take precedence.',
          projects: 'Distribution speeds up superficially only if upstream quotes exist, while Issue 14 copy stays jammed.',
          organization: 'Reinforces informal ad-hoc escalation over clear role ownership.',
        },
        shortTermEffect: 'Immediate pressure spike overnight without confirming prerequisite pull-quotes.',
        longerTermEffect: 'Normalizes late emergency asks and undermines trust in planning agreements.',
      },
      {
        capacity: 'adaptability',
        rating: 'negative',
        explanation:
          'Forces brittle crisis execution instead of adopting modular wave launches or queued peer/Distribution delegation [MSG-026].',
        multiScaleEffects: {
          individual: 'Shrinks discretion to sequence deep editorial/design blocks.',
          collaborators: 'Blocks experimentation with lighter approval workflows.',
          projects: 'Locks launch kit to incomplete Essay 3/4 text rather than modular Essay 1–2 release.',
          organization: 'Preserves rigid centralized control even during crunch.',
        },
        shortTermEffect: 'Misses chance to solve root bottleneck.',
        longerTermEffect: 'Repeats identical crunch before Jan 15 launch.',
      },
      {
        capacity: 'robustness',
        rating: 'negative',
        explanation:
          'Overloads Managing Editor / sole Designer controller nodes simultaneously, creating exhaustion and quality errors.',
        multiScaleEffects: {
          individual: 'Directly strains protected recovery windows.',
          collaborators: 'Nadia risks spillover from both print projects and last-minute graphics.',
          projects: 'Increases defect risk across Issue 14 and Annual Report.',
          organization: 'Degrades single-point failure resilience.',
        },
        shortTermEffect: 'Acute fatigue and potential missed sign-offs.',
        longerTermEffect: 'Erodes sustainable capacity heading into January publication.',
      },
      {
        capacity: 'acquisition',
        rating: 'uncertain',
        explanation:
          'Assumes assets and copy are ready for final graphics overnight; Essay 3 & 4 pull-quotes and subtitles are still missing [MSG-024], and it is unclear if existing teaser cards satisfy the goal.',
        multiScaleEffects: {
          individual: 'Requires extra clarification pings before drafting can even begin.',
          collaborators: 'Depends on unresolved Essay 3 contributor revisions (Dec 23).',
          projects: 'Distribution launch kit remains structurally short of Essay 3–4 materials.',
          organization: 'Surfaces gap in tracking asset readiness before issuing deadlines.',
        },
        shortTermEffect: 'High risk of building graphics with missing quotes.',
        longerTermEffect: 'Rework once final Essay 3–4 subtitles stabilize.',
      },
    ];

    const alt1: AdvisorAlternative = {
      id: 'alt_modular_wave',
      title: '1. Modular launch wave (Essay 1 & 2 cards now; stagger Essays 3 & 4)',
      categoryLabel: 'Modular delivery + delegated social sign-off',
      substantiveChange:
        'Decouple launch graphics into Wave 1 (using Devon’s 4 completed teaser cards + finalized Essay 1 & queued Essay 2) today, and schedule Wave 2 graphics after Essays 3 & 4 finish editing on Dec 21–23. Let Devon approve routine teaser cards [DEC-004].',
      readyToSendMessage: `Hi @sam and @devon — rather than rushing new launch graphics overnight while Essay 4 developmental edits and the Annual Report crunch are active, let’s ship Wave 1 immediately using Devon’s four completed teaser cards [MSG-025] and finalized Essay 1 copy. @sam, could you confirm whether Devon can approve routine teaser copy/cards using our existing visual template so @nadia stays focused on Issue 14 & Annual Report spreads, and we release Essay 3–4 graphics as Wave 2 once those edits wrap?`,
      expectedBenefits: [
        'Immediately starts public launch momentum using already-built assets without overnight strain.',
        'Respects Sam’s evening boundary (PREF-SAM-01) and Nadia’s Dec 21–22 layout focus (PREF-NAD-02, PREF-NAD-04).',
        'Clears the 3-day idle Distribution queue and activates Devon’s template skills (PREF-DEV-02).',
      ],
      potentialDisadvantages: [
        'Full 4-essay launch suite ships across two waves instead of a single graphic batch.',
        'Requires Sam to approve the partial delegation rule for routine social cards.',
      ],
      relevantPreferencesAndConstraints: [
        ...(samEveningPref ? ['Respects PREF-SAM-01 (offline after 18:30)'] : []),
        ...(nadiaBoundaryPref ? ['Protects PREF-NAD-01 & PREF-NAD-02 (no surprise overnight graphics)'] : []),
        ...(devonCapPref ? ['Leverages PREF-DEV-02 (Devon template execution autonomy)'] : []),
        'Aligns with unresolved proposal DEC-004 & Essay 3/4 availability [MSG-015, MSG-024]',
      ],
      affectedMemberImpacts: [
        {
          participantId: 'sam',
          participantName: 'Samira Patel',
          involvementRole: 'direct',
          estimatedEffect: 'likely_beneficial',
          affectedDimensions: ['Workload and time pressure', 'Predictability and recovery time'],
          explanation: 'Avoids evening rush and frees morning deep-editing time for Essay 4.',
          uncertaintyNotes: 'Needs quick 10-min confirmation on template guardrails.',
          evidenceSources: buildEvidenceList('sam', ['MSG-013', 'MSG-027']),
        },
        {
          participantId: 'devon',
          participantName: 'Devon Okafor',
          involvementRole: 'indirect',
          estimatedEffect: 'likely_beneficial',
          affectedDimensions: ['Autonomy and agency', 'Recognition and respect'],
          explanation: 'Unblocks four queued teaser cards and grants autonomy requested in MSG-026.',
          uncertaintyNotes: 'Verify whether any Essay 2 quotes need quick copy check first.',
          evidenceSources: buildEvidenceList('devon', ['MSG-025', 'MSG-026']),
        },
        {
          participantId: 'nadia',
          participantName: 'Nadia Chen',
          involvementRole: 'indirect',
          estimatedEffect: 'likely_beneficial',
          affectedDimensions: ['Manageability of cognitive and emotional demands', 'Predictability and recovery time'],
          explanation: 'Shields Visual Design from emergency graphic interrupts during Annual Report & Issue 14 layout.',
          uncertaintyNotes: 'Devon may only need a link to exported template swatches.',
          evidenceSources: buildEvidenceList('nadia', ['MSG-022', 'MSG-023']),
        },
      ],
      capacityRatings: {
        coordination: 'positive',
        adaptability: 'positive',
        robustness: 'positive',
        acquisition: 'positive',
      },
      memberWellBeingRating: 'positive',
      objectiveAchievementRating: 'positive',
      uncertaintiesAndFollowUpChecks: [
        'Confirm whether any partner sponsor logo is required on Wave 1 teaser cards.',
        'Check Dec 21 status of Essay 4 pull-quotes ahead of Wave 2.',
      ],
      heuristicApScore: computeHeuristicApScore(
        { coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' },
        weights
      ),
      hasSubstantialIndividualAdverseEffect: false,
    };

    const alt2: AdvisorAlternative = {
      id: 'alt_collab_prioritize',
      title: '2. Collaborative prioritization & 15:00 batched scope trade-off',
      categoryLabel: 'Prioritization + explicit trade-off',
      substantiveChange:
        'Give Sam, Nadia, and Devon a brief afternoon prioritization check (at Sam’s 15:00 review window) to review the 4 queued teaser cards and explicitly decide which active deadline shifts if bespoke graphics are truly needed before Dec 19.',
      readyToSendMessage: `Hi @sam, @nadia, and @devon — to get our Issue 14 promo rolling without blowing past Essay 4 dev edits or Annual Report layout, could we take 10 minutes in @sam’s 15:00 review slot to confirm: (1) can Devon publish the 4 existing teaser cards first, and (2) if bespoke graphics are needed before Dec 20, which current item should pause?`,
      expectedBenefits: [
        'Respects Sam’s batched afternoon review preference (PREF-SAM-02) and Nadia’s requirement for explicit priority trades (PREF-NAD-02).',
        'Prevents hidden overload while clarifying true launch minimum viable scope.',
      ],
      potentialDisadvantages: [
        'Adds one coordination cycle today rather than instant overnight completion.',
      ],
      relevantPreferencesAndConstraints: [
        'Matches PREF-SAM-02 (morning deep focus, batched 15:00 review)',
        'Honors PREF-NAD-02 (explicit scope prioritization when schedules collide)',
      ],
      affectedMemberImpacts: [
        {
          participantId: primaryRecipientId,
          participantName: primaryRecipient.name,
          involvementRole: 'direct',
          estimatedEffect: 'possibly_beneficial',
          affectedDimensions: ['Opportunity for input', 'Clarity of expectations'],
          explanation: 'Turns an implicit overnight demand into transparent collaborative trade-offs.',
          uncertaintyNotes: 'Assumes stakeholders answer during afternoon window.',
          evidenceSources: buildEvidenceList(primaryRecipientId, ['MSG-023', 'MSG-027']),
        },
        {
          participantId: 'nadia',
          participantName: 'Nadia Chen',
          involvementRole: 'indirect',
          estimatedEffect: 'possibly_beneficial',
          affectedDimensions: ['Fairness of allocation', 'Predictability and recovery time'],
          explanation: 'Guarantees no silent task stacking onto Issue 14 / Annual Report grid.',
          uncertaintyNotes: 'Could shift Issue 14 grid date if bespoke graphics take priority.',
          evidenceSources: buildEvidenceList('nadia', ['MSG-023']),
        },
      ],
      capacityRatings: {
        coordination: 'positive',
        adaptability: 'positive',
        robustness: 'neutral',
        acquisition: 'positive',
      },
      memberWellBeingRating: 'positive',
      objectiveAchievementRating: 'positive',
      uncertaintiesAndFollowUpChecks: [
        'Verify whether any stakeholders are unavailable during the 15:00 slot.',
      ],
      heuristicApScore: computeHeuristicApScore(
        { coordination: 'positive', adaptability: 'positive', robustness: 'neutral', acquisition: 'positive' },
        weights
      ),
      hasSubstantialIndividualAdverseEffect: false,
    };

    const alt3: AdvisorAlternative = {
      id: 'alt_redistribute_devon',
      title: '3. Shift graphic adaptation to Devon + asynchronous morning review',
      categoryLabel: 'Redistributing support across team capacity',
      substantiveChange:
        'Keep Sam focused on Essay 4 developmental edits and Nadia focused on print grids; ask Devon to assemble the first set of Essay 1–2 quote graphics directly from existing Figma/Canva teaser templates for a fast async sign-off tomorrow afternoon.',
      readyToSendMessage: `Hi @devon and @sam — since @sam is wrapping Essay 4’s developmental pass and @nadia is locked on Issue 14 / Annual Report spreads, @devon would you be up for adapting two Essay 1–2 pull-quote cards using our teaser templates by tomorrow noon so @sam can async-approve them during the 15:00 window? Let me know if you need any font/template links.`,
      expectedBenefits: [
        'Balances workload toward Distribution where immediate execution capacity and template familiarity exist [PREF-DEV-02].',
        'Avoids violating evening/overnight boundaries for both Sam and Nadia.',
      ],
      potentialDisadvantages: [
        'Places modest short-term template adaptation load on Devon alongside engagement stat setup.',
      ],
      relevantPreferencesAndConstraints: [
        'Supports PREF-DEV-02 (Devon template execution) & PREF-SAM-01 (no overnight work)',
      ],
      affectedMemberImpacts: [
        {
          participantId: 'devon',
          participantName: 'Devon Okafor',
          involvementRole: 'direct',
          estimatedEffect: 'possibly_beneficial',
          affectedDimensions: ['Autonomy and agency', 'Sense of purpose'],
          explanation: 'Fits Devon’s template skills and breaks the 3-day idle stall.',
          uncertaintyNotes: 'Monitor bandwidth if Devon simultaneously pulls Q3–Q4 engagement metrics [MSG-030].',
          evidenceSources: buildEvidenceList('devon', ['MSG-024', 'MSG-025']),
        },
        {
          participantId: 'sam',
          participantName: 'Samira Patel',
          involvementRole: 'indirect',
          estimatedEffect: 'likely_beneficial',
          affectedDimensions: ['Workload and time pressure'],
          explanation: 'Reduces Sam’s role from creator/bottleneck to bounded 15:00 reviewer.',
          uncertaintyNotes: 'Minimal.',
          evidenceSources: buildEvidenceList('sam', ['MSG-006', 'MSG-027']),
        },
      ],
      capacityRatings: {
        coordination: 'positive',
        adaptability: 'neutral',
        robustness: 'positive',
        acquisition: 'neutral',
      },
      memberWellBeingRating: 'positive',
      objectiveAchievementRating: 'positive',
      uncertaintiesAndFollowUpChecks: [
        'Confirm Devon has current Figma/Canva teaser template link and approved Essay 1 pull-quotes.',
      ],
      heuristicApScore: computeHeuristicApScore(
        { coordination: 'positive', adaptability: 'neutral', robustness: 'positive', acquisition: 'neutral' },
        weights
      ),
      hasSubstantialIndividualAdverseEffect: false,
    };

    const alt4: AdvisorAlternative = {
      id: 'alt_overnight_bypass',
      title: '4. Expedited solo sprint via Nadia tonight (Fast-track print risk)',
      categoryLabel: 'Direct emergency reassignment',
      substantiveChange:
        'Reassign social launch graphics from Sam directly to Nadia tonight so deliverables land by 08:00 AM, even if Annual Report spreads slip 24 hours.',
      readyToSendMessage: `Hi @nadia — can you pause the Annual Report layout this evening and put together the social launch graphics overnight so we have them ready by 08:00 AM?`,
      expectedBenefits: [
        'Produces custom visual layout tomorrow morning if completed.',
      ],
      potentialDisadvantages: [
        'Violates Nadia’s confirmed overnight boundary (PREF-NAD-01) and peak capacity notice (PREF-NAD-04).',
        'Endangers both the Dec 21 Issue 14 grid and Dec 21/22 Annual Report board/printer cutoff.',
      ],
      relevantPreferencesAndConstraints: [
        'Conflicts directly with PREF-NAD-01 (no overnight rush) & PREF-NAD-04 (at peak capacity)',
      ],
      affectedMemberImpacts: [
        {
          participantId: 'nadia',
          participantName: 'Nadia Chen',
          involvementRole: 'direct',
          estimatedEffect: 'likely_adverse',
          affectedDimensions: [
            'Workload and time pressure',
            'Predictability and recovery time',
            'Fear and anxiety triggers',
          ],
          explanation:
            'Pushes overnight rush design work onto a designer already holding two flagship print deadlines [MSG-023] in direct violation of her stated firm boundary.',
          uncertaintyNotes: 'High likelihood of burnout spillover into Dec 21 deliverables.',
          evidenceSources: buildEvidenceList('nadia', ['MSG-022', 'MSG-023']),
        },
        {
          participantId: 'devon',
          participantName: 'Devon Okafor',
          involvementRole: 'indirect',
          estimatedEffect: 'possibly_beneficial',
          affectedDimensions: ['Clarity of expectations'],
          explanation: 'Receives graphic files sooner in short term, though Launch Kit remains blocked on Essay 3–4 text.',
          uncertaintyNotes: 'Still lacks Essay 3–4 pull quotes.',
          evidenceSources: buildEvidenceList('devon', ['MSG-024']),
        },
      ],
      capacityRatings: {
        coordination: 'neutral',
        adaptability: 'negative',
        robustness: 'negative',
        acquisition: 'uncertain',
      },
      memberWellBeingRating: 'negative',
      objectiveAchievementRating: 'neutral',
      uncertaintiesAndFollowUpChecks: [
        'Would cause immediate cascade delay on Annual Report Dec 21/22 board/vendor proof.',
      ],
      heuristicApScore: computeHeuristicApScore(
        { coordination: 'neutral', adaptability: 'negative', robustness: 'negative', acquisition: 'uncertain' },
        weights
      ),
      hasSubstantialIndividualAdverseEffect: true,
      adverseEffectWarning:
        'Substantial adverse individual effect on Nadia Chen (violates firm overnight boundary & overloads solo Visual Design bottleneck). Included to demonstrate how multi-objective impact flags individual harm.',
    };

    const alternatives = [alt1, alt2, alt3, alt4];
    const originalRatings: Record<AdaptiveCapacity, QualitativeRating> = {
      coordination: 'negative',
      adaptability: 'negative',
      robustness: 'negative',
      acquisition: 'uncertain',
    };

    const origRow: AdvisorComparisonRow = {
      optionId: 'original',
      label: 'Original Proposed Action',
      isOriginal: true,
      ...originalRatings,
      memberWellBeing: deriveMemberImpactScoreSummary(originalImpacts),
      objectiveAchievement: 'negative',
      heuristicApScore: computeHeuristicApScore(originalRatings, weights, false),
      hasSubstantialIndividualAdverseEffect: true,
      adverseEffectSummary: `${primaryRecipient.shortName} faces unplanned evening/capacity clash while existing 4 teaser cards go unused.`,
    };

    const altRows: AdvisorComparisonRow[] = alternatives.map((alt) => ({
      optionId: alt.id,
      label: alt.title,
      isOriginal: false,
      ...alt.capacityRatings,
      memberWellBeing: alt.memberWellBeingRating,
      objectiveAchievement: alt.objectiveAchievementRating,
      heuristicApScore: alt.heuristicApScore,
      hasSubstantialIndividualAdverseEffect: alt.hasSubstantialIndividualAdverseEffect,
      adverseEffectSummary: alt.adverseEffectWarning,
    }));

    return {
      id: `adv_${Date.now()}`,
      createdAt: new Date().toISOString(),
      mode: 'demo',
      scenarioId,
      request,
      weights,
      insufficientEvidenceToRank: false,
      rankingNote:
        'Heuristic AP(a) weights all four capacities as configured above. Note: individual harm warnings override positive team-average heuristics whenever a firm boundary is crossed.',
      relevantContext: {
        projectsInScope,
        activeCommitmentsAndDeadlines,
        dependenciesAndBlockers,
        governanceConstraints,
        permittedPreferencesReferenced: referencedPrefsOut,
      },
      epistemicSummary: {
        knownFacts: [
          'Four Issue 14 draft teaser cards were submitted by Devon three days ago and await Sam’s approval [MSG-025].',
          `Essay 3 & 4 pull-quotes and final subtitles are still pending (${samDevDone ? 'Essay 4 dev pass cleared' : 'Essay 4 dev pass in progress'}) [MSG-015, MSG-024].`,
          'Issue 14 grid (Dec 21) and Annual Report proof (Dec 21/22) share Visual Designer Nadia [MSG-022, MSG-023].',
          ...(samEveningPref ? ['Samira Patel’s advisor-permitted profile states an evening offline boundary after 18:30 (PREF-SAM-01).'] : []),
        ],
        plausibleInferences: [
          'Asking Sam for complete launch graphics by tomorrow morning is likely an attempt to accelerate distribution rollout while conflating approval queues with graphic production.',
          'Overloading Sam or Nadia tonight increases downstream delays on Essay 4 and the Annual Report proof.',
        ],
        missingInformation: [
          'Whether the launch requires net-new graphics or simply approving Devon’s 4 existing teaser cards.',
          'Which partner or sponsorship logos (if any) are strictly required before Wave 1 can post.',
          'Any unshared personal or temporary constraints omitted for privacy.',
        ],
      },
      originalMemberImpacts: originalImpacts,
      originalCapacityEvaluations: originalCapacities,
      comparisonRows: [origRow, ...altRows],
      alternatives,
      evidenceInspector: {
        citedMessageIds: ['MSG-006', 'MSG-007', 'MSG-013', 'MSG-015', 'MSG-022', 'MSG-023', 'MSG-024', 'MSG-025', 'MSG-026'],
        referencedTaskIds: ['task_teaser_cards', 'task_social_launch_kit', 'task_essay4_dev', 'task_issue14_grid', 'task_annual_report_layout'],
        referencedDecisionIds: ['DEC-002', 'DEC-004', 'DEC-006'],
        permittedPreferenceAtomIds: relevantPrefAtoms.map((a) => a.id),
        privacyExclusionNote:
          'Strictly excludes private/non-permitted Work-with-Me items and unconfirmed AI interpretations.',
      },
      followups: [],
    };
  }

  // CASE B: Feedback, Deadline shift, Delegation, Analytics Task, Competing Priorities, Mandatory Standup, or Custom Action
  const hasRecipientPreferences = primaryPrefs.length > 0;
  const memberWorkloads = Array.from(involvedIds).map((pid) => {
    const person = participantMap.get(pid);
    const pOpen = openTasksFor(pid);
    const pBlocked = blockedTasksFor(pid);
    const pPrefs = permittedPrefs.filter((a) => a.participantId === pid);
    const pProf = profileMap.get(pid);
    return { pid, person, pOpen, pBlocked, pPrefs, pProf };
  });

  const buildDynamicMemberImpacts = (): AdvisorMemberImpact[] =>
    memberWorkloads.map(({ pid, person, pOpen, pBlocked, pPrefs, pProf }) => {
      const role: 'direct' | 'indirect' = inferredRecipients.has(pid) ? 'direct' : 'indirect';
      if (!person) {
        return {
          participantId: pid,
          participantName: pid,
          involvementRole: role,
          estimatedEffect: 'insufficient_information',
          affectedDimensions: ['Clarity of expectations'],
          explanation: 'No profile found for this recipient.',
          uncertaintyNotes: 'Verify recipient details.',
          evidenceSources: [],
        };
      }

      const publicFeedbackConflict =
        isFeedbackScenario &&
        pid === 'claire' &&
        pPrefs.some((a) => a.id === 'PREF-CLA-01');
      const deadlineConflict =
        (isDeadlinePull || isCompetingPriorities) &&
        pid === 'nadia' &&
        (pPrefs.some((a) => a.kind === 'firm_boundary' || a.kind === 'temporary_constraint') ||
          pOpen.length >= 2);
      const standupConflict =
        isMandatoryStandup &&
        pPrefs.some(
          (a) =>
            a.statement.toLowerCase().includes('morning') ||
            a.statement.toLowerCase().includes('async')
        );
      const julianCredentialClash =
        isAssignAnalytics &&
        pid === 'julian' &&
        pPrefs.some((a) => a.id === 'PREF-JUL-01');
      const positiveDelegation =
        isDelegateApproval && (pid === 'devon' || pid === 'sam');

      let effect: WellBeingEstimateLevel = 'no_clear_effect';
      let dims = ['Clarity of expectations', 'Opportunity for input'];
      let explanation = `${person.shortName} currently carries ${pOpen.length} open task(s) (${pBlocked.length} blocked).`;

      if (publicFeedbackConflict) {
        effect = 'likely_adverse';
        dims = [
          'Psychological safety',
          'Avoidance of shame or public embarrassment',
          'Feedback and disagreement norms',
        ];
        explanation =
          'Delivering sharp editorial critique in a public channel conflicts directly with Claire’s confirmed firm boundary (PREF-CLA-01: private 1-on-1 written notes first before channel discussion).';
      } else if (deadlineConflict) {
        effect = 'likely_adverse';
        dims = [
          'Workload and time pressure',
          'Predictability and recovery time',
          'Fairness of allocation',
        ];
        explanation = `Compressing or stacking both flagship print deadlines onto Nadia without dropping scope directly clashes with her ${pOpen.length} active print tasks [MSG-023] and confirmed boundaries/peak capacity notice (PREF-NAD-02, PREF-NAD-04).`;
      } else if (julianCredentialClash) {
        effect = 'possibly_adverse';
        dims = ['Workload and time pressure', 'Autonomy and agency', 'Fairness of allocation'];
        explanation =
          'Asking Julian to run manual exports keeps Operations as a credential proxy bottleneck [MSG-021] during heavy contract/vendor invoicing [MSG-019], conflicting with PREF-JUL-01.';
      } else if (standupConflict) {
        effect = 'possibly_adverse';
        dims = [
          'Autonomy and agency',
          'Manageability of cognitive and emotional demands',
          'Workload and time pressure',
        ];
        explanation = `Mandatory daily 09:30 live standups interrupt ${person.shortName}’s protected morning deep-work/timezone windows reflected in advisor-permitted preferences.`;
      } else if (positiveDelegation) {
        effect = 'likely_beneficial';
        dims = ['Autonomy and agency', 'Workload and time pressure', 'Sense of purpose'];
        explanation =
          pid === 'devon'
            ? 'Aligns cleanly with Devon’s preference for autonomous campaign execution (PREF-DEV-02) and removes the 3-day idle stall [MSG-025].'
            : 'Reduces queue congestion on Sam while keeping cover & print proof guardrails intact (PREF-SAM-04).';
      } else if (pPrefs.length === 0 && !pProf?.temporaryStatus?.active) {
        effect = pOpen.length >= 2 && isUrgentTomorrow ? 'possibly_adverse' : 'insufficient_information';
        explanation +=
          ' No advisor-permitted Work-with-Me preferences are confirmed for this context; absence of documented constraint does not mean absence of strain.';
      } else if (pProf?.temporaryStatus?.workloadAdjustment === 'high' && isUrgentTomorrow) {
        effect = 'possibly_adverse';
        dims = ['Workload and time pressure', 'Predictability and recovery time'];
        explanation += ` Temporary workload is marked "high" (${pProf.temporaryStatus.statusLabel}).`;
      }

      return {
        participantId: pid,
        participantName: person.name,
        involvementRole: role,
        estimatedEffect: effect,
        affectedDimensions: dims,
        explanation,
        uncertaintyNotes:
          pPrefs.length === 0
            ? 'No active advisor-permitted preferences available for this person—treat impact estimate as provisional.'
            : 'Provisional estimate based on self-reported preferences and current open Discord commitments.',
        evidenceSources: buildEvidenceList(
          pid,
          pOpen.flatMap((t) => t.sourceMessageIds).slice(0, 2)
        ),
      };
    });

  const dynamicOriginalImpacts = buildDynamicMemberImpacts();
  const lackingEvidence =
    dynamicOriginalImpacts.every((m) => m.estimatedEffect === 'insufficient_information') &&
    !isDelegateApproval &&
    !isAssignAnalytics &&
    !isMandatoryStandup;

  const origCapacities: AdvisorCapacityEvaluation[] = isDelegateApproval
    ? [
        {
          capacity: 'coordination',
          rating: 'positive',
          explanation: 'Matches approval authority cleanly to Distribution execution ownership.',
          multiScaleEffects: {
            individual: 'Devon gains decision clarity; Sam loses low-leverage review interruptions.',
            collaborators: 'Reduces multi-channel approval chases.',
            projects: 'Unblocks teaser cards and launch schedule immediately.',
            organization: 'Implements DEC-004 tiered governance.',
          },
          shortTermEffect: 'Teaser queue clears within hours.',
          longerTermEffect: 'Establishes repeatable scope boundaries before future launches.',
        },
        {
          capacity: 'adaptability',
          rating: 'positive',
          explanation: 'Closes an open governance proposal (DEC-004) in direct response to workflow friction.',
          multiScaleEffects: {
            individual: 'Empowers front-line adaptability.',
            collaborators: 'Sets precedent for Claire & Nadia’s peer sign-off experiment (DEC-003).',
            projects: 'Allows rapid response to Essay 3–4 arrival times.',
            organization: 'Strengthens closed-loop process adaptation.',
          },
          shortTermEffect: 'Breaks pre-launch paralysis.',
          longerTermEffect: 'Builds adaptive governance reflex.',
        },
        {
          capacity: 'robustness',
          rating: 'positive',
          explanation: 'Eliminates single-approver bottleneck risk on Sam [MSG-013, MSG-025].',
          multiScaleEffects: {
            individual: 'Preserves Sam’s Essay 4 deep-edit resilience.',
            collaborators: 'Prevents downstream distribution starvation.',
            projects: 'Separates social cadence failures from print-proof delays.',
            organization: 'Increases organizational fault tolerance.',
          },
          shortTermEffect: 'Immediate congestion relief.',
          longerTermEffect: 'Scales cleanly across subsequent issues.',
        },
        {
          capacity: 'acquisition',
          rating: 'neutral',
          explanation: 'Does not itself solve missing Essay 3–4 pull-quotes [MSG-024].',
          multiScaleEffects: {
            individual: 'Requires documented brand checklist once.',
            collaborators: 'Devon still awaits finalized essays for Wave 2.',
            projects: 'Launch kit partial dependency remains.',
            organization: 'Neutral on external inputs.',
          },
          shortTermEffect: 'Requires light style template handoff.',
          longerTermEffect: 'Cleaner asset readiness tracking.',
        },
      ]
    : [
        {
          capacity: 'coordination',
          rating: lackingEvidence ? 'uncertain' : 'negative',
          explanation: isFeedbackScenario
            ? 'Public channel critique mixes structural revision with status coordination before Dr. Rostova’s Essay 3 data arrives.'
            : isDeadlinePull || isCompetingPriorities
            ? 'Accelerating or demanding both prints without explicit priority ordering conflicts with MSG-023 and leaves upstream engagement stats unowned.'
            : isAssignAnalytics
            ? 'Asking Julian for manual pulls patches the symptom while keeping Distribution blocked on credential permissions [MSG-021].'
            : isMandatoryStandup
            ? '30-minute daily synchronous standups consume 3 person-hours/day without fixing unclear async ownership rules.'
            : `Action introduces coordination friction across ${primaryRecipient.shortName}’s active commitments (${primaryTasks.length} tasks).`,
          multiScaleEffects: {
            individual: `${primaryRecipient.shortName} absorbs friction with active commitments.`,
            collaborators: 'Neighboring contributors face unclear handoff sequencing.',
            projects: 'Affects Issue 14 and Annual Report coupling.',
            organization: 'Treats symptoms individually rather than underlying workflow design.',
          },
          shortTermEffect: 'High immediate coordination overhead or defensive response.',
          longerTermEffect: 'Risks recurring escalation loops.',
        },
        {
          capacity: 'adaptability',
          rating: lackingEvidence ? 'uncertain' : 'negative',
          explanation: isMandatoryStandup
            ? 'Replaces tailored async rhythms with a rigid universal ceremony.'
            : 'Leans on one-off pressure or centralization rather than modular workflow adjustments.',
          multiScaleEffects: {
            individual: 'Reduces individual scheduling flexibility.',
            collaborators: 'Constrains creative problem-solving.',
            projects: 'Stiffens schedule buffers.',
            organization: 'Misses chance to simplify handoff rules.',
          },
          shortTermEffect: 'Narrows available options.',
          longerTermEffect: 'Reduces willingness to propose improvements.',
        },
        {
          capacity: 'robustness',
          rating: lackingEvidence ? 'uncertain' : 'negative',
          explanation: isFeedbackScenario
            ? 'Public criticism risks eroding trust and psychological safety.'
            : 'Concentrates stress on constrained controllers (Nadia, Julian, or Sam).',
          multiScaleEffects: {
            individual: 'Signals potential strain across protected work conditions.',
            collaborators: 'Can trigger guarded communication.',
            projects: 'Higher rework or missed detail risk.',
            organization: 'Decreases buffer margin under deadlines.',
          },
          shortTermEffect: 'Immediate strain spike.',
          longerTermEffect: 'Erodes collaborative trust.',
        },
        {
          capacity: 'acquisition',
          rating: lackingEvidence ? 'uncertain' : 'neutral',
          explanation: isAssignAnalytics
            ? 'Directly skips fixing root role-based analytics portal access [MSG-021].'
            : 'Missing upstream inputs remain unresolved without dedicated information/access steps.',
          multiScaleEffects: {
            individual: 'Requires manual workarounds.',
            collaborators: 'Access remains siloed.',
            projects: 'Upstream data/copy blockers stay unchanged.',
            organization: 'Delays self-serve resource readiness.',
          },
          shortTermEffect: 'Manual acquisition friction.',
          longerTermEffect: 'Dependency remains brittle.',
        },
      ];

  const makeGenericAlternatives = (): AdvisorAlternative[] => {
    if (isFeedbackScenario) {
      return [
        {
          id: 'alt_fb_private',
          title: '1. Private 1-on-1 context memo before collaborative Essay 3 framing call',
          categoryLabel: 'Channel & psychological safety redesign',
          substantiveChange:
            'Send structured written feedback privately in DM / manuscript margin notes explaining the editorial rationale, then hold a brief optional check-in once Dr. Rostova’s revised section arrives.',
          readyToSendMessage: `Hi @claire — sending these thoughts privately before we discuss scheduling in #analogue-press: on the Essay 3 transition, I think we can sharpen the bridge between care infrastructure and municipal budgets once Elena’s revised figures land (Dec 23). Could you share your take on these two margin notes when you finish Essay 2?`,
          expectedBenefits: [
            'Respects Claire’s firm boundary on private 1-on-1 constructive critique first (PREF-CLA-01).',
            'Separates structural judgment from public channel pressure and pairs it with editorial reasoning.',
          ],
          potentialDisadvantages: [
            'Takes an extra few hours asynchronously rather than debating live before noon.',
          ],
          relevantPreferencesAndConstraints: [
            'Honors PREF-CLA-01 (private 1-on-1 feedback first) & PREF-CLA-02 (wait on upstream structural lock)',
          ],
          affectedMemberImpacts: [
            {
              participantId: 'claire',
              participantName: 'Claire Lindqvist',
              involvementRole: 'direct',
              estimatedEffect: 'likely_beneficial',
              affectedDimensions: ['Psychological safety', 'Recognition and respect', 'Clarity of expectations'],
              explanation: 'Aligns directly with Claire’s private critique preference and provides clear argument rationale.',
              uncertaintyNotes: 'Verify whether Claire needs 15-min sync after reading.',
              evidenceSources: buildEvidenceList('claire', ['MSG-015']),
            },
          ],
          capacityRatings: { coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' },
          memberWellBeingRating: 'positive',
          objectiveAchievementRating: 'positive',
          uncertaintiesAndFollowUpChecks: ['Confirm whether Sam or Claire holds structural Essay 3 alignment before Dec 23.'],
          heuristicApScore: computeHeuristicApScore({ coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' }, weights),
          hasSubstantialIndividualAdverseEffect: false,
        },
        {
          id: 'alt_fb_sequence',
          title: '2. Sequence feedback after Essay 2 completion & pair with peer sign-off trial',
          categoryLabel: 'Timing & workflow integration',
          substantiveChange:
            'Defer Essay 3 structural discussion until after Dec 19 Essay 2 wrap-up and incorporate Essay 3 revisions into a streamlined peer editorial check.',
          readyToSendMessage: `Hi @claire — let’s keep Essay 2 copy edits protected through Dec 19. I’ve shared two private structural prompts in the Essay 3 doc for us to review together right after Essay 2 wraps.`,
          expectedBenefits: ['Protects Essay 2 Dec 19 commitment [MSG-005] and prevents context switching.'],
          potentialDisadvantages: ['Delays Essay 3 framing alignment by 1–2 days (still ahead of Dec 23 contributor deadline).'],
          relevantPreferencesAndConstraints: ['Protects Dec 19 Essay 2 deadline [MSG-005] & Claire’s focus blocks'],
          affectedMemberImpacts: [
            {
              participantId: 'claire',
              participantName: 'Claire Lindqvist',
              involvementRole: 'direct',
              estimatedEffect: 'possibly_beneficial',
              affectedDimensions: ['Workload and time pressure', 'Predictability and recovery time'],
              explanation: 'Avoids interrupting active Essay 2 copy edits.',
              uncertaintyNotes: 'Assumes Dr. Rostova does not deliver early.',
              evidenceSources: buildEvidenceList('claire', ['MSG-005', 'MSG-015']),
            },
          ],
          capacityRatings: { coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'neutral' },
          memberWellBeingRating: 'positive',
          objectiveAchievementRating: 'positive',
          uncertaintiesAndFollowUpChecks: ['Check contributor draft progress on Dec 20.'],
          heuristicApScore: computeHeuristicApScore({ coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'neutral' }, weights),
          hasSubstantialIndividualAdverseEffect: false,
        },
        {
          id: 'alt_fb_joint_call',
          title: '3. Co-design revision rubric privately with Sam & Claire',
          categoryLabel: 'Collaborative editorial design',
          substantiveChange:
            'Draft a brief 3-point transition checklist together with Claire before Dr. Rostova’s section arrives so copy editing doesn’t repeat.',
          readyToSendMessage: `Hi @claire — before Elena’s revised Essay 3 data arrives on Dec 23, could we draft a quick 3-point transition checklist together in DM so your copy pass only has to happen once?`,
          expectedBenefits: ['Respects PREF-CLA-02 by preventing duplicate copy passes.'],
          potentialDisadvantages: ['Requires 15–20 mins of Sam + Claire alignment before Dec 23.'],
          relevantPreferencesAndConstraints: ['PREF-CLA-01 & PREF-CLA-02'],
          affectedMemberImpacts: [
            {
              participantId: 'claire',
              participantName: 'Claire Lindqvist',
              involvementRole: 'direct',
              estimatedEffect: 'likely_beneficial',
              affectedDimensions: ['Opportunity for input', 'Autonomy and agency'],
              explanation: 'Invites Claire into structural criteria rather than top-down criticism.',
              uncertaintyNotes: 'Check Sam’s 15:00 slot.',
              evidenceSources: buildEvidenceList('claire', ['MSG-007', 'MSG-015']),
            },
          ],
          capacityRatings: { coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' },
          memberWellBeingRating: 'positive',
          objectiveAchievementRating: 'positive',
          uncertaintiesAndFollowUpChecks: ['Share checklist with Dr. Rostova if appropriate.'],
          heuristicApScore: computeHeuristicApScore({ coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' }, weights),
          hasSubstantialIndividualAdverseEffect: false,
        },
      ];
    }

    if (isDeadlinePull || isCompetingPriorities) {
      return [
        {
          id: 'alt_ar_explicit_priority',
          title: '1. Explicit precedence lock: Annual Report PDF first, defer Issue 14 grid refinement by 48h',
          categoryLabel: 'Explicit prioritization + scope sequencing',
          substantiveChange:
            'Resolving DEC-006 directly: give Nadia formal authority to pause Issue 14 broadsheet polish until Annual Report clears, since Jan 15 Issue 14 launch still has post-holiday slack while the board/vendor Annual Report cutoff is immovable.',
          readyToSendMessage: `Hi @nadia and @sam — to settle DEC-006 cleanly: Annual Report layout takes strict top priority through Dec 21 EOD to meet our immovable board & print freight cutoff. Let’s formally push the Issue 14 broadsheet master grid completion from Dec 21 to Dec 23 so you have clean focus without dual deadlines.`,
          expectedBenefits: [
            'Eliminates Nadia’s Dec 21–22 collision [MSG-023] and complies directly with PREF-NAD-02.',
            'Aligns with PREF-JUL-02 by prioritizing non-negotiable external vendor/board cutoffs.',
          ],
          potentialDisadvantages: [
            'Moves Issue 14 broadsheet grid sign-off back 2 days (still 23 days before Jan 15 launch).',
          ],
          relevantPreferencesAndConstraints: ['PREF-NAD-02, PREF-NAD-04, PREF-JUL-02, DEC-006'],
          affectedMemberImpacts: [
            {
              participantId: 'nadia',
              participantName: 'Nadia Chen',
              involvementRole: 'direct',
              estimatedEffect: 'likely_beneficial',
              affectedDimensions: ['Workload and time pressure', 'Clarity of expectations', 'Predictability and recovery time'],
              explanation: 'Resolves stressful ambiguity over competing flagship deadlines.',
              uncertaintyNotes: 'Assumes Dec 19 stats and photos land on time.',
              evidenceSources: buildEvidenceList('nadia', ['MSG-022', 'MSG-023']),
            },
          ],
          capacityRatings: { coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'neutral' },
          memberWellBeingRating: 'positive',
          objectiveAchievementRating: 'positive',
          uncertaintiesAndFollowUpChecks: ['Verify Devon stats table & Marcus photo delivery dates.'],
          heuristicApScore: computeHeuristicApScore({ coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'neutral' }, weights),
          hasSubstantialIndividualAdverseEffect: false,
        },
        {
          id: 'alt_ar_modular_placeholders',
          title: '2. Modular placeholder template pass now + 2-hour final data drop',
          categoryLabel: 'Modular workflow decoupling',
          substantiveChange:
            'Following PREF-NAD-03, build the full Annual Report typography and photo grids using locked placeholder data tables while stats stabilize, reserving Dec 21 strictly for dropping verified Q3–Q4 numbers.',
          readyToSendMessage: `Hi @nadia, @devon, and @marcus — let’s decouple layout from waiting on late numbers: @nadia can finalize the Annual Report grid using placeholder table dimensions today (PREF-NAD-03), while @devon targets a 4-metric headline summary table by Dec 19 noon so only a 2-hour data drop remains.`,
          expectedBenefits: ['Eliminates idle waiting [MSG-020] and protects layout quality without pulling overall deadline blindly earlier.'],
          potentialDisadvantages: ['Requires Devon to supply exact table row/column schema upfront.'],
          relevantPreferencesAndConstraints: ['PREF-NAD-03 (modular placeholder workflow)'],
          affectedMemberImpacts: [
            {
              participantId: 'nadia',
              participantName: 'Nadia Chen',
              involvementRole: 'direct',
              estimatedEffect: 'likely_beneficial',
              affectedDimensions: ['Autonomy and agency', 'Manageability of cognitive and emotional demands'],
              explanation: 'Allows continuous design progress rather than blocked frustration.',
              uncertaintyNotes: 'Needs 4–6 column schema confirmed.',
              evidenceSources: buildEvidenceList('nadia', ['MSG-020']),
            },
          ],
          capacityRatings: { coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' },
          memberWellBeingRating: 'positive',
          objectiveAchievementRating: 'positive',
          uncertaintiesAndFollowUpChecks: ['Confirm engagement table schema with Devon today.'],
          heuristicApScore: computeHeuristicApScore({ coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' }, weights),
          hasSubstantialIndividualAdverseEffect: false,
        },
        {
          id: 'alt_ar_scope_trim',
          title: '3. Slim Annual Report print scope (digital appendix for late metrics)',
          categoryLabel: 'Scope flexibility under external cutoff',
          substantiveChange:
            'Print the 6 grantee essays and photographs by Dec 21 with a concise 1-page engagement snapshot, placing granular Q4 tables in the companion digital board packet.',
          readyToSendMessage: `Hi team — if Q3–Q4 metrics stay blocked past Dec 19, let’s keep the Dec 21 print PDF focused on the 6 grantee spreads + headline metrics and include full granular engagement charts in the digital board addendum.`,
          expectedBenefits: ['De-risks physical print cutoff without demanding overtime.'],
          potentialDisadvantages: ['Print edition carries condensed stats rather than multi-page tables.'],
          relevantPreferencesAndConstraints: ['Protects PREF-NAD-01 & Alder & Press freight window'],
          affectedMemberImpacts: [
            {
              participantId: 'nadia',
              participantName: 'Nadia Chen',
              involvementRole: 'direct',
              estimatedEffect: 'possibly_beneficial',
              affectedDimensions: ['Predictability and recovery time', 'Workload and time pressure'],
              explanation: 'Reduces page count under tight vendor deadlines.',
              uncertaintyNotes: 'Verify board acceptance of digital addendum.',
              evidenceSources: buildEvidenceList('nadia', ['MSG-018', 'MSG-020']),
            },
          ],
          capacityRatings: { coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'neutral' },
          memberWellBeingRating: 'positive',
          objectiveAchievementRating: 'possibly_beneficial' === 'possibly_beneficial' ? 'positive' : 'neutral',
          uncertaintiesAndFollowUpChecks: ['Confirm with Sam/Board chair that 1-page print snapshot satisfies packet requirements.'],
          heuristicApScore: computeHeuristicApScore({ coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'neutral' }, weights),
          hasSubstantialIndividualAdverseEffect: false,
        },
      ];
    }

    if (isAssignAnalytics) {
      return [
        {
          id: 'alt_cred_grant',
          title: '1. Julian grants shared role access; Devon owns the engagement stats pull',
          categoryLabel: 'Access enablement vs manual proxy work',
          substantiveChange:
            'Convert the ask from a 3-hour manual data task into a 5-minute permission unlock by Julian so Devon (Distribution & Analytics owner) executes the export.',
          readyToSendMessage: `Hi @julian and @devon — since @julian is buried in contributor contracts and salon invoicing [MSG-019], could you spend 5 minutes adding @devon’s role account to the analytics portal instead of pulling the stats yourself? @devon, does owning the Q3–Q4 export by Dec 19 work for your bandwidth?`,
          expectedBenefits: [
            'Eliminates single-credential fragility [MSG-021] and aligns cleanly with PREF-JUL-01.',
            'Directly resolves the unowned engagement stats blocker [MSG-018].',
          ],
          potentialDisadvantages: ['Requires Devon to confirm capacity through Dec 19.'],
          relevantPreferencesAndConstraints: ['PREF-JUL-01 (no ad-hoc manual proxy exports)', 'FND-ACQ-01'],
          affectedMemberImpacts: [
            {
              participantId: 'julian',
              participantName: 'Julian Brooks',
              involvementRole: 'direct',
              estimatedEffect: 'likely_beneficial',
              affectedDimensions: ['Workload and time pressure', 'Fairness of allocation'],
              explanation: 'Swaps hours of manual reporting for a one-time access fix.',
              uncertaintyNotes: 'Verify whether analytics vendor supports multi-seat admin.',
              evidenceSources: buildEvidenceList('julian', ['MSG-019', 'MSG-021']),
            },
            {
              participantId: 'devon',
              participantName: 'Devon Okafor',
              involvementRole: 'indirect',
              estimatedEffect: 'possibly_beneficial',
              affectedDimensions: ['Autonomy and agency', 'Sense of purpose'],
              explanation: 'Directly unblocked from MSG-021 unauthorized error to execute audience reporting.',
              uncertaintyNotes: 'Confirm Dec 19 target works.',
              evidenceSources: buildEvidenceList('devon', ['MSG-021']),
            },
          ],
          capacityRatings: { coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' },
          memberWellBeingRating: 'positive',
          objectiveAchievementRating: 'positive',
          uncertaintiesAndFollowUpChecks: ['Confirm portal seat limits and documented recovery credentials.'],
          heuristicApScore: computeHeuristicApScore({ coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' }, weights),
          hasSubstantialIndividualAdverseEffect: false,
        },
        {
          id: 'alt_cred_pair',
          title: '2. 10-minute paired screen-share export + password vault handoff',
          categoryLabel: 'Fast workaround + knowledge transfer',
          substantiveChange:
            'If portal multi-user seats cannot be provisioned immediately today, Julian and Devon run a 10-minute export together and store role credentials in the shared Ops vault.',
          readyToSendMessage: `Hi @julian and @devon — if adding a new analytics admin seat takes vendor support, could you two hop on a 10-minute screen share today to export the CSV together and drop the shared team login in the vault?`,
          expectedBenefits: ['Unblocks Nadia today even if vendor RBAC lags.'],
          potentialDisadvantages: ['Requires 10 mins synchronous time.'],
          relevantPreferencesAndConstraints: ['PREF-JUL-01'],
          affectedMemberImpacts: [
            {
              participantId: 'julian',
              participantName: 'Julian Brooks',
              involvementRole: 'direct',
              estimatedEffect: 'possibly_beneficial',
              affectedDimensions: ['Workload and time pressure'],
              explanation: 'Caps Ops time investment at 10 minutes.',
              uncertaintyNotes: 'Confirm vendor 2FA rules.',
              evidenceSources: buildEvidenceList('julian', ['MSG-021']),
            },
          ],
          capacityRatings: { coordination: 'positive', adaptability: 'neutral', robustness: 'positive', acquisition: 'positive' },
          memberWellBeingRating: 'positive',
          objectiveAchievementRating: 'positive',
          uncertaintiesAndFollowUpChecks: ['Ensure audit trail in shared Ops vault (respecting accountability).'],
          heuristicApScore: computeHeuristicApScore({ coordination: 'positive', adaptability: 'neutral', robustness: 'positive', acquisition: 'positive' }, weights),
          hasSubstantialIndividualAdverseEffect: false,
        },
        {
          id: 'alt_cred_export_scope',
          title: '3. Export raw CSV once, transfer formatting & narrative summary to Marcus/Devon',
          categoryLabel: 'Task splitting',
          substantiveChange:
            'Limit Julian solely to downloading raw CSV exports while Devon/Marcus clean tables and select chart metrics.',
          readyToSendMessage: `Hi @julian — if you’re too swamped for portal setup today, just drop the raw Q3–Q4 CSV export in the Annual Report folder and @devon and @marcus can handle formatting and selection.`,
          expectedBenefits: ['Reduces Ops effort while moving data downstream immediately.'],
          potentialDisadvantages: ['Leaves legacy single-account credential vulnerability unfixed for next quarter.'],
          relevantPreferencesAndConstraints: ['Short-term relief; leaves FND-ACQ-01 root cause open'],
          affectedMemberImpacts: [
            {
              participantId: 'julian',
              participantName: 'Julian Brooks',
              involvementRole: 'direct',
              estimatedEffect: 'no_clear_effect',
              affectedDimensions: ['Workload and time pressure'],
              explanation: 'Smaller ask than formatting, but still triggers proxy export pattern.',
              uncertaintyNotes: 'Credentials stay siloed.',
              evidenceSources: buildEvidenceList('julian', ['MSG-019', 'MSG-021']),
            },
          ],
          capacityRatings: { coordination: 'neutral', adaptability: 'neutral', robustness: 'negative', acquisition: 'neutral' },
          memberWellBeingRating: 'neutral',
          objectiveAchievementRating: 'positive',
          uncertaintiesAndFollowUpChecks: ['Schedule credential migration right after Dec 22.'],
          heuristicApScore: computeHeuristicApScore({ coordination: 'neutral', adaptability: 'neutral', robustness: 'negative', acquisition: 'neutral' }, weights),
          hasSubstantialIndividualAdverseEffect: false,
        },
      ];
    }

    // Default / Delegation / Standup / Custom actions — generate 3 thoughtful, grounded alternatives
    return [
      {
        id: 'alt_async_structured',
        title: isMandatoryStandup
          ? '1. Async structured daily claim-check thread in #general + 10-min triage only for blockers'
          : isDelegateApproval
          ? '1. Pilot tiered delegation through Jan 15 with shared 4-item style checklist'
          : `1. Asynchronous scope proposal respecting ${primaryRecipient.shortName}’s focus blocks & explicit trade-offs`,
        categoryLabel: 'Async + preference-aligned workflow',
        substantiveChange: isMandatoryStandup
          ? 'Replace a mandatory 30-min morning standup with a 2-minute async post at 10:00 listing unowned requests and blockers; hold live calls only between blocked pairs.'
          : isDelegateApproval
          ? 'Adopt DEC-004 through Jan 15: Devon self-approves routine social teaser cards against a 4-point voice checklist while Sam retains final cover & print-proof sign-off.'
          : `Deliver the ask asynchronously during ${primaryRecipient.shortName}’s preferred review window with explicit context, clear priority ranking, and a negotiable timeline or modular scope.`,
        readyToSendMessage: isMandatoryStandup
          ? `Team proposal: instead of adding a daily 09:30 live standup across everyone’s morning focus & fellow blocks, let’s run a lightweight async triage post in #general each morning highlighting only unclaimed requests and active blockers—and trigger a quick 10-min huddle solely for people directly blocked.`
          : isDelegateApproval
          ? `Let’s run DEC-004 as an explicit pilot through Jan 15: @devon, you have green-light authority on routine Issue 14 social cards and captions against our 4-point editorial voice checklist, while I keep sign-off strictly on print covers and the Annual Report PDF.`
          : `Hi ${primaryRecipient.handle} — sharing context upfront for your review window: here is the desired outcome (${request.desiredOutcome || 'aligned team milestone'}). Rather than forcing a rigid crunch, could we confirm what fits cleanly alongside your current commitments (${primaryTasks[0]?.title ?? 'active projects'}), or split off a first modular milestone?`,
        expectedBenefits: [
          `Respects ${primaryRecipient.shortName}’s advisor-permitted work preferences and minimizes context-switching.`,
          'Turns implicit urgency into transparent, collaborative scope ownership.',
        ],
        potentialDisadvantages: [
          'Requires explicit confirmation reply rather than assuming silent compliance.',
        ],
        relevantPreferencesAndConstraints:
          referencedPrefsOut.length > 0
            ? referencedPrefsOut.map((r) => `${r.atomId}: ${r.statement}`)
            : ['Grounded in active Discord workload and blocker data'],
        affectedMemberImpacts: memberWorkloads.slice(0, 3).map((m) => ({
          participantId: m.pid,
          participantName: m.person?.name ?? m.pid,
          involvementRole: inferredRecipients.has(m.pid) ? 'direct' : 'indirect',
          estimatedEffect: 'likely_beneficial' as WellBeingEstimateLevel,
          affectedDimensions: ['Autonomy and agency', 'Clarity of expectations'],
          explanation: 'Protects deep work windows and creates transparent ownership expectations.',
          uncertaintyNotes: 'Monitor response rate over first 48 hours.',
          evidenceSources: buildEvidenceList(m.pid, m.pOpen.flatMap((t) => t.sourceMessageIds).slice(0, 2)),
        })),
        capacityRatings: { coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' },
        memberWellBeingRating: 'positive',
        objectiveAchievementRating: 'positive',
        uncertaintiesAndFollowUpChecks: ['Confirm owner acceptance explicitly within the channel.'],
        heuristicApScore: computeHeuristicApScore({ coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' }, weights),
        hasSubstantialIndividualAdverseEffect: false,
      },
      {
        id: 'alt_modular_handoff',
        title: isDelegateApproval
          ? '2. Paired Distribution + Copy check (DEC-003 + DEC-004 combined)'
          : '2. Modular two-stage deliverable with clear upstream prerequisites',
        categoryLabel: 'Structural decoupling & peer redundancy',
        substantiveChange: isDelegateApproval
          ? 'Pair Devon and Claire on routine social & copy checks so neither solo operator carries unchecked risk, removing Sam from routine queues.'
          : 'Split the requested action into a non-blocked preparatory phase (immediately executable) and a final verification phase anchored to upstream dependencies.',
        readyToSendMessage: isDelegateApproval
          ? `Proposal combining DEC-003 & DEC-004: for routine social assets and minor layout tweaks, let’s have @devon and @claire (or @nadia) do a fast two-person peer check while @sam focuses solely on print covers and full essay proofs.`
          : `Hi ${primaryRecipient.handle} — could we tackle the non-blocked 50% first and queue the remainder only after upstream dependencies clear? Let me know what inputs or permissions you need today.`,
        expectedBenefits: ['Reduces robustness risk through shared review and decouples work from blocked queues.'],
        potentialDisadvantages: ['Requires light coordination between two team roles.'],
        relevantPreferencesAndConstraints: ['Reduces single-controller bottlenecks across Editorial & Design'],
        affectedMemberImpacts: [
          {
            participantId: primaryRecipientId,
            participantName: primaryRecipient.name,
            involvementRole: 'direct',
            estimatedEffect: 'possibly_beneficial',
            affectedDimensions: ['Manageability of cognitive and emotional demands', 'Fairness of allocation'],
            explanation: 'Shares load and avoids stalled waiting.',
            uncertaintyNotes: 'Check current task saturation across paired colleagues.',
            evidenceSources: buildEvidenceList(primaryRecipientId, ['MSG-014', 'MSG-026']),
          },
        ],
        capacityRatings: { coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'neutral' },
        memberWellBeingRating: 'positive',
        objectiveAchievementRating: 'positive',
        uncertaintiesAndFollowUpChecks: ['Confirm peer turnaround expectations (<12h).'],
        heuristicApScore: computeHeuristicApScore({ coordination: 'positive', adaptability: 'positive', robustness: 'positive', acquisition: 'neutral' }, weights),
        hasSubstantialIndividualAdverseEffect: false,
      },
      {
        id: 'alt_timebox_trial',
        title: '3. Time-boxed experiment with explicit review checkpoint',
        categoryLabel: 'Adaptive governance trial',
        substantiveChange:
          'Treat the change as a bounded 5-day experiment rather than a permanent policy mandate, collecting voluntary impact feedback in the Intervention Tracker before locking permanently.',
        readyToSendMessage: `Let’s test this as a 5-day trial through Monday rather than a permanent rule: ${request.desiredOutcome || 'streamline handoffs'}. Afterward we’ll check how it affected everyone’s workload and decide whether to keep, adjust, or drop it.`,
        expectedBenefits: ['Lowers defensiveness and preserves adaptability while generating concrete evidence.'],
        potentialDisadvantages: ['Requires short follow-up reflection at end of trial window.'],
        relevantPreferencesAndConstraints: ['Closed-loop Adaptive Persistence feedback design'],
        affectedMemberImpacts: [
          {
            participantId: primaryRecipientId,
            participantName: primaryRecipient.name,
            involvementRole: 'direct',
            estimatedEffect: 'possibly_beneficial',
            affectedDimensions: ['Opportunity for input', 'Autonomy and agency'],
            explanation: 'Framing as a reversible trial invites honest participation.',
            uncertaintyNotes: 'Follow-up feedback stays strictly voluntary.',
            evidenceSources: buildEvidenceList(primaryRecipientId, []),
          },
        ],
        capacityRatings: { coordination: 'neutral', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' },
        memberWellBeingRating: 'positive',
        objectiveAchievementRating: 'positive',
        uncertaintiesAndFollowUpChecks: ['Log trial inside Intervention Tracker for voluntary review.'],
        heuristicApScore: computeHeuristicApScore({ coordination: 'neutral', adaptability: 'positive', robustness: 'positive', acquisition: 'positive' }, weights),
        hasSubstantialIndividualAdverseEffect: false,
      },
    ];
  };

  const alternatives = makeGenericAlternatives();
  const originalRatings: Record<AdaptiveCapacity, QualitativeRating> = {
    coordination: origCapacities[0].rating,
    adaptability: origCapacities[1].rating,
    robustness: origCapacities[2].rating,
    acquisition: origCapacities[3].rating,
  };

  const origRow: AdvisorComparisonRow = {
    optionId: 'original',
    label: 'Original Proposed Action',
    isOriginal: true,
    ...originalRatings,
    memberWellBeing: deriveMemberImpactScoreSummary(dynamicOriginalImpacts),
    objectiveAchievement: isDelegateApproval ? 'positive' : lackingEvidence ? 'uncertain' : 'neutral',
    heuristicApScore: computeHeuristicApScore(originalRatings, weights, lackingEvidence),
    hasSubstantialIndividualAdverseEffect: dynamicOriginalImpacts.some(
      (m) => m.estimatedEffect === 'likely_adverse' || m.estimatedEffect === 'possibly_adverse'
    ),
    adverseEffectSummary: dynamicOriginalImpacts
      .filter((m) => m.estimatedEffect === 'likely_adverse' || m.estimatedEffect === 'possibly_adverse')
      .map((m) => `${m.participantName}: ${m.affectedDimensions[0]}`)
      .join('; ') || undefined,
  };

  const altRows: AdvisorComparisonRow[] = alternatives.map((a) => ({
    optionId: a.id,
    label: a.title,
    isOriginal: false,
    ...a.capacityRatings,
    memberWellBeing: a.memberWellBeingRating,
    objectiveAchievement: a.objectiveAchievementRating,
    heuristicApScore: a.heuristicApScore,
    hasSubstantialIndividualAdverseEffect: a.hasSubstantialIndividualAdverseEffect,
    adverseEffectSummary: a.adverseEffectWarning,
  }));

  return {
    id: `adv_${Date.now()}`,
    createdAt: new Date().toISOString(),
    mode: 'demo',
    scenarioId,
    request,
    weights,
    insufficientEvidenceToRank: lackingEvidence,
    rankingNote: lackingEvidence
      ? 'Insufficient evidence to assign a definitive numerical ranking across options (multiple capacities uncertain or recipient preferences omitted/private). Review qualitative uncertainties first.'
      : 'Experimental weighted Adaptive Persistence heuristic AP(a). Individual adverse-effect alerts override team-average scores.',
    relevantContext: {
      projectsInScope,
      activeCommitmentsAndDeadlines,
      dependenciesAndBlockers,
      governanceConstraints,
      permittedPreferencesReferenced: referencedPrefsOut,
    },
    epistemicSummary: {
      knownFacts: [
        `${primaryRecipient.name} (${primaryRecipient.role}) holds ${primaryTasks.length} active task commitment(s)/approval(s) (${blockedTasksFor(primaryRecipientId).length} blocked).`,
        ...(hasRecipientPreferences
          ? [`${primaryPrefs.length} confirmed advisor-permitted Preference Atom(s) active for ${primaryRecipient.shortName}.`]
          : [`No confirmed advisor-permitted Preference Atoms found for ${primaryRecipient.shortName} (may be private, unconfirmed, or omitted).`]),
        ...dependenciesAndBlockers.slice(0, 2),
      ],
      plausibleInferences: [
        isDelegateApproval
          ? 'Delegation shifts routine review toward role alignment while keeping high-stakes print oversight intact.'
          : `Executing the action unmodified interacts with ${primaryRecipient.shortName}’s live project load and coordination dependencies.`,
      ],
      missingInformation: [
        ...(!hasRecipientPreferences
          ? [`No advisor-permitted working preferences recorded for ${primaryRecipient.shortName}; absence of a listed constraint does not mean no constraint exists.`]
          : []),
        'Exact unlogged hours remaining on concurrent Essay 2–4 and Annual Report drafts.',
        'Any private boundaries or offline preferences excluded by team member privacy settings.',
      ],
    },
    originalMemberImpacts: dynamicOriginalImpacts,
    originalCapacityEvaluations: origCapacities,
    comparisonRows: [origRow, ...altRows],
    alternatives,
    evidenceInspector: {
      citedMessageIds: Array.from(
        new Set(
          state.tasks
            .filter((t) => inferredRecipients.has(t.confirmedOwnerId ?? '') || t.projectId === request.relevantProjectId)
            .flatMap((t) => t.sourceMessageIds)
        )
      ).slice(0, 8),
      referencedTaskIds: state.tasks
        .filter((t) => t.status !== 'completed' && (inferredRecipients.has(t.confirmedOwnerId ?? '') || t.projectId === request.relevantProjectId))
        .map((t) => t.id)
        .slice(0, 8),
      referencedDecisionIds: state.decisions.slice(0, 4).map((d) => d.id),
      permittedPreferenceAtomIds: relevantPrefAtoms.map((a) => a.id),
      privacyExclusionNote:
        'Private preferences, team-only notes not permitted for Advisor use, and unconfirmed AI interpretations were strictly excluded.',
    },
    followups: [],
  };
}

export function answerDemoAdvisorFollowup(
  question: string,
  analysis: AdvisorAnalysisResult,
  state: OrganizationState
): AdvisorFollowupMessage {
  const q = question.toLowerCase();
  const permittedIds = new Set(analysis.evidenceInspector.permittedPreferenceAtomIds);
  const refs = state.preferenceAtoms.filter((a) => permittedIds.has(a.id));

  let answer = '';
  if (q.includes('private') || q.includes('hidden')) {
    answer =
      'Private or non-permitted Work-with-Me details are strictly gated out of Advisor reasoning and cannot be surfaced here. Only preferences marked "Advisor-permitted" and confirmed by the individual appear in evidence.';
  } else if (q.includes('why') || q.includes('impact') || q.includes('harm') || q.includes('adverse')) {
    const impacted = analysis.originalMemberImpacts
      .filter((m) => m.estimatedEffect === 'likely_adverse' || m.estimatedEffect === 'possibly_adverse')
      .map((m) => `• ${m.participantName} (${m.estimatedEffect.replace(/_/g, ' ')}): ${m.explanation}`)
      .join('\n');
    answer =
      impacted ||
      'No severe adverse impacts were identified on confirmed permitted constraints, though provisional uncertainties are noted above.';
  } else if (q.includes('best') || q.includes('rank') || q.includes('choose') || q.includes('recommend')) {
    if (analysis.insufficientEvidenceToRank) {
      answer =
        'Evidence is currently insufficient for a definitive automated ranking because key preferences or resource readiness are unconfirmed. Review Alternative 1 as a provisional collaborative option and clarify missing facts with your colleague.';
    } else {
      const sorted = [...analysis.alternatives]
        .filter((a) => !a.hasSubstantialIndividualAdverseEffect)
        .sort((a, b) => (b.heuristicApScore ?? -9) - (a.heuristicApScore ?? -9));
      const top = sorted[0] ?? analysis.alternatives[0];
      answer = `Under current Adaptive Persistence weights (C:${analysis.weights.coordination}, A:${analysis.weights.adaptability}, R:${analysis.weights.robustness}, Acq:${analysis.weights.acquisition}), "${top.title}" offers the strongest overall profile (AP(a) ≈ ${top.heuristicApScore ?? 'N/A'}) without triggering substantial individual adverse effects: ${top.substantiveChange}`;
    }
  } else {
    answer = `In the context of "${analysis.request.proposedAction}":\n• Key known facts: ${analysis.epistemicSummary.knownFacts.slice(0, 2).join(' ')}\n• Permitted preference guardrails: ${refs.length > 0 ? refs.map((r) => `${r.id} (${r.statement})`).join('; ') : 'None currently active/permitted for the direct recipient.'}\n• Next constructive step: consider adapting "${analysis.alternatives[0]?.title}" and logging it as an experiment if enacted.`;
  }

  return {
    id: `fup_${Date.now()}`,
    role: 'assistant',
    content: answer,
    timestamp: new Date().toISOString(),
    citedMessageIds: analysis.evidenceInspector.citedMessageIds.slice(0, 4),
    citedPreferenceIds: Array.from(permittedIds).slice(0, 4),
  };
}
