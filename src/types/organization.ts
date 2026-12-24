export type ChannelName =
  | '#general'
  | '#analogue-press'
  | '#expeditions'
  | '#annual-report'
  | '#distribution';

export type OperatingMode = 'demo' | 'live';

export interface Participant {
  id: string;
  name: string;
  shortName: string;
  handle: string;
  role: string;
  team: 'Editorial' | 'Expeditions' | 'Design' | 'Distribution' | 'Operations';
  initials: string;
  avatarColor: string;
  governanceResponsibilities: string[];
}

export interface DiscordMessage {
  id: string;
  channel: ChannelName;
  authorId: string;
  timestamp: string; // ISO string
  displayTime: string;
  content: string;
  replyToId?: string;
  isSimulatedWave?: boolean;
  isCasual?: boolean;
}

export type SemanticAtomType =
  | 'goal'
  | 'project'
  | 'commitment'
  | 'request'
  | 'dependency'
  | 'decision'
  | 'rule'
  | 'resource'
  | 'observation'
  | 'problem'
  | 'proposal'
  | 'outcome';

export type EpistemicStatus = 'explicit' | 'inferred' | 'unknown';

export interface SemanticAtom {
  id: string;
  type: SemanticAtomType;
  title: string;
  summary: string;
  epistemicStatus: EpistemicStatus;
  sourceMessageIds: string[];
  actorIds: string[];
  timestamp: string;
  supersededById?: string;
}

export type TaskStatus =
  | 'requested'
  | 'committed'
  | 'in_progress'
  | 'blocked'
  | 'in_review'
  | 'completed';

export type OwnershipType =
  | 'accepted_commitment'
  | 'unclaimed_request'
  | 'proposed_only';

export interface DeadlineRevision {
  previousDate: string;
  newDate: string;
  reason: string;
  sourceMessageId: string;
  recordedAt: string;
}

