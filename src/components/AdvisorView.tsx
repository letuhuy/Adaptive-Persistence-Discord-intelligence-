import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Columns,
  Compass,
  Copy,
  Edit3,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AdaptiveCapacity,
  AdvisorActionRequest,
  AdvisorAlternative,
  AdvisorAnalysisResult,
  AdvisorUrgency,
  CapacityWeights,
  Intervention,
  OperatingMode,
  OrganizationState,
  QualitativeRating,
  WellBeingEstimateLevel,
} from '../types/organization';
import { ADVISOR_SCENARIO_PRESETS } from '../data/workWithMeDataset';
import {
  answerDemoAdvisorFollowup,
  computeHeuristicApScore,
  DEFAULT_CAPACITY_WEIGHTS,
  getAdvisorPermittedPreferences,
  recomputeAdvisorWeights,
  runDemoAdvisorAnalysis,
} from '../engine/advisorEngine';
import { EvidenceLinks } from './EvidenceLinks';

interface AdvisorViewProps {
  state: OrganizationState;
  operatingMode: OperatingMode;
  liveAiAvailable: boolean;
  onSaveAnalysis: (analysis: AdvisorAnalysisResult) => void;
  onUpdateAnalysis: (analysis: AdvisorAnalysisResult) => void;
  onSaveInterventionFromAdvisor: (intervention: Omit<Intervention, 'id' | 'createdAt'>) => void;
  onInspectMessage: (messageId: string) => void;
}

const WELLBEING_LABELS: Record<WellBeingEstimateLevel, { label: string; style: string }> = {
  likely_beneficial: { label: 'Likely beneficial', style: 'bg-[#ECFDF5] text-[#14532D]' },
  possibly_beneficial: { label: 'Possibly beneficial', style: 'bg-[#F0FDF4] text-[#166534]' },
  no_clear_effect: { label: 'No clear effect', style: 'bg-[#F4EFE6] text-[#57534E]' },
  possibly_adverse: { label: 'Possibly adverse', style: 'bg-[#FEF3C7] text-[#92400E]' },
  likely_adverse: { label: 'Likely adverse', style: 'bg-[#FEE2E2] text-[#991B1B]' },
  insufficient_information: { label: 'Insufficient info', style: 'bg-[#EAE4D9] text-[#57534E]' },
};

const RATING_STYLE: Record<QualitativeRating, { label: string; cls: string }> = {
  positive: { label: 'Positive', cls: 'text-[#14532D] bg-[#ECFDF5]' },
  neutral: { label: 'Neutral', cls: 'text-[#57534E] bg-[#F4EFE6]' },
  negative: { label: 'Negative', cls: 'text-[#991B1B] bg-[#FEE2E2]' },
  uncertain: { label: 'Uncertain', cls: 'text-[#92400E] bg-[#FEF3C7]' },
};

