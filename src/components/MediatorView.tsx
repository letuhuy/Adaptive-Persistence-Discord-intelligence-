import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  EyeOff,
  FileText,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  ConflictAssessment,
  ConflictAtom,
  ConflictDimensionKey,
  ConflictDimensionScore,
  ConflictResolutionStatus,
  EditableDiscordDraft,
  Intervention,
  MediationCounterfactualAction,
  MediationPriority,
  OperatingMode,
  OrganizationState,
  ParticipantMediationAtom,
  ParticipantMediationAtomKind,
  PrivateReflectionSession,
  QualitativeRating,
} from '../types/organization';
import {
  buildAdaptiveReflectionStep,
  buildReflectionSummary,
  buildSharedAlignmentSynthesis,
  computeOverallPriorityFromDimensions,
  getCounterfactualsForConflict,
  getDraftsForConflict,
  getPermittedConflictPreferences,
  getSharedMediationAtoms,
  transformDiscordDraft,
} from '../engine/mediatorEngine';
import { EvidenceLinks } from './EvidenceLinks';

export type MediatorSubTab =
  | 'overview'
  | 'understand'
  | 'reflection'
  | 'alignment'
  | 'responses'
  | 'followup';

interface MediatorViewProps {
  state: OrganizationState;
  operatingMode: OperatingMode;
  liveAiAvailable: boolean;
  onRescanConflicts: () => Promise<void> | void;
  onUpdateConflict: (conflictId: string, patch: Partial<ConflictAssessment>) => void;
  onToggleMediationPlanStep: (conflictId: string, stepId: string) => void;
  onUpsertMediationAtoms: (atoms: ParticipantMediationAtom[]) => void;
  onDeleteMediationAtom: (atomId: string) => void;
  onUpdatePrivateReflection: (session: PrivateReflectionSession) => void;
  onDeletePrivateReflection: (conflictId: string, participantId: string) => void;
  onSaveCounterfactuals: (conflictId: string, counterfactuals: MediationCounterfactualAction[]) => void;
  onSaveConflictDrafts: (drafts: EditableDiscordDraft[]) => void;
  onUpdateConflictDraft: (draftId: string, patch: Partial<EditableDiscordDraft>) => void;
  onAdoptMediationIntervention: (intervention: Omit<Intervention, 'id' | 'createdAt'>) => void;
  onUpdateIntervention: (id: string, patch: Partial<Intervention>) => void;
  onInspectMessage: (messageId: string) => void;
  onNavigateTab: (tab: OrganizationState['recommendedToday'][number]['targetTab']) => void;
}

const SUB_TABS: { id: MediatorSubTab; label: string }[] = [
  { id: 'overview', label: '1. Conflict overview' },
  { id: 'understand', label: '2. Understand the situation' },
  { id: 'reflection', label: '3. Private reflection' },
  { id: 'alignment', label: '4. Find alignment' },
  { id: 'responses', label: '5. Explore responses' },
  { id: 'followup', label: '6. Follow-up' },
];

const PRIORITY_TEXT_STYLE: Record<MediationPriority, string> = {
  urgent: 'text-[#991B1B] font-semibold',
  high: 'text-[#B45309] font-semibold',
  moderate: 'text-[#1C1917] font-semibold',
  low: 'text-[#57534E] font-medium',
  not_warranted: 'text-[#14532D] font-medium',
};

const PRIORITY_LABELS: Record<MediationPriority, string> = {
  urgent: 'Urgent',
  high: 'High',
  moderate: 'Moderate',
  low: 'Low',
  not_warranted: 'Constructive · Mediation not warranted',
};

const DIMENSION_ORDER: ConflictDimensionKey[] = [
  'intensity',
  'persistence',
  'operational_impact',
  'escalation_risk',
  'resolution_urgency',
];

const RATING_LABEL: Record<QualitativeRating, { text: string; cls: string }> = {
  positive: { text: 'Positive', cls: 'text-[#14532D]' },
  neutral: { text: 'Neutral', cls: 'text-[#57534E]' },
  negative: { text: 'Negative', cls: 'text-[#991B1B]' },
  uncertain: { text: 'Uncertain', cls: 'text-[#92400E]' },
};

const ATOM_KIND_LABELS: Record<ParticipantMediationAtomKind, string> = {
  value: 'Value / Principle',
  desired_outcome: 'Desired Outcome',
  concern: 'Concern',
  thought_feeling: 'Inner Experience (Private/Optional)',
  proposed_action: 'Proposed Action',
  commitment: 'Commitment',
  agreement: 'Agreement',
  outcome: 'Outcome',
};