export interface TaskSubtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskComment {
  id: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface OrgTask {
  id: string;
  projectId: string;
  title: string;
  description: string;
  requesterId: string | null;
  proposedOwnerId: string | null;
  confirmedOwnerId: string | null;
  ownershipType: OwnershipType;
  deadline: string | null; // YYYY-MM-DD
  deadlineHistory: DeadlineRevision[];
  status: TaskStatus;
  blockedByTaskIds: string[];
  blockedReason: string | null;
  missingResources: string[];
  approvalRequiredById: string | null;
  sourceMessageIds: string[];
  userModified?: boolean;
  subtasks?: TaskSubtask[];
  comments?: TaskComment[];
}

export interface Project {
  id: string;
  name: string;
  summary: string;
  leadId: string;
  participantIds: string[];
  nextMilestoneDate: string;
  nextMilestoneLabel: string;
  deliverables: string[];
  crossProjectDependencies: string[];
  sourceMessageIds: string[];
}

export type DecisionCategory =
  | 'decision'
  | 'proposal'
  | 'rule'
  | 'rule_change';

export type DecisionStatus = 'accepted' | 'unresolved' | 'superseded';

export interface DecisionHistoryEntry {
  date: string;
  note: string;
  sourceMessageId: string;
}

export interface DecisionRecord {
  id: string;
  title: string;
  category: DecisionCategory;
  status: DecisionStatus;
  summary: string;
  rationale: string;
  proposedById: string | null;
  decidedById: string | null;
  timestamp: string;
  history: DecisionHistoryEntry[];
  sourceMessageIds: string[];
}

export type AtlasNodeType =
  | 'person'
  | 'project'
  | 'task'
  | 'goal'
  | 'resource'
  | 'deliverable'
  | 'decision'
  | 'rule'
  | 'proposal'
  | 'preference';

export type AtlasEdgeType =
  | 'requests'
  | 'commits_to'
  | 'belongs_to'
  | 'requires'
  | 'produces'
  | 'blocks'
  | 'approves'
  | 'proposes'
  | 'modifies'
  | 'contributes_to'
  | 'informed_by';

export interface AtlasNode {
  id: string;
  type: AtlasNodeType;
  label: string;
  subtitle?: string;
  projectId?: string;
  personId?: string;
  isBottleneck?: boolean;
  epistemicStatus: EpistemicStatus;
  sourceMessageIds: string[];
  workflowOrder?: number; // For simplified process-flow views
  workflowLane?: 'annual_report' | 'issue_14' | 'governance';
}

export interface AtlasEdge {
  id: string;
  source: string;
  target: string;
  type: AtlasEdgeType;
  label: string;
  epistemicStatus: 'explicit' | 'inferred';
  isBottleneck?: boolean;
  sourceMessageIds: string[];
}

export type AdaptiveCapacity =
  | 'coordination'
  | 'adaptability'
  | 'robustness'
  | 'acquisition';

export type ArchitectureDimension =
  | 'centralization'
  | 'modularity'
  | 'interdependence'
  | 'information_authority'
  | 'feedback_loops';

export type FindingReviewStatus =
  | 'unreviewed'
  | 'acknowledged'
  | 'in_intervention'
  | 'resolved'
  | 'dismissed';

export interface OrganizationalFinding {
  id: string;
  title: string;
  description: string;
  capacity: AdaptiveCapacity;
  architectureDimension: ArchitectureDimension;
  evidenceMessageIds: string[];
  consequences: string;
  recommendedIntervention: string;
  epistemicStatus: 'observed' | 'inferred';
  reviewStatus: FindingReviewStatus;
  severity: 'high' | 'moderate' | 'watch';
  origin: 'deterministic' | 'ai_hypothesis';
  relatedTaskIds?: string[];
  relatedPersonIds?: string[];
  linkedInterventionId?: string;
}

export type InterventionStatus =
  | 'proposed'
  | 'in_progress'
  | 'monitoring'
  | 'evaluated_improved'
  | 'evaluated_inconclusive';

export interface InterventionMemberFeedback {
  id: string;
  participantId: string;
  participantName: string;
  perceivedImpact: WellBeingEstimateLevel;
  notes: string;
  submittedAt: string;
}

export interface Intervention {
  id: string;
  sourceFindingId?: string;
  sourceAdvisorAnalysisId?: string;
  originalProblem: string;
  proposedChange: string;
  responsiblePersonId: string | null;
  status: InterventionStatus;
  expectedImprovement: string;
  evaluationCriteria: string;
  subsequentEvidence: string;
  subsequentMessageIds: string[];
  observedOutcome: string;
  createdAt: string;
  // Learning & Advisor fields (never automatically alter individual profiles)
  originalProposedAction?: string;
  selectedAlternativeTitle?: string;
  selectedAlternativeMessage?: string;
  predictedConsequences?: string;
  actualReportedConsequences?: string;
  unexpectedOutcomes?: string;
  projectStatusChanges?: string;
  lessonsLearned?: string;
  affectedMemberFeedback?: InterventionMemberFeedback[];
  // Mediator follow-up fields (operational vs interpersonal resolution kept distinct)
  sourceConflictId?: string;
  mediationOperationalResolved?: boolean;
  mediationInterpersonalResolved?: boolean;
  concernsUnderstoodFeedback?: 'yes' | 'partially' | 'no' | 'unanswered';
  agreementsImplementedFeedback?: 'yes' | 'partially' | 'no' | 'unanswered';
  problemRecurred?: boolean;
}

// Re-anchor remaining types cleanly from line 289 onward
export interface ArchitectureDimensionSummary {
  dimension: ArchitectureDimension;
  label: string;
  assessment: string;
  evidenceMessageIds: string[];
  epistemicStatus: 'observed' | 'inferred';
}

export interface SimulationDeltaItem {
  category: 'ownership' | 'status' | 'deadline' | 'governance' | 'resource' | 'finding';
  label: string;
  detail: string;
  sourceMessageIds: string[];
}

// ==========================================
// Work-with-Me Profiles & Preference Atoms
// ==========================================

export type WorkWithMeSectionKey =
  | 'communication'
  | 'task_management'
  | 'collaboration'
  | 'feedback'
  | 'working_conditions'
  | 'strengths_development';

export interface WorkWithMeTemplateData {
  communication?: {
    preferredChannels?: string;
    preferredFrequency?: string;
    conciseVsDetailed?: string;
    syncVsAsync?: string;
    responseTimeExpectations?: string;
    directnessAndTone?: string;
  };
  taskManagement?: {
    receivingAssignments?: string;
    contextAndExplanations?: string;
    autonomyPreference?: string;
    deadlinePreferences?: string;
    advanceNoticeRequirements?: string;
    prioritizationMethods?: string;
  };
  collaboration?: {
    independentVsCollaborative?: string;
    meetingFormats?: string;
    brainstormingAndDecisions?: string;
    delegationPreferences?: string;
    preferredFeedbackMechanisms?: string;
  };
  feedback?: {
    receivingConstructiveCriticism?: string;
    publicVsPrivate?: string;
    resolvingDisagreements?: string;
    raisingConcerns?: string;
    maintainingTrust?: string;
  };
  workingConditions?: {
    workingHoursAndAvailability?: string;
    eveningsAndWeekends?: string;
    concentrationConditions?: string;
    stressSources?: string;
    interruptionPreferences?: string;
    workloadManagement?: string;
    motivationAndEngagement?: string;
  };
  strengthsDevelopment?: {
    preferredWorkTypes?: string;
    skillsAndInterests?: string;
    welcomedSupportAreas?: string;
    developmentGoals?: string;
    desiredResponsibilities?: string;
  };
}

export type PreferenceKind =
  | 'preference'
  | 'firm_boundary'
  | 'temporary_constraint'
  | 'organizational_requirement'
  | 'unconfirmed_ai_interpretation';

export type PreferenceImportance = 'low' | 'medium' | 'high' | 'essential';

export type SharingPermission = 'private' | 'team_visible' | 'advisor_permitted';

export type ConfirmationStatus = 'unconfirmed' | 'confirmed' | 'edited' | 'rejected';

export type PreferenceValidity = 'active' | 'temporary' | 'expired' | 'withdrawn';

export interface PreferenceAtom {
  id: string;
  participantId: string;
  category: WorkWithMeSectionKey;
  kind: PreferenceKind;
  statement: string;
  context: string;
  importance: PreferenceImportance;
  conditions: string;
  sourceDocumentTitle: string;
  sourcePassage: string;
  createdAt: string;
  lastConfirmedAt: string | null;
  sharingPermission: SharingPermission;
  validity: PreferenceValidity;
  confirmationStatus: ConfirmationStatus;
  expiresAt?: string;
}

export interface WorkWithMeVersion {
  id: string;
  versionNumber: number;
  timestamp: string;
  note: string;
  documentTitle: string;
  rawDocumentText: string;
  templateData: WorkWithMeTemplateData;
}

export interface WorkWithMeTemporaryUpdate {
  active: boolean;
  statusLabel: string;
  availabilityNote: string;
  workloadAdjustment: 'normal' | 'high' | 'reduced' | 'focus_only';
  updatedAt: string;
  expiresAt?: string;
}

export interface WorkWithMeProfile {
  participantId: string;
  enabled: boolean;
  documentTitle: string;
  inputMethod: 'scratch' | 'uploaded' | 'pasted' | 'questionnaire';
  uploadedFileName?: string;
  rawDocumentText: string;
  privateNotesText: string;
  templateData: WorkWithMeTemplateData;
  defaultSharingPermission: SharingPermission;
  temporaryStatus: WorkWithMeTemporaryUpdate;
  versions: WorkWithMeVersion[];
  lastUpdatedAt: string;
  aiExtractionMethod?: 'precomputed' | 'deterministic' | 'gemini';
  aiExtractionRunAt?: string;
}

// ==========================================
// Adaptive Persistence Advisor Types
// ==========================================

export type AdvisorUrgency = 'low' | 'medium' | 'high' | 'urgent';

export interface AdvisorActionRequest {
  proposedAction: string;
  intendedRecipients: string[]; // participant IDs
  relevantProjectId: string | 'none';
  urgency: AdvisorUrgency;
  desiredOutcome: string;
  proposedDeadline: string;
  fixedConstraints: string;
}

export type WellBeingEstimateLevel =
  | 'likely_beneficial'
  | 'possibly_beneficial'
  | 'no_clear_effect'
  | 'possibly_adverse'
  | 'likely_adverse'
  | 'insufficient_information';

export type QualitativeRating = 'positive' | 'neutral' | 'negative' | 'uncertain';

export interface CapacityWeights {
  coordination: number;
  adaptability: number;
  robustness: number;
  acquisition: number;
}

export interface AdvisorMemberImpact {
  participantId: string;
  participantName: string;
  involvementRole: 'direct' | 'indirect';
  estimatedEffect: WellBeingEstimateLevel;
  affectedDimensions: string[];
  explanation: string;
  uncertaintyNotes: string;
  evidenceSources: {
    type: 'discord' | 'preference_atom' | 'task' | 'temporary_status';
    refId: string;
    label: string;
  }[];
}

export interface AdvisorCapacityEvaluation {
  capacity: AdaptiveCapacity;
  rating: QualitativeRating;
  explanation: string;
  multiScaleEffects: {
    individual: string;
    collaborators: string;
    projects: string;
    organization: string;
  };
  shortTermEffect: string;
  longerTermEffect: string;
}

export interface AdvisorComparisonRow {
  optionId: string;
  label: string;
  isOriginal: boolean;
  coordination: QualitativeRating;
  adaptability: QualitativeRating;
  robustness: QualitativeRating;
  acquisition: QualitativeRating;
  memberWellBeing: QualitativeRating;
  objectiveAchievement: QualitativeRating;
  heuristicApScore: number | null; // null if insufficient evidence
  hasSubstantialIndividualAdverseEffect: boolean;
  adverseEffectSummary?: string;
}

export interface AdvisorAlternative {
  id: string;
  title: string;
  categoryLabel: string;
  substantiveChange: string;
  readyToSendMessage: string;
  expectedBenefits: string[];
  potentialDisadvantages: string[];
  relevantPreferencesAndConstraints: string[];
  affectedMemberImpacts: AdvisorMemberImpact[];
  capacityRatings: Record<AdaptiveCapacity, QualitativeRating>;
  memberWellBeingRating: QualitativeRating;
  objectiveAchievementRating: QualitativeRating;
  uncertaintiesAndFollowUpChecks: string[];
  heuristicApScore: number | null;
  hasSubstantialIndividualAdverseEffect: boolean;
  adverseEffectWarning?: string;
}

export interface AdvisorFollowupMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  citedMessageIds?: string[];
  citedPreferenceIds?: string[];
}

