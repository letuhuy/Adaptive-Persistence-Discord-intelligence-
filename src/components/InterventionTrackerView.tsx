import React, { useState } from 'react';
import { Plus, CheckCircle2, MessageSquarePlus } from 'lucide-react';
import {
  Intervention,
  InterventionMemberFeedback,
  InterventionStatus,
  OrganizationState,
  WellBeingEstimateLevel,
} from '../types/organization';
import { EvidenceLinks } from './EvidenceLinks';

interface InterventionTrackerViewProps {
  state: OrganizationState;
  onAddIntervention: (intervention: Omit<Intervention, 'id' | 'createdAt'>) => void;
  onUpdateIntervention: (id: string, patch: Partial<Intervention>) => void;
  onInspectMessage: (messageId: string) => void;
}

const STATUS_OPTIONS: { value: InterventionStatus; label: string }[] = [
  { value: 'proposed', label: 'Proposed' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'monitoring', label: 'Monitoring' },
  { value: 'evaluated_improved', label: 'Evaluated — Improved' },
  { value: 'evaluated_inconclusive', label: 'Evaluated — Inconclusive' },
];

export const InterventionTrackerView: React.FC<InterventionTrackerViewProps> = ({
  state,
  onAddIntervention,
  onUpdateIntervention,
  onInspectMessage,
}) => {
  const [showNewForm, setShowNewForm] = useState(false);
  const [problem, setProblem] = useState('');
  const [proposedChange, setProposedChange] = useState('');
  const [responsiblePersonId, setResponsiblePersonId] = useState<string>('sam');
  const [expectedImprovement, setExpectedImprovement] = useState('');
  const [evaluationCriteria, setEvaluationCriteria] = useState('');

  // Voluntary feedback form per intervention
  const [openFeedbackId, setOpenFeedbackId] = useState<string | null>(null);
  const [fbParticipantId, setFbParticipantId] = useState<string>('sam');
  const [fbImpact, setFbImpact] = useState<WellBeingEstimateLevel>('possibly_beneficial');
  const [fbNotes, setFbNotes] = useState<string>('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!problem.trim() || !proposedChange.trim()) return;
    onAddIntervention({
      originalProblem: problem.trim(),
      proposedChange: proposedChange.trim(),
      responsiblePersonId: responsiblePersonId || null,
      status: 'proposed',
      expectedImprovement: expectedImprovement.trim() || 'Reduce coordination friction.',
      evaluationCriteria: evaluationCriteria.trim() || 'Observe subsequent Discord workflow cadence.',
      subsequentEvidence: 'Awaiting subsequent observations.',
      subsequentMessageIds: [],
      observedOutcome: 'Pending implementation.',
    });
    setProblem('');
    setProposedChange('');
    setExpectedImprovement('');
    setEvaluationCriteria('');
    setShowNewForm(false);
  };

  const getParticipantName = (id: string | null) =>
    state.participants.find((p) => p.id === id)?.name ?? 'Unassigned';

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E5DFD3]">
        <div>
          <p className="text-xs text-[#78716C]">
            Closed-Loop Feedback Tracking · Problem → Proposed Change → Implementation → Observed Evidence
          </p>
          <h1 className="font-serif text-2xl font-normal text-[#1C1917] mt-1">
            Intervention Tracker
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showNewForm ? 'Cancel' : 'Propose new intervention'}</span>
        </button>
      </div>

      {/* Create New Intervention Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4"
        >
          <h2 className="font-serif text-lg font-medium text-[#1C1917]">
            Draft Process Intervention
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[#57534E] mb-1">Original organizational problem</label>
              <textarea
                rows={2}
                required
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                placeholder="Describe the structural friction observed in Discord…"
                className="w-full p-2.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">Proposed change</label>
              <textarea
                rows={2}
                required
                value={proposedChange}
                onChange={(e) => setProposedChange(e.target.value)}
                placeholder="Specify the workflow, ownership, or governance change…"
                className="w-full p-2.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">Expected improvement</label>
              <input
                type="text"
                value={expectedImprovement}
                onChange={(e) => setExpectedImprovement(e.target.value)}
                placeholder="e.g. Unblock layout spreads 48 hours earlier"
                className="w-full p-2.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">Evaluation criteria</label>
              <input
                type="text"
                value={evaluationCriteria}
                onChange={(e) => setEvaluationCriteria(e.target.value)}
                placeholder="How will we know the intervention succeeded?"
                className="w-full p-2.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">Responsible person</label>
              <select
                value={responsiblePersonId}
                onChange={(e) => setResponsiblePersonId(e.target.value)}
                className="w-full p-2.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md"
              >
                {state.participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.role})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-md cursor-pointer"
            >
              Record intervention
            </button>
          </div>
        </form>
      )}

      {/* Interventions List */}
      <div className="space-y-5">
        {state.interventions.length === 0 ? (
          <div className="p-8 bg-white border border-[#E5DFD3] rounded-md text-center text-xs text-[#78716C]">
            No interventions recorded yet. Convert an organizational finding from the Insights tab or propose one above.
          </div>
        ) : (
          state.interventions.map((intv) => {
            const isImproved = intv.status === 'evaluated_improved';
            return (
              <article
                key={intv.id}
                className="bg-white border border-[#E5DFD3] rounded-md p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EAE4D9]">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono text-[#78716C] tabular-nums">{intv.id}</span>
                    {intv.sourceFindingId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#57534E]">
                          From {intv.sourceFindingId}
                        </span>
                      </>
                    )}
                    {intv.sourceConflictId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#1B4332]">
                          Mediator {intv.sourceConflictId}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="text-[#57534E]">
                      Responsible: <strong className="text-[#1C1917]">{getParticipantName(intv.responsiblePersonId)}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isImproved && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Feedback Loop Closed</span>
                      </span>
                    )}
                    <select
                      aria-label={`Status for ${intv.id}`}
                      value={intv.status}
                      onChange={(e) =>
                        onUpdateIntervention(intv.id, {
                          status: e.target.value as InterventionStatus,
                        })
                      }
                      className="px-2.5 py-1 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm text-[#1C1917]"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                  <div className="space-y-3">
                    <div>
                      <div className="font-semibold text-[#78716C] mb-1">
                        Original organizational problem
                      </div>
                      <p className="text-[#1C1917] leading-relaxed">{intv.originalProblem}</p>
                    </div>
                    <div>
                      <div className="font-semibold text-[#1B4332] mb-1">Proposed change</div>
                      <p className="text-[#1C1917] leading-relaxed">{intv.proposedChange}</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="font-semibold text-[#78716C] mb-1">
                        Expected improvement
                      </div>
                      <p className="text-[#57534E] leading-relaxed">{intv.expectedImprovement}</p>
                    </div>
                    <div>
                      <div className="font-semibold text-[#78716C] mb-1">
                        Evaluation criteria
                      </div>
                      <p className="text-[#57534E] leading-relaxed">{intv.evaluationCriteria}</p>
                    </div>
                  </div>
                </div>

                {/* Advisor Prediction vs Actual Outcome Details (when originating from Advisor or edited) */}
                {(intv.selectedAlternativeTitle ||
                  intv.predictedConsequences ||
                  intv.actualReportedConsequences ||
                  intv.lessonsLearned) && (
                  <div className="p-4 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm space-y-3 text-xs">
                    {intv.selectedAlternativeTitle && (
                      <div>
                        <span className="font-semibold text-[#1B4332]">Selected Advisor alternative: </span>
                        <span className="text-[#1C1917]">{intv.selectedAlternativeTitle}</span>
                      </div>
                    )}
                    {intv.predictedConsequences && (
                      <div>
                        <span className="font-semibold text-[#78716C]">Predicted consequences: </span>
                        <span className="text-[#57534E]">{intv.predictedConsequences}</span>
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block font-semibold text-[#57534E] mb-1">
                          Actual reported consequences
                        </label>
                        <textarea
                          rows={2}
                          value={intv.actualReportedConsequences ?? ''}
                          onChange={(e) =>
                            onUpdateIntervention(intv.id, {
                              actualReportedConsequences: e.target.value,
                            })
                          }
                          placeholder="What actually happened once enacted?"
                          className="w-full p-2 bg-white border border-[#E5DFD3] rounded-sm"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#57534E] mb-1">
                          Unexpected outcomes & project shifts
                        </label>
                        <textarea
                          rows={2}
                          value={intv.unexpectedOutcomes ?? ''}
                          onChange={(e) =>
                            onUpdateIntervention(intv.id, { unexpectedOutcomes: e.target.value })
                          }
                          placeholder="Any surprises or project timeline shifts?"
                          className="w-full p-2 bg-white border border-[#E5DFD3] rounded-sm"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block font-semibold text-[#57534E] mb-1">
                          Organizational lessons learned
                        </label>
                        <input
                          type="text"
                          value={intv.lessonsLearned ?? ''}
                          onChange={(e) =>
                            onUpdateIntervention(intv.id, { lessonsLearned: e.target.value })
                          }
                          placeholder="Takeaway for future workflow or communication decisions…"
                          className="w-full p-2 bg-white border border-[#E5DFD3] rounded-sm"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Mediator Dual Resolution Tracking (Operational vs Interpersonal) */}
                {intv.sourceConflictId && (
                  <div className="p-4 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#1B4332]">
                        Mediation Follow-Up ({intv.sourceConflictId})
                      </span>
                      <span className="text-[11px] text-[#78716C]">
                        Operational and interpersonal resolution are tracked separately (silence does not mean resolved).
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="flex items-center gap-2 p-2 bg-white border border-[#E5DFD3] rounded-sm cursor-pointer">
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
                        <span className="text-[#1C1917]">Operational issue resolved</span>
                      </label>
                      <label className="flex items-center gap-2 p-2 bg-white border border-[#E5DFD3] rounded-sm cursor-pointer">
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
                        <span className="text-[#1C1917]">Interpersonal tension confirmed resolved</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[#78716C] mb-1">Concerns understood?</label>
                        <select
                          value={intv.concernsUnderstoodFeedback ?? 'unanswered'}
                          onChange={(e) =>
                            onUpdateIntervention(intv.id, {
                              concernsUnderstoodFeedback: e.target
                                .value as Intervention['concernsUnderstoodFeedback'],
                            })
                          }
                          className="w-full px-2 py-1 bg-white border border-[#E5DFD3] rounded-sm"
                        >
                          <option value="unanswered">Awaiting check-in</option>
                          <option value="yes">Yes</option>
                          <option value="partially">Partially</option>
                          <option value="no">No</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[#78716C] mb-1">Agreements implemented?</label>
                        <select
                          value={intv.agreementsImplementedFeedback ?? 'unanswered'}
                          onChange={(e) =>
                            onUpdateIntervention(intv.id, {
                              agreementsImplementedFeedback: e.target
                                .value as Intervention['agreementsImplementedFeedback'],
                            })
                          }
                          className="w-full px-2 py-1 bg-white border border-[#E5DFD3] rounded-sm"
                        >
                          <option value="unanswered">Awaiting verification</option>
                          <option value="yes">Yes</option>
                          <option value="partially">Partially</option>
                          <option value="no">No</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2 p-2 bg-white border border-[#E5DFD3] rounded-sm self-end cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(intv.problemRecurred)}
                          onChange={(e) =>
                            onUpdateIntervention(intv.id, { problemRecurred: e.target.checked })
                          }
                          className="accent-[#991B1B]"
                        />
                        <span className="text-[#1C1917]">Problem recurred</span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Subsequent Evidence & Observed Outcome */}
                <div className="p-4 bg-[#F4EFE6]/70 border border-[#EAE4D9] rounded-sm grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[#57534E]">Subsequent evidence</div>
                    <p className="text-[#1C1917] leading-relaxed">{intv.subsequentEvidence}</p>
                    {intv.subsequentMessageIds.length > 0 && (
                      <EvidenceLinks
                        messageIds={intv.subsequentMessageIds}
                        onInspectMessage={onInspectMessage}
                        label="Verified by"
                      />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[#57534E]">Observed outcome</div>
                    <textarea
                      rows={2}
                      value={intv.observedOutcome}
                      onChange={(e) =>
                        onUpdateIntervention(intv.id, { observedOutcome: e.target.value })
                      }
                      className="w-full p-2 text-xs bg-white border border-[#E5DFD3] rounded-sm text-[#1C1917]"
                    />
                  </div>
                </div>

                {/* Voluntary Feedback from Affected Team Members */}
                <div className="pt-2 border-t border-[#EAE4D9] space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[#57534E]">
                      Voluntary Team Member Feedback ({intv.affectedMemberFeedback?.length ?? 0})
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFeedbackId((prev) => (prev === intv.id ? null : intv.id))
                      }
                      className="inline-flex items-center gap-1 text-[#1B4332] hover:underline font-medium cursor-pointer"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      <span>{openFeedbackId === intv.id ? 'Cancel feedback' : 'Submit voluntary feedback'}</span>
                    </button>
                  </div>

                  {intv.affectedMemberFeedback && intv.affectedMemberFeedback.length > 0 && (
                    <div className="space-y-1.5">
                      {intv.affectedMemberFeedback.map((fb) => (
                        <div
                          key={fb.id}
                          className="p-2.5 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div>
                            <strong className="text-[#1C1917]">{fb.participantName}</strong>{' '}
                            <span className="font-mono text-[11px] text-[#78716C]">
                              ({fb.perceivedImpact.replace(/_/g, ' ')})
                            </span>
                            : <span className="text-[#57534E]">{fb.notes}</span>
                          </div>
                          <span className="font-mono text-[11px] text-[#A8A29E] shrink-0">
                            {fb.submittedAt.slice(0, 10)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {openFeedbackId === intv.id && (
                    <div className="p-3 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm space-y-2.5">
                      <p className="text-[11px] text-[#78716C]">
                        Feedback is completely voluntary and helps improve future organizational workflows. It never automatically alters anyone’s Work-with-Me preferences.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={fbParticipantId}
                          onChange={(e) => setFbParticipantId(e.target.value)}
                          className="px-2 py-1.5 bg-white border border-[#E5DFD3] rounded-sm"
                        >
                          {state.participants.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={fbImpact}
                          onChange={(e) => setFbImpact(e.target.value as WellBeingEstimateLevel)}
                          className="px-2 py-1.5 bg-white border border-[#E5DFD3] rounded-sm"
                        >
                          <option value="likely_beneficial">Experienced: Likely beneficial</option>
                          <option value="possibly_beneficial">Experienced: Possibly beneficial</option>
                          <option value="no_clear_effect">Experienced: No clear effect</option>
                          <option value="possibly_adverse">Experienced: Possibly adverse</option>
                          <option value="likely_adverse">Experienced: Likely adverse</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={fbNotes}
                          onChange={(e) => setFbNotes(e.target.value)}
                          placeholder="Share how this action affected your workload, clarity, or coordination…"
                          className="flex-1 px-2.5 py-1.5 bg-white border border-[#E5DFD3] rounded-sm"
                        />
                        <button
                          type="button"
                          disabled={!fbNotes.trim()}
                          onClick={() => {
                            const person = state.participants.find((p) => p.id === fbParticipantId);
                            const entry: InterventionMemberFeedback = {
                              id: `fb_${Date.now()}`,
                              participantId: fbParticipantId,
                              participantName: person?.name ?? fbParticipantId,
                              perceivedImpact: fbImpact,
                              notes: fbNotes.trim(),
                              submittedAt: new Date().toISOString(),
                            };
                            onUpdateIntervention(intv.id, {
                              affectedMemberFeedback: [...(intv.affectedMemberFeedback ?? []), entry],
                            });
                            setFbNotes('');
                            setOpenFeedbackId(null);
                          }}
                          className="px-3 py-1.5 font-medium text-[#FBF9F5] bg-[#1B4332] disabled:opacity-45 rounded-sm cursor-pointer"
                        >
                          Record feedback
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
