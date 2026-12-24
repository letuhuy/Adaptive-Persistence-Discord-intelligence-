import {
  AdvisorScenarioPreset,
  PreferenceAtom,
  WorkWithMeProfile,
} from '../types/organization';

export const INITIAL_WORK_WITH_ME_PROFILES: WorkWithMeProfile[] = [
  {
    participantId: 'sam',
    enabled: true,
    documentTitle: 'Work-with-Me — Samira Patel (Managing Editor)',
    inputMethod: 'scratch',
    rawDocumentText: `# How to Work With Me — Samira Patel

## Communication Preferences
I read long manuscripts in the mornings between 09:00 and 12:00. For non-blocking updates, async bulleted messages in #analogue-press work far better than scattered @mentions across all five channels. Please keep messages concise with the exact decision or question in the first line.

## Task Management & Priorities
Because I hold developmental editing alongside final print-proof approvals, surprise requests dropped without clear trade-offs stall my deep editing blocks (like Essay 4's developmental pass). Give me 24–48 hours notice when a multi-asset review is coming.

## Feedback & Disagreement
Direct structural critique in private docs or 1-on-1 messages is always welcome; please explain the editorial reasoning behind structural changes.

## Working Conditions & Boundaries
I protect evenings after 18:30 and weekends as offline hours unless an active print press stop occurs. Scattered ad-hoc approval pings across multiple channels significantly drain my focus.

## Strengths & Development
I add the most value in developmental editing and overall issue coherence. I want to delegate routine day-to-day asset approvals once clear style guardrails are agreed.`,
    privateNotesText:
      'PRIVATE NOTE (Owner Only): Caregiving & family dinner commitment nightly 18:30–20:30; please never expose this detail in team views or Advisor prompts.',
    templateData: {
      communication: {
        preferredChannels: 'Async threads in #analogue-press or direct DMs for substantive editorial questions',
        preferredFrequency: 'Batched end-of-morning and late-afternoon check-ins',
        conciseVsDetailed: 'Lead with the decision needed in one sentence, then attach context',
        syncVsAsync: 'Strongly prefer asynchronous except for 20-min issue lock calls',
        responseTimeExpectations: 'Within half a workday; mornings 09:00–12:00 are offline deep-reading hours',
        directnessAndTone: 'Direct, thoughtful, grounded in shared editorial standards',
      },
      taskManagement: {
        receivingAssignments: 'Explicit scope plus which existing deadline slips if this is urgent',
        contextAndExplanations: 'Essential for editorial judgment calls and external contributor changes',
        autonomyPreference: 'High autonomy on editorial arc; open to shifting routine review away',
        deadlinePreferences: 'Realistic target dates with explicit buffers before print cutoffs',
        advanceNoticeRequirements: '24–48 hours notice for large review packets',
        prioritizationMethods: 'Protect developmental editing mornings; batch approvals afternoon',
      },
      collaboration: {
        independentVsCollaborative: 'Independent morning manuscript work; collaborative afternoon reviews',
        meetingFormats: 'Written pre-reads followed by 20-minute decision calls',
        brainstormingAndDecisions: 'Async written options before live trade-off alignment',
        delegationPreferences: 'Actively looking to delegate routine social captions once templates are set',
        preferredFeedbackMechanisms: 'Threaded manuscript margin comments',
      },
      feedback: {
        receivingConstructiveCriticism: 'Private direct written feedback with concrete examples',
        publicVsPrivate: 'Private 1-on-1 for performance or workload friction; public for process ideas',
        resolvingDisagreements: 'Focus on reader impact and issue coherence rather than hierarchy',
        raisingConcerns: 'Send a direct DM anytime when an approval queue exceeds 24 hours',
        maintainingTrust: 'Follow through on stated priority hierarchies when deadlines collide',
      },
      workingConditions: {
        workingHoursAndAvailability: '09:00–18:00 local; deep reading 09:00–12:00',
        eveningsAndWeekends: 'Firm boundary: offline after 18:30 and weekends',
        concentrationConditions: 'Uninterrupted 2-hour morning blocks for developmental edits',
        stressSources: 'Fragmented approval pings across 5 Discord channels during deep edits',
        interruptionPreferences: 'Batch non-urgent sign-off requests once at 15:00',
        workloadManagement: 'Need visible queue sizing—please flag if >3 items await my sign-off',
        motivationAndEngagement: 'Protecting deep editorial craft rather than playing traffic cop',
      },
      strengthsDevelopment: {
        preferredWorkTypes: 'Developmental essay editing, issue curation, contributor coaching',
        skillsAndInterests: 'Long-form argument structure, institutional voice',
        welcomedSupportAreas: 'Sharing social approval and routine copy-design sign-off responsibilities',
        developmentGoals: 'Shift from central gatekeeper to distributed editorial mentor',
        desiredResponsibilities: 'Strategic curation and essay development',
      },
    },
    defaultSharingPermission: 'advisor_permitted',
    temporaryStatus: {
      active: true,
      statusLabel: 'Compressed week — Essay 4 developmental pass + launch queue',
      availabilityNote: 'Deep editing blocks 09:00–12:00; batched approvals 15:00–17:00',
      workloadAdjustment: 'high',
      updatedAt: '2026-12-17T08:30:00Z',
    },
    versions: [
      {
        id: 'ver_sam_1',
        versionNumber: 1,
        timestamp: '2026-12-01T10:00:00Z',
        note: 'Initial Work-with-Me baseline',
        documentTitle: 'Work-with-Me — Samira Patel (Managing Editor)',
        rawDocumentText:
          'I read manuscripts 09:00–12:00 and batch reviews in the afternoon. Offline after 18:30.',
        templateData: {},
      },
    ],
    lastUpdatedAt: '2026-12-17T08:30:00Z',
    aiExtractionMethod: 'precomputed',
    aiExtractionRunAt: '2026-12-17T08:35:00Z',
  },
  {
    participantId: 'nadia',
    enabled: true,
    documentTitle: 'Work-with-Me — Nadia Chen (Visual Designer & Layout Lead)',
    inputMethod: 'scratch',
    rawDocumentText: `# How to Work With Me — Nadia Chen

## Communication & Timing
I do typeset grid and photo spread layout in deep studio blocks (10:00–13:30 and 14:30–17:30). Please send design requests asynchronously in #analogue-press or #annual-report with exact trim dimensions, final asset access, and priority ranking.

## Deadlines, Urgency & Trade-offs
Unplanned same-day or overnight requests without clarifying what should be deprioritized create high stress and noticeably hurt typographic quality. When two print deliverables land in the same week (such as Issue 14 broadsheet and the Annual Report), I need an explicit priority order rather than "both are urgent."

## Collaboration & Modular Workflow
I work fastest when layout structure can begin with placeholder data boxes and proxy images before final copy or engagement statistics arrive, rather than waiting idle for 100% finished inputs.

## Boundaries
Firm boundary against overnight or 08:00 AM surprise turnaround demands. Please give 48 hours notice for new visual campaigns unless we explicitly pause another print spread.`,
    privateNotesText:
      'PRIVATE NOTE (Owner Only): Scheduled late-afternoon physical therapy / eye-strain recovery break 17:30–18:30 Tue/Thu; strictly private.',
    templateData: {
      communication: {
        preferredChannels: 'Channel threads with asset links attached',
        conciseVsDetailed: 'Exact specs, dimensions, and asset folder links upfront',
        syncVsAsync: 'Async visual mockups with brief feedback threads',
        responseTimeExpectations: 'Same day during studio hours 10:00–17:30',
        directnessAndTone: 'Constructive, concrete visual critiques rather than vague adjectives',
      },
      taskManagement: {
        receivingAssignments: 'Written brief + linked source files + confirmed folder access before starting',
        autonomyPreference: 'High autonomy on typographic hierarchy and spatial grids',
        deadlinePreferences: '48 hours advance notice for new graphic suites; explicit priority order on collisions',
        advanceNoticeRequirements: 'At least 2 working days for new visual packages',
        prioritizationMethods: 'Single active flagship spread at a time',
      },
      collaboration: {
        independentVsCollaborative: 'Independent typesetting blocks; collaborative early wireframe checks',
        delegationPreferences: 'Modular split—copy/content teams lock placeholders while templates proceed',
      },
      feedback: {
        publicVsPrivate: 'Design mockups can be critiqued in channel; workload stress discussed privately',
        maintainingTrust: 'Never assign two top-priority deadlines simultaneously without choosing one to pause',
      },
      workingConditions: {
        workingHoursAndAvailability: '10:00–17:30 studio hours',
        eveningsAndWeekends: 'Firm boundary: no overnight rush requests or surprise next-morning deadlines',
        concentrationConditions: 'Protected 3-hour uninterrupted typesetting blocks',
        stressSources: 'Last-minute urgency without dropping competing deadlines; missing Drive permissions',
        workloadManagement: 'Need explicit scope trades whenever urgent visual requests arrive',
      },
      strengthsDevelopment: {
        preferredWorkTypes: 'Editorial grid systems, print monographs, photo sequencing',
        welcomedSupportAreas: 'Modular placeholder handoffs and pre-verified file permissions',
      },
    },
    defaultSharingPermission: 'advisor_permitted',
    temporaryStatus: {
      active: true,
      statusLabel: 'Peak layout contention — Dec 21 Issue 14 grid & Dec 21/22 Annual Report',
      availabilityNote: 'At full capacity through Dec 22; cannot absorb unprioritized rush requests',
      workloadAdjustment: 'high',
      updatedAt: '2026-12-17T09:00:00Z',
    },
    versions: [
      {
        id: 'ver_nadia_1',
        versionNumber: 1,
        timestamp: '2026-12-03T11:00:00Z',
        note: 'Initial studio Work-with-Me profile',
        documentTitle: 'Work-with-Me — Nadia Chen (Visual Designer & Layout Lead)',
        rawDocumentText: 'Studio blocks 10:00–17:30. Needs 48h advance notice and explicit priority ranking.',
        templateData: {},
      },
    ],
    lastUpdatedAt: '2026-12-17T09:00:00Z',
    aiExtractionMethod: 'precomputed',
    aiExtractionRunAt: '2026-12-17T09:05:00Z',
  },
  {
    participantId: 'claire',
    enabled: true,
    documentTitle: 'Work-with-Me — Claire Lindqvist (Senior Copy & Production Editor)',
    inputMethod: 'scratch',
    rawDocumentText: `# How to Work With Me — Claire Lindqvist

## Communication & Feedback
When giving or receiving difficult editorial feedback on essays or contributor revisions, I strongly prefer private 1-on-1 written notes or calls first—avoid critiquing editorial judgments in broad public channels until the author/editor has had context.

## Task Management & Editorial Rhythm
I need the intellectual premise and contributor history ("why") alongside editing assignments. Please confirm upstream developmental passes before asking me to schedule final copy edits so I don't re-edit structural rewrites.

## Collaboration
I advocate for two-stage peer sign-off between Copy and Design for minor corrections so we don't bottleneck editorial leadership.

## Boundaries
Please give 24–48 hours notice before reassigning urgent copy work across issues.`,
    privateNotesText:
      'PRIVATE NOTE (Owner Only): Prefers avoiding unexpected live video calls on high-fatigue days; strictly private.',
    templateData: {
      communication: {
        preferredChannels: '#analogue-press for schedule coordination; DM for nuanced editorial discussions',
        conciseVsDetailed: 'Detailed editorial context for structural feedback; brief bullets for scheduling',
        syncVsAsync: 'Async manuscript notes; optional 15-min sync for thorny contributor revisions',
        directnessAndTone: 'Thoughtful, candid, collegial',
      },
      taskManagement: {
        receivingAssignments: 'Explicit confirmation that developmental edit is complete first',
        contextAndExplanations: 'Essential—explain contributor sensitivity and argument intent',
        autonomyPreference: 'High autonomy on prose precision and style consistency',
        advanceNoticeRequirements: '48 hours for full essay copy edits',
      },
      feedback: {
        receivingConstructiveCriticism: 'Private 1-on-1 written feedback with rationale before public discussion',
        publicVsPrivate: 'Private for editorial disagreements or contributor critiques; public for workflow rules',
        maintainingTrust: 'Honor agreed handoff sequences rather than asking for duplicate passes',
      },
      workingConditions: {
        workingHoursAndAvailability: '09:30–17:30',
        eveningsAndWeekends: 'Minimal weekend availability; emergency typos only with notice',
        concentrationConditions: 'Quiet sustained reading windows without ad-hoc channel debates',
        stressSources: 'Re-copy-editing essays whose developmental structure is still shifting',
      },
      strengthsDevelopment: {
        preferredWorkTypes: 'Close line editing, contributor care, editorial style architecture',
        desiredResponsibilities: 'Co-signing routine copy/layout fixes with Design',
      },
    },
    defaultSharingPermission: 'advisor_permitted',
    temporaryStatus: {
      active: false,
      statusLabel: 'Steady production cadence — Essay 2 active, waiting on Essay 4 dev pass',
      availabilityNote: 'Available to absorb Essay 4 as soon as Sam clears developmental review',
      workloadAdjustment: 'normal',
      updatedAt: '2026-12-16T14:00:00Z',
    },
    versions: [],
    lastUpdatedAt: '2026-12-16T14:00:00Z',
    aiExtractionMethod: 'precomputed',
    aiExtractionRunAt: '2026-12-16T14:05:00Z',
  },
  {
    participantId: 'devon',
    enabled: true,
    documentTitle: 'Work-with-Me — Devon Okafor (Distribution & Readership Lead)',
    inputMethod: 'scratch',
    rawDocumentText: `# How to Work With Me — Devon Okafor

## Communication Preferences
I work best with crisp, bulleted asynchronous updates in #distribution and clear asset handoffs. Long silent waits on approvals without context ("sitting in queue for 3 days") stall my scheduling momentum and cause unnecessary uncertainty.

## Autonomy & Scope
I thrive when given clear outcome guardrails and autonomy to execute social teaser waves, newsletter cadences, and analytics reporting without waiting on micro-approvals for every caption.

## Support & Collaboration
I already create and schedule teaser cards and social graphics within our visual templates, provided approved pull-quotes or design locks are shared upfront.`,
    privateNotesText:
      'PRIVATE NOTE (Owner Only): Prefer private direct appreciation over public all-hands praise; keep private.',
    templateData: {
      communication: {
        preferredChannels: '#distribution and direct asset checklists',
        conciseVsDetailed: 'Concise action bullets and deadlines',
        syncVsAsync: 'Async-first; weekly 15-min rollout sync',
        responseTimeExpectations: 'Fast turnaround during 09:00–17:00',
        directnessAndTone: 'Clear, transparent, no silent stalls',
      },
      taskManagement: {
        receivingAssignments: 'Clear outcome target + required credentials/access verified upfront',
        autonomyPreference: 'High autonomy on routine social cards and scheduling execution',
        advanceNoticeRequirements: 'Clear sign-off SLA (<24h) or delegated authority',
      },
      collaboration: {
        delegationPreferences: 'Ready to own routine social graphics and teaser copy approvals directly',
      },
      feedback: {
        publicVsPrivate: 'Quick async channel notes for copy tweaks; private DM for performance critiques',
        raisingConcerns: 'Flags process bottlenecks early in channel',
      },
      workingConditions: {
        workingHoursAndAvailability: '09:00–17:00',
        stressSources: 'Blocked queues where access or silent review delays prevent shipping',
        motivationAndEngagement: 'Shipping timely campaigns and seeing reader engagement grow',
      },
      strengthsDevelopment: {
        preferredWorkTypes: 'Social teaser copy/layout adaptation, audience analytics, newsletter packaging',
        desiredResponsibilities: 'Delegated approval over routine distribution assets',
      },
    },
    defaultSharingPermission: 'advisor_permitted',
    temporaryStatus: {
      active: false,
      statusLabel: 'Waiting on Essay 3 & 4 pull-quotes and teaser approval clearance',
      availabilityNote: 'Has immediate bandwidth for social rollout once approvals/credentials clear',
      workloadAdjustment: 'normal',
      updatedAt: '2026-12-17T09:15:00Z',
    },
    versions: [],
    lastUpdatedAt: '2026-12-17T09:15:00Z',
    aiExtractionMethod: 'precomputed',
    aiExtractionRunAt: '2026-12-17T09:20:00Z',
  },
  {
    participantId: 'marcus',
    enabled: true,
    documentTitle: 'Work-with-Me — Marcus Vance (Expeditions Program Director)',
    inputMethod: 'scratch',
    rawDocumentText: `# How to Work With Me — Marcus Vance

## Communication & External Fellows
Because I coordinate grantees across international time zones (including Kyoto and Oaxaca), mornings (08:30–11:00) and late afternoons work best for async partner follow-ups. Please flag missing media or metadata permissions early so I can resolve them during scheduled fellow check-ins.

## Collaboration & Writing
I welcome collaborative narrative review on grantee profiles and prefer explicit advance timelines when external fellows must supply high-resolution imagery or legal releases.`,
    privateNotesText:
      'PRIVATE NOTE (Owner Only): Prefer keeping Tuesday/Thursday morning blocks reserved for live fellow calls rather than internal meetings.',
    templateData: {
      communication: {
        preferredChannels: '#expeditions and #annual-report async updates',
        syncVsAsync: 'Async internal updates; time-zone matched live calls with external grantees',
      },
      taskManagement: {
        advanceNoticeRequirements: '72+ hours when chasing external grantees for new materials',
      },
      workingConditions: {
        workingHoursAndAvailability: '08:30–17:00 with cross-timezone grantee windows',
        stressSources: 'Ad-hoc urgent requests for third-party grantee files with <24h notice',
      },
      strengthsDevelopment: {
        preferredWorkTypes: 'Fellow mentorship, field research curation, annual report narratives',
      },
    },
    defaultSharingPermission: 'advisor_permitted',
    temporaryStatus: {
      active: false,
      statusLabel: 'Active drafting — 6 Annual Report grantee profiles',
      availabilityNote: 'Focused on grantee text profiles through Dec 19',
      workloadAdjustment: 'normal',
      updatedAt: '2026-12-16T10:30:00Z',
    },
    versions: [],
    lastUpdatedAt: '2026-12-16T10:30:00Z',
    aiExtractionMethod: 'precomputed',
    aiExtractionRunAt: '2026-12-16T10:35:00Z',
  },
  {
    participantId: 'julian',
    enabled: true,
    documentTitle: 'Work-with-Me — Julian Brooks (Operations & Events Coordinator)',
    inputMethod: 'scratch',
    rawDocumentText: `# How to Work With Me — Julian Brooks

## Workload & System Access
When contributor agreements, winter salon logistics, and print vendor freight deadlines converge in the same week, I cannot act as the ad-hoc manual proxy for analytics data pulls. I strongly prefer provisioning shared role-based permissions once rather than running one-off exports under overload.

## Clarity & Deadlines
Distinguish hard external vendor constraints (like freight/paper stock cutoffs) from flexible internal wishes upfront.`,
    privateNotesText:
      'PRIVATE NOTE (Owner Only): Prefers written paper trails over verbal agreements to prevent audit stress; strictly private.',
    templateData: {
      communication: {
        preferredChannels: '#general and written checklists in channel threads',
        conciseVsDetailed: 'Specific vendor cutoffs, legal statuses, and credential requirements',
      },
      taskManagement: {
        autonomyPreference: 'Clear separation between operations enablement vs content/data production',
        prioritizationMethods: 'Anchor on non-negotiable vendor & legal cutoffs first',
      },
      workingConditions: {
        workingHoursAndAvailability: '09:00–17:30',
        stressSources: 'Expectations to absorb manual ad-hoc data tasks while handling vendor/contract spikes',
        workloadManagement: 'Empower teams with shared tool credentials instead of routing through Ops',
      },
    },
    defaultSharingPermission: 'advisor_permitted',
    temporaryStatus: {
      active: true,
      statusLabel: 'High ops load — salon invoicing + contributor contracts + vendor freight',
      availabilityNote: 'Swamped with contracts and vendor invoicing this week',
      workloadAdjustment: 'high',
      updatedAt: '2026-12-16T11:30:00Z',
    },
    versions: [],
    lastUpdatedAt: '2026-12-16T11:30:00Z',
    aiExtractionMethod: 'precomputed',
    aiExtractionRunAt: '2026-12-16T11:35:00Z',
  },
  {
    participantId: 'maya',
    enabled: true,
    documentTitle: 'Work-with-Me — Maya Krishnan (Lead Feature Writer)',
    inputMethod: 'scratch',
    rawDocumentText: `# How to Work With Me — Maya Krishnan

## Communication Preferences
I prefer short summaries accompanied by links to supporting documents rather than multi-thread debates guessing editorial intent.

## Editorial Feedback & Turnaround
I value intellectual depth and honest counter-arguments, provided structural reductions come with clear reasoning and realistic revision windows rather than contradictory 24-hour cut requests.`,
    privateNotesText:
      'PRIVATE NOTE (Owner Only): When structural feedback arrives publicly right after an exhausting revision, I tend to feel defensive before I can process the substance; strictly private.',
    templateData: {
      communication: {
        preferredChannels: '#analogue-press for lock decisions; DMs or doc margin threads for nuanced revisions',
        conciseVsDetailed: 'Short summaries accompanied by links to supporting documents',
        syncVsAsync: 'Async written briefs with locked structural criteria',
      },
      taskManagement: {
        receivingAssignments: 'Explicit word-count, audience framing, and structural constraints upfront',
        advanceNoticeRequirements: 'At least 48 hours for substantive structural cuts',
      },
      feedback: {
        receivingConstructiveCriticism: 'Explain structural criteria clearly rather than vague impressions',
        maintainingTrust: 'Hold consistent editorial standards rather than shifting briefs mid-revision',
      },
    },
    defaultSharingPermission: 'advisor_permitted',
    temporaryStatus: {
      active: true,
      statusLabel: 'Active revision sprint — Issue One flagship essay',
      availabilityNote: 'Needs clear written lock criteria by EOD',
      workloadAdjustment: 'high',
      updatedAt: '2026-12-17T11:05:00Z',
    },
    versions: [],
    lastUpdatedAt: '2026-12-17T11:05:00Z',
    aiExtractionMethod: 'precomputed',
    aiExtractionRunAt: '2026-12-17T11:05:00Z',
  },
  {
    participantId: 'leo',
    enabled: true,
    documentTitle: 'Work-with-Me — Leo Takahashi (Senior Contributing Editor)',
    inputMethod: 'scratch',
    rawDocumentText: `# How to Work With Me — Leo Takahashi

## Feedback & Disagreement
I prefer receiving and giving critical editorial feedback privately 1-on-1 first, anchored in intellectual integrity and concrete manuscript examples.`,
    privateNotesText:
      'PRIVATE NOTE (Owner Only): Worry that lowering analytical rigor to save two print pages hurts our writers long term; strictly private.',
    templateData: {
      communication: {
        preferredChannels: 'Direct 1-on-1 editorial doc notes or DMs before broad channel debates',
        directnessAndTone: 'Candid intellectual rigor without performative tension',
      },
      feedback: {
        receivingConstructiveCriticism: 'Private 1-on-1 feedback first',
        publicVsPrivate: 'Private for critical editorial feedback; public for settled editorial principles',
      },
    },
    defaultSharingPermission: 'advisor_permitted',
    temporaryStatus: {
      active: false,
      statusLabel: 'Reviewing flagship Issue One essay integrity',
      availabilityNote: 'Available for async editorial doc review',
      workloadAdjustment: 'normal',
      updatedAt: '2026-12-17T10:45:00Z',
    },
    versions: [],
    lastUpdatedAt: '2026-12-17T10:45:00Z',
    aiExtractionMethod: 'precomputed',
    aiExtractionRunAt: '2026-12-17T10:45:00Z',
  },
  {
    participantId: 'nina',
    enabled: true,
    documentTitle: 'Work-with-Me — Nina Lindholm (Production & Print Associate)',
    inputMethod: 'scratch',
    rawDocumentText: `# How to Work With Me — Nina Lindholm

## Task Management & Meetings
I prefer asynchronous requests with clear deadlines and frozen copy locks before starting print layout exports. Repeated unrecorded calls without written locks cause costly duplicate spread rebuilds.`,
    privateNotesText:
      'PRIVATE NOTE (Owner Only): Afternoon 15:00 studio block is protected for print press exports; strictly private.',
    templateData: {
      communication: {
        preferredChannels: 'Written channel thread with explicit lock status',
        syncVsAsync: 'Strongly prefer asynchronous requests with clear deadlines over ad-hoc calls',
      },
      taskManagement: {
        receivingAssignments: 'Written lock confirmation before print layout begins',
        deadlinePreferences: 'Clear copy-freeze deadlines prior to pre-press export',
      },
      workingConditions: {
        stressSources: 'Rebuilding spreads twice after "final" changes; unrecorded verbal calls',
      },
    },
    defaultSharingPermission: 'advisor_permitted',
    temporaryStatus: {
      active: true,
      statusLabel: 'Pre-press lock window — Friday print slot',
      availabilityNote: 'Cannot join 15:00 live call today; prefers written lock decision',
      workloadAdjustment: 'high',
      updatedAt: '2026-12-17T11:00:00Z',
    },
    versions: [],
    lastUpdatedAt: '2026-12-17T11:00:00Z',
    aiExtractionMethod: 'precomputed',
    aiExtractionRunAt: '2026-12-17T11:00:00Z',
  },
];