export interface AdvisorAnalysisResult {
  id: string;
  createdAt: string;
  mode: 'demo' | 'live';
  scenarioId?: string;
  request: AdvisorActionRequest;
  weights: CapacityWeights;
  insufficientEvidenceToRank: boolean;
  rankingNote: string;
  relevantContext: {
    projectsInScope: { id: string; name: string; statusSummary: string }[];
    activeCommitmentsAndDeadlines: string[];
    dependenciesAndBlockers: string[];
    governanceConstraints: string[];
    permittedPreferencesReferenced: {
      atomId: string;
      participantId: string;
      participantName: string;
      kind: PreferenceKind;
      statement: string;
    }[];
  };
  epistemicSummary: {
    knownFacts: string[];
    plausibleInferences: string[];
    missingInformation: string[];
  };
  originalMemberImpacts: AdvisorMemberImpact[];
  originalCapacityEvaluations: AdvisorCapacityEvaluation[];
  comparisonRows: AdvisorComparisonRow[];
  alternatives: AdvisorAlternative[];
  evidenceInspector: {
    citedMessageIds: string[];
    referencedTaskIds: string[];
    referencedDecisionIds: string[];
    permittedPreferenceAtomIds: string[];
    privacyExclusionNote: string;
  };
  followups: AdvisorFollowupMessage[];
}

