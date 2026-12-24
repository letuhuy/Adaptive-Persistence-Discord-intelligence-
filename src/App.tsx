import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  MessageSquare,
  CheckSquare,
  Users,
  Network,
  Compass,
  BookOpen,
  HelpCircle,
  Scale,
  GitPullRequest,
  Play,
  RotateCcw,
  Download,
  Menu,
  X,
} from 'lucide-react';
import {
  AdvisorAnalysisResult,
  ChannelName,
  ConflictAssessment,
  ConflictAtom,
  ConflictDimensionKey,
  ConflictDimensionScore,
  DecisionStatus,
  DiscordMessage,
  EditableDiscordDraft,
  FindingReviewStatus,
  Intervention,
  MediationCounterfactualAction,
  OperatingMode,
  OrganizationalFinding,
  OrganizationState,
  OrgTask,
  ParticipantMediationAtom,
  PreferenceAtom,
  PrivateReflectionSession,
  TabId,
  WorkWithMeProfile,
} from './types/organization';
import {
  INITIAL_MESSAGES,
  PARTICIPANTS,
  buildAtlasFromState,
} from './data/simulatedDataset';
import {
  INITIAL_PREFERENCE_ATOMS,
  INITIAL_WORK_WITH_ME_PROFILES,
} from './data/workWithMeDataset';
import {
  INITIAL_CONFLICT_ATOMS,
  INITIAL_CONFLICTS,
  INITIAL_CONFLICT_COUNTERFACTUALS,
  INITIAL_CONFLICT_DRAFTS,
  INITIAL_PARTICIPANT_MEDIATION_ATOMS,
} from './data/mediatorDataset';
import {
  applySimulatedWave,
  computeRecommendedToday,
  createInitialOrganizationState,
  runDeterministicDiagnostics,
} from './engine/diagnosticEngine';
import {
  computeOverallPriorityFromDimensions,
  detectConflictsFromMessages,
} from './engine/mediatorEngine';
import { OverviewView } from './components/OverviewView';
import { DiscordView } from './components/DiscordView';
import { ProjectsTasksView } from './components/ProjectsTasksView';
import { PeopleView } from './components/PeopleView';
import { OrganizationalAtlasView } from './components/OrganizationalAtlasView';
import { InsightsView } from './components/InsightsView';
import { DecisionsMemoryView } from './components/DecisionsMemoryView';
import { AdvisorView } from './components/AdvisorView';
import { MediatorView } from './components/MediatorView';
import { InterventionTrackerView } from './components/InterventionTrackerView';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import { ExportModal } from './components/ExportModal';

const STORAGE_KEY = 'analogue_persistence_tracker_v1';

const NAV_ITEMS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'discord', label: 'Discord', icon: MessageSquare },
  { id: 'tasks', label: 'Projects & tasks', icon: CheckSquare },
  { id: 'people', label: 'People', icon: Users },
  { id: 'atlas', label: 'Organizational flows', icon: Network },
  { id: 'insights', label: 'Organizational insights', icon: Compass },
  { id: 'decisions', label: 'Decisions & memory', icon: BookOpen },
  { id: 'ask', label: 'Action advisor', icon: HelpCircle },
  { id: 'mediator', label: 'Mediator', icon: Scale },
  { id: 'interventions', label: 'Intervention tracker', icon: GitPullRequest },
];