export const INITIAL_PREFERENCE_ATOMS: PreferenceAtom[] = [
  // SAMIRA PATEL
  {
    id: 'PREF-SAM-01',
    participantId: 'sam',
    category: 'working_conditions',
    kind: 'firm_boundary',
    statement: 'Offline evenings after 18:30 and weekends unless a print press stoppage occurs.',
    context: 'Applies to non-emergency editorial reviews, social graphics, and channel @mentions.',
    importance: 'essential',
    conditions: 'All days after 18:30 and weekends',
    sourceDocumentTitle: 'Work-with-Me — Samira Patel (Managing Editor)',
    sourcePassage: 'I protect evenings after 18:30 and weekends as offline hours unless an active print press stop occurs.',
    createdAt: '2026-12-17T08:30:00Z',
    lastConfirmedAt: '2026-12-17T08:35:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-SAM-02',
    participantId: 'sam',
    category: 'working_conditions',
    kind: 'preference',
    statement: 'Protects 09:00–12:00 morning blocks for uninterrupted developmental editing; prefers batched approval reviews at 15:00.',
    context: 'Supports deep structural review such as Essay 4 developmental edits without constant context switching.',
    importance: 'high',
    conditions: 'Mornings during active editorial production weeks',
    sourceDocumentTitle: 'Work-with-Me — Samira Patel (Managing Editor)',
    sourcePassage: 'I read long manuscripts in the mornings between 09:00 and 12:00... Batch non-urgent sign-off requests once at 15:00.',
    createdAt: '2026-12-17T08:30:00Z',
    lastConfirmedAt: '2026-12-17T08:35:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-SAM-03',
    participantId: 'sam',
    category: 'task_management',
    kind: 'preference',
    statement: 'Needs 24–48 hours advance notice for multi-asset reviews and explicit scope trade-offs when urgent asks arrive.',
    context: 'Prevents surprise asks from silently displacing blocking developmental passes.',
    importance: 'high',
    conditions: 'Whenever adding urgent design, social, or editorial review tasks',
    sourceDocumentTitle: 'Work-with-Me — Samira Patel (Managing Editor)',
    sourcePassage: 'Give me 24–48 hours notice when a multi-asset review is coming... explicit scope plus which existing deadline slips.',
    createdAt: '2026-12-17T08:30:00Z',
    lastConfirmedAt: '2026-12-17T08:35:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-SAM-04',
    participantId: 'sam',
    category: 'collaboration',
    kind: 'preference',
    statement: 'Open to delegating routine social media copy/graphic approvals to Distribution once baseline visual guardrails are documented.',
    context: 'Supports reducing Managing Editor approval congestion.',
    importance: 'medium',
    conditions: 'Excluding front cover art and final print proofs',
    sourceDocumentTitle: 'Work-with-Me — Samira Patel (Managing Editor)',
    sourcePassage: 'I want to delegate routine day-to-day asset approvals once clear style guardrails are agreed.',
    createdAt: '2026-12-17T08:30:00Z',
    lastConfirmedAt: '2026-12-17T08:35:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-SAM-PRIV',
    participantId: 'sam',
    category: 'working_conditions',
    kind: 'firm_boundary',
    statement: 'Evening caregiving and family dinner schedule requires strict disconnection between 18:30 and 20:30.',
    context: 'Personal home responsibility outside shared team reasoning.',
    importance: 'essential',
    conditions: 'Weeknights 18:30–20:30',
    sourceDocumentTitle: 'Private Notes — Samira Patel',
    sourcePassage: 'PRIVATE NOTE: Caregiving & family dinner commitment nightly 18:30–20:30.',
    createdAt: '2026-12-17T08:30:00Z',
    lastConfirmedAt: '2026-12-17T08:35:00Z',
    sharingPermission: 'private',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },

  // NADIA CHEN
  {
    id: 'PREF-NAD-01',
    participantId: 'nadia',
    category: 'working_conditions',
    kind: 'firm_boundary',
    statement: 'Firm boundary against unplanned overnight or 08:00 AM next-morning turnaround demands.',
    context: 'Late-night rush demands degrade typographic precision and create acute stress.',
    importance: 'essential',
    conditions: 'Applies outside studio hours (10:00–17:30)',
    sourceDocumentTitle: 'Work-with-Me — Nadia Chen (Visual Designer & Layout Lead)',
    sourcePassage: 'Firm boundary against overnight or 08:00 AM surprise turnaround demands.',
    createdAt: '2026-12-17T09:00:00Z',
    lastConfirmedAt: '2026-12-17T09:05:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-NAD-02',
    participantId: 'nadia',
    category: 'task_management',
    kind: 'firm_boundary',
    statement: 'Requires 48 hours notice for new graphic suites and explicit priority ordering whenever competing print deadlines converge.',
    context: 'Critical during Dec 21–22 collision between Issue 14 grid and Annual Report.',
    importance: 'essential',
    conditions: 'When two print deliverables share the same week',
    sourceDocumentTitle: 'Work-with-Me — Nadia Chen (Visual Designer & Layout Lead)',
    sourcePassage: 'Please give 48 hours notice for new visual campaigns unless we explicitly pause another print spread... need an explicit priority order.',
    createdAt: '2026-12-17T09:00:00Z',
    lastConfirmedAt: '2026-12-17T09:05:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-NAD-03',
    participantId: 'nadia',
    category: 'collaboration',
    kind: 'preference',
    statement: 'Prefers modular handoffs using placeholder text/data boxes so grid design proceeds before final statistics arrive.',
    context: 'Reduces idle waiting when upstream metrics or photos are delayed.',
    importance: 'high',
    conditions: 'Multi-spread layout projects (Annual Report, Issue 14)',
    sourceDocumentTitle: 'Work-with-Me — Nadia Chen (Visual Designer & Layout Lead)',
    sourcePassage: 'I work fastest when layout structure can begin with placeholder data boxes and proxy images before final copy or engagement statistics arrive.',
    createdAt: '2026-12-17T09:00:00Z',
    lastConfirmedAt: '2026-12-17T09:05:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-NAD-04',
    participantId: 'nadia',
    category: 'working_conditions',
    kind: 'temporary_constraint',
    statement: 'At full capacity through Dec 22 handling both Issue 14 grid and Annual Report layout.',
    context: 'Temporary peak contention noted ahead of board proof and printer cutoff.',
    importance: 'essential',
    conditions: 'Through 2026-12-22',
    sourceDocumentTitle: 'Temporary Status — Nadia Chen',
    sourcePassage: 'At full capacity through Dec 22; cannot absorb unprioritized rush requests.',
    createdAt: '2026-12-17T09:00:00Z',
    lastConfirmedAt: '2026-12-17T09:05:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'temporary',
    confirmationStatus: 'confirmed',
    expiresAt: '2026-12-23',
  },
  {
    id: 'PREF-NAD-PRIV',
    participantId: 'nadia',
    category: 'working_conditions',
    kind: 'firm_boundary',
    statement: 'Scheduled physical therapy and eye-strain recovery break 17:30–18:30 on Tuesdays and Thursdays.',
    context: 'Private personal health/recovery scheduling.',
    importance: 'essential',
    conditions: 'Tue/Thu 17:30–18:30',
    sourceDocumentTitle: 'Private Notes — Nadia Chen',
    sourcePassage: 'PRIVATE NOTE: Scheduled late-afternoon physical therapy / eye-strain recovery break.',
    createdAt: '2026-12-17T09:00:00Z',
    lastConfirmedAt: '2026-12-17T09:05:00Z',
    sharingPermission: 'private',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },

  // CLAIRE LINDQVIST
  {
    id: 'PREF-CLA-01',
    participantId: 'claire',
    category: 'feedback',
    kind: 'firm_boundary',
    statement: 'Requires critical or sensitive editorial feedback to be shared privately 1-on-1 first rather than in public team channels.',
    context: 'Preserves psychological safety and allows thoughtful contributor context before open discussion.',
    importance: 'essential',
    conditions: 'Constructive criticism, structural disputes, or essay quality concerns',
    sourceDocumentTitle: 'Work-with-Me — Claire Lindqvist (Senior Copy & Production Editor)',
    sourcePassage: 'I strongly prefer private 1-on-1 written notes or calls first—avoid critiquing editorial judgments in broad public channels.',
    createdAt: '2026-12-16T14:00:00Z',
    lastConfirmedAt: '2026-12-16T14:05:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-CLA-02',
    participantId: 'claire',
    category: 'task_management',
    kind: 'preference',
    statement: 'Needs upstream developmental passes finalized before copy editing begins to avoid wasted duplicate edits.',
    context: 'Directly relevant to Essay 4 dependency on Sam.',
    importance: 'high',
    conditions: 'All long-form Issue essays',
    sourceDocumentTitle: 'Work-with-Me — Claire Lindqvist (Senior Copy & Production Editor)',
    sourcePassage: 'Please confirm upstream developmental passes before asking me to schedule final copy edits so I don’t re-edit structural rewrites.',
    createdAt: '2026-12-16T14:00:00Z',
    lastConfirmedAt: '2026-12-16T14:05:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-CLA-03',
    participantId: 'claire',
    category: 'collaboration',
    kind: 'preference',
    statement: 'Welcomes co-owning routine copy and layout sign-offs directly with Design to eliminate upper-queue delays.',
    context: 'Aligns with DEC-003 peer sign-off proposal.',
    importance: 'medium',
    conditions: 'Non-cover routine typography and prose corrections',
    sourceDocumentTitle: 'Work-with-Me — Claire Lindqvist (Senior Copy & Production Editor)',
    sourcePassage: 'I advocate for two-stage peer sign-off between Copy and Design for minor corrections.',
    createdAt: '2026-12-16T14:00:00Z',
    lastConfirmedAt: '2026-12-16T14:05:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-CLA-PRIV',
    participantId: 'claire',
    category: 'communication',
    kind: 'preference',
    statement: 'Prefers written feedback over unscheduled live video calls on high-fatigue afternoons.',
    context: 'Private personal energy management preference.',
    importance: 'medium',
    conditions: 'High-fatigue afternoons',
    sourceDocumentTitle: 'Private Notes — Claire Lindqvist',
    sourcePassage: 'PRIVATE NOTE: Prefers avoiding unexpected live video calls on high-fatigue days.',
    createdAt: '2026-12-16T14:00:00Z',
    lastConfirmedAt: '2026-12-16T14:05:00Z',
    sharingPermission: 'private',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },

  // DEVON OKAFOR
  {
    id: 'PREF-DEV-01',
    participantId: 'devon',
    category: 'communication',
    kind: 'preference',
    statement: 'Prefers concise, bulleted asynchronous instructions in #distribution with clear approval SLAs (<24h) rather than silent queues.',
    context: '3-day silent waits on teaser cards create unnecessary rollout uncertainty.',
    importance: 'high',
    conditions: 'Campaign reviews and distribution handoffs',
    sourceDocumentTitle: 'Work-with-Me — Devon Okafor (Distribution & Readership Lead)',
    sourcePassage: 'I work best with crisp, bulleted asynchronous updates... Long silent waits on approvals without context stall my scheduling momentum.',
    createdAt: '2026-12-17T09:15:00Z',
    lastConfirmedAt: '2026-12-17T09:20:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-DEV-02',
    participantId: 'devon',
    category: 'strengths_development',
    kind: 'preference',
    statement: 'Can produce and adapt routine social media graphics from existing templates and welcomes delegated authority for routine social copy.',
    context: 'Offers parallel design relief for routine social assets when Visual Design is overloaded.',
    importance: 'high',
    conditions: 'Using established visual layout templates',
    sourceDocumentTitle: 'Work-with-Me — Devon Okafor (Distribution & Readership Lead)',
    sourcePassage: 'I already create and schedule teaser cards and social graphics within our visual templates... thrives when given clear outcome guardrails and autonomy.',
    createdAt: '2026-12-17T09:15:00Z',
    lastConfirmedAt: '2026-12-17T09:20:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-DEV-PRIV',
    participantId: 'devon',
    category: 'feedback',
    kind: 'preference',
    statement: 'Strongly prefers private one-on-one recognition rather than public all-hands shoutouts.',
    context: 'Personal comfort preference with praise.',
    importance: 'medium',
    conditions: 'Performance recognition',
    sourceDocumentTitle: 'Private Notes — Devon Okafor',
    sourcePassage: 'PRIVATE NOTE: Prefer private direct appreciation over public all-hands praise.',
    createdAt: '2026-12-17T09:15:00Z',
    lastConfirmedAt: '2026-12-17T09:20:00Z',
    sharingPermission: 'private',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },

  // MARCUS VANCE
  {
    id: 'PREF-MAR-01',
    participantId: 'marcus',
    category: 'task_management',
    kind: 'preference',
    statement: 'Requires 72+ hours lead time when requesting new assets from international Expeditions grantees.',
    context: 'Cross-timezone coordination with Kyoto and Oaxaca researchers cannot happen instantaneously.',
    importance: 'high',
    conditions: 'Requests involving external grantee photos, edits, or releases',
    sourceDocumentTitle: 'Work-with-Me — Marcus Vance (Expeditions Program Director)',
    sourcePassage: '72+ hours when chasing external grantees for new materials... coordinate grantees across international time zones.',
    createdAt: '2026-12-16T10:30:00Z',
    lastConfirmedAt: '2026-12-16T10:35:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-MAR-02',
    participantId: 'marcus',
    category: 'communication',
    kind: 'preference',
    statement: 'Prefers internal async feedback in mornings (08:30–11:00) and early flagging of Google Drive / media permission needs.',
    context: 'Prevents late discovery of restricted grantee assets.',
    importance: 'medium',
    conditions: 'Annual Report and Expeditions asset handoffs',
    sourceDocumentTitle: 'Work-with-Me — Marcus Vance (Expeditions Program Director)',
    sourcePassage: 'Please flag missing media or metadata permissions early so I can resolve them during scheduled fellow check-ins.',
    createdAt: '2026-12-16T10:30:00Z',
    lastConfirmedAt: '2026-12-16T10:35:00Z',
    sharingPermission: 'team_visible',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },

  // JULIAN BROOKS
  {
    id: 'PREF-JUL-01',
    participantId: 'julian',
    category: 'working_conditions',
    kind: 'organizational_requirement',
    statement: 'Cannot absorb ad-hoc manual analytics pulls during heavy contributor-contract and vendor freight weeks; provision shared role permissions instead.',
    context: 'Prevents Operations from becoming a single credential proxy bottleneck.',
    importance: 'essential',
    conditions: 'Periods of high contract/vendor activity',
    sourceDocumentTitle: 'Work-with-Me — Julian Brooks (Operations & Events Coordinator)',
    sourcePassage: 'I cannot act as the ad-hoc manual proxy for analytics data pulls. I strongly prefer provisioning shared role-based permissions once.',
    createdAt: '2026-12-16T11:30:00Z',
    lastConfirmedAt: '2026-12-16T11:35:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-JUL-02',
    participantId: 'julian',
    category: 'task_management',
    kind: 'preference',
    statement: 'Needs clear separation between immovable external vendor freight/legal deadlines and flexible internal target dates.',
    context: 'Helps protect non-negotiable print cutoffs like Alder & Press paper stock.',
    importance: 'high',
    conditions: 'Print production and salon vendor coordination',
    sourceDocumentTitle: 'Work-with-Me — Julian Brooks (Operations & Events Coordinator)',
    sourcePassage: 'Distinguish hard external vendor constraints (like freight/paper stock cutoffs) from flexible internal wishes upfront.',
    createdAt: '2026-12-16T11:30:00Z',
    lastConfirmedAt: '2026-12-16T11:35:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-JUL-PRIV',
    participantId: 'julian',
    category: 'communication',
    kind: 'preference',
    statement: 'Prefers written paper trails over verbal hallway agreements to avoid audit anxiety.',
    context: 'Private cognitive preference for written clarity.',
    importance: 'high',
    conditions: 'Vendor contracts and budget commitments',
    sourceDocumentTitle: 'Private Notes — Julian Brooks',
    sourcePassage: 'PRIVATE NOTE: Prefers written paper trails over verbal agreements to prevent audit stress.',
    createdAt: '2026-12-16T11:30:00Z',
    lastConfirmedAt: '2026-12-16T11:35:00Z',
    sharingPermission: 'private',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },

  // MAYA KRISHNAN
  {
    id: 'PREF-MAY-01',
    participantId: 'maya',
    category: 'communication',
    kind: 'preference',
    statement: 'Maya prefers short summaries accompanied by links to supporting documents.',
    context: 'Clarifies structural decisions without forcing writers to guess intent across sprawling threads.',
    importance: 'high',
    conditions: 'Editorial revision requests and essay briefs',
    sourceDocumentTitle: 'Work-with-Me — Maya Krishnan (Lead Feature Writer)',
    sourcePassage: 'I prefer short summaries accompanied by links to supporting documents rather than multi-thread debates.',
    createdAt: '2026-12-17T11:05:00Z',
    lastConfirmedAt: '2026-12-17T11:05:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
  {
    id: 'PREF-MAY-02',
    participantId: 'maya',
    category: 'task_management',
    kind: 'preference',
    statement: 'Needs at least 48 hours notice and explicit structural lock criteria for substantive essay cuts.',
    context: 'Avoids contradictory 24-hour trim demands before print lock.',
    importance: 'high',
    conditions: 'Feature essays and Issue One editorial passes',
    sourceDocumentTitle: 'Work-with-Me — Maya Krishnan (Lead Feature Writer)',
    sourcePassage: 'At least 48 hours for substantive structural cuts... hold consistent editorial standards.',
    createdAt: '2026-12-17T11:05:00Z',
    lastConfirmedAt: '2026-12-17T11:05:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },

  // LEO TAKAHASHI
  {
    id: 'PREF-LEO-01',
    participantId: 'leo',
    category: 'feedback',
    kind: 'firm_boundary',
    statement: 'Leo prefers receiving and delivering critical editorial feedback privately.',
    context: 'Maintains intellectual candor without putting writers on the defensive in open channels.',
    importance: 'essential',
    conditions: 'Critical essay critiques and developmental disagreements',
    sourceDocumentTitle: 'Work-with-Me — Leo Takahashi (Senior Contributing Editor)',
    sourcePassage: 'I prefer receiving and giving critical editorial feedback privately 1-on-1 first.',
    createdAt: '2026-12-17T10:45:00Z',
    lastConfirmedAt: '2026-12-17T10:45:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },

  // NINA LINDHOLM
  {
    id: 'PREF-NIN-01',
    participantId: 'nina',
    category: 'communication',
    kind: 'firm_boundary',
    statement: 'Nina prefers asynchronous requests with clear deadlines and written copy locks before print layout.',
    context: 'Prevents repeated ad-hoc calls and duplicate spread rebuilds prior to print lock.',
    importance: 'essential',
    conditions: 'Pre-press print layout windows',
    sourceDocumentTitle: 'Work-with-Me — Nina Lindholm (Production & Print Associate)',
    sourcePassage: 'I prefer asynchronous requests with clear deadlines and frozen copy locks before starting print layout exports.',
    createdAt: '2026-12-17T11:00:00Z',
    lastConfirmedAt: '2026-12-17T11:00:00Z',
    sharingPermission: 'advisor_permitted',
    validity: 'active',
    confirmationStatus: 'confirmed',
  },
];

export const ADVISOR_SCENARIO_PRESETS: AdvisorScenarioPreset[] = [
  {
    id: 'scen_graphics_launch',
    category: '1. Launch graphics & urgent deadline request',
    title: 'Urgent social media graphics request ("tomorrow morning")',
    request: {
      proposedAction:
        'Sam, can you finish the social media graphics by tomorrow morning? We need to get the launch moving.',
      intendedRecipients: ['sam'],
      relevantProjectId: 'proj_distribution',
      urgency: 'urgent',
      desiredOutcome: 'Get Issue 14 social teaser graphics reviewed/completed immediately to begin distribution rollout.',
      proposedDeadline: '2026-12-18 (tomorrow morning)',
      fixedConstraints: 'Issue 14 concurrent launch on Jan 15; Annual Report print/board proof due Dec 21–22.',
    },
  },
  {
    id: 'scen_difficult_feedback',
    category: '2. Difficult editorial feedback',
    title: 'Address structural gaps in Essay 3 & editorial pacing in #analogue-press',
    request: {
      proposedAction:
        '@claire Your latest edit notes on the Essay 3 transition feel too weak for Issue 14—let’s hash out why the framing misses the mark in #analogue-press before noon.',
      intendedRecipients: ['claire'],
      relevantProjectId: 'proj_issue14',
      urgency: 'high',
      desiredOutcome: 'Strengthen Essay 3 structural framing once Dr. Rostova sends revised climate data.',
      proposedDeadline: '2026-12-19',
      fixedConstraints: 'Dr. Rostova revision deadline is Dec 23; Essay 2 copy edit due Dec 19.',
    },
  },
  {
    id: 'scen_deadline_shift',
    category: '3. Changing a deadline',
    title: 'Accelerate Annual Report full layout completion by 48 hours',
    request: {
      proposedAction:
        '@nadia We need to pull the finished Annual Report board PDF two days earlier to Dec 20 EOD regardless of open issue grid work so there is extra buffer.',
      intendedRecipients: ['nadia'],
      relevantProjectId: 'proj_annual_report',
      urgency: 'urgent',
      desiredOutcome: 'Protect the Annual Report board & freight window against late revisions.',
      proposedDeadline: '2026-12-20',
      fixedConstraints: 'Engagement stats and grantee photos may still be stabilizing; Issue 14 broadsheet grid target is Dec 21.',
    },
  },
  {
    id: 'scen_delegate_approval',
    category: '4. Delegating approval authority',
    title: 'Delegate routine social cards & teaser copy approvals to Distribution',
    request: {
      proposedAction:
        'Effective immediately, Devon owns final approval on routine Issue 14 teaser cards and social captions using existing templates; Sam retains approval strictly for Issue 14 print cover and Annual Report proofs.',
      intendedRecipients: ['devon', 'sam'],
      relevantProjectId: 'proj_distribution',
      urgency: 'medium',
      desiredOutcome: 'Eliminate the 3-day social asset review queue and free Managing Editor time for Essay 4 developmental edits.',
      proposedDeadline: '2026-12-17',
      fixedConstraints: 'Institutional editorial voice must remain consistent.',
    },
  },
  {
    id: 'scen_assign_task',
    category: '5. Assigning an additional task',
    title: 'Ask Julian to manually export Q3–Q4 readership engagement metrics today',
    request: {
      proposedAction:
        'Julian, since your admin credential works on the analytics portal, can you pull and format the Q3–Q4 engagement statistics table today for Nadia?',
      intendedRecipients: ['julian'],
      relevantProjectId: 'proj_annual_report',
      urgency: 'high',
      desiredOutcome: 'Get engagement statistics table into the Annual Report layout spreads before Dec 20.',
      proposedDeadline: '2026-12-18',
      fixedConstraints: 'Julian is handling contributor contracts and salon vendor invoicing.',
    },
  },
  {
    id: 'scen_competing_priorities',
    category: '6. Resolving competing priorities',
    title: 'Force parallel completion of Issue 14 grid and Annual Report on Dec 21',
    request: {
      proposedAction:
        'Nadia, both the Issue 14 broadsheet grid and the Annual Report PDF are critical—please work overtime if needed so both land cleanly on Dec 21 EOD.',
      intendedRecipients: ['nadia'],
      relevantProjectId: 'proj_annual_report',
      urgency: 'urgent',
      desiredOutcome: 'Keep both flagship Issue 14 and board Annual Report schedules untouched.',
      proposedDeadline: '2026-12-21',
      fixedConstraints: 'Nadia is the sole visual designer across both projects.',
    },
  },
  {
    id: 'scen_new_procedure',
    category: '7. Introducing a new organizational procedure',
    title: 'Mandate daily 09:30 synchronous 30-minute status standups across all channels',
    request: {
      proposedAction:
        'Starting tomorrow, everyone must join a mandatory 30-minute live status standup every morning at 09:30 so no request goes unowned again.',
      intendedRecipients: ['sam', 'nadia', 'claire', 'devon', 'marcus', 'julian'],
      relevantProjectId: 'none',
      urgency: 'medium',
      desiredOutcome: 'Eliminate unclaimed requests and hidden blockers across projects.',
      proposedDeadline: '2026-12-18',
      fixedConstraints: 'Team spans deep morning reading blocks and cross-timezone Expeditions calls.',
    },
  },
];