export interface AdvisorScenarioPreset {
  id: string;
  category: string;
  title: string;
  request: AdvisorActionRequest;
}

// ==========================================
// ACT-Informed Mediator & Conflict Atom Types
// ==========================================

export type ConflictType =
  | 'priority_deadline'
  | 'responsibility_workload'
  | 'editorial_standards'
  | 'authority_governance'
  | 'preference_boundary'
  | 'escalation_frustration'
  | 'values_practice_gap'
  | 'resource_budget'
  | 'constructive_disagreement';

export type ConflictDimensionKey =
  | 'intensity'
  | 'persistence'
  | 'operational_impact'
  | 'escalation_risk'
  | 'resolution_urgency';

export type ConflictDimensionScore = 0 | 1 | 2 | 3 | 4 | 'insufficient_evidence';

export interface ConflictDimensionAssessment {
  dimension: ConflictDimensionKey;
  label: string;
  score: ConflictDimensionScore;
  explanation: string;
  evidenceMessageIds: string[];
  uncertaintyNote: string;
}

export type MediationPriority = 'not_warranted' | 'low' | 'moderate' | 'high' | 'urgent';

export type ConflictResolutionStatus =
  | 'detected'
  | 'in_mediation'
  | 'operational_resolved'
  | 'interpersonal_resolved'
  | 'both_resolved'
  | 'disputed'
  | 'dismissed'
  | 'not_warranted';