function getNextCustomMessageId(messages: DiscordMessage[], offset = 0): string {
  const maxCustom = messages.reduce((max, m) => {
    const match = m.id.match(/^MSG-U(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `MSG-U${String(maxCustom + 1 + offset).padStart(2, '0')}`;
}

function getNextInterventionId(interventions: Intervention[]): string {
  const maxNum = interventions.reduce((max, i) => {
    const match = i.id.match(/^INT-(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `INT-${String(maxNum + 1).padStart(3, '0')}`;
}

function loadSavedState(): OrganizationState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OrganizationState;
      if (parsed && Array.isArray(parsed.messages) && Array.isArray(parsed.tasks)) {
        // Normalize legacy cached task_essay3 where proposed_only still had confirmedOwnerId: 'claire'
        const tasks = parsed.tasks.map((t) =>
          t.id === 'task_essay3' &&
          !t.userModified &&
          t.ownershipType === 'proposed_only' &&
          t.confirmedOwnerId === 'claire'
            ? { ...t, confirmedOwnerId: null }
            : t
        );
        // Deduplicate any historical message ID collisions
        const seenIds = new Set<string>();
        const messages = parsed.messages.map((m) => {
          if (!seenIds.has(m.id)) {
            seenIds.add(m.id);
            return m;
          }
          const nextId = `MSG-U${String(seenIds.size + 1).padStart(2, '0')}`;
          seenIds.add(nextId);
          return { ...m, id: nextId };
        });
        // Backfill newly added participants/messages/profiles if upgrading from an older saved session
        const existingPartIds = new Set((parsed.participants || []).map((p) => p.id));
        const mergedParticipants = [
          ...(parsed.participants || []),
          ...PARTICIPANTS.filter((p) => !existingPartIds.has(p.id)),
        ];
        const existingMsgSet = new Set(messages.map((m) => m.id));
        const mergedMessages = [
          ...messages,
          ...INITIAL_MESSAGES.filter((m) => m.id.startsWith('MSG-M') && !existingMsgSet.has(m.id)),
        ];
        const existingWwm = Array.isArray(parsed.workWithMeProfiles)
          ? parsed.workWithMeProfiles
          : [];
        const existingWwmIds = new Set(existingWwm.map((w) => w.participantId));
        const mergedWwm = [
          ...existingWwm,
          ...INITIAL_WORK_WITH_ME_PROFILES.filter((w) => !existingWwmIds.has(w.participantId)),
        ];
        const existingPrefIds = new Set(
          (Array.isArray(parsed.preferenceAtoms) ? parsed.preferenceAtoms : []).map((p) => p.id)
        );
        const mergedPrefs = [
          ...(Array.isArray(parsed.preferenceAtoms) ? parsed.preferenceAtoms : []),
          ...INITIAL_PREFERENCE_ATOMS.filter((p) => !existingPrefIds.has(p.id)),
        ];

        return recomputeDerivedState({
          ...parsed,
          participants: mergedParticipants,
          tasks,
          messages: mergedMessages,
          workWithMeProfiles: mergedWwm,
          preferenceAtoms: mergedPrefs,
          advisorAnalyses: Array.isArray(parsed.advisorAnalyses)
            ? parsed.advisorAnalyses
            : [],
          conflictAtoms: Array.isArray(parsed.conflictAtoms)
            ? parsed.conflictAtoms
            : INITIAL_CONFLICT_ATOMS,
          participantMediationAtoms: Array.isArray(parsed.participantMediationAtoms)
            ? parsed.participantMediationAtoms
            : INITIAL_PARTICIPANT_MEDIATION_ATOMS,
          conflicts: Array.isArray(parsed.conflicts)
            ? parsed.conflicts
            : INITIAL_CONFLICTS,
          privateReflections: Array.isArray(parsed.privateReflections)
            ? parsed.privateReflections
            : [],
          conflictCounterfactuals:
            parsed.conflictCounterfactuals && typeof parsed.conflictCounterfactuals === 'object'
              ? parsed.conflictCounterfactuals
              : INITIAL_CONFLICT_COUNTERFACTUALS,
          conflictMessageDrafts: Array.isArray(parsed.conflictMessageDrafts)
            ? parsed.conflictMessageDrafts
            : INITIAL_CONFLICT_DRAFTS,
        });
      }
    }
  } catch {
    // Fallback to initial dataset
  }
  return createInitialOrganizationState();
}

function recomputeDerivedState(state: OrganizationState): OrganizationState {
  const { nodes, edges } = buildAtlasFromState(
    state.tasks,
    state.decisions,
    state.simulationApplied,
    state.preferenceAtoms
  );
  const { findings: deterministicFindings, architecture } = runDeterministicDiagnostics(
    state.tasks,
    state.decisions,
    state.messages,
    state.findings,
    state.simulationApplied
  );
  const aiHypotheses = state.findings.filter(
    (f) => f.origin === 'ai_hypothesis' && f.id.startsWith('AI-')
  );
  const mergedFindings = [...deterministicFindings, ...aiHypotheses];

  return {
    ...state,
    nodes,
    edges,
    findings: mergedFindings,
    architecture,
    recommendedToday: computeRecommendedToday(
      state.tasks,
      state.decisions,
      mergedFindings,
      state.simulationApplied
    ),
  };
}

export default function App() {
  const [state, setState] = useState<OrganizationState>(() => loadSavedState());
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [operatingMode, setOperatingMode] = useState<OperatingMode>('demo');
  const [liveAiAvailable, setLiveAiAvailable] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [inspectedMessageId, setInspectedMessageId] = useState<string | null>(null);
  const [highlightedDiscordMessageId, setHighlightedDiscordMessageId] = useState<string | null>(null);
  const [taskProjectFilter, setTaskProjectFilter] = useState<string>('all');
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  // Check server Gemini availability
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        setLiveAiAvailable(Boolean(data?.liveAiAvailable));
      })
      .catch(() => {
        setLiveAiAvailable(false);
      });
  }, []);

  const handleSimulateWave = () => {
    setState((prev) => applySimulatedWave(prev));
    setBannerNotice(
      'Simulated Wave 2 applied (MSG-029 to MSG-036): ownership, photos, social approval rule, and print-stock deadline updated across all views.'
    );
  };

  const handleResetDemo = () => {
    const fresh = createInitialOrganizationState();
    setState(fresh);
    setAnalysisError(null);
    setHighlightedDiscordMessageId(null);
    setBannerNotice('Demonstration reset to initial 28-message baseline state.');
  };

  const handleAddMessage = (channel: ChannelName, authorId: string, content: string) => {
    setState((prev) => {
      const id = getNextCustomMessageId(prev.messages);
      const newMsg: DiscordMessage = {
        id,
        channel,
        authorId,
        timestamp: new Date().toISOString(),
        displayTime: 'Dec 17 · Now',
        content,
      };
      return {
        ...prev,
        messages: [...prev.messages, newMsg],
      };
    });
  };

  const handleBulkImportMessages = (rawText: string, defaultChannel: ChannelName): number => {
    const lines = rawText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return 0;

    setState((prev) => {
      const added: DiscordMessage[] = lines.map((line, idx) => {
        const id = getNextCustomMessageId(prev.messages, idx);
        let channel: ChannelName = defaultChannel;
        let authorId = 'sam';
        let content = line;

        const chMatch = line.match(/^\[(#[a-z-]+)\]\s*(.*)$/i);
        if (chMatch) {
          const candidate = chMatch[1].toLowerCase() as ChannelName;
          if (
            ['#general', '#analogue-press', '#expeditions', '#annual-report', '#distribution'].includes(
              candidate
            )
          ) {
            channel = candidate;
          }
          content = chMatch[2];
        }

        const authorMatch = content.match(/^@?([A-Za-z]+(?:\s+[A-Za-z]+)?):\s*(.+)$/);
        if (authorMatch) {
          const nameLower = authorMatch[1].toLowerCase();
          const matchedPerson = prev.participants.find(
            (p) =>
              p.shortName.toLowerCase() === nameLower ||
              p.id.toLowerCase() === nameLower ||
              p.name.toLowerCase() === nameLower ||
              p.name.toLowerCase().startsWith(nameLower)
          );
          if (matchedPerson) {
            authorId = matchedPerson.id;
            content = authorMatch[2];
          }
        }

        return {
          id,
          channel,
          authorId,
          timestamp: new Date().toISOString(),
          displayTime: 'Dec 17 · Imported',
          content,
        };
      });

      return {
        ...prev,
        messages: [...prev.messages, ...added],
      };
    });

    return lines.length;
  };

  const handleAnalyzeConversations = async () => {
    setAnalysisError(null);

    if (operatingMode === 'demo') {
      // Deterministic extraction pass over any newly entered messages + full rule recompute
      setState((prev) => {
        const knownMsgIds = new Set([
          ...prev.tasks.flatMap((t) => t.sourceMessageIds),
          ...prev.atoms.flatMap((a) => a.sourceMessageIds),
          ...prev.decisions.flatMap((d) => d.sourceMessageIds),
        ]);
        const unindexedMsgs = prev.messages.filter(
          (m) =>
            !knownMsgIds.has(m.id) &&
            !m.isCasual &&
            (m.id.startsWith('MSG-U') || Number(m.id.replace('MSG-', '')) > 28)
        );

        const updatedTasks = [...prev.tasks];
        const updatedAtoms = [...prev.atoms];
        const updatedDecisions = [...prev.decisions];

        const inferProjectId = (ch: ChannelName) =>
          ch === '#annual-report'
            ? 'proj_annual_report'
            : ch === '#expeditions'
            ? 'proj_expeditions'
            : ch === '#distribution'
            ? 'proj_distribution'
            : 'proj_issue14';

        for (const msg of unindexedMsgs) {
          const lower = msg.content.toLowerCase();
          const projectId = inferProjectId(msg.channel);
          if (
            lower.includes('commit') ||
            lower.includes('i will') ||
            lower.includes('i’ll') ||
            lower.includes("i'll") ||
            lower.includes('i can pull') ||
            lower.includes('i can take') ||
            lower.includes("i'm taking") ||
            lower.includes('i’m taking')
          ) {
            updatedTasks.push({
              id: `task_custom_${msg.id.toLowerCase()}`,
              projectId,
              title: msg.content.slice(0, 72) + (msg.content.length > 72 ? '…' : ''),
              description: msg.content,
              requesterId: null,
              proposedOwnerId: msg.authorId,
              confirmedOwnerId: msg.authorId,
              ownershipType: 'accepted_commitment',
              deadline: null,
              deadlineHistory: [],
              status: 'committed',
              blockedByTaskIds: [],
              blockedReason: null,
              missingResources: [],
              approvalRequiredById: null,
              sourceMessageIds: [msg.id],
            });
            updatedAtoms.push({
              id: `ATOM-${String(updatedAtoms.length + 1).padStart(3, '0')}`,
              type: 'commitment',
              title: `Commitment extracted from ${msg.id}`,
              summary: msg.content,
              epistemicStatus: 'explicit',
              sourceMessageIds: [msg.id],
              actorIds: [msg.authorId],
              timestamp: msg.timestamp,
            });
          } else if (
            lower.includes('propose') ||
            lower.includes('proposal') ||
            lower.includes('suggest we') ||
            lower.includes('what if we')
          ) {
            updatedDecisions.push({
              id: `DEC-${String(updatedDecisions.length + 1).padStart(3, '0')}`,
              title: msg.content.slice(0, 72) + (msg.content.length > 72 ? '…' : ''),
              category: 'proposal',
              status: 'unresolved',
              summary: msg.content,
              rationale: `Extracted from ${msg.channel} (${msg.id}).`,
              proposedById: msg.authorId,
              decidedById: null,
              timestamp: msg.timestamp,
              history: [
                {
                  date: msg.displayTime,
                  note: `Proposed in ${msg.channel}.`,
                  sourceMessageId: msg.id,
                },
              ],
              sourceMessageIds: [msg.id],
            });
            updatedAtoms.push({
              id: `ATOM-${String(updatedAtoms.length + 1).padStart(3, '0')}`,
              type: 'proposal',
              title: `Proposal extracted from ${msg.id}`,
              summary: msg.content,
              epistemicStatus: 'explicit',
              sourceMessageIds: [msg.id],
              actorIds: [msg.authorId],
              timestamp: msg.timestamp,
            });
          } else if (
            lower.includes('?') ||
            lower.includes('who is') ||
            lower.includes('someone needs') ||
            lower.includes('need someone') ||
            lower.includes('can someone')
          ) {
            updatedTasks.push({
              id: `task_custom_${msg.id.toLowerCase()}`,
              projectId,
              title: msg.content.slice(0, 72) + (msg.content.length > 72 ? '…' : ''),
              description: msg.content,
              requesterId: msg.authorId,
              proposedOwnerId: null,
              confirmedOwnerId: null,
              ownershipType: 'unclaimed_request',
              deadline: null,
              deadlineHistory: [],
              status: 'requested',
              blockedByTaskIds: [],
              blockedReason: 'Extracted open request without confirmed owner.',
              missingResources: [],
              approvalRequiredById: null,
              sourceMessageIds: [msg.id],
            });
            updatedAtoms.push({
              id: `ATOM-${String(updatedAtoms.length + 1).padStart(3, '0')}`,
              type: 'request',
              title: `Open request extracted from ${msg.id}`,
              summary: msg.content,
              epistemicStatus: 'explicit',
              sourceMessageIds: [msg.id],
              actorIds: [msg.authorId],
              timestamp: msg.timestamp,
            });
          } else if (
            lower.includes('blocked') ||
            lower.includes('missing') ||
            lower.includes('no access') ||
            lower.includes('unauthorized')
          ) {
            updatedAtoms.push({
              id: `ATOM-${String(updatedAtoms.length + 1).padStart(3, '0')}`,
              type: 'problem',
              title: `Friction signal extracted from ${msg.id}`,
              summary: msg.content,
              epistemicStatus: 'explicit',
              sourceMessageIds: [msg.id],
              actorIds: [msg.authorId],
              timestamp: msg.timestamp,
            });
          }
        }

        const nextBase = recomputeDerivedState({
          ...prev,
          tasks: updatedTasks,
          atoms: updatedAtoms,
          decisions: updatedDecisions,
          lastAnalyzedAt: new Date().toISOString(),
          analysisMethod: 'deterministic_recompute',
        });
        const conflictScan = detectConflictsFromMessages(nextBase);
        return {
          ...nextBase,
          conflicts: conflictScan.conflicts,
          conflictAtoms: conflictScan.conflictAtoms,
        };
      });
      setBannerNotice('Conversations reanalyzed with deterministic rules across all channels (including Mediator conflict detection).');
      return;
    }

    // Live Gemini AI mode
    if (!liveAiAvailable) {
      setAnalysisError(
        'Cannot run Live AI analysis because GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets or switch to Demo mode.'
      );
      return;
    }

    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: state.messages,
          participants: state.participants,
          projects: state.projects,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gemini analysis failed');
      }

      setState((prev) => {
        // Reconcile extracted AI atoms & hypotheses with state
        const validMsgIds = new Set(prev.messages.map((m) => m.id));
        const sanitizedAtoms = (data.atoms || [])
          .filter((a: { sourceMessageIds?: string[] }) =>
            Array.isArray(a.sourceMessageIds) && a.sourceMessageIds.some((id) => validMsgIds.has(id))
          )
          .map((a: Record<string, unknown>, idx: number) => ({
            id: String(a.id || `ATOM-AI-${idx + 1}`),
            type: a.type,
            title: String(a.title || ''),
            summary: String(a.summary || ''),
            epistemicStatus: a.epistemicStatus || 'explicit',
            sourceMessageIds: (a.sourceMessageIds as string[]).filter((id) => validMsgIds.has(id)),
            actorIds: Array.isArray(a.actorIds) ? (a.actorIds as string[]) : [],
            timestamp: data.analyzedAt || new Date().toISOString(),
          }));

        // Preserve task order and existing items, append newly discovered tasks from Gemini
        const existingTitles = new Set(prev.tasks.map((t) => t.title.toLowerCase()));
        const newAiTasks: OrgTask[] = (data.extractedTasks || [])
          .filter(
            (t: { title?: string; sourceMessageIds?: string[] }) =>
              t.title &&
              !existingTitles.has(t.title.toLowerCase()) &&
              Array.isArray(t.sourceMessageIds) &&
              t.sourceMessageIds.some((id) => validMsgIds.has(id))
          )
          .map((t: Record<string, unknown>, idx: number) => ({
            id: `task_ai_${idx}_${Date.now()}`,
            projectId: prev.projects.some((p) => p.id === t.projectId)
              ? String(t.projectId)
              : 'proj_issue14',
            title: String(t.title),
            description: String(t.description || ''),
            requesterId: t.requesterId ? String(t.requesterId) : null,
            proposedOwnerId: t.proposedOwnerId ? String(t.proposedOwnerId) : null,
            confirmedOwnerId:
              t.ownershipType === 'accepted_commitment' && t.confirmedOwnerId
                ? String(t.confirmedOwnerId)
                : null,
            ownershipType: (t.ownershipType as OrgTask['ownershipType']) || 'unclaimed_request',
            deadline: t.deadline ? String(t.deadline) : null,
            deadlineHistory: [],
            status: (t.status as OrgTask['status']) || 'requested',
            blockedByTaskIds: [],
            blockedReason: t.blockedReason ? String(t.blockedReason) : null,
            missingResources: Array.isArray(t.missingResources)
              ? (t.missingResources as string[])
              : [],
            approvalRequiredById: t.approvalRequiredById ? String(t.approvalRequiredById) : null,
            sourceMessageIds: (t.sourceMessageIds as string[]).filter((id) => validMsgIds.has(id)),
          }));

        const mergedTasks = [...prev.tasks, ...newAiTasks];

        // Reconcile extracted decisions/rules/proposals without duplicating baseline decisions
        const existingDecisionTitles = new Set(prev.decisions.map((d) => d.title.toLowerCase()));
        const newAiDecisions = (data.extractedDecisions || [])
          .filter(
            (d: { title?: string; sourceMessageIds?: string[] }) =>
              d.title &&
              !existingDecisionTitles.has(d.title.toLowerCase()) &&
              Array.isArray(d.sourceMessageIds) &&
              d.sourceMessageIds.some((id) => validMsgIds.has(id))
          )
          .map((d: Record<string, unknown>, idx: number) => ({
            id: `DEC-AI-${idx + 1}`,
            title: String(d.title),
            category:
              (['decision', 'proposal', 'rule', 'rule_change'].includes(String(d.category))
                ? d.category
                : 'decision') as OrganizationState['decisions'][number]['category'],
            status:
              (['accepted', 'unresolved', 'superseded'].includes(String(d.status))
                ? d.status
                : 'unresolved') as DecisionStatus,
            summary: String(d.summary || ''),
            rationale: String(d.rationale || ''),
            proposedById: d.proposedById ? String(d.proposedById) : null,
            decidedById: d.decidedById ? String(d.decidedById) : null,
            timestamp: data.analyzedAt || new Date().toISOString(),
            history: [],
            sourceMessageIds: (d.sourceMessageIds as string[]).filter((id) => validMsgIds.has(id)),
          }));
        const mergedDecisions = [...prev.decisions, ...newAiDecisions];

        const prevAiByTitle = new Map(
          prev.findings
            .filter((f) => f.id.startsWith('AI-HYP-'))
            .map((f) => [f.title.toLowerCase(), f])
        );
        const aiHypotheses: OrganizationalFinding[] = (data.aiHypotheses || [])
          .filter(
            (h: { evidenceMessageIds?: string[] }) =>
              Array.isArray(h.evidenceMessageIds) &&
              h.evidenceMessageIds.some((id) => validMsgIds.has(id))
          )
          .map((h: Record<string, unknown>, idx: number) => {
            const title = String(h.title || 'AI Structural Hypothesis');
            const prior = prevAiByTitle.get(title.toLowerCase());
            return {
              id: `AI-HYP-${idx + 1}`,
              title,
              description: String(h.description || ''),
              capacity: h.capacity as OrganizationalFinding['capacity'],
              architectureDimension:
                h.architectureDimension as OrganizationalFinding['architectureDimension'],
              evidenceMessageIds: (h.evidenceMessageIds as string[]).filter((id) =>
                validMsgIds.has(id)
              ),
              consequences: String(h.consequences || ''),
              recommendedIntervention: String(h.recommendedIntervention || ''),
              epistemicStatus: (h.epistemicStatus as 'observed' | 'inferred') || 'inferred',
              reviewStatus: prior?.reviewStatus ?? 'unreviewed',
              severity: (h.severity as 'high' | 'moderate' | 'watch') || 'moderate',
              origin: 'ai_hypothesis',
              linkedInterventionId: prior?.linkedInterventionId,
            };
          });

        const baseRecomputed = recomputeDerivedState({
          ...prev,
          tasks: mergedTasks,
          decisions: mergedDecisions,
          atoms: sanitizedAtoms.length > 0 ? sanitizedAtoms : prev.atoms,
          lastAnalyzedAt: data.analyzedAt || new Date().toISOString(),
          analysisMethod: 'gemini_hybrid',
        });
        const conflictScan = detectConflictsFromMessages(baseRecomputed);

        const coreFindings = baseRecomputed.findings.filter((f) => !f.id.startsWith('AI-HYP-'));
        const combinedFindings = [...coreFindings, ...aiHypotheses];

        return {
          ...baseRecomputed,
          conflicts: conflictScan.conflicts,
          conflictAtoms: conflictScan.conflictAtoms,
          findings: combinedFindings,
          recommendedToday: computeRecommendedToday(
            baseRecomputed.tasks,
            baseRecomputed.decisions,
            combinedFindings,
            baseRecomputed.simulationApplied
          ),
        };
      });

      setBannerNotice(
        'Gemini hybrid pipeline completed: atoms, tasks, and AI-assisted Adaptive Persistence hypotheses updated with source evidence.'
      );
    } catch (err: unknown) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Failed to analyze conversations with Gemini.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleUpdateTask = (
    taskId: string,
    patch: Partial<OrgTask>,
    deadlineReason?: string
  ) => {
    setState((prev) => {
      const updatedTasks = prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const deadlineHistory = [...t.deadlineHistory];
        if (patch.deadline !== undefined && patch.deadline !== t.deadline && t.deadline) {
          deadlineHistory.push({
            previousDate: t.deadline,
            newDate: patch.deadline ?? 'Unscheduled',
            reason: deadlineReason || 'Updated manually in tracker',
            sourceMessageId: t.sourceMessageIds[0] || 'MANUAL',
            recordedAt: new Date().toISOString(),
          });
        }
        return {
          ...t,
          ...patch,
          deadlineHistory,
          userModified: true,
        };
      });

      const finalTasks =
        patch.status === 'completed'
          ? updatedTasks.map((t) => {
              if (
                t.id !== taskId &&
                t.status === 'blocked' &&
                t.blockedByTaskIds.includes(taskId)
              ) {
                const hasIncompleteDep = t.blockedByTaskIds.some((bid) => {
                  const dep = updatedTasks.find((x) => x.id === bid);
                  return dep ? dep.status !== 'completed' : false;
                });
                if (!hasIncompleteDep && t.missingResources.length === 0) {
                  return {
                    ...t,
                    status: t.confirmedOwnerId ? ('in_progress' as const) : ('requested' as const),
                    blockedReason: null,
                  };
                }
              }
              return t;
            })
          : updatedTasks;

      return recomputeDerivedState({ ...prev, tasks: finalTasks });
    });
  };

  const handleConfirmOwnership = (taskId: string, ownerId: string | null) => {
    setState((prev) => {
      const tasks = prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        if (!ownerId) {
          return {
            ...t,
            confirmedOwnerId: null,
            ownershipType: t.proposedOwnerId ? ('proposed_only' as const) : ('unclaimed_request' as const),
            status:
              t.status === 'committed' || t.status === 'in_progress' || t.status === 'in_review'
                ? ('requested' as const)
                : t.status,
            userModified: true,
          };
        }
        return {
          ...t,
          confirmedOwnerId: ownerId,
          proposedOwnerId: t.proposedOwnerId ?? ownerId,
          ownershipType: 'accepted_commitment' as const,
          status: t.status === 'requested' ? ('committed' as const) : t.status,
          blockedReason:
            t.ownershipType === 'unclaimed_request' && t.blockedReason?.includes('No team member')
              ? null
              : t.blockedReason,
          userModified: true,
        };
      });
      return recomputeDerivedState({ ...prev, tasks });
    });
  };

  const handleUpdateFindingStatus = (findingId: string, status: FindingReviewStatus) => {
    setState((prev) => {
      const findings = prev.findings.map((f) =>
        f.id === findingId ? { ...f, reviewStatus: status } : f
      );
      return {
        ...prev,
        findings,
        recommendedToday: computeRecommendedToday(
          prev.tasks,
          prev.decisions,
          findings,
          prev.simulationApplied
        ),
      };
    });
  };

  const handleConvertToIntervention = (finding: OrganizationalFinding) => {
    setState((prev) => {
      const nextId = getNextInterventionId(prev.interventions);
      const newIntervention: Intervention = {
        id: nextId,
        sourceFindingId: finding.id,
        originalProblem: finding.description,
        proposedChange: finding.recommendedIntervention,
        responsiblePersonId: finding.relatedPersonIds?.[0] ?? 'sam',
        status: 'proposed',
        expectedImprovement: `Address ${finding.capacity} capacity friction: ${finding.title}`,
        evaluationCriteria: 'Verify resolution in subsequent Discord messages and reduced task blockages.',
        subsequentEvidence: 'Created from Organizational Insights finding; awaiting implementation.',
        subsequentMessageIds: finding.evidenceMessageIds.slice(0, 2),
        observedOutcome: 'Pending implementation.',
        createdAt: new Date().toISOString(),
      };
      const findings = prev.findings.map((f) =>
        f.id === finding.id
          ? { ...f, reviewStatus: 'in_intervention' as const, linkedInterventionId: nextId }
          : f
      );
      return {
        ...prev,
        interventions: [newIntervention, ...prev.interventions],
        findings,
      };
    });
    setActiveTab('interventions');
  };

  const handleUpdateDecisionStatus = (
    decisionId: string,
    status: DecisionStatus,
    note?: string
  ) => {
    setState((prev) => {
      const decisions = prev.decisions.map((d) => {
        if (d.id === decisionId) {
          return {
            ...d,
            status,
            decidedById: status === 'accepted' ? 'sam' : d.decidedById,
            history: note
              ? [
                  ...d.history,
                  {
                    date: 'Dec 17 · Logged',
                    note,
                    sourceMessageId: d.sourceMessageIds[0] ?? 'MSG-001',
                  },
                ]
              : d.history,
          };
        }
        // Accepting DEC-004 supersedes centralized social sign-off rule DEC-002
        if (decisionId === 'DEC-004' && status === 'accepted' && d.id === 'DEC-002') {
          return {
            ...d,
            status: 'superseded' as const,
            summary:
              'Superseded for social assets: Sam retains approval over Issue 14 cover and Annual Report print proofs; routine social assets delegated to Devon.',
            history: [
              ...d.history,
              {
                date: 'Dec 17 · Logged',
                note: 'Superseded by acceptance of DEC-004 (routine social approvals delegated to Devon).',
                sourceMessageId: 'MSG-026',
              },
            ],
          };
        }
        return d;
      });

      const tasks =
        decisionId === 'DEC-004' && status === 'accepted'
          ? prev.tasks.map((t) => {
              if (t.id === 'task_teaser_cards') {
                return {
                  ...t,
                  approvalRequiredById: 'devon',
                  blockedReason: null,
                  status: t.status === 'in_review' ? ('committed' as const) : t.status,
                };
              }
              if (t.id === 'task_social_launch_kit') {
                return {
                  ...t,
                  approvalRequiredById: 'devon',
                };
              }
              return t;
            })
          : prev.tasks;

      return recomputeDerivedState({ ...prev, decisions, tasks });
    });
  };

  const handleAddIntervention = (
    intervention: Omit<Intervention, 'id' | 'createdAt'>
  ) => {
    setState((prev) => {
      const nextId = getNextInterventionId(prev.interventions);
      return {
        ...prev,
        interventions: [
          {
            ...intervention,
            id: nextId,
            createdAt: new Date().toISOString(),
          },
          ...prev.interventions,
        ],
      };
    });
  };

  const handleUpdateIntervention = (id: string, patch: Partial<Intervention>) => {
    setState((prev) => ({
      ...prev,
      interventions: prev.interventions.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    }));
  };

  // Work-with-Me Profile & Preference Atom handlers
  const handleSaveWorkWithMeProfile = (
    participantId: string,
    updated: WorkWithMeProfile,
    versionNote?: string
  ) => {
    setState((prev) => {
      const existing = prev.workWithMeProfiles.find((p) => p.participantId === participantId);
      const nextVersions = versionNote
        ? [
            ...(existing?.versions ?? updated.versions),
            {
              id: `ver_${participantId}_${Date.now()}`,
              versionNumber: (existing?.versions.length ?? updated.versions.length) + 1,
              timestamp: new Date().toISOString(),
              note: versionNote,
              documentTitle: updated.documentTitle,
              rawDocumentText: updated.rawDocumentText,
              templateData: updated.templateData,
            },
          ]
        : updated.versions;
      const nextProfiles = prev.workWithMeProfiles.some((p) => p.participantId === participantId)
        ? prev.workWithMeProfiles.map((p) =>
            p.participantId === participantId ? { ...updated, versions: nextVersions } : p
          )
        : [...prev.workWithMeProfiles, { ...updated, versions: nextVersions }];
      return {
        ...prev,
        workWithMeProfiles: nextProfiles,
      };
    });
  };

  const handleRestoreWorkWithMeVersion = (participantId: string, versionId: string) => {
    setState((prev) => {
      const profile = prev.workWithMeProfiles.find((p) => p.participantId === participantId);
      const ver = profile?.versions.find((v) => v.id === versionId);
      if (!profile || !ver) return prev;
      const snapshotCurrent = {
        id: `ver_${participantId}_${Date.now()}`,
        versionNumber: profile.versions.length + 1,
        timestamp: new Date().toISOString(),
        note: `Snapshot before restoring v${ver.versionNumber}`,
        documentTitle: profile.documentTitle,
        rawDocumentText: profile.rawDocumentText,
        templateData: profile.templateData,
      };
      const restored: WorkWithMeProfile = {
        ...profile,
        documentTitle: ver.documentTitle,
        rawDocumentText: ver.rawDocumentText,
        templateData: ver.templateData,
        versions: [...profile.versions, snapshotCurrent],
        lastUpdatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        workWithMeProfiles: prev.workWithMeProfiles.map((p) =>
          p.participantId === participantId ? restored : p
        ),
      };
    });
  };

  const handleUpsertPreferenceAtoms = (participantId: string, incoming: PreferenceAtom[]) => {
    if (incoming.length === 0) return;
    setState((prev) => {
      const updated = [...prev.preferenceAtoms];
      for (const atom of incoming) {
        const idx = updated.findIndex((x) => x.id === atom.id);
        if (idx >= 0) {
          updated[idx] = { ...atom, participantId };
        } else {
          updated.unshift({ ...atom, participantId });
        }
      }
      return recomputeDerivedState({ ...prev, preferenceAtoms: updated });
    });
  };

  const handleUpdatePreferenceAtom = (atomId: string, patch: Partial<PreferenceAtom>) => {
    setState((prev) =>
      recomputeDerivedState({
        ...prev,
        preferenceAtoms: prev.preferenceAtoms.map((a) =>
          a.id === atomId ? { ...a, ...patch } : a
        ),
      })
    );
  };

  const handleDeletePreferenceAtom = (atomId: string) => {
    setState((prev) =>
      recomputeDerivedState({
        ...prev,
        preferenceAtoms: prev.preferenceAtoms.filter((a) => a.id !== atomId),
      })
    );
  };

  const handleSaveAdvisorAnalysis = (analysis: AdvisorAnalysisResult) => {
    setState((prev) => ({
      ...prev,
      advisorAnalyses: [analysis, ...prev.advisorAnalyses].slice(0, 12),
    }));
  };

  const handleUpdateAdvisorAnalysis = (analysis: AdvisorAnalysisResult) => {
    setState((prev) => ({
      ...prev,
      advisorAnalyses: prev.advisorAnalyses.some((a) => a.id === analysis.id)
        ? prev.advisorAnalyses.map((a) => (a.id === analysis.id ? analysis : a))
        : [analysis, ...prev.advisorAnalyses],
    }));
  };

  const handleSaveInterventionFromAdvisor = (
    intervention: Omit<Intervention, 'id' | 'createdAt'>
  ) => {
    handleAddIntervention(intervention);
    setBannerNotice(
      'Alternative saved to Intervention Tracker with predicted consequences for future comparison.'
    );
  };

  // Mediator Handlers
  const handleRescanConflicts = async () => {
    if (operatingMode === 'live' && liveAiAvailable) {
      const customMsgs = state.messages.filter((m) => m.id.startsWith('MSG-U'));
      const targetMessages = customMsgs.length > 0 ? customMsgs : state.messages.slice(-25);
      const res = await fetch('/api/mediator/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: targetMessages,
          participants: state.participants,
          projects: state.projects,
          existingConflictIds: state.conflicts.map((c) => c.id),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Live Mediator conflict scan failed.');
      }

      const validMsgIds = new Set(state.messages.map((m) => m.id));
      const newConflicts: ConflictAssessment[] = (data.conflicts || [])
        .filter(
          (c: { id?: string; supportingMessageIds?: string[] }) =>
            c.id &&
            !state.conflicts.some((existing) => existing.id === c.id) &&
            Array.isArray(c.supportingMessageIds) &&
            c.supportingMessageIds.some((id) => validMsgIds.has(id))
        )
        .map((c: Record<string, unknown>, idx: number) => {
          const scores = (c.dimensionScores || {}) as Record<string, string>;
          const expl = (c.dimensionExplanations || {}) as Record<string, string>;
          const msgs = (c.supportingMessageIds as string[]).filter((id) => validMsgIds.has(id));
          const toScore = (val: string | undefined): ConflictDimensionScore =>
            val === '0' || val === '1' || val === '2' || val === '3' || val === '4'
              ? (Number(val) as 0 | 1 | 2 | 3 | 4)
              : 'insufficient_evidence';
          const buildDim = (key: ConflictDimensionKey, label: string) => ({
            dimension: key,
            label,
            score: toScore(scores[key]),
            explanation: expl[key] || 'Evaluated from cited Discord messages.',
            evidenceMessageIds: msgs.slice(0, 3),
            uncertaintyNote: 'Heuristic assessment subject to participant confirmation.',
          });
          const dimensions = {
            intensity: buildDim('intensity', 'Intensity'),
            persistence: buildDim('persistence', 'Persistence'),
            operational_impact: buildDim('operational_impact', 'Operational impact'),
            escalation_risk: buildDim('escalation_risk', 'Escalation risk'),
            resolution_urgency: buildDim('resolution_urgency', 'Resolution urgency'),
          };
          const isConst = Boolean(c.isConstructiveNonConflict);
          const esc = Boolean(c.escalationRequiredHumanProcess);
          return {
            id: String(c.id || `CONF-AI-${Date.now()}-${idx}`),
            title: String(c.title || 'Detected tension'),
            neutralDescription: String(c.neutralDescription || ''),
            conflictType: (c.conflictType as ConflictAssessment['conflictType']) || 'priority_deadline',
            participantIds: Array.isArray(c.participantIds) ? (c.participantIds as string[]) : [],
            projectIds: Array.isArray(c.projectIds) ? (c.projectIds as string[]) : [],
            detectedAt: new Date().toISOString(),
            latestActivityAt: new Date().toISOString(),
            supportingMessageIds: msgs,
            supportingAtomIds: [],
            underlyingFactors: Array.isArray(c.underlyingFactors) ? (c.underlyingFactors as string[]) : [],
            dimensions,
            overallPriority: computeOverallPriorityFromDimensions(dimensions, isConst, esc),
            priorityRationale: String(c.priorityRationale || ''),
            isConstructiveNonConflict: isConst,
            escalationRequiredHumanProcess: esc,
            escalationNotice: c.escalationNotice ? String(c.escalationNotice) : undefined,
            resolutionStatus: isConst ? 'not_warranted' : 'detected',
            recommendedNextSteps: Array.isArray(c.recommendedNextSteps)
              ? (c.recommendedNextSteps as string[])
              : [],
            perspectiveHypotheses: [],
            mediationPlanSteps: [],
          };
        });

      const newAtoms: ConflictAtom[] = (data.conflictAtoms || [])
        .filter((a: { id?: string }) => a.id && !state.conflictAtoms.some((x) => x.id === a.id))
        .map((a: Record<string, unknown>, idx: number) => ({
          id: String(a.id || `CATOM-AI-${Date.now()}-${idx}`),
          conflictId: String(a.conflictId || newConflicts[0]?.id || 'CONF-ISSUE1'),
          participantIds: Array.isArray(a.participantIds) ? (a.participantIds as string[]) : [],
          projectIds: Array.isArray(a.projectIds) ? (a.projectIds as string[]) : [],
          entityIds: [],
          conflictType: (a.conflictType as ConflictAtom['conflictType']) || 'priority_deadline',
          observableStatement: String(a.observableStatement || ''),
          sourceMessageIds: Array.isArray(a.sourceMessageIds)
            ? (a.sourceMessageIds as string[]).filter((id) => validMsgIds.has(id))
            : [],
          timestamp: new Date().toISOString(),
          epistemicStatus: (a.epistemicStatus as 'explicit' | 'inferred') || 'explicit',
          uncertainty: String(a.uncertainty || 'Extracted by Gemini; verify with participants.'),
          validity: 'active',
          resolutionStatus: 'detected',
          relatedAtomIds: [],
        }));

      setState((prev) => {
        const merged = {
          ...prev,
          conflicts: [...newConflicts, ...prev.conflicts],
          conflictAtoms: [...newAtoms, ...prev.conflictAtoms],
        };
        const det = detectConflictsFromMessages(merged);
        return {
          ...merged,
          conflicts: det.conflicts,
          conflictAtoms: det.conflictAtoms,
        };
      });
      setBannerNotice('Mediator scanned Discord conversations with Gemini and deterministic checks.');
      return;
    }

    setState((prev) => {
      const scan = detectConflictsFromMessages(prev);
      return {
        ...prev,
        conflicts: scan.conflicts,
        conflictAtoms: scan.conflictAtoms,
      };
    });
    setBannerNotice('Mediator re-scanned Discord conversations for emerging conflicts and constructive debates.');
  };

  const handleUpdateConflict = (conflictId: string, patch: Partial<ConflictAssessment>) => {
    setState((prev) => ({
      ...prev,
      conflicts: prev.conflicts.map((c) => (c.id === conflictId ? { ...c, ...patch } : c)),
    }));
  };

  const handleToggleMediationPlanStep = (conflictId: string, stepId: string) => {
    setState((prev) => ({
      ...prev,
      conflicts: prev.conflicts.map((c) =>
        c.id !== conflictId
          ? c
          : {
              ...c,
              mediationPlanSteps: c.mediationPlanSteps.map((s) =>
                s.id === stepId ? { ...s, completed: !s.completed } : s
              ),
            }
      ),
    }));
  };

  const handleUpsertMediationAtoms = (atoms: ParticipantMediationAtom[]) => {
    if (atoms.length === 0) return;
    setState((prev) => {
      const next = [...prev.participantMediationAtoms];
      for (const atom of atoms) {
        const idx = next.findIndex((a) => a.id === atom.id);
        if (idx >= 0) next[idx] = atom;
        else next.unshift(atom);
      }
      return { ...prev, participantMediationAtoms: next };
    });
  };

  const handleDeleteMediationAtom = (atomId: string) => {
    setState((prev) => ({
      ...prev,
      participantMediationAtoms: prev.participantMediationAtoms.filter((a) => a.id !== atomId),
    }));
  };

  const handleUpdatePrivateReflection = (session: PrivateReflectionSession) => {
    setState((prev) => ({
      ...prev,
      privateReflections: prev.privateReflections.some(
        (s) => s.conflictId === session.conflictId && s.participantId === session.participantId
      )
        ? prev.privateReflections.map((s) =>
            s.conflictId === session.conflictId && s.participantId === session.participantId
              ? session
              : s
          )
        : [session, ...prev.privateReflections],
    }));
  };

  const handleDeletePrivateReflection = (conflictId: string, participantId: string) => {
    setState((prev) => ({
      ...prev,
      privateReflections: prev.privateReflections.filter(
        (s) => !(s.conflictId === conflictId && s.participantId === participantId)
      ),
      participantMediationAtoms: prev.participantMediationAtoms.filter(
        (a) =>
          !(
            a.conflictId === conflictId &&
            a.participantId === participantId &&
            a.sharingPermission === 'private'
          )
      ),
    }));
    setBannerNotice('Private reflection session and unshared private notes permanently deleted.');
  };

  const handleSaveCounterfactuals = (
    conflictId: string,
    counterfactuals: MediationCounterfactualAction[]
  ) => {
    setState((prev) => ({
      ...prev,
      conflictCounterfactuals: {
        ...prev.conflictCounterfactuals,
        [conflictId]: counterfactuals,
      },
    }));
  };

  const handleSaveConflictDrafts = (drafts: EditableDiscordDraft[]) => {
    if (drafts.length === 0) return;
    setState((prev) => {
      const next = [...prev.conflictMessageDrafts];
      for (const d of drafts) {
        const idx = next.findIndex((x) => x.id === d.id);
        if (idx >= 0) next[idx] = d;
        else next.push(d);
      }
      return { ...prev, conflictMessageDrafts: next };
    });
  };

  const handleUpdateConflictDraft = (draftId: string, patch: Partial<EditableDiscordDraft>) => {
    setState((prev) => ({
      ...prev,
      conflictMessageDrafts: prev.conflictMessageDrafts.map((d) =>
        d.id === draftId ? { ...d, ...patch } : d
      ),
    }));
  };

  const handleAdoptMediationIntervention = (
    intervention: Omit<Intervention, 'id' | 'createdAt'>
  ) => {
    handleAddIntervention(intervention);
    setBannerNotice(
      'Mediation agreement adopted into Intervention Tracker & Mediator Follow-up.'
    );
  };

  const handleJumpToDiscord = (messageId: string) => {
    setHighlightedDiscordMessageId(messageId);
    setActiveTab('discord');
    setTimeout(() => {
      const el = document.getElementById(`discord-${messageId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';
  const analysisMethodLabel =
    state.analysisMethod === 'gemini_hybrid'
      ? 'Live Gemini Hybrid'
      : state.analysisMethod === 'deterministic_recompute'
      ? 'Deterministic Recompute'
      : 'Precomputed Demo Baseline';

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E5DFD3] bg-[#F4EFE6]/55">
        <div className="h-16 px-6 flex items-center border-b border-[#E5DFD3]">
          <span className="font-serif text-xl font-medium tracking-tight text-[#1C1917] whitespace-nowrap">
            Analogue
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1B4332] text-[#FBF9F5]'
                    : 'text-[#57534E] hover:bg-[#EAE4D9]/70 hover:text-[#1C1917]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 opacity-85" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5DFD3] text-[11px] text-[#78716C] space-y-1">
          <div className="font-medium text-[#57534E]">Adaptive Persistence Tracker</div>
          <div>Simulated organizational dataset</div>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-[#1C1917]/25"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-64 bg-[#FBF9F5] border-r border-[#E5DFD3] h-full p-4 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E5DFD3]">
              <span className="font-serif text-lg font-medium text-[#1C1917]">Analogue</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-[#57534E]"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="space-y-1 pt-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-md cursor-pointer ${
                      active
                        ? 'bg-[#1B4332] text-[#FBF9F5]'
                        : 'text-[#57534E] hover:bg-[#EAE4D9]/70'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean Top Header Bar (3-zone contract) */}
        <header className="h-16 bg-[#FBF9F5] border-b border-[#E5DFD3] px-4 sm:px-8 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#57534E] hover:text-[#1C1917]"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#57534E] truncate whitespace-nowrap">
              <span className="lg:hidden font-serif font-medium text-[#1C1917] mr-2">Analogue</span>
              <span className="hidden sm:inline text-[#78716C]">Adaptive Persistence Tracker</span>
              <span className="hidden sm:inline mx-2 text-[#D6CEBE]">/</span>
              <span className="font-medium text-[#1C1917]">{activeNavLabel}</span>
            </div>
          </div>

          <div className="shrink-0">
            {!state.simulationApplied ? (
              <button
                type="button"
                onClick={handleSimulateWave}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Simulate new Discord activity</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#1C1917] bg-[#EAE4D9] hover:bg-[#D6CEBE] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset demonstration</span>
              </button>
            )}
          </div>
        </header>

        {/* Workspace Utility Toolbar (below header, keeps top bar clean) */}
        <div className="bg-[#F4EFE6]/60 border-b border-[#E5DFD3] px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[#78716C]">Operating mode:</span>
            <div className="inline-flex items-center p-0.5 bg-[#EAE4D9] rounded-md">
              <button
                type="button"
                onClick={() => setOperatingMode('demo')}
                className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                  operatingMode === 'demo'
                    ? 'bg-white text-[#1C1917]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Demo mode
              </button>
              <button
                type="button"
                onClick={() => setOperatingMode('live')}
                className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                  operatingMode === 'live'
                    ? 'bg-white text-[#1C1917]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Live AI mode
              </button>
            </div>
            <span className="text-[#78716C] hidden md:inline">
              {operatingMode === 'live'
                ? liveAiAvailable
                  ? 'Gemini API connected on server'
                  : 'Gemini API key not configured on server'
                : 'Precomputed & deterministic rules (no key required)'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <span aria-hidden="true" className="text-[#D6CEBE]">|</span>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B4332] hover:underline cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export data</span>
            </button>
          </div>
        </div>

        {/* Dynamic Notice Toast */}
        {bannerNotice && (
          <div className="bg-[#1B4332] text-[#FBF9F5] px-4 sm:px-8 py-2.5 text-xs flex items-center justify-between gap-4">
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="underline opacity-80 hover:opacity-100 cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-8 py-8 max-w-[1320px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              state={state}
              onNavigateTab={setActiveTab}
              onInspectMessage={setInspectedMessageId}
              onSelectProjectFilter={setTaskProjectFilter}
            />
          )}

          {activeTab === 'discord' && (
            <DiscordView
              messages={state.messages}
              participants={state.participants}
              highlightedMessageId={highlightedDiscordMessageId}
              operatingMode={operatingMode}
              liveAiAvailable={liveAiAvailable}
              isAnalyzing={isAnalyzing}
              analysisError={analysisError}
              analysisMethodLabel={analysisMethodLabel}
              onAddMessage={handleAddMessage}
              onBulkImportMessages={handleBulkImportMessages}
              onAnalyzeConversations={handleAnalyzeConversations}
              onClearHighlight={() => setHighlightedDiscordMessageId(null)}
            />
          )}

          {activeTab === 'tasks' && (
            <ProjectsTasksView
              state={state}
              initialProjectFilter={taskProjectFilter}
              onClearInitialProjectFilter={() => setTaskProjectFilter('all')}
              onUpdateTask={handleUpdateTask}
              onConfirmOwnership={handleConfirmOwnership}
              onInspectMessage={setInspectedMessageId}
            />
          )}

          {activeTab === 'people' && (
            <PeopleView
              state={state}
              operatingMode={operatingMode}
              liveAiAvailable={liveAiAvailable}
              onUpdateTask={handleUpdateTask}
              onAddTask={(personId, projectId, title, description, deadline) => {
                setState((prev) => {
                  const newTask: OrgTask = {
                    id: `task_manual_${Date.now()}`,
                    projectId,
                    title,
                    description,
                    requesterId: personId,
                    proposedOwnerId: personId,
                    confirmedOwnerId: personId,
                    ownershipType: 'accepted_commitment',
                    deadline: deadline || null,
                    deadlineHistory: [],
                    status: 'committed',
                    blockedByTaskIds: [],
                    blockedReason: null,
                    missingResources: [],
                    approvalRequiredById: null,
                    sourceMessageIds: [],
                    userModified: true,
                    subtasks: [],
                    comments: [],
                  };
                  return recomputeDerivedState({
                    ...prev,
                    tasks: [newTask, ...prev.tasks],
                  });
                });
              }}
              onSaveWorkWithMeProfile={handleSaveWorkWithMeProfile}
              onRestoreWorkWithMeVersion={handleRestoreWorkWithMeVersion}
              onUpsertPreferenceAtoms={handleUpsertPreferenceAtoms}
              onUpdatePreferenceAtom={handleUpdatePreferenceAtom}
              onDeletePreferenceAtom={handleDeletePreferenceAtom}
              onInspectMessage={setInspectedMessageId}
            />
          )}

          {activeTab === 'atlas' && (
            <OrganizationalAtlasView
              state={state}
              onInspectMessage={setInspectedMessageId}
            />
          )}

          {activeTab === 'insights' && (
            <InsightsView
              state={state}
              onUpdateFindingStatus={handleUpdateFindingStatus}
              onConvertToIntervention={handleConvertToIntervention}
              onInspectMessage={setInspectedMessageId}
              onGoToIntervention={() => setActiveTab('interventions')}
            />
          )}

          {activeTab === 'decisions' && (
            <DecisionsMemoryView
              state={state}
              onUpdateDecisionStatus={handleUpdateDecisionStatus}
              onInspectMessage={setInspectedMessageId}
            />
          )}

          {activeTab === 'ask' && (
            <AdvisorView
              state={state}
              operatingMode={operatingMode}
              liveAiAvailable={liveAiAvailable}
              onSaveAnalysis={handleSaveAdvisorAnalysis}
              onUpdateAnalysis={handleUpdateAdvisorAnalysis}
              onSaveInterventionFromAdvisor={handleSaveInterventionFromAdvisor}
              onInspectMessage={setInspectedMessageId}
            />
          )}

          {activeTab === 'mediator' && (
            <MediatorView
              state={state}
              operatingMode={operatingMode}
              liveAiAvailable={liveAiAvailable}
              onRescanConflicts={handleRescanConflicts}
              onUpdateConflict={handleUpdateConflict}
              onToggleMediationPlanStep={handleToggleMediationPlanStep}
              onUpsertMediationAtoms={handleUpsertMediationAtoms}
              onDeleteMediationAtom={handleDeleteMediationAtom}
              onUpdatePrivateReflection={handleUpdatePrivateReflection}
              onDeletePrivateReflection={handleDeletePrivateReflection}
              onSaveCounterfactuals={handleSaveCounterfactuals}
              onSaveConflictDrafts={handleSaveConflictDrafts}
              onUpdateConflictDraft={handleUpdateConflictDraft}
              onAdoptMediationIntervention={handleAdoptMediationIntervention}
              onUpdateIntervention={handleUpdateIntervention}
              onInspectMessage={setInspectedMessageId}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'interventions' && (
            <InterventionTrackerView
              state={state}
              onAddIntervention={handleAddIntervention}
              onUpdateIntervention={handleUpdateIntervention}
              onInspectMessage={setInspectedMessageId}
            />
          )}
        </main>
      </div>

      {/* Global Slide-Over Source Evidence Drawer */}
      <EvidenceDrawer
        messageId={inspectedMessageId}
        messages={state.messages}
        participants={state.participants}
        onClose={() => setInspectedMessageId(null)}
        onJumpToDiscord={handleJumpToDiscord}
      />

      {/* Global Export Modal */}
      <ExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        state={state}
      />
    </div>
  );
}