export const AdvisorView: React.FC<AdvisorViewProps> = ({
  state,
  operatingMode,
  liveAiAvailable,
  onSaveAnalysis,
  onUpdateAnalysis,
  onSaveInterventionFromAdvisor,
  onInspectMessage,
}) => {
  const defaultPreset = ADVISOR_SCENARIO_PRESETS[0];

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(defaultPreset.id);
  const [request, setRequest] = useState<AdvisorActionRequest>(defaultPreset.request);
  const [weights, setWeights] = useState<CapacityWeights>(DEFAULT_CAPACITY_WEIGHTS);
  const [showOptionalFields, setShowOptionalFields] = useState<boolean>(true);
  const [showWeights, setShowWeights] = useState<boolean>(false);

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Active analysis defaults to latest saved or computes preset 1 dynamically on first view
  const [activeAnalysis, setActiveAnalysis] = useState<AdvisorAnalysisResult | null>(() => {
    if (state.advisorAnalyses && state.advisorAnalyses.length > 0) {
      return state.advisorAnalyses[0];
    }
    return runDemoAdvisorAnalysis(
      defaultPreset.request,
      state,
      DEFAULT_CAPACITY_WEIGHTS,
      defaultPreset.id
    );
  });

  // UI interactive state
  const [expandedEvidenceMemberIds, setExpandedEvidenceMemberIds] = useState<Record<string, boolean>>({});
  const [showCapacityDetails, setShowCapacityDetails] = useState<boolean>(false);
  const [showEvidenceInspector, setShowEvidenceInspector] = useState<boolean>(false);
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [compareOptionIds, setCompareOptionIds] = useState<[string, string]>(['original', 'alt_modular_wave']);

  const [copiedAltId, setCopiedAltId] = useState<string | null>(null);
  const [editingAltId, setEditingAltId] = useState<string | null>(null);
  const [editAltMsgDraft, setEditAltMsgDraft] = useState<string>('');
  const [editAltChangeDraft, setEditAltChangeDraft] = useState<string>('');
  const [savedInterventionAltIds, setSavedInterventionAltIds] = useState<Record<string, boolean>>({});

  const [followupInput, setFollowupInput] = useState<string>('');
  const [isFollowupLoading, setIsFollowupLoading] = useState<boolean>(false);

  const permittedPrefs = useMemo(
    () => getAdvisorPermittedPreferences(state.preferenceAtoms, state.workWithMeProfiles),
    [state.preferenceAtoms, state.workWithMeProfiles]
  );

  const handleLoadScenario = (presetId: string) => {
    const preset = ADVISOR_SCENARIO_PRESETS.find((s) => s.id === presetId);
    if (!preset) return;
    setSelectedScenarioId(preset.id);
    setRequest(preset.request);
    setErrorMsg(null);
    if (operatingMode === 'demo') {
      const res = runDemoAdvisorAnalysis(preset.request, state, weights, preset.id);
      setActiveAnalysis(res);
      onSaveAnalysis(res);
      if (res.alternatives[0]) {
        setCompareOptionIds(['original', res.alternatives[0].id]);
      }
    }
  };

  const toggleRecipient = (pid: string) => {
    setRequest((prev) => {
      const exists = prev.intendedRecipients.includes(pid);
      return {
        ...prev,
        intendedRecipients: exists
          ? prev.intendedRecipients.filter((x) => x !== pid)
          : [...prev.intendedRecipients, pid],
      };
    });
  };

  const handleWeightChange = (cap: AdaptiveCapacity, val: number) => {
    const nextWeights = { ...weights, [cap]: val };
    setWeights(nextWeights);
    if (activeAnalysis) {
      const updated = recomputeAdvisorWeights(activeAnalysis, nextWeights);
      setActiveAnalysis(updated);
      onUpdateAnalysis(updated);
    }
  };

  const handleAnalyze = async () => {
    if (!request.proposedAction.trim()) {
      setErrorMsg('Enter a proposed message, request, decision, or action to analyze.');
      return;
    }
    setErrorMsg(null);

    if (operatingMode === 'demo') {
      const result = runDemoAdvisorAnalysis(
        request,
        state,
        weights,
        request.proposedAction ===
          ADVISOR_SCENARIO_PRESETS.find((s) => s.id === selectedScenarioId)?.request.proposedAction
          ? selectedScenarioId
          : undefined
      );
      setActiveAnalysis(result);
      onSaveAnalysis(result);
      if (result.alternatives[0]) {
        setCompareOptionIds(['original', result.alternatives[0].id]);
      }
      return;
    }

    if (!liveAiAvailable) {
      setErrorMsg(
        'Live AI mode requires GEMINI_API_KEY configured on the server. Switch to Demo mode to run grounded deterministic Advisor analysis, or configure the key.'
      );
      return;
    }

    setIsAnalyzing(true);
    try {
      // Strictly strip all private and unconfirmed preferences before sending to Gemini
      const safeContext = {
        participants: state.participants.map((p) => {
          const prof = state.workWithMeProfiles.find((w) => w.participantId === p.id);
          return {
            id: p.id,
            name: p.name,
            role: p.role,
            temporaryStatus:
              prof?.enabled && prof.defaultSharingPermission === 'advisor_permitted'
                ? prof.temporaryStatus
                : null,
          };
        }),
        projects: state.projects,
        tasks: state.tasks.map((t) => ({
          id: t.id,
          projectId: t.projectId,
          title: t.title,
          confirmedOwnerId: t.confirmedOwnerId,
          proposedOwnerId: t.proposedOwnerId,
          ownershipType: t.ownershipType,
          deadline: t.deadline,
          status: t.status,
          blockedReason: t.blockedReason,
          missingResources: t.missingResources,
          approvalRequiredById: t.approvalRequiredById,
          sourceMessageIds: t.sourceMessageIds,
        })),
        decisions: state.decisions,
        advisorPermittedPreferenceAtoms: permittedPrefs.map((a) => ({
          id: a.id,
          participantId: a.participantId,
          category: a.category,
          kind: a.kind,
          statement: a.statement,
          context: a.context,
          importance: a.importance,
          conditions: a.conditions,
        })),
        recentMessages: state.messages.slice(-30).map((m) => ({
          id: m.id,
          channel: m.channel,
          authorId: m.authorId,
          displayTime: m.displayTime,
          content: m.content,
        })),
      };

      const res = await fetch('/api/advisor/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request, weights, stateContext: safeContext }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Advisor Gemini analysis failed.');

      const prefMap = new Map(permittedPrefs.map((a) => [a.id, a]));
      const pNameMap = new Map(state.participants.map((p) => [p.id, p.name]));
      const validMsgIds = new Set(state.messages.map((m) => m.id));
      const validTaskIds = new Set(state.tasks.map((t) => t.id));
      const validDecIds = new Set(state.decisions.map((d) => d.id));

      const referencedPrefIds: string[] = (
        data.relevantContext?.referencedPreferenceAtomIds || []
      ).filter((id: string) => prefMap.has(id));

      const formattedAlts: AdvisorAlternative[] = (data.alternatives || []).map(
        (alt: Record<string, unknown>, idx: number) => {
          const capRatings = alt.capacityRatings as Record<AdaptiveCapacity, QualitativeRating>;
          return {
            id: String(alt.id || `alt_live_${idx + 1}`),
            title: String(alt.title || `Alternative ${idx + 1}`),
            categoryLabel: String(alt.categoryLabel || 'Substantive alternative'),
            substantiveChange: String(alt.substantiveChange || ''),
            readyToSendMessage: String(alt.readyToSendMessage || ''),
            expectedBenefits: Array.isArray(alt.expectedBenefits)
              ? (alt.expectedBenefits as string[])
              : [],
            potentialDisadvantages: Array.isArray(alt.potentialDisadvantages)
              ? (alt.potentialDisadvantages as string[])
              : [],
            relevantPreferencesAndConstraints: Array.isArray(
              alt.relevantPreferencesAndConstraints
            )
              ? (alt.relevantPreferencesAndConstraints as string[])
              : [],
            affectedMemberImpacts: Array.isArray(alt.affectedMemberImpacts)
              ? (alt.affectedMemberImpacts as AdvisorAlternative['affectedMemberImpacts'])
              : [],
            capacityRatings: capRatings,
            memberWellBeingRating: (alt.memberWellBeingRating as QualitativeRating) || 'neutral',
            objectiveAchievementRating:
              (alt.objectiveAchievementRating as QualitativeRating) || 'neutral',
            uncertaintiesAndFollowUpChecks: Array.isArray(alt.uncertaintiesAndFollowUpChecks)
              ? (alt.uncertaintiesAndFollowUpChecks as string[])
              : [],
            heuristicApScore: computeHeuristicApScore(
              capRatings,
              weights,
              Boolean(data.insufficientEvidenceToRank)
            ),
            hasSubstantialIndividualAdverseEffect: Boolean(
              alt.hasSubstantialIndividualAdverseEffect
            ),
            adverseEffectWarning: alt.adverseEffectWarning
              ? String(alt.adverseEffectWarning)
              : undefined,
          };
        }
      );

      const origCaps = data.originalCapacityEvaluations as AdvisorAnalysisResult['originalCapacityEvaluations'];
      const origRatings: Record<AdaptiveCapacity, QualitativeRating> = {
        coordination: origCaps.find((c) => c.capacity === 'coordination')?.rating ?? 'uncertain',
        adaptability: origCaps.find((c) => c.capacity === 'adaptability')?.rating ?? 'uncertain',
        robustness: origCaps.find((c) => c.capacity === 'robustness')?.rating ?? 'uncertain',
        acquisition: origCaps.find((c) => c.capacity === 'acquisition')?.rating ?? 'uncertain',
      };

      const origImpacts = data.originalMemberImpacts as AdvisorAnalysisResult['originalMemberImpacts'];
      const origAdverse = origImpacts.some(
        (m) => m.estimatedEffect === 'likely_adverse' || m.estimatedEffect === 'possibly_adverse'
      );

      const analysis: AdvisorAnalysisResult = {
        id: `adv_live_${Date.now()}`,
        createdAt: new Date().toISOString(),
        mode: 'live',
        request,
        weights,
        insufficientEvidenceToRank: Boolean(data.insufficientEvidenceToRank),
        rankingNote: String(data.rankingNote || ''),
        relevantContext: {
          projectsInScope: data.relevantContext?.projectsInScope || [],
          activeCommitmentsAndDeadlines:
            data.relevantContext?.activeCommitmentsAndDeadlines || [],
          dependenciesAndBlockers: data.relevantContext?.dependenciesAndBlockers || [],
          governanceConstraints: data.relevantContext?.governanceConstraints || [],
          permittedPreferencesReferenced: referencedPrefIds.map((pid) => {
            const atom = prefMap.get(pid)!;
            return {
              atomId: atom.id,
              participantId: atom.participantId,
              participantName: pNameMap.get(atom.participantId) ?? atom.participantId,
              kind: atom.kind,
              statement: atom.statement,
            };
          }),
        },
        epistemicSummary: data.epistemicSummary,
        originalMemberImpacts: origImpacts,
        originalCapacityEvaluations: origCaps,
        comparisonRows: [
          {
            optionId: 'original',
            label: 'Original Proposed Action',
            isOriginal: true,
            ...origRatings,
            memberWellBeing: origImpacts.some((m) => m.estimatedEffect === 'likely_adverse')
              ? 'negative'
              : origImpacts.some((m) => m.estimatedEffect === 'possibly_adverse')
              ? 'negative'
              : origImpacts.some((m) => m.estimatedEffect === 'likely_beneficial')
              ? 'positive'
              : 'neutral',
            objectiveAchievement:
              (data.originalObjectiveRating as QualitativeRating) || 'neutral',
            heuristicApScore: computeHeuristicApScore(
              origRatings,
              weights,
              Boolean(data.insufficientEvidenceToRank)
            ),
            hasSubstantialIndividualAdverseEffect: origAdverse,
          },
          ...formattedAlts.map((a) => ({
            optionId: a.id,
            label: a.title,
            isOriginal: false,
            ...a.capacityRatings,
            memberWellBeing: a.memberWellBeingRating,
            objectiveAchievement: a.objectiveAchievementRating,
            heuristicApScore: a.heuristicApScore,
            hasSubstantialIndividualAdverseEffect: a.hasSubstantialIndividualAdverseEffect,
            adverseEffectSummary: a.adverseEffectWarning,
          })),
        ],
        alternatives: formattedAlts,
        evidenceInspector: {
          citedMessageIds: (data.citedMessageIds || []).filter((id: string) =>
            validMsgIds.has(id)
          ),
          referencedTaskIds: (data.referencedTaskIds || []).filter((id: string) =>
            validTaskIds.has(id)
          ),
          referencedDecisionIds: (data.referencedDecisionIds || []).filter((id: string) =>
            validDecIds.has(id)
          ),
          permittedPreferenceAtomIds: referencedPrefIds,
          privacyExclusionNote:
            'Strictly excluded all private preferences, unconfirmed AI interpretations, and restricted notes before sending context to Gemini.',
        },
        followups: [],
      };

      setActiveAnalysis(analysis);
      onSaveAnalysis(analysis);
      if (formattedAlts[0]) {
        setCompareOptionIds(['original', formattedAlts[0].id]);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Advisor analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleCopyMessage = async (alt: AdvisorAlternative) => {
    try {
      await navigator.clipboard.writeText(alt.readyToSendMessage);
      setCopiedAltId(alt.id);
      setTimeout(() => setCopiedAltId((prev) => (prev === alt.id ? null : prev)), 1800);
    } catch {
      setErrorMsg('Clipboard access unavailable in this browser; select and copy the draft text manually.');
    }
  };

  const handleSaveAltEdit = (altId: string) => {
    if (!activeAnalysis) return;
    const updated: AdvisorAnalysisResult = {
      ...activeAnalysis,
      alternatives: activeAnalysis.alternatives.map((a) =>
        a.id === altId
          ? {
              ...a,
              substantiveChange: editAltChangeDraft.trim() || a.substantiveChange,
              readyToSendMessage: editAltMsgDraft.trim() || a.readyToSendMessage,
            }
          : a
      ),
    };
    setActiveAnalysis(updated);
    onUpdateAnalysis(updated);
    setEditingAltId(null);
  };

  const handleSaveAsIntervention = (alt: AdvisorAlternative) => {
    if (!activeAnalysis) return;
    const responsibleId = request.intendedRecipients[0] ?? 'sam';
    onSaveInterventionFromAdvisor({
      sourceAdvisorAnalysisId: activeAnalysis.id,
      originalProblem: `Proposed action risk: "${activeAnalysis.request.proposedAction}"`,
      proposedChange: `${alt.title} — ${alt.substantiveChange}`,
      responsiblePersonId: responsibleId,
      status: 'proposed',
      expectedImprovement: alt.expectedBenefits.join(' '),
      evaluationCriteria:
        alt.uncertaintiesAndFollowUpChecks.join(' ') ||
        'Monitor delivery milestone & collect voluntary feedback from affected team members.',
      subsequentEvidence: 'Saved from Adaptive Persistence Advisor; awaiting enactment.',
      subsequentMessageIds: activeAnalysis.evidenceInspector.citedMessageIds.slice(0, 3),
      observedOutcome: 'Pending enactment and voluntary team feedback.',
      originalProposedAction: activeAnalysis.request.proposedAction,
      selectedAlternativeTitle: alt.title,
      selectedAlternativeMessage: alt.readyToSendMessage,
      predictedConsequences: `Capacities (C:${alt.capacityRatings.coordination}, A:${alt.capacityRatings.adaptability}, R:${alt.capacityRatings.robustness}, Acq:${alt.capacityRatings.acquisition}). Expected benefits: ${alt.expectedBenefits.join('; ')}`,
      affectedMemberFeedback: [],
    });
    setSavedInterventionAltIds((prev) => ({ ...prev, [alt.id]: true }));
  };

  const handleAskFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = followupInput.trim();
    if (!q || !activeAnalysis || isFollowupLoading) return;
    setFollowupInput('');
    setErrorMsg(null);

    const userMsg = {
      id: `fup_u_${Date.now()}`,
      role: 'user' as const,
      content: q,
      timestamp: new Date().toISOString(),
    };

    const withUser: AdvisorAnalysisResult = {
      ...activeAnalysis,
      followups: [...activeAnalysis.followups, userMsg],
    };
    setActiveAnalysis(withUser);

    if (operatingMode === 'demo' || !liveAiAvailable) {
      const reply = answerDemoAdvisorFollowup(q, withUser, state);
      const finalAnalysis = {
        ...withUser,
        followups: [...withUser.followups, reply],
      };
      setActiveAnalysis(finalAnalysis);
      onUpdateAnalysis(finalAnalysis);
      return;
    }

    setIsFollowupLoading(true);
    try {
      const res = await fetch('/api/advisor/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          analysisSummary: {
            request: withUser.request,
            epistemicSummary: withUser.epistemicSummary,
            originalMemberImpacts: withUser.originalMemberImpacts,
            alternatives: withUser.alternatives.map((a) => ({
              title: a.title,
              substantiveChange: a.substantiveChange,
              capacityRatings: a.capacityRatings,
              hasSubstantialIndividualAdverseEffect: a.hasSubstantialIndividualAdverseEffect,
            })),
          },
          permittedPreferences: permittedPrefs
            .filter((p) => withUser.evidenceInspector.permittedPreferenceAtomIds.includes(p.id))
            .map((p) => ({ id: p.id, participantId: p.participantId, kind: p.kind, statement: p.statement })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Follow-up failed');

      const reply = {
        id: `fup_a_${Date.now()}`,
        role: 'assistant' as const,
        content: String(data.answer),
        timestamp: new Date().toISOString(),
      };
      const finalAnalysis = {
        ...withUser,
        followups: [...withUser.followups, reply],
      };
      setActiveAnalysis(finalAnalysis);
      onUpdateAnalysis(finalAnalysis);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Follow-up question failed.');
    } finally {
      setIsFollowupLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E5DFD3]">
        <div>
          <p className="text-xs text-[#78716C]">
            Adaptive Persistence Advisor · Privacy-Filtered Working Preferences + EMCT Trade-off Analysis ·{' '}
            {operatingMode === 'live' ? 'Live Gemini AI' : 'Demo Contextual Engine'}
          </p>
          <h1 className="font-serif text-2xl font-normal text-[#1C1917] mt-1">
            Organizational Action Advisor
          </h1>
        </div>
        <div className="text-xs text-[#57534E] flex items-center gap-2 shrink-0">
          <Lock className="w-3.5 h-3.5 text-[#1B4332]" />
          <span>{permittedPrefs.length} confirmed advisor-permitted preference(s) active</span>
        </div>
      </div>

      {/* SECTION 1: PROPOSED ACTION & SCENARIO PRESETS */}
      <section className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-medium text-[#1C1917]">
              1. Proposed Action, Request, or Decision
            </h2>
            <p className="text-xs text-[#57534E] mt-0.5">
              Evaluate potential consequences on team members and Adaptive Persistence before acting.
            </p>
          </div>

          <select
            aria-label="Load prebuilt demonstration scenario"
            value={selectedScenarioId}
            onChange={(e) => handleLoadScenario(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-md text-[#1C1917] max-w-sm"
          >
            {ADVISOR_SCENARIO_PRESETS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.category}
              </option>
            ))}
          </select>
        </div>

        <textarea
          rows={3}
          value={request.proposedAction}
          onChange={(e) => setRequest((prev) => ({ ...prev, proposedAction: e.target.value }))}
          placeholder="Describe a draft message, task assignment, deadline change, feedback plan, or process change…"
          className="w-full p-3.5 text-sm bg-[#FBF9F5] border border-[#E5DFD3] rounded-md focus:outline-none focus:border-[#1B4332] text-[#1C1917]"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowOptionalFields((v) => !v)}
              className="text-[#57534E] hover:text-[#1C1917] underline cursor-pointer"
            >
              {showOptionalFields ? 'Hide structured context fields' : 'Show recipients, project & constraints'}
            </button>
            <button
              type="button"
              onClick={() => setShowWeights((v) => !v)}
              className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#1C1917] underline cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{showWeights ? 'Hide capacity weights' : 'Adjust EMCT capacity weights'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeAnalysis && (
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={isAnalyzing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-[#F4EFE6] hover:bg-[#EAE4D9] rounded-md transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                <span>Reanalyze</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={isAnalyzing || !request.proposedAction.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] disabled:opacity-45 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{isAnalyzing ? 'Evaluating action…' : 'Evaluate impact & alternatives'}</span>
            </button>
          </div>
        </div>

        {/* Optional Structured Fields */}
        {showOptionalFields && (
          <div className="pt-4 border-t border-[#EAE4D9] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="md:col-span-2 lg:col-span-3 space-y-1.5">
              <div className="font-medium text-[#57534E]">Intended recipient(s)</div>
              <div className="flex flex-wrap gap-2">
                {state.participants.map((p) => {
                  const selected = request.intendedRecipients.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleRecipient(p.id)}
                      className={`px-2.5 py-1 rounded-sm border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#1B4332] text-[#FBF9F5] border-[#1B4332]'
                          : 'bg-[#FBF9F5] text-[#57534E] border-[#E5DFD3] hover:border-[#1B4332]'
                      }`}
                    >
                      {p.name} ({p.shortName})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-[#57534E]">Relevant project</label>
              <select
                value={request.relevantProjectId}
                onChange={(e) => setRequest((prev) => ({ ...prev, relevantProjectId: e.target.value }))}
                className="w-full px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
              >
                <option value="none">Organization-wide / None</option>
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-[#57534E]">Urgency level</label>
              <select
                value={request.urgency}
                onChange={(e) =>
                  setRequest((prev) => ({ ...prev, urgency: e.target.value as AdvisorUrgency }))
                }
                className="w-full px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-[#57534E]">Proposed deadline (optional)</label>
              <input
                type="text"
                value={request.proposedDeadline}
                onChange={(e) => setRequest((prev) => ({ ...prev, proposedDeadline: e.target.value }))}
                placeholder="e.g. 2026-12-18 or Tomorrow 09:00"
                className="w-full px-2.5 py-1.5 font-mono bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
              />
            </div>

            <div className="md:col-span-2 lg:col-span-2 space-y-1">
              <label className="block font-medium text-[#57534E]">Desired outcome</label>
              <input
                type="text"
                value={request.desiredOutcome}
                onChange={(e) => setRequest((prev) => ({ ...prev, desiredOutcome: e.target.value }))}
                className="w-full px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-[#57534E]">Fixed / unchangeable constraints</label>
              <input
                type="text"
                value={request.fixedConstraints}
                onChange={(e) => setRequest((prev) => ({ ...prev, fixedConstraints: e.target.value }))}
                placeholder="e.g. Fixed print freight cutoff…"
                className="w-full px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
              />
            </div>
          </div>
        )}

        {/* Experimental Capacity Weight Controls */}
        {showWeights && (
          <div className="pt-4 border-t border-[#EAE4D9] space-y-2 text-xs">
            <div className="font-semibold text-[#1C1917]">
              Experimental Multi-Objective Capacity Weights — AP(a) Heuristic
            </div>
            <p className="text-[#57534E]">
              Equal weight (1.0) by default. Adjusting weights dynamically recomputes heuristic option profiles, subject to individual-harm warnings and missing-evidence safeguards.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              {(['coordination', 'adaptability', 'robustness', 'acquisition'] as AdaptiveCapacity[]).map(
                (cap) => (
                  <div key={cap} className="p-2.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm space-y-1">
                    <div className="flex justify-between font-medium capitalize text-[#1C1917]">
                      <span>{cap}</span>
                      <span className="font-mono">{weights[cap].toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={3}
                      step={0.5}
                      value={weights[cap]}
                      aria-label={`Weight for ${cap}`}
                      onChange={(e) => handleWeightChange(cap, Number(e.target.value))}
                      className="w-full accent-[#1B4332]"
                    />
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="p-4 bg-[#FEE2E2]/55 border border-[#991B1B]/30 rounded-md flex items-start gap-3 text-xs text-[#991B1B]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>{errorMsg}</div>
        </div>
      )}

      {activeAnalysis && (
        <>
          {/* SECTION 2: RELEVANT CONTEXT & EPISTEMIC SEPARATION */}
          <section className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-5">
            <div>
              <h2 className="font-serif text-lg font-medium text-[#1C1917]">
                2. Relevant Organizational & Preference Context
              </h2>
              <p className="text-xs text-[#57534E] mt-0.5">
                Grounded in live projects, workloads, governance rules, and confirmed Advisor-permitted preferences only.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
              <div className="space-y-3">
                <div className="font-semibold text-[#1C1917]">Active Commitments, Blockers & Projects</div>
                {activeAnalysis.relevantContext.projectsInScope.map((p) => (
                  <div key={p.id} className="p-2.5 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm">
                    <div className="font-semibold text-[#1C1917]">{p.name}</div>
                    <div className="text-[#57534E] mt-0.5">{p.statusSummary}</div>
                  </div>
                ))}
                {activeAnalysis.relevantContext.activeCommitmentsAndDeadlines.length > 0 && (
                  <ul className="space-y-1 text-[#57534E]">
                    {activeAnalysis.relevantContext.activeCommitmentsAndDeadlines.map((c, idx) => (
                      <li key={idx}>• {c}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-3">
                <div className="font-semibold text-[#1C1917]">
                  Advisor-Permitted Preferences in Scope ({activeAnalysis.relevantContext.permittedPreferencesReferenced.length})
                </div>
                {activeAnalysis.relevantContext.permittedPreferencesReferenced.length === 0 ? (
                  <div className="p-3 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm text-[#57534E]">
                    No confirmed Advisor-permitted preferences found for the selected recipients.
                    Absence of documented constraints does not imply absence of real constraints.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeAnalysis.relevantContext.permittedPreferencesReferenced.map((pref) => (
                      <div key={pref.atomId} className="p-2.5 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#78716C]">
                          <span className="font-semibold text-[#1C1917]">{pref.participantName}</span>
                          <span className="font-mono">{pref.atomId} · {pref.kind.replace(/_/g, ' ')}</span>
                        </div>
                        <div className="text-[#1C1917] mt-1">{pref.statement}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Known Facts / Plausible Inferences / Missing Info */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[#EAE4D9] text-xs">
              <div className="space-y-1.5">
                <div className="font-semibold text-[#14532D]">Directly Observed Known Facts</div>
                <ul className="space-y-1 text-[#57534E]">
                  {activeAnalysis.epistemicSummary.knownFacts.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold text-[#92400E]">Plausible Inferences</div>
                <ul className="space-y-1 text-[#57534E]">
                  {activeAnalysis.epistemicSummary.plausibleInferences.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold text-[#57534E]">Missing Information & Uncertainties</div>
                <ul className="space-y-1 text-[#57534E]">
                  {activeAnalysis.epistemicSummary.missingInformation.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* SECTION 3: IMPACT PREVIEW ON TEAM MEMBERS */}
          <section className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4">
            <div>
              <h2 className="font-serif text-lg font-medium text-[#1C1917]">
                3. Working-Condition Impact Preview (Original Action)
              </h2>
              <p className="text-xs text-[#57534E] mt-0.5">
                Provisional contextual estimates on directly and indirectly affected colleagues. Not a psychological assessment.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeAnalysis.originalMemberImpacts.map((imp) => {
                const badge = WELLBEING_LABELS[imp.estimatedEffect];
                const evOpen = expandedEvidenceMemberIds[imp.participantId] ?? false;
                return (
                  <div
                    key={imp.participantId}
                    className="p-4 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-sm text-[#1C1917]">
                          {imp.participantName}
                        </span>
                        <span className="ml-2 text-[11px] uppercase tracking-wider text-[#78716C]">
                          {imp.involvementRole}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-sm font-medium ${badge.style}`}>
                        {badge.label}
                      </span>
                    </div>

                    <div className="text-[11px] text-[#78716C]">
                      Dimensions: {imp.affectedDimensions.join(' · ')}
                    </div>

                    <p className="text-[#1C1917] leading-relaxed">{imp.explanation}</p>
                    <p className="text-[11px] text-[#78716C] italic">
                      Uncertainty: {imp.uncertaintyNotes}
                    </p>

                    {imp.evidenceSources.length > 0 && (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedEvidenceMemberIds((prev) => ({
                              ...prev,
                              [imp.participantId]: !evOpen,
                            }))
                          }
                          className="text-[11px] font-medium text-[#1B4332] hover:underline cursor-pointer"
                        >
                          {evOpen ? 'Hide permitted evidence' : `Inspect ${imp.evidenceSources.length} evidence reference(s)`}
                        </button>
                        {evOpen && (
                          <div className="mt-2 pt-2 border-t border-[#EAE4D9] flex flex-wrap gap-2">
                            {imp.evidenceSources.map((src, idx) =>
                              src.type === 'discord' ? (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => onInspectMessage(src.refId)}
                                  className="font-mono text-[11px] text-[#1B4332] underline cursor-pointer"
                                >
                                  {src.label}
                                </button>
                              ) : (
                                <span
                                  key={idx}
                                  className="font-mono text-[11px] text-[#57534E] bg-white px-1.5 py-0.5 border border-[#E5DFD3] rounded-sm"
                                >
                                  {src.label}
                                </span>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* SECTION 4: ADAPTIVE PERSISTENCE COMPARISON TABLE */}
          <section className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-medium text-[#1C1917]">
                  4. Adaptive Persistence Evaluation & Multi-Objective Comparison
                </h2>
                <p className="text-xs text-[#57534E] mt-0.5">{activeAnalysis.rankingNote}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setCompareMode((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm border transition-colors cursor-pointer ${
                    compareMode
                      ? 'bg-[#1B4332] text-[#FBF9F5] border-[#1B4332]'
                      : 'bg-[#FBF9F5] text-[#1C1917] border-[#E5DFD3] hover:border-[#1B4332]'
                  }`}
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span>{compareMode ? 'Close comparison' : 'Compare alternatives'}</span>
                </button>
              </div>
            </div>

            {activeAnalysis.insufficientEvidenceToRank && (
              <div className="p-3 bg-[#FEF3C7]/60 border border-[#D97706]/30 rounded-sm text-xs text-[#92400E] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Insufficient verified preference/resource evidence to rank options numerically; review qualitative uncertainties before selecting.
                </span>
              </div>
            )}

            <div className="overflow-x-auto border border-[#E5DFD3] rounded-sm">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F4EFE6]/70 border-b border-[#E5DFD3] text-[#57534E]">
                    <th className="py-2.5 px-3 font-medium">Option</th>
                    <th className="py-2.5 px-3 font-medium">Coordination</th>
                    <th className="py-2.5 px-3 font-medium">Adaptability</th>
                    <th className="py-2.5 px-3 font-medium">Robustness</th>
                    <th className="py-2.5 px-3 font-medium">Acquisition</th>
                    <th className="py-2.5 px-3 font-medium">Well-Being</th>
                    <th className="py-2.5 px-3 font-medium">Objective</th>
                    <th className="py-2.5 px-3 font-medium text-right">AP(a) Heuristic</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D9]">
                  {activeAnalysis.comparisonRows.map((row) => (
                    <tr
                      key={row.optionId}
                      className={row.isOriginal ? 'bg-[#FBF9F5]/80' : 'bg-white hover:bg-[#FBF9F5]/60'}
                    >
                      <td className="py-2.5 px-3 font-medium text-[#1C1917] max-w-xs">
                        <div>{row.label}</div>
                        {row.hasSubstantialIndividualAdverseEffect && (
                          <div className="text-[11px] text-[#991B1B] mt-0.5 font-normal">
                            Individual adverse-effect warning
                          </div>
                        )}
                      </td>
                      {(
                        [
                          'coordination',
                          'adaptability',
                          'robustness',
                          'acquisition',
                          'memberWellBeing',
                          'objectiveAchievement',
                        ] as const
                      ).map((field) => {
                        const r = RATING_STYLE[row[field]];
                        return (
                          <td key={field} className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-sm font-medium ${r.cls}`}>
                              {r.label}
                            </span>
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1C1917]">
                        {row.heuristicApScore === null ? 'Withheld' : row.heuristicApScore.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Side-by-side comparison inspector */}
            {compareMode && (
              <div className="p-4 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md space-y-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[#1C1917]">Compare side-by-side:</span>
                  {[0, 1].map((slot) => (
                    <select
                      key={slot}
                      value={compareOptionIds[slot]}
                      onChange={(e) => {
                        const next: [string, string] = [...compareOptionIds] as [string, string];
                        next[slot] = e.target.value;
                        setCompareOptionIds(next);
                      }}
                      className="px-2.5 py-1 bg-white border border-[#E5DFD3] rounded-sm"
                    >
                      <option value="original">Original Proposed Action</option>
                      {activeAnalysis.alternatives.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title}
                        </option>
                      ))}
                    </select>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {compareOptionIds.map((optId, idx) => {
                    const alt = activeAnalysis.alternatives.find((a) => a.id === optId);
                    const row = activeAnalysis.comparisonRows.find((r) => r.optionId === optId);
                    return (
                      <div key={idx} className="p-3 bg-white border border-[#E5DFD3] rounded-sm space-y-1.5">
                        <div className="font-semibold text-[#1C1917]">
                          {alt ? alt.title : 'Original Proposed Action'}
                        </div>
                        <p className="text-[#57534E]">
                          {alt ? alt.substantiveChange : activeAnalysis.request.proposedAction}
                        </p>
                        <div className="font-mono text-[11px] text-[#78716C]">
                          AP(a): {row?.heuristicApScore ?? 'Withheld'} · Adverse individual risk:{' '}
                          {row?.hasSubstantialIndividualAdverseEffect ? 'Yes (flagged)' : 'No'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Multi-scale & Horizon toggle for original action */}
            <div>
              <button
                type="button"
                onClick={() => setShowCapacityDetails((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4332] hover:underline cursor-pointer"
              >
                {showCapacityDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>
                  {showCapacityDetails
                    ? 'Hide multi-scale & short/long-term breakdown'
                    : 'Show multi-scale (individual → organization) & temporal breakdown for original action'}
                </span>
              </button>

              {showCapacityDetails && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3 text-xs">
                  {activeAnalysis.originalCapacityEvaluations.map((ev) => (
                    <div key={ev.capacity} className="p-3.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold capitalize text-[#1C1917]">{ev.capacity}</span>
                        <span className={`px-2 py-0.5 rounded-sm font-medium ${RATING_STYLE[ev.rating].cls}`}>
                          {RATING_STYLE[ev.rating].label}
                        </span>
                      </div>
                      <p className="text-[#57534E]">{ev.explanation}</p>
                      <div className="text-[11px] text-[#78716C] space-y-0.5 pt-1 border-t border-[#EAE4D9]">
                        <div><strong>Individual:</strong> {ev.multiScaleEffects.individual}</div>
                        <div><strong>Collaborators:</strong> {ev.multiScaleEffects.collaborators}</div>
                        <div><strong>Projects:</strong> {ev.multiScaleEffects.projects}</div>
                        <div><strong>Organization:</strong> {ev.multiScaleEffects.organization}</div>
                        <div><strong>Short-term / Longer-term:</strong> {ev.shortTermEffect} → {ev.longerTermEffect}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* SECTION 5: RECOMMENDED ALTERNATIVES */}
          <section className="space-y-4">
            <div>
              <h2 className="font-serif text-lg font-medium text-[#1C1917]">
                5. Recommended Substantive Alternatives ({activeAnalysis.alternatives.length})
              </h2>
              <p className="text-xs text-[#57534E] mt-0.5">
                Each alternative modifies timing, responsibility allocation, modular scope, communication channel, or process—never auto-sent without your review.
              </p>
            </div>

            {activeAnalysis.alternatives.map((alt) => {
              const isEditing = editingAltId === alt.id;
              const isSaved = savedInterventionAltIds[alt.id];
              return (
                <article
                  key={alt.id}
                  className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#EAE4D9]">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-[#78716C]">
                        {alt.categoryLabel}
                      </div>
                      <h3 className="font-serif text-lg font-medium text-[#1C1917] mt-0.5">
                        {alt.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                      <span className="font-mono px-2 py-0.5 bg-[#F4EFE6] rounded-sm text-[#1C1917]">
                        AP(a): {alt.heuristicApScore === null ? 'N/A' : alt.heuristicApScore.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {alt.hasSubstantialIndividualAdverseEffect && (
                    <div className="p-3 bg-[#FEE2E2]/65 border border-[#991B1B]/30 rounded-sm text-xs text-[#991B1B] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <strong>Individual Adverse-Effect Warning:</strong>{' '}
                        {alt.adverseEffectWarning ||
                          'Substantial risk of harm or firm-boundary violation for at least one individual.'}
                      </div>
                    </div>
                  )}

                  {!isEditing ? (
                    <>
                      <p className="text-xs text-[#1C1917] leading-relaxed">
                        <strong>Substantive structural change:</strong> {alt.substantiveChange}
                      </p>

                      <div className="p-4 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                          Ready-to-send draft message (user-editable)
                        </div>
                        <p className="text-sm text-[#1C1917] leading-relaxed">
                          {alt.readyToSendMessage}
                        </p>
                      </div>
                    </>
                  ) : (
                    <div className="p-4 bg-[#FBF9F5] border border-[#1B4332]/40 rounded-sm space-y-3 text-xs">
                      <div className="font-semibold text-[#1C1917]">Edit alternative text & draft message</div>
                      <textarea
                        rows={2}
                        value={editAltChangeDraft}
                        onChange={(e) => setEditAltChangeDraft(e.target.value)}
                        className="w-full p-2 bg-white border border-[#E5DFD3] rounded-sm"
                      />
                      <textarea
                        rows={3}
                        value={editAltMsgDraft}
                        onChange={(e) => setEditAltMsgDraft(e.target.value)}
                        className="w-full p-2 bg-white border border-[#E5DFD3] rounded-sm"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingAltId(null)}
                          className="px-2.5 py-1 text-[#57534E] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveAltEdit(alt.id)}
                          className="px-3 py-1 font-medium text-[#FBF9F5] bg-[#1B4332] rounded-sm cursor-pointer"
                        >
                          Save edits
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-[#14532D] mb-1">Expected benefits</div>
                      <ul className="space-y-1 text-[#57534E]">
                        {alt.expectedBenefits.map((b, i) => (
                          <li key={i}>• {b}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="font-semibold text-[#92400E] mb-1">Trade-offs & disadvantages</div>
                      <ul className="space-y-1 text-[#57534E]">
                        {alt.potentialDisadvantages.map((d, i) => (
                          <li key={i}>• {d}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Relevant preferences & uncertainties */}
                  <div className="text-xs text-[#57534E] space-y-1 pt-2 border-t border-[#EAE4D9]">
                    <div>
                      <strong className="text-[#1C1917]">Preferences & constraints factored:</strong>{' '}
                      {alt.relevantPreferencesAndConstraints.join(' · ')}
                    </div>
                    {alt.uncertaintiesAndFollowUpChecks.length > 0 && (
                      <div>
                        <strong className="text-[#1C1917]">Follow-up checks:</strong>{' '}
                        {alt.uncertaintiesAndFollowUpChecks.join(' · ')}
                      </div>
                    )}
                  </div>

                  {/* Working Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(alt)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-[#F4EFE6] hover:bg-[#EAE4D9] rounded-sm cursor-pointer"
                    >
                      {copiedAltId === alt.id ? <Check className="w-3.5 h-3.5 text-[#14532D]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedAltId === alt.id ? 'Copied message' : 'Copy message'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingAltId(alt.id);
                        setEditAltChangeDraft(alt.substantiveChange);
                        setEditAltMsgDraft(alt.readyToSendMessage);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-white border border-[#E5DFD3] hover:border-[#1B4332] rounded-sm cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit alternative</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSaved}
                      onClick={() => handleSaveAsIntervention(alt)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                        isSaved
                          ? 'bg-[#ECFDF5] text-[#14532D] border border-[#1B4332]/25'
                          : 'bg-[#1B4332] text-[#FBF9F5] hover:bg-[#14532D]'
                      }`}
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>{isSaved ? 'Saved in Intervention Tracker' : 'Save as a proposed intervention'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </section>

          {/* SECTION 6: FOLLOW-UP CONVERSATION */}
          <section className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#1B4332]" />
              <h2 className="font-serif text-lg font-medium text-[#1C1917]">
                6. Ask a Follow-Up Question
              </h2>
            </div>

            {activeAnalysis.followups.length > 0 && (
              <div className="space-y-3 border border-[#EAE4D9] rounded-sm divide-y divide-[#EAE4D9]">
                {activeAnalysis.followups.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3.5 text-xs ${msg.role === 'user' ? 'bg-[#F4EFE6]/50' : 'bg-white'}`}
                  >
                    <div className="font-semibold text-[#1C1917] mb-1">
                      {msg.role === 'user' ? 'You' : 'Adaptive Persistence Advisor'}
                    </div>
                    <div className="text-[#1C1917] whitespace-pre-line leading-relaxed">
                      {msg.content}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAskFollowup} className="flex items-center gap-2">
              <input
                type="text"
                value={followupInput}
                onChange={(e) => setFollowupInput(e.target.value)}
                placeholder="Ask why an impact is flagged, how options compare, or what to check next…"
                className="flex-1 px-3 py-2 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-md focus:outline-none focus:border-[#1B4332]"
              />
              <button
                type="submit"
                disabled={!followupInput.trim() || isFollowupLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] disabled:opacity-45 rounded-md cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isFollowupLoading ? 'Thinking…' : 'Ask follow-up'}</span>
              </button>
            </form>
          </section>

          {/* SECTION 7: EVIDENCE & ASSUMPTIONS INSPECTOR */}
          <section className="bg-white border border-[#E5DFD3] rounded-md">
            <button
              type="button"
              onClick={() => setShowEvidenceInspector((v) => !v)}
              className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-[#FBF9F5] cursor-pointer"
            >
              <div>
                <h2 className="font-serif text-base font-medium text-[#1C1917]">
                  7. Evidence, Referenced Atoms & Privacy Assumptions
                </h2>
                <p className="text-xs text-[#57534E] mt-0.5">
                  Inspect Discord sources, Preference Atoms used, and active privacy safeguards.
                </p>
              </div>
              {showEvidenceInspector ? (
                <ChevronUp className="w-4 h-4 text-[#57534E]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#57534E]" />
              )}
            </button>

            {showEvidenceInspector && (
              <div className="px-6 pb-5 pt-3 border-t border-[#EAE4D9] space-y-3 text-xs text-[#57534E]">
                <div className="p-2.5 bg-[#ECFDF5] border border-[#1B4332]/25 rounded-sm text-[#14532D]">
                  <strong>Privacy check:</strong> {activeAnalysis.evidenceInspector.privacyExclusionNote}
                </div>
                {activeAnalysis.evidenceInspector.citedMessageIds.length > 0 && (
                  <EvidenceLinks
                    messageIds={activeAnalysis.evidenceInspector.citedMessageIds}
                    onInspectMessage={onInspectMessage}
                    label="Cited Discord messages"
                  />
                )}
                <div>
                  <strong>Permitted Preference Atoms used:</strong>{' '}
                  {activeAnalysis.evidenceInspector.permittedPreferenceAtomIds.length > 0
                    ? activeAnalysis.evidenceInspector.permittedPreferenceAtomIds.join(', ')
                    : 'None active/permitted for the selected target.'}
                </div>
                <div>
                  <strong>Referenced Decisions / Tasks:</strong>{' '}
                  {[
                    ...activeAnalysis.evidenceInspector.referencedDecisionIds,
                    ...activeAnalysis.evidenceInspector.referencedTaskIds,
                  ].join(', ') || 'None'}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