export interface ConflictAtom {
  id: string;
  conflictId: string;
  participantIds: string[];
  projectIds: string[];
  entityIds: string[];
  conflictType: ConflictType;
  observableStatement: string;
  sourceMessageIds: string[];
  timestamp: string;
  epistemicStatus: 'explicit' | 'inferred';
  uncertainty: string;
  validity: 'active' | 'superseded' | 'disputed' | 'dismissed';
  resolutionStatus: ConflictResolutionStatus;
  relatedAtomIds: string[];
}

export type ParticipantMediationAtomKind =
  | 'value'
  | 'desired_outcome'
  | 'concern'
  | 'thought_feeling'
  | 'proposed_action'
  | 'commitment'
  | 'agreement'
  | 'outcome';

export interface ParticipantMediationAtom {
  id: string;
  conflictId: string;
  participantId: string;
  atomKind: ParticipantMediationAtomKind;
  statement: string;
  confirmedByParticipant: boolean;
  sharingPermission: 'private' | 'shared_with_alignment';
  sourceContext: string;
  createdAt: string;
}

export interface ConflictPerspectiveHypothesis {
  participantId: string;
  participantName: string;
  observableActionsSummary: string;
  tentativePerspectiveHypothesis: string;
  groundedPreferenceIds: string[];
  evidenceMessageIds: string[];
  uncertaintyCaveat: string;
}

export interface MediationPlanStep {
  id: string;
  order: number;
  title: string;
  description: string;
  ownerParticipantId: string | null;
  timing: string;
  completed: boolean;
}

export interface ConflictAssessment {
  id: string;
  title: string;
  neutralDescription: string;
  conflictType: ConflictType;
  participantIds: string[];
  projectIds: string[];
  detectedAt: string;
  latestActivityAt: string;
  supportingMessageIds: string[];
  supportingAtomIds: string[];
  underlyingFactors: string[];
  dimensions: Record<ConflictDimensionKey, ConflictDimensionAssessment>;
  overallPriority: MediationPriority;
  priorityRationale: string;
  isConstructiveNonConflict: boolean;
  escalationRequiredHumanProcess?: boolean;
  escalationNotice?: string;
  resolutionStatus: ConflictResolutionStatus;
  userDisputeNote?: string;
  recommendedNextSteps: string[];
  perspectiveHypotheses: ConflictPerspectiveHypothesis[];
  mediationPlanSteps: MediationPlanStep[];
}