export const MediatorView: React.FC<MediatorViewProps> = ({
  state,
  operatingMode,
  liveAiAvailable,
  onRescanConflicts,
  onUpdateConflict,
  onToggleMediationPlanStep,
  onUpsertMediationAtoms,
  onDeleteMediationAtom,
  onUpdatePrivateReflection,
  onDeletePrivateReflection,
  onSaveCounterfactuals,
  onSaveConflictDrafts,
  onUpdateConflictDraft,
  onAdoptMediationIntervention,
  onUpdateIntervention,
  onInspectMessage,
  onNavigateTab,
}) => {
  const [subTab, setSubTab] = useState<MediatorSubTab>('overview');
  const [selectedConflictId, setSelectedConflictId] = useState<string>(
    () => state.conflicts[0]?.id ?? 'CONF-ISSUE1'
  );
  const [priorityFilter, setPriorityFilter] = useState<
    'all' | 'urgent' | 'high' | 'moderate' | 'low' | 'constructive' | 'dismissed'
  >('all');
  const [expandedRatingsId, setExpandedRatingsId] = useState<string | null>('CONF-ISSUE1');
  const [disputingId, setDisputingId] = useState<string | null>(null);
  const [disputeNoteInput, setDisputeNoteInput] = useState('');

  // Tab 3: Private reflection state (scoped strictly per participant)
  const activeConflict =
    state.conflicts.find((c) => c.id === selectedConflictId) ?? state.conflicts[0];

  const [reflectingAsId, setReflectingAsId] = useState<string>(
    () => activeConflict?.participantIds[0] ?? 'maya'
  );
  const [reflectionInput, setReflectionInput] = useState('');
  const [reflectionBusy, setReflectionBusy] = useState(false);
  const [editingAtomId, setEditingAtomId] = useState<string | null>(null);
  const [editingAtomText, setEditingAtomText] = useState('');
  const [newAtomKind, setNewAtomKind] = useState<ParticipantMediationAtomKind>('value');
  const [newAtomStatement, setNewAtomStatement] = useState('');

  // Tab 4 & 5: AI synthesis & Draft messaging controls
  const [isScanning, setIsScanning] = useState(false);
  const [isSynthesizingAi, setIsSynthesizingAi] = useState(false);
  const [mediatorError, setMediatorError] = useState<string | null>(null);
  const [copiedDraftId, setCopiedDraftId] = useState<string | null>(null);
  const [transformingDraftId, setTransformingDraftId] = useState<string | null>(null);
  const [adoptedCfIds, setAdoptedCfIds] = useState<Record<string, boolean>>({});

  // Keep reflectingAsId sensible when switching conflicts
  const effectiveReflectingAsId =
    activeConflict &&
    (activeConflict.participantIds.includes(reflectingAsId) ||
      state.participants.some((p) => p.id === reflectingAsId))
      ? reflectingAsId
      : activeConflict?.participantIds[0] ?? 'maya';

  const getParticipantName = (id: string) =>
    state.participants.find((p) => p.id === id)?.name ?? id;
  const getParticipantShort = (id: string) =>
    state.participants.find((p) => p.id === id)?.shortName ?? id;
  const getProjectName = (id: string) =>
    state.projects.find((p) => p.id === id)?.name ?? id;

  const filteredConflicts = useMemo(() => {
    return state.conflicts.filter((c) => {
      if (priorityFilter === 'dismissed') return c.resolutionStatus === 'dismissed';
      if (c.resolutionStatus === 'dismissed' && priorityFilter === 'all') return true;
      if (priorityFilter === 'constructive') return c.isConstructiveNonConflict;
      if (priorityFilter === 'all') return true;
      return !c.isConstructiveNonConflict && c.overallPriority === priorityFilter;
    });
  }, [state.conflicts, priorityFilter]);

  const urgentOrHighCount = state.conflicts.filter(
    (c) =>
      !c.isConstructiveNonConflict &&
      c.resolutionStatus !== 'dismissed' &&
      (c.overallPriority === 'urgent' || c.overallPriority === 'high')
  ).length;
  const constructiveCount = state.conflicts.filter((c) => c.isConstructiveNonConflict).length;
  const activeMediationCount = state.conflicts.filter(
    (c) =>
      !c.isConstructiveNonConflict &&
      c.resolutionStatus !== 'dismissed' &&
      c.resolutionStatus !== 'both_resolved'
  ).length;

  const selectConflictAndOpen = (conflict: ConflictAssessment, target: MediatorSubTab) => {
    setSelectedConflictId(conflict.id);
    if (conflict.participantIds.length > 0 && !conflict.participantIds.includes(reflectingAsId)) {
      setReflectingAsId(conflict.participantIds[0]);
    }
    setSubTab(target);
  };

  const handleRescan = async () => {
    setMediatorError(null);
    setIsScanning(true);
    try {
      await onRescanConflicts();
    } catch (err: unknown) {
      setMediatorError(err instanceof Error ? err.message : 'Conflict scan failed.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleDimensionScoreChange = (
    conflict: ConflictAssessment,
    key: ConflictDimensionKey,
    rawScore: string
  ) => {
    const score: ConflictDimensionScore =
      rawScore === 'insufficient_evidence'
        ? 'insufficient_evidence'
        : (Number(rawScore) as 0 | 1 | 2 | 3 | 4);
    const updatedDimensions = {
      ...conflict.dimensions,
      [key]: {
        ...conflict.dimensions[key],
        score,
      },
    };
    const nextPriority = computeOverallPriorityFromDimensions(
      updatedDimensions,
      conflict.isConstructiveNonConflict,
      conflict.escalationRequiredHumanProcess
    );
    onUpdateConflict(conflict.id, {
      dimensions: updatedDimensions,
      overallPriority: nextPriority,
    });
  };

  // Current participant's private session (STRICTLY scoped to reflectingAsId)
  const currentSession: PrivateReflectionSession | undefined = activeConflict
    ? state.privateReflections.find(
        (s) =>
          s.conflictId === activeConflict.id &&
          s.participantId === effectiveReflectingAsId &&
          !s.isDeleted
      )
    : undefined;

  const currentParticipantAtoms: ParticipantMediationAtom[] = activeConflict
    ? state.participantMediationAtoms.filter(
        (a) => a.conflictId === activeConflict.id && a.participantId === effectiveReflectingAsId
      )
    : [];

  const handleReflectionStep = async (action: 'start' | 'answer' | 'skip') => {
    if (!activeConflict) return;
    const participant = state.participants.find((p) => p.id === effectiveReflectingAsId);
    if (!participant) return;
    if (action === 'answer' && !reflectionInput.trim()) return;

    setMediatorError(null);
    const inputText = action === 'answer' ? reflectionInput.trim() : '';
    const existingTurns = currentSession?.turns ?? [];

    const updatedUserTurns =
      action === 'start'
        ? []
        : [
            ...existingTurns,
            {
              id: `TURN-U-${Date.now()}`,
              role: 'participant' as const,
              content:
                action === 'skip' ? '[Skipped question — no disclosure required]' : inputText,
              timestamp: new Date().toISOString(),
              stepStage: currentSession?.currentStage ?? 'notice_situation',
              skipped: action === 'skip',
            },
          ];

    let replyMessage = '';
    let nextStage: PrivateReflectionSession['currentStage'] =
      currentSession?.currentStage ?? 'notice_situation';
    let provisionalAtoms: Omit<ParticipantMediationAtom, 'id' | 'createdAt'>[] = [];

    if (operatingMode === 'live' && liveAiAvailable) {
      setReflectionBusy(true);
      try {
        const selfPermittedPrefs = getPermittedConflictPreferences(state, [participant.id]);
        const res = await fetch('/api/mediator/reflect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            conflictSummary: {
              id: activeConflict.id,
              title: activeConflict.title,
              neutralDescription: activeConflict.neutralDescription,
            },
            participant: { id: participant.id, name: participant.name, role: participant.role },
            permittedSelfPrefs: selfPermittedPrefs,
            turns: updatedUserTurns,
            latestInput: inputText,
            action,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gemini reflection request failed.');
        replyMessage = data.replyMessage;
        nextStage = data.nextStage || nextStage;
        provisionalAtoms = (data.provisionalAtoms || []).map(
          (a: { atomKind: ParticipantMediationAtomKind; statement: string; sourceContext: string }) => ({
            conflictId: activeConflict.id,
            participantId: participant.id,
            atomKind: a.atomKind,
            statement: a.statement,
            confirmedByParticipant: false,
            sharingPermission: 'private' as const,
            sourceContext: a.sourceContext || 'Private reflection (provisional AI note)',
          })
        );
      } catch (err: unknown) {
        setMediatorError(err instanceof Error ? err.message : 'Live reflection failed.');
        setReflectionBusy(false);
        return;
      } finally {
        setReflectionBusy(false);
      }
    } else {
      const step = buildAdaptiveReflectionStep(
        activeConflict,
        currentSession,
        participant,
        inputText,
        action,
        state
      );
      replyMessage = step.replyMessage;
      nextStage = step.nextStage;
      provisionalAtoms = step.provisionalAtoms;
    }

    const nextSession: PrivateReflectionSession = {
      id: currentSession?.id ?? `REFL-${activeConflict.id}-${participant.id}`,
      conflictId: activeConflict.id,
      participantId: participant.id,
      turns: [
        ...updatedUserTurns,
        {
          id: `TURN-M-${Date.now() + 1}`,
          role: 'mediator',
          content: replyMessage,
          timestamp: new Date().toISOString(),
          stepStage: nextStage,
        },
      ],
      currentStage: nextStage,
      summaryText: currentSession?.summaryText,
      updatedAt: new Date().toISOString(),
      isDeleted: false,
    };

    onUpdatePrivateReflection(nextSession);
    if (provisionalAtoms.length > 0) {
      onUpsertMediationAtoms(
        provisionalAtoms.map((pa, idx) => ({
          ...pa,
          id: `PATOM-PRIV-${Date.now()}-${idx}`,
          createdAt: new Date().toISOString(),
        }))
      );
    }
    setReflectionInput('');
  };

  const handleGeneratePrivateSummary = () => {
    if (!activeConflict) return;
    const participant = state.participants.find((p) => p.id === effectiveReflectingAsId);
    if (!participant) return;
    const summary = buildReflectionSummary(activeConflict, currentSession, currentParticipantAtoms);
    onUpdatePrivateReflection({
      id: currentSession?.id ?? `REFL-${activeConflict.id}-${participant.id}`,
      conflictId: activeConflict.id,
      participantId: participant.id,
      turns: currentSession?.turns ?? [],
      currentStage: currentSession?.currentStage ?? 'notice_situation',
      summaryText: summary,
      updatedAt: new Date().toISOString(),
      isDeleted: false,
    });
  };

  const handleAddManualMediationAtom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConflict || !newAtomStatement.trim()) return;
    onUpsertMediationAtoms([
      {
        id: `PATOM-USER-${Date.now()}`,
        conflictId: activeConflict.id,
        participantId: effectiveReflectingAsId,
        atomKind: newAtomKind,
        statement: newAtomStatement.trim(),
        confirmedByParticipant: true,
        sharingPermission: 'private',
        sourceContext: 'Added directly during private reflection',
        createdAt: new Date().toISOString(),
      },
    ]);
    setNewAtomStatement('');
  };

  // Strict privacy firewall before Shared Alignment & AI synthesis
  const alignmentSynthesis = useMemo(() => {
    if (!activeConflict) return null;
    return buildSharedAlignmentSynthesis(activeConflict, state);
  }, [activeConflict, state]);

  const counterfactuals = useMemo(() => {
    if (!activeConflict) return [];
    return getCounterfactualsForConflict(activeConflict, state);
  }, [activeConflict, state]);

  const drafts = useMemo(() => {
    if (!activeConflict) return [];
    return getDraftsForConflict(activeConflict, state);
  }, [activeConflict, state]);

  const handleRunLiveAiSynthesis = async () => {
    if (!activeConflict) return;
    if (operatingMode !== 'live' || !liveAiAvailable) return;
    setMediatorError(null);
    setIsSynthesizingAi(true);
    try {
      // Strictly send ONLY explicitly shared & confirmed participant atoms + permitted Work-with-Me preferences
      const sharedAtomsOnly = getSharedMediationAtoms(
        state.participantMediationAtoms,
        activeConflict.id
      );
      const permittedPreferences = getPermittedConflictPreferences(
        state,
        activeConflict.participantIds
      );
      const relevantMessages = state.messages.filter((m) =>
        activeConflict.supportingMessageIds.includes(m.id)
      );

      const res = await fetch('/api/mediator/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conflict: activeConflict,
          sharedAtomsOnly,
          permittedPreferences,
          relevantMessages,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gemini synthesis failed.');

      if (Array.isArray(data.counterfactuals) && data.counterfactuals.length > 0) {
        const mapped: MediationCounterfactualAction[] = data.counterfactuals.map(
          (cf: Record<string, unknown>, i: number) => ({
            id: String(cf.id || `CF-AI-${activeConflict.id}-${i + 1}`),
            conflictId: activeConflict.id,
            title: String(cf.title || 'Alternative approach'),
            categoryLabel: String(cf.categoryLabel || 'AI alternative'),
            isCurrentPatternBaseline: Boolean(cf.isCurrentPatternBaseline),
            description: String(cf.description || ''),
            immediateConsequences: String(cf.immediateConsequences || ''),
            longerTermConsequences: String(cf.longerTermConsequences || ''),
            relationshipAndWellBeingImpact: String(cf.relationshipAndWellBeingImpact || ''),
            valuesAndWorkWithMeCompatibility: String(cf.valuesAndWorkWithMeCompatibility || ''),
            uncertainties: Array.isArray(cf.uncertainties) ? (cf.uncertainties as string[]) : [],
            capacityEvaluations: Array.isArray(cf.capacityEvaluations)
              ? (cf.capacityEvaluations as {
                  capacity: MediationCounterfactualAction['capacityEvaluations'][number]['capacity'];
                  rating: QualitativeRating;
                  explanation: string;
                }[]).map((cap) => ({
                  capacity: cap.capacity,
                  rating: cap.rating,
                  explanation: cap.explanation,
                  evidenceMessageIds: activeConflict.supportingMessageIds.slice(0, 2),
                }))
              : [],
            recommendedMessageDraftIds: [],
          })
        );
        onSaveCounterfactuals(activeConflict.id, mapped);
      }

      if (Array.isArray(data.drafts) && data.drafts.length > 0) {
        const channel = relevantMessages[0]?.channel ?? '#analogue-press';
        const mappedDrafts: EditableDiscordDraft[] = data.drafts.map(
          (d: Record<string, unknown>, i: number) => ({
            id: String(d.id || `DRAFT-AI-${activeConflict.id}-${i + 1}`),
            conflictId: activeConflict.id,
            senderId: activeConflict.participantIds[0] ?? 'sam',
            targetChannel: channel,
            recipientLabel: String(d.recipientLabel || channel),
            toneLabel: String(d.toneLabel || 'Collaborative'),
            text: String(d.text || ''),
            originalText: String(d.text || ''),
            groundedInValues: Array.isArray(d.groundedInValues)
              ? (d.groundedInValues as string[])
              : [],
            respectedPreferences: Array.isArray(d.respectedPreferences)
              ? (d.respectedPreferences as string[])
              : [],
            savedAsDraft: false,
            updatedAt: new Date().toISOString(),
          })
        );
        onSaveConflictDrafts(mappedDrafts);
      }
    } catch (err: unknown) {
      setMediatorError(err instanceof Error ? err.message : 'Live synthesis error.');
    } finally {
      setIsSynthesizingAi(false);
    }
  };

  const handleDraftTransform = async (
    draft: EditableDiscordDraft,
    mode: 'concise' | 'direct' | 'collaborative' | 'regenerate' | 'preview_consequences'
  ) => {
    if (!activeConflict) return;
    setMediatorError(null);
    // Ensure draft exists in persisted state before patching
    if (!state.conflictMessageDrafts.some((d) => d.id === draft.id)) {
      onSaveConflictDrafts([draft]);
    }

    if (operatingMode === 'live' && liveAiAvailable) {
      setTransformingDraftId(draft.id);
      try {
        const permittedPreferences = getPermittedConflictPreferences(
          state,
          activeConflict.participantIds
        );
        const sharedValues = getSharedMediationAtoms(
          state.participantMediationAtoms,
          activeConflict.id
        )
          .filter((a) => a.atomKind === 'value')
          .map((a) => a.statement);

        const res = await fetch('/api/mediator/transform-message', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            draftText: draft.text,
            mode,
            targetChannel: draft.targetChannel,
            recipientLabel: draft.recipientLabel,
            conflictTitle: activeConflict.title,
            permittedPreferences,
            sharedValues,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Message transform failed.');
        if (mode === 'preview_consequences') {
          onUpdateConflictDraft(draft.id, {
            previewConsequencesText: data.previewConsequencesText,
            updatedAt: new Date().toISOString(),
          });
        } else if (data.text) {
          onUpdateConflictDraft(draft.id, {
            text: data.text,
            toneLabel:
              mode === 'concise'
                ? 'Concise (Gemini)'
                : mode === 'direct'
                ? 'Direct (Gemini)'
                : mode === 'collaborative'
                ? 'Collaborative (Gemini)'
                : 'Alternate phrasing (Gemini)',
            updatedAt: new Date().toISOString(),
          });
        }
        return;
      } catch (err: unknown) {
        setMediatorError(err instanceof Error ? err.message : 'Transform failed.');
      } finally {
        setTransformingDraftId(null);
      }
    }

    const patch = transformDiscordDraft(draft, mode, activeConflict, state);
    onUpdateConflictDraft(draft.id, patch);
  };

  const handleCopyDraft = (draft: EditableDiscordDraft) => {
    navigator.clipboard?.writeText(draft.text).catch(() => {});
    setCopiedDraftId(draft.id);
    setTimeout(() => setCopiedDraftId((curr) => (curr === draft.id ? null : curr)), 1800);
  };

  const linkedInterventions = activeConflict
    ? state.interventions.filter((i) => i.sourceConflictId === activeConflict.id)
    : [];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E5DFD3]">
        <div>
          <p className="text-xs text-[#78716C]">
            Impartial Organizational Facilitator · Grounded in Observable Events, Values & Work-with-Me Boundaries
          </p>
          <h1 className="font-serif text-2xl font-normal text-[#1C1917] mt-1">
            Mediator
          </h1>
          <p className="text-xs text-[#57534E] mt-1 max-w-2xl">
            Helps teams separate observable facts from assumptions, clarify shared values vs immediate deadlines, and test constructive communication options. Private reflections stay completely private unless explicitly shared.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRescan}
          disabled={isScanning}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          <span>{isScanning ? 'Scanning logs…' : 'Scan Discord for conflicts'}</span>
        </button>
      </div>

      {mediatorError && (
        <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-xs text-[#991B1B] flex items-center justify-between gap-3">
          <span>{mediatorError}</span>
          <button
            type="button"
            onClick={() => setMediatorError(null)}
            className="underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Workspace Sub-Navigation (6 Sections) */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAE4D9]/70 rounded-md border border-[#E5DFD3]">
        {SUB_TABS.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-white text-[#1C1917] shadow-2xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Active Conflict Context Strip (shown on sections 2–6) */}
      {subTab !== 'overview' && activeConflict && (
        <div className="bg-[#F4EFE6] border border-[#E5DFD3] rounded-md px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-mono text-[#78716C] tabular-nums">{activeConflict.id}</span>
            <span aria-hidden="true">·</span>
            <span className={`uppercase tracking-wider ${PRIORITY_TEXT_STYLE[activeConflict.overallPriority]}`}>
              {PRIORITY_LABELS[activeConflict.overallPriority]}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#57534E] truncate">
              Participants: {activeConflict.participantIds.map(getParticipantShort).join(', ')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="active-conflict-select" className="text-[#78716C]">
              Situation:
            </label>
            <select
              id="active-conflict-select"
              value={activeConflict.id}
              onChange={(e) => {
                const next = state.conflicts.find((c) => c.id === e.target.value);
                if (next) selectConflictAndOpen(next, subTab);
              }}
              className="px-2.5 py-1 bg-white border border-[#E5DFD3] rounded-sm text-[#1C1917] max-w-[260px]"
            >
              {state.conflicts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} — {c.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* ======================================================
          SECTION 1: CONFLICT OVERVIEW
      ====================================================== */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E5DFD3] rounded-md p-4">
              <div className="text-xs text-[#78716C]">Situations needing attention</div>
              <div className="font-mono text-2xl font-medium text-[#1C1917] mt-1 tabular-nums">
                {activeMediationCount}
              </div>
              <div className="text-[11px] text-[#78716C] mt-1">Excludes constructive debates</div>
            </div>
            <div className="bg-white border border-[#E5DFD3] rounded-md p-4">
              <div className="text-xs text-[#78716C]">High / Urgent priority</div>
              <div className="font-mono text-2xl font-medium text-[#991B1B] mt-1 tabular-nums">
                {urgentOrHighCount}
              </div>
              <div className="text-[11px] text-[#78716C] mt-1">Direct operational collision risk</div>
            </div>
            <div className="bg-white border border-[#E5DFD3] rounded-md p-4">
              <div className="text-xs text-[#78716C]">Constructive disagreements</div>
              <div className="font-mono text-2xl font-medium text-[#14532D] mt-1 tabular-nums">
                {constructiveCount}
              </div>
              <div className="text-[11px] text-[#78716C] mt-1">Healthy debate · no mediation needed</div>
            </div>
            <div className="bg-white border border-[#E5DFD3] rounded-md p-4">
              <div className="text-xs text-[#78716C]">Traced Conflict Atoms</div>
              <div className="font-mono text-2xl font-medium text-[#1C1917] mt-1 tabular-nums">
                {state.conflictAtoms.length}
              </div>
              <div className="text-[11px] text-[#78716C] mt-1">Explicitly source-linked to Discord</div>
            </div>
          </div>

          {/* Priority Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAE4D9]/70 rounded-md">
              {(
                [
                  { id: 'all', label: 'All situations' },
                  { id: 'urgent', label: 'Urgent' },
                  { id: 'high', label: 'High' },
                  { id: 'moderate', label: 'Moderate' },
                  { id: 'low', label: 'Low' },
                  { id: 'constructive', label: 'Constructive (Non-conflict)' },
                  { id: 'dismissed', label: 'Dismissed' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPriorityFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                    priorityFilter === f.id
                      ? 'bg-white text-[#1C1917]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-[#78716C]">
              Ratings are heuristic situational aids—never scores of people.
            </span>
          </div>

          {/* Conflict Cards */}
          <div className="space-y-4">
            {filteredConflicts.length === 0 ? (
              <div className="p-8 bg-white border border-[#E5DFD3] rounded-md text-center text-xs text-[#78716C]">
                No situations match the selected filter.
              </div>
            ) : (
              filteredConflicts.map((c) => {
                const isSelected = c.id === activeConflict?.id;
                const showRatings = expandedRatingsId === c.id;
                const linkedAtoms: ConflictAtom[] = state.conflictAtoms.filter(
                  (a) => a.conflictId === c.id || c.supportingAtomIds.includes(a.id)
                );

                return (
                  <article
                    key={c.id}
                    className={`bg-white border rounded-md p-6 space-y-4 transition-colors ${
                      isSelected ? 'border-[#1B4332]' : 'border-[#E5DFD3]'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#EAE4D9]">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono text-[#78716C] tabular-nums">{c.id}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`uppercase tracking-wider ${PRIORITY_TEXT_STYLE[c.overallPriority]}`}>
                          {PRIORITY_LABELS[c.overallPriority]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#57534E] capitalize">
                          {c.conflictType.replace(/_/g, ' ')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] text-[#78716C]">
                          Status: {c.resolutionStatus.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => selectConflictAndOpen(c, 'understand')}
                          className="px-3 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-sm transition-colors cursor-pointer"
                        >
                          Open in Mediator
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRatingsId((curr) => (curr === c.id ? null : c.id))
                          }
                          className="px-2.5 py-1.5 text-xs text-[#1C1917] bg-[#FBF9F5] border border-[#E5DFD3] hover:border-[#1B4332] rounded-sm cursor-pointer"
                        >
                          {showRatings ? 'Hide ratings' : 'Edit 0–4 ratings'}
                        </button>
                        {c.resolutionStatus !== 'dismissed' && (
                          <button
                            type="button"
                            onClick={() => {
                              setDisputingId((curr) => (curr === c.id ? null : c.id));
                              setDisputeNoteInput(c.userDisputeNote ?? '');
                            }}
                            className="px-2.5 py-1.5 text-xs text-[#57534E] hover:text-[#1C1917] border border-[#E5DFD3] rounded-sm cursor-pointer"
                          >
                            Dispute
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateConflict(c.id, {
                              resolutionStatus:
                                c.resolutionStatus === 'dismissed' ? 'detected' : 'dismissed',
                            })
                          }
                          className="px-2.5 py-1.5 text-xs text-[#57534E] hover:text-[#991B1B] border border-[#E5DFD3] rounded-sm cursor-pointer"
                        >
                          {c.resolutionStatus === 'dismissed' ? 'Restore' : 'Dismiss'}
                        </button>
                      </div>
                    </div>

                    {/* Safety Escalation Banner */}
                    {c.escalationRequiredHumanProcess && (
                      <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-sm flex items-start gap-2.5 text-xs text-[#991B1B]">
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">Human / HR Escalation Required</div>
                          <p className="mt-0.5 leading-relaxed">
                            {c.escalationNotice ||
                              'Automated mediation is inappropriate for harassment, discrimination, threats, or retaliation. Refer directly to human leadership or HR support.'}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Title & Neutral Description */}
                    <div>
                      <h2 className="font-serif text-lg font-medium text-[#1C1917]">{c.title}</h2>
                      <p className="text-sm text-[#1C1917]/90 leading-relaxed mt-1">
                        {c.neutralDescription}
                      </p>
                      {c.userDisputeNote && (
                        <div className="mt-2 p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-sm text-xs text-[#92400E]">
                          <strong>Disputed by participant:</strong> {c.userDisputeNote}
                        </div>
                      )}
                    </div>

                    {/* Metadata Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-1">
                      <div className="space-y-1.5 text-[#57534E]">
                        <div>
                          <span className="font-semibold text-[#78716C]">Participants: </span>
                          <span className="text-[#1C1917]">
                            {c.participantIds.map(getParticipantName).join(', ')}
                          </span>
                        </div>
                        <div>
                          <span className="font-semibold text-[#78716C]">Projects: </span>
                          <span className="text-[#1C1917]">
                            {c.projectIds.map(getProjectName).join(', ') || 'Cross-team'}
                          </span>
                        </div>
                        <div>
                          <span className="font-semibold text-[#78716C]">Timeline: </span>
                          <span className="font-mono text-[11px] text-[#57534E]">
                            Detected {c.detectedAt.slice(0, 10)} · Latest {c.latestActivityAt.slice(0, 10)}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-[#57534E]">
                        <div>
                          <span className="font-semibold text-[#78716C]">Possible organizational factors: </span>
                          <span>{c.underlyingFactors.join(' ')}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-[#78716C]">Recommended next step: </span>
                          <span className="text-[#1B4332] font-medium">
                            {c.recommendedNextSteps[0] ?? 'Review shared facts.'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Evidence Links & Conflict Atoms */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAE4D9] text-xs">
                      <EvidenceLinks
                        messageIds={c.supportingMessageIds}
                        onInspectMessage={onInspectMessage}
                        label="Supporting Discord evidence"
                      />
                      <span className="font-mono text-[11px] text-[#78716C]">
                        Atoms: {linkedAtoms.map((a) => a.id).join(', ') || 'None'}
                      </span>
                    </div>

                    {/* Inline Dispute Form */}
                    {disputingId === c.id && (
                      <div className="p-4 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm space-y-2.5 text-xs">
                        <div className="font-semibold text-[#1C1917]">
                          Record disagreement or correction to this assessment
                        </div>
                        <textarea
                          rows={2}
                          value={disputeNoteInput}
                          onChange={(e) => setDisputeNoteInput(e.target.value)}
                          placeholder="Note why this classification, rating, or interpretation is inaccurate or incomplete…"
                          className="w-full p-2 bg-white border border-[#E5DFD3] rounded-sm"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setDisputingId(null)}
                            className="px-3 py-1 text-[#57534E] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateConflict(c.id, {
                                resolutionStatus: 'disputed',
                                userDisputeNote:
                                  disputeNoteInput.trim() ||
                                  'Assessment disputed by user; needs human verification.',
                              });
                              setDisputingId(null);
                            }}
                            className="px-3 py-1 bg-[#1B4332] text-[#FBF9F5] font-medium rounded-sm cursor-pointer"
                          >
                            Save dispute note
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Expandable 0-4 Dimension Ratings */}
                    {showRatings && (
                      <div className="p-4 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm space-y-3 text-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-[#1C1917]">
                              Situational Assessment Dimensions (0–4 or Insufficient Evidence)
                            </div>
                            <p className="text-[11px] text-[#78716C]">
                              Heuristic indicators reflecting situational dynamics—not scientific scores or judgments of individuals.
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[#78716C]">Overall priority:</span>
                            <select
                              value={c.overallPriority}
                              onChange={(e) =>
                                onUpdateConflict(c.id, {
                                  overallPriority: e.target.value as MediationPriority,
                                  isConstructiveNonConflict: e.target.value === 'not_warranted',
                                })
                              }
                              className="px-2 py-1 bg-white border border-[#E5DFD3] rounded-sm text-[#1C1917]"
                            >
                              <option value="urgent">Urgent</option>
                              <option value="high">High</option>
                              <option value="moderate">Moderate</option>
                              <option value="low">Low</option>
                              <option value="not_warranted">Not warranted (Constructive)</option>
                            </select>
                          </div>
                        </div>

                        <div className="divide-y divide-[#EAE4D9] border border-[#E5DFD3] bg-white rounded-sm">
                          {DIMENSION_ORDER.map((dimKey) => {
                            const dim = c.dimensions[dimKey];
                            return (
                              <div
                                key={dimKey}
                                className="p-3 grid grid-cols-1 md:grid-cols-12 gap-3 items-start"
                              >
                                <div className="md:col-span-3">
                                  <div className="font-semibold text-[#1C1917]">{dim.label}</div>
                                  <select
                                    aria-label={`${dim.label} rating for ${c.id}`}
                                    value={String(dim.score)}
                                    onChange={(e) =>
                                      handleDimensionScoreChange(c, dimKey, e.target.value)
                                    }
                                    className="mt-1.5 px-2 py-1 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm font-mono text-xs"
                                  >
                                    <option value="0">0 · None observed</option>
                                    <option value="1">1 · Minimal</option>
                                    <option value="2">2 · Moderate</option>
                                    <option value="3">3 · Significant</option>
                                    <option value="4">4 · Severe</option>
                                    <option value="insufficient_evidence">Insufficient evidence</option>
                                  </select>
                                </div>
                                <div className="md:col-span-9 space-y-1">
                                  <p className="text-[#1C1917] leading-relaxed">{dim.explanation}</p>
                                  <p className="text-[11px] text-[#78716C]">
                                    Uncertainty: {dim.uncertaintyNote}
                                  </p>
                                  {dim.evidenceMessageIds.length > 0 && (
                                    <EvidenceLinks
                                      messageIds={dim.evidenceMessageIds}
                                      onInspectMessage={onInspectMessage}
                                      label="Evidence"
                                    />
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ======================================================
          SECTION 2: UNDERSTAND THE SITUATION
      ====================================================== */}
      {subTab === 'understand' && activeConflict && (
        <div className="space-y-6">
          {activeConflict.escalationRequiredHumanProcess && (
            <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-md flex items-start gap-3 text-xs text-[#991B1B]">
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-sm">Mandatory Human Process Escalation</div>
                <p className="mt-1 leading-relaxed">
                  {activeConflict.escalationNotice ||
                    'Signs of harassment, threats, discrimination, or retaliation cannot be handled through automated mediation tools. Pause message drafting and connect directly with designated leadership, HR, or an external mediator.'}
                </p>
              </div>
            </div>
          )}

          {/* Facts vs Interpretations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#14532D]">
                  Directly Observable Events & Records
                </div>
                <h2 className="font-serif text-lg font-medium text-[#1C1917] mt-1">
                  What we can actually point to in Discord
                </h2>
              </div>

              <div className="space-y-2.5 text-xs">
                {state.messages
                  .filter((m) => activeConflict.supportingMessageIds.includes(m.id))
                  .map((m) => (
                    <div
                      key={m.id}
                      className="p-3 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#78716C]">
                        <span>
                          <strong className="text-[#1C1917]">{getParticipantName(m.authorId)}</strong> · {m.channel}
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectMessage(m.id)}
                          className="font-mono text-[#1B4332] hover:underline cursor-pointer"
                        >
                          [{m.id}]
                        </button>
                      </div>
                      <p className="text-[#1C1917] leading-relaxed">{m.content}</p>
                    </div>
                  ))}
              </div>

              {/* Supporting Conflict Atoms */}
              <div className="pt-2 border-t border-[#EAE4D9] space-y-2 text-xs">
                <div className="font-semibold text-[#78716C]">Linked Conflict Atoms</div>
                {state.conflictAtoms
                  .filter(
                    (a) =>
                      a.conflictId === activeConflict.id ||
                      activeConflict.supportingAtomIds.includes(a.id)
                  )
                  .map((atom) => (
                    <div key={atom.id} className="text-[#57534E]">
                      <span className="font-mono text-[11px] text-[#78716C] mr-1.5">
                        {atom.id} ({atom.epistemicStatus}):
                      </span>
                      <span>{atom.observableStatement}</span>
                    </div>
                  ))}
              </div>
            </section>

            {/* Structural Factors & Reflection Prompts */}
            <section className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-5">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#92400E]">
                  Separating Facts from Assumptions
                </div>
                <h2 className="font-serif text-lg font-medium text-[#1C1917] mt-1">
                  System factors & open questions
                </h2>
              </div>

              <div className="space-y-2 text-xs">
                <div className="font-semibold text-[#57534E]">Possible organizational factors</div>
                <ul className="list-disc pl-5 space-y-1 text-[#1C1917]">
                  {activeConflict.underlyingFactors.map((f, i) => (
                    <li key={i} className="leading-relaxed">
                      {f}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 bg-[#F4EFE6]/70 border border-[#EAE4D9] rounded-sm space-y-2.5 text-xs">
                <div className="font-semibold text-[#1B4332]">
                  Reflection questions to check assumptions before responding
                </div>
                <ul className="space-y-1.5 text-[#1C1917]">
                  <li>• What happened from your perspective—sticking first to specific actions and messages?</li>
                  <li>• What specifically concerns you if things continue on the current track?</li>
                  <li>• What information about deadlines, constraints, or expectations might you be missing?</li>
                  <li>• How might another participant describe this exact same exchange?</li>
                </ul>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setSubTab('reflection')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-sm cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Open optional Private reflection</span>
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Tentative Perspective-Taking Hypotheses */}
          <section className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4">
            <div>
              <h2 className="font-serif text-lg font-medium text-[#1C1917]">
                Tentative Perspective-Taking Hypotheses
              </h2>
              <p className="text-xs text-[#57534E] mt-1">
                Plausible, non-judgmental interpretations grounded only in Discord records and non-private Work-with-Me preferences. Inferred perspectives are NEVER treated as confirmed facts unless confirmed privately or shared by the colleague.
              </p>
            </div>

            {activeConflict.perspectiveHypotheses.length === 0 ? (
              <div className="p-4 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm text-xs text-[#78716C]">
                Not enough multi-turn evidence yet to form distinct perspective hypotheses without speculation. Invite optional private reflections first.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeConflict.perspectiveHypotheses.map((hyp) => (
                  <div
                    key={hyp.participantId}
                    className="p-4 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif text-base font-medium text-[#1C1917]">
                        {hyp.participantName}
                      </span>
                      <span className="font-mono text-[11px] text-[#78716C]">
                        Tentative hypothesis
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#57534E]">Observable actions: </span>
                      <span className="text-[#1C1917]">{hyp.observableActionsSummary}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#1B4332]">Plausible priority / concern: </span>
                      <span className="text-[#1C1917] leading-relaxed">
                        {hyp.tentativePerspectiveHypothesis}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#78716C]">
                      <strong>Uncertainty caveat:</strong> {hyp.uncertaintyCaveat}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <EvidenceLinks
                        messageIds={hyp.evidenceMessageIds}
                        onInspectMessage={onInspectMessage}
                        label="Discord"
                      />
                      {hyp.groundedPreferenceIds.length > 0 && (
                        <span className="font-mono text-[11px] text-[#57534E]">
                          Work-with-Me: {hyp.groundedPreferenceIds.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ======================================================
          SECTION 3: PRIVATE REFLECTION (STRICT ISOLATION)
      ====================================================== */}
      {subTab === 'reflection' && activeConflict && (
        <div className="space-y-5">
          {/* Privacy Assurance & Participant Selector */}
          <div className="bg-white border border-[#1B4332]/40 rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#1B4332] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[#1C1917]">
                  Strictly Private Reflection Workspace
                </div>
                <p className="text-[#57534E] mt-0.5">
                  Nothing you type here—or any thoughts/feelings captured—is visible to teammates, Shared Alignment, AI synthesis, or exports unless you explicitly toggle an individual item to <strong>Share to Shared Alignment</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="reflecting-as-select" className="text-[#57534E]">
                Reflecting as:
              </label>
              <select
                id="reflecting-as-select"
                value={effectiveReflectingAsId}
                onChange={(e) => {
                  setReflectingAsId(e.target.value);
                  setEditingAtomId(null);
                }}
                className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm font-medium text-[#1C1917]"
              >
                {state.participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Single-Participant Facilitated Reflection Conversation */}
            <section className="lg:col-span-7 bg-white border border-[#E5DFD3] rounded-md p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EAE4D9]">
                <div>
                  <h2 className="font-serif text-base font-medium text-[#1C1917]">
                    Optional Guided Reflection ({getParticipantShort(effectiveReflectingAsId)})
                  </h2>
                  <p className="text-[11px] text-[#78716C]">
                    Asks 1–2 practical questions at a time. You can skip any prompt or stop anytime.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGeneratePrivateSummary}
                    className="px-2.5 py-1 text-[11px] text-[#1B4332] border border-[#E5DFD3] hover:border-[#1B4332] rounded-sm cursor-pointer"
                  >
                    Private summary
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDeletePrivateReflection(activeConflict.id, effectiveReflectingAsId)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-[#991B1B] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-sm cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete reflection</span>
                  </button>
                </div>
              </div>

              {/* Conversation History */}
              <div className="space-y-3 min-h-[260px] max-h-[420px] overflow-y-auto pr-1">
                {(!currentSession || currentSession.turns.length === 0) ? (
                  <div className="p-5 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm text-xs text-[#57534E] space-y-3">
                    <p>
                      Ready when you are, {getParticipantShort(effectiveReflectingAsId)}. This private reflection helps clarify what you observed, what matters most to you, and what next step feels workable—with zero pressure to disclose private feelings or agree prematurely.
                    </p>
                    <button
                      type="button"
                      disabled={reflectionBusy}
                      onClick={() => handleReflectionStep('start')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-sm cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{reflectionBusy ? 'Preparing questions…' : 'Begin private reflection'}</span>
                    </button>
                  </div>
                ) : (
                  currentSession.turns.map((turn) => (
                    <div
                      key={turn.id}
                      className={`p-3.5 rounded-sm text-xs leading-relaxed whitespace-pre-line ${
                        turn.role === 'mediator'
                          ? 'bg-[#F4EFE6]/75 border border-[#EAE4D9] text-[#1C1917]'
                          : 'bg-[#FBF9F5] border border-[#1B4332]/30 text-[#1C1917] ml-6'
                      }`}
                    >
                      <div className="text-[11px] font-semibold text-[#78716C] mb-1">
                        {turn.role === 'mediator'
                          ? 'Facilitator'
                          : getParticipantShort(effectiveReflectingAsId)}
                      </div>
                      {turn.content}
                    </div>
                  ))
                )}

                {currentSession?.summaryText && (
                  <div className="p-3.5 bg-[#ECFDF5]/60 border border-[#A7F3D0] rounded-sm text-xs text-[#14532D] whitespace-pre-line">
                    {currentSession.summaryText}
                  </div>
                )}
              </div>

              {/* Input & Skip Bar */}
              {currentSession && currentSession.turns.length > 0 && (
                <div className="pt-3 border-t border-[#EAE4D9] space-y-2">
                  <textarea
                    rows={2}
                    value={reflectionInput}
                    onChange={(e) => setReflectionInput(e.target.value)}
                    placeholder="Share only what feels useful to clarify for yourself… (or click Skip question)"
                    className="w-full p-2.5 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={reflectionBusy}
                      onClick={() => handleReflectionStep('skip')}
                      className="px-3 py-1.5 text-xs text-[#57534E] hover:text-[#1C1917] border border-[#E5DFD3] rounded-sm cursor-pointer"
                    >
                      Skip question
                    </button>
                    <button
                      type="button"
                      disabled={reflectionBusy || !reflectionInput.trim()}
                      onClick={() => handleReflectionStep('answer')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] disabled:opacity-45 rounded-sm cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{reflectionBusy ? 'Processing…' : 'Send private note'}</span>
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Right: Participant-Confirmed Items & Per-Item Sharing Controls */}
            <section className="lg:col-span-5 bg-white border border-[#E5DFD3] rounded-md p-5 space-y-4">
              <div>
                <h2 className="font-serif text-base font-medium text-[#1C1917]">
                  Your Captured Values, Concerns & Desired Outcomes
                </h2>
                <p className="text-[11px] text-[#78716C] mt-0.5">
                  Review, correct, or remove any item. Every item stays <strong>Private</strong> until you explicitly click <strong>Share to Shared Alignment</strong>.
                </p>
              </div>

              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {currentParticipantAtoms.length === 0 ? (
                  <div className="p-4 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm text-xs text-[#78716C]">
                    No personal items recorded yet for {getParticipantShort(effectiveReflectingAsId)} on this situation.
                  </div>
                ) : (
                  currentParticipantAtoms.map((atom) => {
                    const isShared = atom.sharingPermission === 'shared_with_alignment';
                    const isEditing = editingAtomId === atom.id;
                    return (
                      <div
                        key={atom.id}
                        className={`p-3 rounded-sm border text-xs space-y-2 ${
                          isShared
                            ? 'bg-[#ECFDF5]/45 border-[#A7F3D0]'
                            : 'bg-[#FBF9F5] border-[#EAE4D9]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#1C1917]">
                            {ATOM_KIND_LABELS[atom.atomKind]}
                          </span>
                          <span className="font-mono text-[10px] text-[#78716C]">
                            {atom.confirmedByParticipant ? 'Confirmed' : 'Provisional'} ·{' '}
                            {isShared ? 'Shared' : 'Private only'}
                          </span>
                        </div>

                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              rows={2}
                              value={editingAtomText}
                              onChange={(e) => setEditingAtomText(e.target.value)}
                              className="w-full p-2 bg-white border border-[#E5DFD3] rounded-sm"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingAtomId(null)}
                                className="text-[#57534E] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onUpsertMediationAtoms([
                                    {
                                      ...atom,
                                      statement: editingAtomText.trim() || atom.statement,
                                      confirmedByParticipant: true,
                                    },
                                  ]);
                                  setEditingAtomId(null);
                                }}
                                className="px-2.5 py-1 bg-[#1B4332] text-white rounded-sm cursor-pointer"
                              >
                                Save edit
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[#1C1917] leading-relaxed">{atom.statement}</p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {!atom.confirmedByParticipant && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpsertMediationAtoms([{ ...atom, confirmedByParticipant: true }])
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-[#E5DFD3] hover:border-[#1B4332] rounded-sm text-[11px] cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Confirm</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onUpsertMediationAtoms([
                                {
                                  ...atom,
                                  confirmedByParticipant: true,
                                  sharingPermission: isShared ? 'private' : 'shared_with_alignment',
                                },
                              ])
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[11px] border cursor-pointer ${
                              isShared
                                ? 'bg-[#1B4332] text-white border-[#1B4332]'
                                : 'bg-white text-[#1C1917] border-[#E5DFD3] hover:border-[#1B4332]'
                            }`}
                          >
                            {isShared ? (
                              <>
                                <Unlock className="w-3 h-3" />
                                <span>Shared (click to make private)</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3 h-3" />
                                <span>Share to Shared Alignment</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAtomId(atom.id);
                              setEditingAtomText(atom.statement);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMediationAtom(atom.id)}
                            className="inline-flex items-center gap-1 text-[11px] text-[#991B1B] hover:underline cursor-pointer ml-auto"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Add Item Directly */}
              <form
                onSubmit={handleAddManualMediationAtom}
                className="pt-3 border-t border-[#EAE4D9] space-y-2 text-xs"
              >
                <div className="font-semibold text-[#57534E]">Add item manually (starts Private)</div>
                <select
                  value={newAtomKind}
                  onChange={(e) => setNewAtomKind(e.target.value as ParticipantMediationAtomKind)}
                  className="w-full px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
                >
                  <option value="value">Value / Principle</option>
                  <option value="desired_outcome">Desired Outcome</option>
                  <option value="concern">Specific Concern</option>
                  <option value="thought_feeling">Thought or Feeling (Inner experience)</option>
                  <option value="proposed_action">Proposed Action</option>
                  <option value="commitment">Personal Commitment</option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newAtomStatement}
                    onChange={(e) => setNewAtomStatement(e.target.value)}
                    placeholder="Write in your own words…"
                    className="flex-1 px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
                  />
                  <button
                    type="submit"
                    disabled={!newAtomStatement.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#1B4332] text-[#FBF9F5] rounded-sm disabled:opacity-45 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* ======================================================
          SECTION 4: FIND ALIGNMENT
      ====================================================== */}
      {subTab === 'alignment' && activeConflict && alignmentSynthesis && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E5DFD3] rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-[#1C1917]">
                Privacy-Verified Shared Synthesis
              </div>
              <p className="text-[#57534E]">
                {alignmentSynthesis.note}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-[11px] text-[#78716C]">
                <span>
                  Shared contributors:{' '}
                  {alignmentSynthesis.participatingSharedIds.length > 0
                    ? alignmentSynthesis.participatingSharedIds.map(getParticipantShort).join(', ')
                    : 'None yet'}
                </span>
                <span>·</span>
                <span>
                  Private items excluded strictly: {alignmentSynthesis.pendingPrivateCount}
                </span>
              </div>
            </div>

            {operatingMode === 'live' && liveAiAvailable && (
              <button
                type="button"
                disabled={isSynthesizingAi}
                onClick={handleRunLiveAiSynthesis}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-sm cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isSynthesizingAi ? 'Synthesizing…' : 'Refresh AI synthesis'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <section className="bg-white border border-[#E5DFD3] rounded-md p-5 space-y-2.5">
              <h3 className="font-serif text-base font-medium text-[#14532D]">
                Shared Values & Objectives
              </h3>
              <ul className="space-y-1.5 text-[#1C1917]">
                {alignmentSynthesis.sharedValuesAndObjectives.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    • {item}
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white border border-[#E5DFD3] rounded-md p-5 space-y-2.5">
              <h3 className="font-serif text-base font-medium text-[#1C1917]">
                Differing Perspectives & Priorities
              </h3>
              <ul className="space-y-1.5 text-[#1C1917]">
                {alignmentSynthesis.differingPerspectivesAndPriorities.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    • {item}
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white border border-[#E5DFD3] rounded-md p-5 space-y-2.5">
              <h3 className="font-serif text-base font-medium text-[#1C1917]">
                Practical Constraints & Boundaries
              </h3>
              <ul className="space-y-1.5 text-[#1C1917]">
                {alignmentSynthesis.practicalConstraints.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    • {item}
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white border border-[#E5DFD3] rounded-md p-5 space-y-3">
              <div>
                <h3 className="font-serif text-base font-medium text-[#92400E]">
                  Potential Misunderstandings vs Genuine Trade-Offs
                </h3>
              </div>
              <div>
                <div className="font-semibold text-[#57534E] mb-1">Likely misunderstandings</div>
                <ul className="space-y-1 text-[#1C1917]">
                  {alignmentSynthesis.potentialMisunderstandings.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-2 border-t border-[#EAE4D9]">
                <div className="font-semibold text-[#991B1B] mb-1">
                  Genuine conflicts of interest / scarcity (no forced consensus)
                </div>
                <ul className="space-y-1 text-[#1C1917]">
                  {alignmentSynthesis.genuineConflictsOfInterest.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </div>
            </section>
          </div>

          <section className="bg-white border border-[#1B4332]/40 rounded-md p-5 space-y-2.5 text-xs">
            <h3 className="font-serif text-base font-medium text-[#1B4332]">
              Mutually Acceptable Operational Arrangements
            </h3>
            <ul className="space-y-1.5 text-[#1C1917]">
              {alignmentSynthesis.mutuallyAcceptableArrangements.map((arr, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1B4332] shrink-0 mt-0.5" />
                  <span>{arr}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* ======================================================
          SECTION 5: EXPLORE RESPONSES (COUNTERFACTUALS & DRAFTS)
      ====================================================== */}
      {subTab === 'responses' && activeConflict && (
        <div className="space-y-8">
          {activeConflict.escalationRequiredHumanProcess ? (
            <div className="p-5 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-xs text-[#991B1B] space-y-2">
              <div className="font-semibold flex items-center gap-2 text-sm">
                <ShieldAlert className="w-4 h-4" />
                <span>Automated communication drafts disabled for human safety escalation</span>
              </div>
              <p>
                Because harassment, threats, discrimination, or retaliation indicators were detected, suggested peer Discord drafts are intentionally withheld. Use confidential human HR/leadership channels instead.
              </p>
            </div>
          ) : (
            <>
              {/* Counterfactual Options Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-lg font-medium text-[#1C1917]">
                    Explore Counterfactual Responses & System Trade-Offs
                  </h2>
                  <p className="text-xs text-[#57534E]">
                    Compares continuing the current pattern against structured alternatives across immediate consequences, relationship/well-being impact, Work-with-Me compatibility, and Adaptive Persistence capacities.
                  </p>
                </div>
                {operatingMode === 'live' && liveAiAvailable && (
                  <button
                    type="button"
                    disabled={isSynthesizingAi}
                    onClick={handleRunLiveAiSynthesis}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-sm cursor-pointer shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isSynthesizingAi ? 'Generating with Gemini…' : 'Generate AI counterfactuals & drafts'}</span>
                  </button>
                )}
              </div>

              {/* Counterfactual Comparison Cards */}
              <div className="space-y-4">
                {counterfactuals.map((cf) => {
                  const adopted = adoptedCfIds[cf.id];
                  return (
                    <article
                      key={cf.id}
                      className={`bg-white border rounded-md p-5 space-y-4 text-xs ${
                        cf.isCurrentPatternBaseline ? 'border-[#D6CEBE] bg-[#FBF9F5]/80' : 'border-[#E5DFD3]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EAE4D9]">
                        <div>
                          <div className="text-[11px] font-mono text-[#78716C]">
                            {cf.categoryLabel}
                          </div>
                          <h3 className="font-serif text-base font-medium text-[#1C1917] mt-0.5">
                            {cf.title}
                          </h3>
                        </div>
                        {!cf.isCurrentPatternBaseline && (
                          <button
                            type="button"
                            disabled={adopted}
                            onClick={() => {
                              onAdoptMediationIntervention({
                                sourceConflictId: activeConflict.id,
                                originalProblem: activeConflict.neutralDescription,
                                proposedChange: `${cf.title}: ${cf.description}`,
                                responsiblePersonId: activeConflict.participantIds[0] ?? 'sam',
                                status: 'proposed',
                                expectedImprovement: cf.longerTermConsequences,
                                evaluationCriteria:
                                  'Verify both operational unblocking and direct confirmation from participants (silence != resolved).',
                                subsequentEvidence: `Adopted from Mediator counterfactual (${cf.id}).`,
                                subsequentMessageIds: activeConflict.supportingMessageIds.slice(0, 3),
                                observedOutcome: 'Pending implementation.',
                                predictedConsequences: `${cf.immediateConsequences} | ${cf.relationshipAndWellBeingImpact}`,
                                mediationOperationalResolved: false,
                                mediationInterpersonalResolved: false,
                                concernsUnderstoodFeedback: 'unanswered',
                                agreementsImplementedFeedback: 'unanswered',
                                problemRecurred: false,
                              });
                              onUpdateConflict(activeConflict.id, { resolutionStatus: 'in_mediation' });
                              setAdoptedCfIds((prev) => ({ ...prev, [cf.id]: true }));
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] disabled:opacity-55 rounded-sm cursor-pointer shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{adopted ? 'Adopted in Follow-up' : 'Adopt into Intervention Tracker'}</span>
                          </button>
                        )}
                      </div>

                      <p className="text-sm text-[#1C1917]/90 leading-relaxed">{cf.description}</p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="font-semibold text-[#78716C]">Immediate consequences: </span>
                          <span className="text-[#1C1917]">{cf.immediateConsequences}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-[#78716C]">Longer-term consequences: </span>
                          <span className="text-[#1C1917]">{cf.longerTermConsequences}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-[#78716C]">Well-being & relationships: </span>
                          <span className="text-[#1C1917]">{cf.relationshipAndWellBeingImpact}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-[#78716C]">Values & Work-with-Me fit: </span>
                          <span className="text-[#1C1917]">{cf.valuesAndWorkWithMeCompatibility}</span>
                        </div>
                      </div>

                      {/* 4 EMCT Capacity Evaluations */}
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#EAE4D9]">
                        {cf.capacityEvaluations.map((cap) => {
                          const meta = RATING_LABEL[cap.rating];
                          return (
                            <div key={cap.capacity} className="p-2.5 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm">
                              <div className="flex items-center justify-between gap-1">
                                <span className="capitalize font-semibold text-[#1C1917]">
                                  {cap.capacity}
                                </span>
                                <span className={`font-mono text-[11px] font-semibold ${meta.cls}`}>
                                  {meta.text}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#57534E] mt-1 leading-snug">
                                {cap.explanation}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Practical Mediation Plan Checklist */}
              {activeConflict.mediationPlanSteps.length > 0 && (
                <section className="bg-white border border-[#E5DFD3] rounded-md p-5 space-y-3 text-xs">
                  <h3 className="font-serif text-base font-medium text-[#1C1917]">
                    Suggested Mediation Plan Steps
                  </h3>
                  <div className="divide-y divide-[#EAE4D9] border border-[#E5DFD3] rounded-sm">
                    {activeConflict.mediationPlanSteps.map((step) => (
                      <label
                        key={step.id}
                        className="p-3 flex items-start gap-3 hover:bg-[#FBF9F5] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={step.completed}
                          onChange={() => onToggleMediationPlanStep(activeConflict.id, step.id)}
                          className="mt-0.5 accent-[#1B4332]"
                        />
                        <div className="flex-1 space-y-0.5">
                          <div className={`font-medium ${step.completed ? 'line-through text-[#78716C]' : 'text-[#1C1917]'}`}>
                            {step.order}. {step.title}
                          </div>
                          <p className="text-[#57534E]">{step.description}</p>
                        </div>
                        <span className="font-mono text-[11px] text-[#78716C] shrink-0">
                          {step.timing}
                        </span>
                      </label>
                    ))}
                  </div>
                </section>
              )}

              {/* Editable Discord Message Drafts */}
              <section className="space-y-4">
                <div>
                  <h3 className="font-serif text-lg font-medium text-[#1C1917]">
                    Editable Constructive Discord Message Drafts
                  </h3>
                  <p className="text-xs text-[#57534E]">
                    Designed as collaborative starting points—nothing is sent automatically. Edit any draft directly, adjust tone, preview consequences, or copy into Discord.
                  </p>
                </div>

                <div className="space-y-4">
                  {drafts.map((draft) => {
                    const isBusy = transformingDraftId === draft.id;
                    return (
                      <article
                        key={draft.id}
                        className="bg-white border border-[#E5DFD3] rounded-md p-5 space-y-3 text-xs"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#EAE4D9]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[#78716C]">{draft.id}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#1C1917]">
                              {draft.recipientLabel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1B4332]">{draft.toneLabel}</span>
                          </div>
                          {draft.savedAsDraft && (
                            <span className="font-mono text-[11px] text-[#14532D] font-medium">
                              Saved as draft
                            </span>
                          )}
                        </div>

                        <textarea
                          rows={3}
                          aria-label={`Draft message ${draft.id}`}
                          value={draft.text}
                          onChange={(e) => {
                            if (!state.conflictMessageDrafts.some((d) => d.id === draft.id)) {
                              onSaveConflictDrafts([{ ...draft, text: e.target.value }]);
                            } else {
                              onUpdateConflictDraft(draft.id, {
                                text: e.target.value,
                                updatedAt: new Date().toISOString(),
                              });
                            }
                          }}
                          className="w-full p-3 text-sm bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm text-[#1C1917] leading-relaxed"
                        />

                        {(draft.groundedInValues.length > 0 || draft.respectedPreferences.length > 0) && (
                          <div className="flex flex-wrap gap-4 text-[11px] text-[#57534E]">
                            {draft.groundedInValues.length > 0 && (
                              <span>
                                <strong>Values:</strong> {draft.groundedInValues.join(' · ')}
                              </span>
                            )}
                            {draft.respectedPreferences.length > 0 && (
                              <span>
                                <strong>Preferences respected:</strong>{' '}
                                {draft.respectedPreferences.join(' · ')}
                              </span>
                            )}
                          </div>
                        )}

                        {draft.previewConsequencesText && (
                          <div className="p-3 bg-[#F4EFE6]/70 border border-[#EAE4D9] rounded-sm text-xs text-[#1C1917]">
                            <strong className="text-[#1B4332]">Consequence Preview: </strong>
                            {draft.previewConsequencesText}
                          </div>
                        )}

                        {/* Interactive Draft Controls */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleCopyDraft(draft)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium bg-[#1B4332] text-[#FBF9F5] hover:bg-[#14532D] rounded-sm cursor-pointer"
                          >
                            {copiedDraftId === draft.id ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDraftTransform(draft, 'concise')}
                            className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] hover:border-[#1B4332] rounded-sm cursor-pointer"
                          >
                            Make more concise
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDraftTransform(draft, 'direct')}
                            className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] hover:border-[#1B4332] rounded-sm cursor-pointer"
                          >
                            Make more direct
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDraftTransform(draft, 'collaborative')}
                            className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] hover:border-[#1B4332] rounded-sm cursor-pointer"
                          >
                            Make more collaborative
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDraftTransform(draft, 'regenerate')}
                            className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] hover:border-[#1B4332] rounded-sm cursor-pointer"
                          >
                            Generate another version
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDraftTransform(draft, 'preview_consequences')}
                            className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] hover:border-[#1B4332] rounded-sm cursor-pointer"
                          >
                            Preview consequences
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!state.conflictMessageDrafts.some((d) => d.id === draft.id)) {
                                onSaveConflictDrafts([{ ...draft, savedAsDraft: true }]);
                              } else {
                                onUpdateConflictDraft(draft.id, {
                                  savedAsDraft: true,
                                  updatedAt: new Date().toISOString(),
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-[#E5DFD3] hover:border-[#1B4332] rounded-sm cursor-pointer ml-auto"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Save as draft</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* ======================================================
          SECTION 6: FOLLOW-UP (OPERATIONAL VS INTERPERSONAL)
      ====================================================== */}
      {subTab === 'followup' && activeConflict && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EAE4D9]">
              <div>
                <h2 className="font-serif text-lg font-medium text-[#1C1917]">
                  Separate Operational vs Interpersonal Resolution Tracking
                </h2>
                <p className="text-[#57534E] mt-0.5">
                  Silence or absence of replies does NOT indicate resolution. Track practical workflow unblocking separately from interpersonal trust & clarity.
                </p>
              </div>
              <select
                aria-label="Overall mediation resolution status"
                value={activeConflict.resolutionStatus}
                onChange={(e) =>
                  onUpdateConflict(activeConflict.id, {
                    resolutionStatus: e.target.value as ConflictResolutionStatus,
                  })
                }
                className="px-3 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm text-[#1C1917]"
              >
                <option value="detected">Detected</option>
                <option value="in_mediation">In mediation / active</option>
                <option value="operational_resolved">Operational resolved only</option>
                <option value="interpersonal_resolved">Interpersonal resolved only</option>
                <option value="both_resolved">Both operational & interpersonal resolved</option>
                <option value="disputed">Disputed</option>
                <option value="dismissed">Dismissed</option>
                <option value="not_warranted">Not warranted (Constructive)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm space-y-1.5">
                <div className="font-semibold text-[#1C1917]">Operational Resolution Status</div>
                <p className="text-[#57534E]">
                  {activeConflict.resolutionStatus === 'operational_resolved' ||
                  activeConflict.resolutionStatus === 'both_resolved'
                    ? 'Confirmed: deadlines, deliverables, or decision ownership have been unblocked in practice.'
                    : 'Still open: check whether scope, deadlines, and authority are clearly locked.'}
                </p>
              </div>
              <div className="p-4 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm space-y-1.5">
                <div className="font-semibold text-[#1C1917]">Interpersonal Resolution Status</div>
                <p className="text-[#57534E]">
                  {activeConflict.resolutionStatus === 'interpersonal_resolved' ||
                  activeConflict.resolutionStatus === 'both_resolved'
                    ? 'Confirmed: participants reported their concerns were heard and working norms feel sustainable.'
                    : 'Unconfirmed or open: confirm directly with participants rather than inferring resolution from quiet channels.'}
                </p>
              </div>
            </div>
          </div>

          {/* Linked Interventions from Intervention Tracker */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-lg font-medium text-[#1C1917]">
                  Linked Commitments & Interventions ({linkedInterventions.length})
                </h3>
                <p className="text-xs text-[#57534E]">
                  Synced directly with the organizational Intervention Tracker.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('interventions')}
                className="text-xs font-medium text-[#1B4332] hover:underline cursor-pointer"
              >
                Open full Intervention Tracker →
              </button>
            </div>

            {linkedInterventions.length === 0 ? (
              <div className="p-6 bg-white border border-[#E5DFD3] rounded-md text-xs text-[#78716C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span>
                  No mediation agreement or counterfactual action has been adopted into the Intervention Tracker for {activeConflict.id} yet.
                </span>
                <button
                  type="button"
                  onClick={() => setSubTab('responses')}
                  className="px-3 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] rounded-sm cursor-pointer shrink-0"
                >
                  Explore & adopt response
                </button>
              </div>
            ) : (
              linkedInterventions.map((intv) => (
                <article
                  key={intv.id}
                  className="bg-white border border-[#E5DFD3] rounded-md p-5 space-y-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EAE4D9]">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[#78716C]">{intv.id}</span>
                      <span>·</span>
                      <span className="font-medium text-[#1C1917]">{intv.proposedChange}</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#57534E]">
                      Status: {intv.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {/* Separate Operational vs Interpersonal checkboxes + Voluntary outcome questions */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="flex items-center gap-2 p-2.5 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(intv.mediationOperationalResolved)}
                        onChange={(e) =>
                          onUpdateIntervention(intv.id, {
                            mediationOperationalResolved: e.target.checked,
                          })
                        }
                        className="accent-[#1B4332]"
                      />
                      <span className="font-medium text-[#1C1917]">
                        Operational task / schedule conflict resolved
                      </span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(intv.mediationInterpersonalResolved)}
                        onChange={(e) =>
                          onUpdateIntervention(intv.id, {
                            mediationInterpersonalResolved: e.target.checked,
                          })
                        }
                        className="accent-[#1B4332]"
                      />
                      <span className="font-medium text-[#1C1917]">
                        Interpersonal concerns & trust confirmed resolved
                      </span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="block text-[#78716C] mb-1">
                        Were concerns understood? (voluntary)
                      </label>
                      <select
                        value={intv.concernsUnderstoodFeedback ?? 'unanswered'}
                        onChange={(e) =>
                          onUpdateIntervention(intv.id, {
                            concernsUnderstoodFeedback: e.target
                              .value as Intervention['concernsUnderstoodFeedback'],
                          })
                        }
                        className="w-full px-2 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
                      >
                        <option value="unanswered">Awaiting voluntary check-in</option>
                        <option value="yes">Yes</option>
                        <option value="partially">Partially</option>
                        <option value="no">No</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[#78716C] mb-1">
                        Were agreements implemented?
                      </label>
                      <select
                        value={intv.agreementsImplementedFeedback ?? 'unanswered'}
                        onChange={(e) =>
                          onUpdateIntervention(intv.id, {
                            agreementsImplementedFeedback: e.target
                              .value as Intervention['agreementsImplementedFeedback'],
                          })
                        }
                        className="w-full px-2 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
                      >
                        <option value="unanswered">Awaiting verification</option>
                        <option value="yes">Yes</option>
                        <option value="partially">Partially</option>
                        <option value="no">No</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <label className="flex items-center gap-2 p-2 w-full bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(intv.problemRecurred)}
                          onChange={(e) =>
                            onUpdateIntervention(intv.id, {
                              problemRecurred: e.target.checked,
                            })
                          }
                          className="accent-[#991B1B]"
                        />
                        <span className="text-[#1C1917]">Underlying issue recurred</span>
                      </label>
                    </div>
                  </div>
                </article>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
};
