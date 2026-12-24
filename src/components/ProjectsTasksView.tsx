import React, { useState } from 'react';
import { LayoutList, Columns3, Check, Edit3, AlertTriangle, Clock } from 'lucide-react';
import {
  OrganizationState,
  OrgTask,
  OwnershipType,
  TaskStatus,
} from '../types/organization';
import { EvidenceLinks } from './EvidenceLinks';
import { getActiveBlockerIds } from '../engine/diagnosticEngine';

interface ProjectsTasksViewProps {
  state: OrganizationState;
  initialProjectFilter: string;
  onClearInitialProjectFilter: () => void;
  onUpdateTask: (taskId: string, patch: Partial<OrgTask>, deadlineReason?: string) => void;
  onConfirmOwnership: (taskId: string, ownerId: string | null) => void;
  onInspectMessage: (messageId: string) => void;
}

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'requested', label: 'Requested' },
  { value: 'committed', label: 'Committed' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'in_review', label: 'In Review' },
  { value: 'completed', label: 'Completed' },
];

const OWNERSHIP_LABELS: Record<OwnershipType, string> = {
  accepted_commitment: 'Accepted Commitment',
  unclaimed_request: 'Unclaimed Request',
  proposed_only: 'Proposed Owner Only',
};

export const ProjectsTasksView: React.FC<ProjectsTasksViewProps> = ({
  state,
  initialProjectFilter,
  onClearInitialProjectFilter,
  onUpdateTask,
  onConfirmOwnership,
  onInspectMessage,
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [projectFilter, setProjectFilter] = useState<string>(initialProjectFilter || 'all');
  const [participantFilter, setParticipantFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [deadlineFilter, setDeadlineFilter] = useState<string>('all');
  const [ownershipFilter, setOwnershipFilter] = useState<string>('all');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);

  // Sync if navigated from an Overview project card
  React.useEffect(() => {
    if (initialProjectFilter && initialProjectFilter !== 'all') {
      setProjectFilter(initialProjectFilter);
      onClearInitialProjectFilter();
    }
  }, [initialProjectFilter, onClearInitialProjectFilter]);

  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editBlockedReason, setEditBlockedReason] = useState('');

  const startEditing = (task: OrgTask) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditDescription(task.description);
    setEditDeadline(task.deadline ?? '');
    setEditBlockedReason(task.blockedReason ?? '');
    setTimeout(() => {
      document.getElementById('task-editor-panel')?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }, 30);
  };

  const saveEditing = (task: OrgTask) => {
    onUpdateTask(
      task.id,
      {
        title: editTitle.trim() || task.title,
        description: editDescription.trim() || task.description,
        deadline: editDeadline.trim() || null,
        blockedReason: editBlockedReason.trim() || null,
      },
      editDeadline && editDeadline !== task.deadline
        ? 'Manually updated in Projects & Tasks tracker'
        : undefined
    );
    setEditingTaskId(null);
  };

  const getParticipantName = (id: string | null) =>
    state.participants.find((p) => p.id === id)?.shortName ?? '—';

  const getProjectName = (id: string) =>
    state.projects.find((p) => p.id === id)?.name ?? id;

  const filteredTasks = state.tasks.filter((task) => {
    if (projectFilter !== 'all' && task.projectId !== projectFilter) return false;
    if (participantFilter !== 'all') {
      const involved =
        task.confirmedOwnerId === participantFilter ||
        task.proposedOwnerId === participantFilter ||
        task.requesterId === participantFilter ||
        task.approvalRequiredById === participantFilter;
      if (!involved) return false;
    }
    if (statusFilter !== 'all' && task.status !== statusFilter) return false;
    if (ownershipFilter === 'confirmed' && task.ownershipType !== 'accepted_commitment') {
      return false;
    }
    if (ownershipFilter === 'unconfirmed' && task.ownershipType === 'accepted_commitment') {
      return false;
    }
    if (deadlineFilter === 'due_soon' && (!task.deadline || task.deadline > '2026-12-19')) {
      return false;
    }
    if (
      deadlineFilter === 'late_dec' &&
      (!task.deadline || task.deadline < '2026-12-20' || task.deadline > '2026-12-23')
    ) {
      return false;
    }
    if (deadlineFilter === 'revised' && task.deadlineHistory.length === 0) {
      return false;
    }
    return true;
  });

  const resetFilters = () => {
    setProjectFilter('all');
    setParticipantFilter('all');
    setStatusFilter('all');
    setDeadlineFilter('all');
    setOwnershipFilter('all');
  };

  const editingTask = editingTaskId
    ? state.tasks.find((t) => t.id === editingTaskId) ?? null
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#E5DFD3]">
        <div>
          <p className="text-xs text-[#78716C]">
            Epistemic Separation: Requested Tasks vs Accepted Commitments · {filteredTasks.length} of {state.tasks.length} tasks shown
          </p>
          <h1 className="font-serif text-2xl font-normal text-[#1C1917] mt-1">
            Projects & Tasks
          </h1>
        </div>

        {/* Table / Kanban Segmented Switch */}
        <div className="flex items-center gap-1 p-1 bg-[#EAE4D9]/70 rounded-md self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'table'
                ? 'bg-white text-[#1C1917]'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <LayoutList className="w-3.5 h-3.5" />
            <span>Table</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'kanban'
                ? 'bg-white text-[#1C1917]'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>Kanban</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E5DFD3] rounded-md p-4 flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter by project"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-md text-[#1C1917]"
        >
          <option value="all">All projects</option>
          {state.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by participant"
          value={participantFilter}
          onChange={(e) => setParticipantFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-md text-[#1C1917]"
        >
          <option value="all">All participants</option>
          {state.participants.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-md text-[#1C1917]"
        >
          <option value="all">All statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by deadline"
          value={deadlineFilter}
          onChange={(e) => setDeadlineFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-md text-[#1C1917]"
        >
          <option value="all">All deadlines</option>
          <option value="due_soon">Due by Dec 19</option>
          <option value="late_dec">Dec 20 – Dec 23</option>
          <option value="revised">Revised deadlines only</option>
        </select>

        <select
          aria-label="Filter by ownership commitment"
          value={ownershipFilter}
          onChange={(e) => setOwnershipFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-md text-[#1C1917]"
        >
          <option value="all">All ownership states</option>
          <option value="confirmed">Accepted commitments only</option>
          <option value="unconfirmed">Unclaimed / Proposed only</option>
        </select>

        {(projectFilter !== 'all' ||
          participantFilter !== 'all' ||
          statusFilter !== 'all' ||
          deadlineFilter !== 'all' ||
          ownershipFilter !== 'all') && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs text-[#1B4332] hover:underline ml-auto cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Inline Editor Panel */}
      {editingTask && (
        <div
          id="task-editor-panel"
          className="bg-[#F4EFE6] border border-[#D6CEBE] rounded-md p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#D6CEBE] pb-3">
            <div>
              <span className="text-xs text-[#78716C]">Editing Extracted Task</span>
              <h2 className="font-serif text-lg text-[#1C1917]">{editingTask.title}</h2>
            </div>
            <button
              type="button"
              onClick={() => setEditingTaskId(null)}
              className="text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Task title</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5DFD3] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">
                Deadline (YYYY-MM-DD) — previous dates remain in revision history
              </label>
              <input
                type="date"
                value={editDeadline}
                onChange={(e) => setEditDeadline(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E5DFD3] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Description</label>
              <textarea
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5DFD3] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Blockage / Missing info note</label>
              <textarea
                rows={2}
                value={editBlockedReason}
                onChange={(e) => setEditBlockedReason(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5DFD3] rounded-md"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => saveEditing(editingTask)}
              className="px-4 py-2 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-md cursor-pointer"
            >
              Save task changes
            </button>
          </div>
        </div>
      )}

      {/* Table View */}
      {viewMode === 'table' && (
        <div className="overflow-x-auto bg-white border border-[#E5DFD3] rounded-md">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5DFD3] bg-[#F4EFE6]/60 text-xs text-[#57534E]">
                <th className="py-3 px-4 font-medium">Task & Project</th>
                <th className="py-3 px-4 font-medium">Requester</th>
                <th className="py-3 px-4 font-medium">Owner / Commitment</th>
                <th className="py-3 px-4 font-medium">Deadline</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Dependencies & Blockages</th>
                <th className="py-3 px-4 font-medium">Evidence</th>
                <th className="py-3 px-4 font-medium text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE4D9] text-xs">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#78716C]">
                    No tasks match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task) => {
                  const activeBlockerIds = getActiveBlockerIds(task, state.tasks);
                  const blockingTasks = activeBlockerIds
                    .map((bid) => state.tasks.find((x) => x.id === bid)?.title)
                    .filter(Boolean);
                  const isUnconfirmed =
                    !task.confirmedOwnerId || task.ownershipType !== 'accepted_commitment';

                  return (
                    <tr key={task.id} className="hover:bg-[#FBF9F5] align-top">
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="text-[11px] text-[#78716C]">
                          {getProjectName(task.projectId)}
                        </div>
                        <div className="text-sm font-medium text-[#1C1917] mt-0.5">
                          {task.title}
                        </div>
                        <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                          {task.description}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-[#57534E]">
                        {getParticipantName(task.requesterId)}
                      </td>

                      <td className="py-3.5 px-4 min-w-[190px]">
                        <div className="space-y-1.5">
                          <div
                            className={`text-[11px] font-medium ${
                              isUnconfirmed ? 'text-[#991B1B]' : 'text-[#14532D]'
                            }`}
                          >
                            {OWNERSHIP_LABELS[task.ownershipType]}
                          </div>
                          {task.proposedOwnerId && !task.confirmedOwnerId && (
                            <div className="text-[11px] text-[#78716C]">
                              Proposed: {getParticipantName(task.proposedOwnerId)}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={`Owner for ${task.title}`}
                              value={task.confirmedOwnerId ?? ''}
                              onChange={(e) => {
                                onConfirmOwnership(task.id, e.target.value || null);
                              }}
                              className="px-2 py-1 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm text-[#1C1917]"
                            >
                              <option value="">Unconfirmed owner</option>
                              {state.participants.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.shortName} ({p.role.split(' ')[0]})
                                </option>
                              ))}
                            </select>
                            {task.ownershipType === 'proposed_only' && task.proposedOwnerId && (
                              <button
                                type="button"
                                onClick={() => onConfirmOwnership(task.id, task.proposedOwnerId!)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1B4332] border border-[#1B4332]/40 hover:bg-[#1B4332] hover:text-[#FBF9F5] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
                                title="Confirm proposed owner as accepted commitment"
                              >
                                <Check className="w-3 h-3" />
                                <span>Confirm</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                        <div className="text-[#1C1917]">{task.deadline ?? 'Unscheduled'}</div>
                        {task.deadlineHistory.map((rev, i) => (
                          <div key={i} className="text-[11px] text-[#92400E] mt-0.5">
                            Was {rev.previousDate} ({rev.sourceMessageId})
                          </div>
                        ))}
                      </td>

                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Status for ${task.title}`}
                          value={task.status}
                          onChange={(e) =>
                            onUpdateTask(task.id, { status: e.target.value as TaskStatus })
                          }
                          className={`px-2 py-1 text-xs border rounded-sm font-medium ${
                            task.status === 'completed'
                              ? 'bg-[#14532D]/10 border-[#14532D]/30 text-[#14532D]'
                              : task.status === 'blocked'
                              ? 'bg-[#991B1B]/10 border-[#991B1B]/30 text-[#991B1B]'
                              : task.status === 'requested'
                              ? 'bg-[#92400E]/10 border-[#92400E]/30 text-[#92400E]'
                              : 'bg-[#FBF9F5] border-[#E5DFD3] text-[#1C1917]'
                          }`}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3.5 px-4 max-w-[230px] space-y-1">
                        {blockingTasks.length > 0 && (
                          <div className="text-[#991B1B]">
                            Depends on: {blockingTasks.join(', ')}
                          </div>
                        )}
                        {task.blockedReason && (
                          <div className="text-[#57534E] leading-relaxed">
                            {task.blockedReason}
                          </div>
                        )}
                        {task.approvalRequiredById && (
                          <div className="text-[11px] text-[#78716C]">
                            Sign-off: {getParticipantName(task.approvalRequiredById)}
                          </div>
                        )}
                        {!task.blockedReason &&
                          blockingTasks.length === 0 &&
                          !task.approvalRequiredById && (
                            <span className="text-[#78716C]">None</span>
                          )}
                      </td>

                      <td className="py-3.5 px-4">
                        <EvidenceLinks
                          messageIds={task.sourceMessageIds}
                          onInspectMessage={onInspectMessage}
                          label=""
                        />
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => startEditing(task)}
                          className="p-1.5 text-[#57534E] hover:text-[#1B4332] hover:bg-[#F4EFE6] rounded-md cursor-pointer"
                          title="Edit extracted task"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Kanban View */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {STATUS_OPTIONS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.value);
            return (
              <div
                key={col.value}
                className="bg-[#F4EFE6]/60 border border-[#E5DFD3] rounded-md p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD3]">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                    {col.label}
                  </h2>
                  <span className="font-mono text-xs tabular-nums text-[#78716C]">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#78716C]">
                    No tasks in {col.label.toLowerCase()}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {colTasks.map((task) => {
                      const isUnconfirmed =
                        !task.confirmedOwnerId || task.ownershipType !== 'accepted_commitment';
                      return (
                        <div
                          key={task.id}
                          className="bg-white border border-[#E5DFD3] rounded-md p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[11px] text-[#78716C]">
                              {getProjectName(task.projectId)}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEditing(task)}
                              className="text-[#78716C] hover:text-[#1B4332] cursor-pointer"
                              title="Edit task"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="text-sm font-medium text-[#1C1917] leading-snug">
                            {task.title}
                          </div>

                          <div className="text-xs text-[#57534E] space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#78716C]">Owner:</span>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={
                                    isUnconfirmed ? 'text-[#991B1B] font-medium' : 'text-[#14532D] font-medium'
                                  }
                                >
                                  {task.confirmedOwnerId && task.ownershipType === 'accepted_commitment'
                                    ? getParticipantName(task.confirmedOwnerId)
                                    : task.proposedOwnerId
                                    ? `Proposed: ${getParticipantName(task.proposedOwnerId)}`
                                    : 'Unclaimed'}
                                </span>
                                {task.ownershipType === 'proposed_only' && task.proposedOwnerId && (
                                  <button
                                    type="button"
                                    onClick={() => onConfirmOwnership(task.id, task.proposedOwnerId!)}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium text-[#1B4332] border border-[#1B4332]/40 hover:bg-[#1B4332] hover:text-[#FBF9F5] rounded-sm transition-colors cursor-pointer"
                                    title="Confirm proposed owner"
                                  >
                                    <Check className="w-2.5 h-2.5" />
                                    <span>Confirm</span>
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-[#78716C]">Requester:</span>
                              <span>{getParticipantName(task.requesterId)}</span>
                            </div>
                            {task.deadline && (
                              <div className="flex items-center justify-between font-mono tabular-nums">
                                <span className="font-sans text-[#78716C]">Deadline:</span>
                                <span className="inline-flex items-center gap-1 text-[#1C1917]">
                                  <Clock className="w-3 h-3 text-[#78716C]" />
                                  {task.deadline}
                                </span>
                              </div>
                            )}
                          </div>

                          {task.blockedReason && (
                            <div className="pt-2 border-t border-[#EAE4D9] text-[11px] text-[#991B1B] flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{task.blockedReason}</span>
                            </div>
                          )}

                          <div className="pt-2 border-t border-[#EAE4D9] flex items-center justify-between gap-2">
                            <EvidenceLinks
                              messageIds={task.sourceMessageIds.slice(0, 3)}
                              onInspectMessage={onInspectMessage}
                              label=""
                            />
                            <select
                              aria-label={`Move ${task.title}`}
                              value={task.status}
                              onChange={(e) =>
                                onUpdateTask(task.id, { status: e.target.value as TaskStatus })
                              }
                              className="px-2 py-1 text-[11px] bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