export interface PrivateReflectionTurn {
  id: string;
  role: 'mediator' | 'participant';
  content: string;
  timestamp: string;
  stepStage?:
    | 'notice_situation'
    | 'notice_inner'
    | 'clarify_values'
    | 'examine_workability'
    | 'committed_action';
  skipped?: boolean;
}

export interface PrivateReflectionSession {
  id: string;
  conflictId: string;
  participantId: string;
  turns: PrivateReflectionTurn[];
  currentStage:
    | 'notice_situation'
    | 'notice_inner'
    | 'clarify_values'
    | 'examine_workability'
    | 'committed_action';
  summaryText?: string;
  updatedAt: string;
  isDeleted?: boolean;
}

export interface SharedAlignmentSynthesis {
  conflictId: string;
  generatedAt: string;
  participatingSharedIds: string[];
  pendingPrivateCount: number;
  sharedValuesAndObjectives: string[];
  differingPerspectivesAndPriorities: string[];
  practicalConstraints: string[];
  potentialMisunderstandings: string[];
  genuineConflictsOfInterest: string[];
  mutuallyAcceptableArrangements: string[];
  note: string;
}

export interface MediationCapacityRating {
  capacity: AdaptiveCapacity;
  rating: QualitativeRating;
  explanation: string;
  evidenceMessageIds: string[];
}

export interface MediationCounterfactualAction {
  id: string;
  conflictId: string;
  title: string;
  categoryLabel: string;
  isCurrentPatternBaseline?: boolean;
  description: string;
  immediateConsequences: string;
  longerTermConsequences: string;
  relationshipAndWellBeingImpact: string;
  valuesAndWorkWithMeCompatibility: string;
  uncertainties: string[];
  capacityEvaluations: MediationCapacityRating[];
  recommendedMessageDraftIds: string[];
}

export interface EditableDiscordDraft {
  id: string;
  conflictId: string;
  senderId: string;
  targetChannel: ChannelName;
  recipientLabel: string;
  toneLabel: string;
  text: string;
  originalText: string;
  groundedInValues: string[];
  respectedPreferences: string[];
  previewConsequencesText?: string;
  savedAsDraft: boolean;
  updatedAt: string;
}

export interface OrganizationState {
  messages: DiscordMessage[];
  participants: Participant[];
  projects: Project[];
  tasks: OrgTask[];
  atoms: SemanticAtom[];
  decisions: DecisionRecord[];
  nodes: AtlasNode[];
  edges: AtlasEdge[];
  findings: OrganizationalFinding[];
  architecture: ArchitectureDimensionSummary[];
  interventions: Intervention[];
  workWithMeProfiles: WorkWithMeProfile[];
  preferenceAtoms: PreferenceAtom[];
  advisorAnalyses: AdvisorAnalysisResult[];
  conflictAtoms: ConflictAtom[];
  participantMediationAtoms: ParticipantMediationAtom[];
  conflicts: ConflictAssessment[];
  privateReflections: PrivateReflectionSession[];
  conflictCounterfactuals: Record<string, MediationCounterfactualAction[]>;
  conflictMessageDrafts: EditableDiscordDraft[];
  simulationApplied: boolean;
  simulationDeltas: SimulationDeltaItem[];
  lastAnalyzedAt: string;
  analysisMethod: 'demo_precomputed' | 'deterministic_recompute' | 'gemini_hybrid';
  recommendedToday: {
    id: string;
    title: string;
    rationale: string;
    targetTab: TabId;
    sourceMessageIds: string[];
  }[];
}

export type TabId =
  | 'overview'
  | 'discord'
  | 'tasks'
  | 'people'
  | 'atlas'
  | 'insights'
  | 'decisions'
  | 'ask'
  | 'mediator'
  | 'interventions';

export interface AskMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citedMessageIds: string[];
  evidenceItems?: string[];
  inferenceItems?: string[];
  mode: 'demo' | 'live';
  timestamp: string;
}
