import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Plus,
  Calendar,
} from 'lucide-react';
import {
  OperatingMode,
  OrganizationState,
  OrgTask,
  PreferenceAtom,
  TaskComment,
  TaskSubtask,
  WorkWithMeProfile,
} from '../types/organization';
import { EvidenceLinks } from './EvidenceLinks';
import { isTaskEffectivelyBlocked } from '../engine/diagnosticEngine';
import { WorkWithMeSection } from './WorkWithMeSection';

interface PeopleViewProps {
  state: OrganizationState;
  operatingMode: OperatingMode;
  liveAiAvailable: boolean;
  onUpdateTask: (taskId: string, patch: Partial<OrgTask>) => void;
  onAddTask: (
    personId: string,
    projectId: string,
    title: string,
    description: string,
    deadline: string
  ) => void;
  onSaveWorkWithMeProfile: (
    participantId: string,
    updated: WorkWithMeProfile,
    versionNote?: string
  ) => void;
  onRestoreWorkWithMeVersion: (participantId: string, versionId: string) => void;
  onUpsertPreferenceAtoms: (participantId: string, atoms: PreferenceAtom[]) => void;
  onUpdatePreferenceAtom: (atomId: string, patch: Partial<PreferenceAtom>) => void;
  onDeletePreferenceAtom: (atomId: string) => void;
  onInspectMessage: (messageId: string) => void;
}

function isDerivedSubtaskId(id: string): boolean {
  return id.includes('_sub_res_') || id.includes('_sub_dep_') || id.includes('_sub_app');
}

function getDerivedSubtasks(task: OrgTask, state: OrganizationState): TaskSubtask[] {
  const savedMap = new Map((task.subtasks ?? []).map((s) => [s.id, s.completed]));
  const derived: TaskSubtask[] = [];

  task.missingResources.forEach((res, idx) => {
    const id = `${task.id}_sub_res_${idx}`;
    derived.push({
      id,
      title: `Acquire: ${res}`,
      completed: task.status === 'completed' || (savedMap.get(id) ?? false),
    });
  });

  task.blockedByTaskIds.forEach((depId, idx) => {
    const depTask = state.tasks.find((x) => x.id === depId);
    if (depTask) {
      const id = `${task.id}_sub_dep_${idx}`;
      derived.push({
        id,
        title: `Wait for: ${depTask.title}`,
        completed: depTask.status === 'completed' || task.status === 'completed' || (savedMap.get(id) ?? false),
      });
    }
  });

  if (task.approvalRequiredById && task.approvalRequiredById !== task.confirmedOwnerId) {
    const approver =
      state.participants.find((p) => p.id === task.approvalRequiredById)?.shortName ??
      task.approvalRequiredById;
    const id = `${task.id}_sub_app_${task.approvalRequiredById}`;
    derived.push({
      id,
      title: `Obtain sign-off from ${approver}`,
      completed:
        task.status === 'completed' ||
        (savedMap.get(id) ?? savedMap.get(`${task.id}_sub_app`) ?? false),
    });
  }

  const customSubtasks = (task.subtasks ?? []).filter((s) => !isDerivedSubtaskId(s.id));
  return [...derived, ...customSubtasks];
}

export const PeopleView: React.FC<PeopleViewProps> = ({
  state,
  operatingMode,
  liveAiAvailable,
  onUpdateTask,
  onAddTask,
  onSaveWorkWithMeProfile,
  onRestoreWorkWithMeVersion,
  onUpsertPreferenceAtoms,
  onUpdatePreferenceAtom,
  onDeletePreferenceAtom,
  onInspectMessage,
}) => {
  const [selectedListId, setSelectedListId] = useState<string>(
    state.participants[0]?.id ?? 'sam'
  );
  const [personTab, setPersonTab] = useState<'tasks' | 'work_with_me'>('tasks');
  const [showCompleted, setShowCompleted] = useState<boolean>(false);
  const [showGovernance, setShowGovernance] = useState<boolean>(false);

  // Add task form state
  const [addingTask, setAddingTask] = useState<boolean>(false);
  const [newTaskTitle, setNewTaskTitle] = useState<string>('');
  const [newTaskDesc, setNewTaskDesc] = useState<string>('');
  const [newTaskProject, setNewTaskProject] = useState<string>(
    state.projects[0]?.id ?? 'proj_issue14'
  );
  const [newTaskDate, setNewTaskDate] = useState<string>('');

  // Per-task inline inputs for subtasks & comments
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});

  const selectedPerson =
    selectedListId === 'unassigned'
      ? null
      : state.participants.find((p) => p.id === selectedListId) ?? state.participants[0];

  const selectedProfile = selectedPerson
    ? state.workWithMeProfiles.find((p) => p.participantId === selectedPerson.id)
    : undefined;

  const selectedPersonAtoms = selectedPerson
    ? state.preferenceAtoms.filter((a) => a.participantId === selectedPerson.id)
    : [];

  const pendingPrefsCount = selectedPersonAtoms.filter(
    (a) => a.confirmationStatus === 'unconfirmed'
  ).length;

  const getTasksForList = (listId: string) => {
    if (listId === 'unassigned') {
      return state.tasks.filter(
        (t) => !t.confirmedOwnerId || t.ownershipType !== 'accepted_commitment'
      );
    }
    return state.tasks.filter(
      (t) => t.confirmedOwnerId === listId || (!t.confirmedOwnerId && t.proposedOwnerId === listId)
    );
  };

  const listTasks = getTasksForList(selectedListId);
  const openTasks = listTasks
    .filter((t) => t.status !== 'completed')
    .sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'));
  const completedTasks = listTasks.filter((t) => t.status === 'completed');

  const handleToggleTaskDone = (task: OrgTask) => {
    if (task.status === 'completed') {
      const hasIncompleteDep = task.blockedByTaskIds.some((bid) => {
        const dep = state.tasks.find((x) => x.id === bid);
        return dep ? dep.status !== 'completed' : false;
      });
      const nextStatus =
        !task.confirmedOwnerId || task.ownershipType === 'unclaimed_request'
          ? 'requested'
          : hasIncompleteDep || task.missingResources.length > 0
          ? 'blocked'
          : 'in_progress';
      onUpdateTask(task.id, { status: nextStatus });
    } else {
      onUpdateTask(task.id, { status: 'completed' });
    }
  };

  const handleToggleSubtask = (task: OrgTask, subtaskId: string) => {
    const current = getDerivedSubtasks(task, state);
    const updated = current.map((s) =>
      s.id === subtaskId ? { ...s, completed: !s.completed } : s
    );
    onUpdateTask(task.id, { subtasks: updated });
  };

  const handleAddSubtask = (task: OrgTask) => {
    const text = (subtaskDrafts[task.id] ?? '').trim();
    if (!text) return;
    const current = getDerivedSubtasks(task, state);
    const updated: TaskSubtask[] = [
      ...current,
      { id: `${task.id}_sub_${Date.now()}`, title: text, completed: false },
    ];
    onUpdateTask(task.id, { subtasks: updated });
    setSubtaskDrafts((prev) => ({ ...prev, [task.id]: '' }));
  };

  const handleAddComment = (task: OrgTask) => {
    const text = (commentDrafts[task.id] ?? '').trim();
    if (!text) return;
    const current: TaskComment[] = task.comments ?? [];
    const updated: TaskComment[] = [
      ...current,
      {
        id: `cmt_${Date.now()}`,
        authorName: selectedPerson?.shortName ?? 'Team Note',
        text,
        createdAt: 'Just now',
      },
    ];
    onUpdateTask(task.id, { comments: updated });
    setCommentDrafts((prev) => ({ ...prev, [task.id]: '' }));
    setExpandedComments((prev) => ({ ...prev, [task.id]: true }));
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !selectedPerson) return;
    onAddTask(
      selectedPerson.id,
      newTaskProject,
      newTaskTitle.trim(),
      newTaskDesc.trim() || 'Added in People task list.',
      newTaskDate
    );
    setNewTaskTitle('');
    setNewTaskDesc('');
    setNewTaskDate('');
    setAddingTask(false);
  };

  const renderTaskRow = (task: OrgTask, isCompleted: boolean) => {
    const subtasks = getDerivedSubtasks(task, state);
    const comments = task.comments ?? [];
    const isCommentsOpen = expandedComments[task.id] ?? comments.length > 0;
    const projectTitle = state.projects.find((p) => p.id === task.projectId)?.name;

    return (
      <div
        key={task.id}
        className="py-4 px-5 hover:bg-[#FBF9F5]/80 transition-colors space-y-2.5"
      >
        {/* Main Task Row */}
        <div className="flex items-start gap-3.5">
          <button
            type="button"
            onClick={() => handleToggleTaskDone(task)}
            aria-label={isCompleted ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
            className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isCompleted
                ? 'bg-[#1B4332] border-[#1B4332] text-[#FBF9F5]'
                : 'border-[#78716C] hover:border-[#1B4332] bg-white'
            }`}
          >
            {isCompleted && <Check className="w-3 h-3 stroke-[2.5]" />}
          </button>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div
                className={`text-sm font-medium leading-snug ${
                  isCompleted ? 'line-through text-[#78716C]' : 'text-[#1C1917]'
                }`}
              >
                {task.title}
              </div>

              <div className="flex items-center gap-2.5 text-xs shrink-0">
                {task.deadline && (
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-[11px] tabular-nums ${
                      isTaskEffectivelyBlocked(task, state.tasks) && !isCompleted
                        ? 'text-[#991B1B]'
                        : 'text-[#57534E]'
                    }`}
                  >
                    <Calendar className="w-3 h-3" />
                    <span>{task.deadline}</span>
                  </span>
                )}
                {isTaskEffectivelyBlocked(task, state.tasks) && !isCompleted && (
                  <span className="text-[11px] font-medium text-[#991B1B]">Blocked</span>
                )}
                {(!task.confirmedOwnerId || task.ownershipType !== 'accepted_commitment') && (
                  <span className="text-[11px] font-medium text-[#92400E]">
                    {task.proposedOwnerId && !task.confirmedOwnerId ? 'Proposed only' : 'Unconfirmed'}
                  </span>
                )}
              </div>
            </div>

            {/* Simple 1-line Description */}
            <p className="text-xs text-[#57534E] leading-relaxed">
              {task.description}
            </p>

            {/* Quiet metadata row */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-[#78716C]">
              {projectTitle && <span>{projectTitle}</span>}
              {task.sourceMessageIds.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <EvidenceLinks
                    messageIds={task.sourceMessageIds.slice(0, 3)}
                    onInspectMessage={onInspectMessage}
                    label=""
                  />
                </>
              )}
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() =>
                  setExpandedComments((prev) => ({
                    ...prev,
                    [task.id]: !isCommentsOpen,
                  }))
                }
                className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#1B4332] cursor-pointer"
              >
                <MessageSquare className="w-3 h-3" />
                <span>
                  {comments.length > 0 ? `${comments.length} comment${comments.length > 1 ? 's' : ''}` : 'Comment'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Sub-tasks (indented Google Tasks style) */}
        <div className="pl-8 space-y-1.5">
          {subtasks.map((sub) => (
            <div key={sub.id} className="flex items-center gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => handleToggleSubtask(task, sub.id)}
                aria-label={`Toggle subtask ${sub.title}`}
                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  sub.completed
                    ? 'bg-[#1B4332] border-[#1B4332] text-[#FBF9F5]'
                    : 'border-[#A8A29E] hover:border-[#1B4332] bg-white'
                }`}
              >
                {sub.completed && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
              </button>
              <span
                className={
                  sub.completed ? 'line-through text-[#78716C]' : 'text-[#57534E]'
                }
              >
                {sub.title}
              </span>
            </div>
          ))}

          {/* Add subtask input */}
          {!isCompleted && (
            <div className="flex items-center gap-2 pt-0.5">
              <Plus className="w-3.5 h-3.5 text-[#A8A29E] shrink-0" />
              <input
                type="text"
                value={subtaskDrafts[task.id] ?? ''}
                onChange={(e) =>
                  setSubtaskDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubtask(task);
                  }
                }}
                placeholder="Add a subtask…"
                className="flex-1 text-xs bg-transparent text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none py-0.5"
              />
              {(subtaskDrafts[task.id] ?? '').trim() && (
                <button
                  type="button"
                  onClick={() => handleAddSubtask(task)}
                  className="text-[11px] font-medium text-[#1B4332] hover:underline cursor-pointer"
                >
                  Add
                </button>
              )}
            </div>
          )}
        </div>

        {/* Comments Field */}
        {isCommentsOpen && (
          <div className="pl-8 pt-1 space-y-2">
            {comments.length > 0 && (
              <div className="space-y-1.5 border-l border-[#E5DFD3] pl-3">
                {comments.map((c) => (
                  <div key={c.id} className="text-xs text-[#57534E]">
                    <span className="font-medium text-[#1C1917]">{c.authorName}: </span>
                    <span>{c.text}</span>
                    <span className="text-[11px] text-[#A8A29E] ml-2">{c.createdAt}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={commentDrafts[task.id] ?? ''}
                onChange={(e) =>
                  setCommentDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddComment(task);
                  }
                }}
                placeholder="Add a comment…"
                className="flex-1 px-2.5 py-1.5 text-xs bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm focus:outline-none focus:border-[#1B4332]"
              />
              <button
                type="button"
                onClick={() => handleAddComment(task)}
                disabled={!(commentDrafts[task.id] ?? '').trim()}
                className="px-2.5 py-1.5 text-xs font-medium text-[#1B4332] hover:bg-[#F4EFE6] disabled:opacity-40 rounded-sm cursor-pointer"
              >
                Post
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const unassignedOpenCount = state.tasks.filter(
    (t) =>
      t.status !== 'completed' &&
      (!t.confirmedOwnerId || t.ownershipType !== 'accepted_commitment')
  ).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Google Tasks List Switcher */}
      <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-[#E5DFD3] rounded-lg p-3 space-y-1">
        <div className="px-3 py-2 text-xs font-medium text-[#78716C]">
          People Lists
        </div>
        {state.participants.map((person) => {
          const personOpenCount = getTasksForList(person.id).filter(
            (t) => t.status !== 'completed'
          ).length;
          const active = selectedListId === person.id;
          return (
            <button
              key={person.id}
              type="button"
              onClick={() => {
                setSelectedListId(person.id);
                setAddingTask(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1B4332] text-[#FBF9F5]'
                  : 'text-[#1C1917] hover:bg-[#F4EFE6]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-medium text-[#FBF9F5] shrink-0"
                  style={{
                    backgroundColor: active ? 'rgba(255,255,255,0.2)' : person.avatarColor,
                  }}
                >
                  {person.initials}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{person.name}</div>
                  <div
                    className={`text-[11px] truncate ${
                      active ? 'text-[#FBF9F5]/80' : 'text-[#78716C]'
                    }`}
                  >
                    {person.role}
                  </div>
                </div>
              </div>
              <span
                className={`font-mono text-xs tabular-nums shrink-0 ${
                  active ? 'text-[#FBF9F5]' : 'text-[#78716C]'
                }`}
              >
                {personOpenCount}
              </span>
            </button>
          );
        })}

        <div className="pt-2 mt-2 border-t border-[#EAE4D9]">
          <button
            type="button"
            onClick={() => {
              setSelectedListId('unassigned');
              setAddingTask(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs transition-colors cursor-pointer ${
              selectedListId === 'unassigned'
                ? 'bg-[#92400E] text-[#FBF9F5]'
                : 'text-[#92400E] hover:bg-[#FEF3C7]/50'
            }`}
          >
            <span className="font-medium">Unconfirmed / Unclaimed</span>
            <span className="font-mono tabular-nums">{unassignedOpenCount}</span>
          </button>
        </div>
      </aside>

      {/* Main Google Tasks + Work-with-Me Card */}
      <section className="lg:col-span-8 xl:col-span-9 max-w-4xl w-full bg-white border border-[#E5DFD3] rounded-lg overflow-hidden">
        {/* List Header */}
        <div className="px-6 py-5 border-b border-[#EAE4D9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-xl font-normal text-[#1C1917]">
              {selectedPerson ? selectedPerson.name : 'Unconfirmed & Unclaimed Requests'}
            </h1>
            <p className="text-xs text-[#78716C] mt-0.5">
              {selectedPerson
                ? `${selectedPerson.role} · ${openTasks.length} open · ${completedTasks.length} completed`
                : `${openTasks.length} tasks awaiting confirmed ownership`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {selectedPerson && (
              <div className="inline-flex items-center p-0.5 bg-[#EAE4D9]/70 rounded-md">
                <button
                  type="button"
                  onClick={() => setPersonTab('tasks')}
                  className={`px-3 py-1 text-xs font-medium rounded-sm cursor-pointer transition-colors ${
                    personTab === 'tasks'
                      ? 'bg-white text-[#1C1917]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  Tasks ({openTasks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPersonTab('work_with_me')}
                  className={`px-3 py-1 text-xs font-medium rounded-sm cursor-pointer transition-colors flex items-center gap-1.5 ${
                    personTab === 'work_with_me'
                      ? 'bg-white text-[#1C1917]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <span>Work-with-Me</span>
                  {pendingPrefsCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] bg-[#FEF3C7] text-[#92400E] rounded-sm">
                      {pendingPrefsCount}
                    </span>
                  )}
                </button>
              </div>
            )}
            {selectedPerson && personTab === 'tasks' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowGovernance((v) => !v)}
                  className="text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  {showGovernance ? 'Hide role notes' : 'Role & approvals'}
                </button>
                <button
                  type="button"
                  onClick={() => setAddingTask((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#1B4332] bg-[#F4EFE6] hover:bg-[#EAE4D9] rounded-full transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add a task</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Work-with-Me Profile Sub-view */}
        {selectedPerson && personTab === 'work_with_me' && selectedProfile ? (
          <WorkWithMeSection
            participant={selectedPerson}
            profile={selectedProfile}
            atoms={selectedPersonAtoms}
            operatingMode={operatingMode}
            liveAiAvailable={liveAiAvailable}
            onSaveProfile={onSaveWorkWithMeProfile}
            onRestoreVersion={onRestoreWorkWithMeVersion}
            onUpsertPreferenceAtoms={onUpsertPreferenceAtoms}
            onUpdateAtom={onUpdatePreferenceAtom}
            onDeleteAtom={onDeletePreferenceAtom}
          />
        ) : (
          <>
            {/* Optional Clean Role & Approvals Drawer */}
            {selectedPerson && showGovernance && (
              <div className="px-6 py-3.5 bg-[#FBF9F5] border-b border-[#EAE4D9] text-xs text-[#57534E] space-y-1">
                <div className="font-medium text-[#1C1917]">Governance & approval responsibilities</div>
                {selectedPerson.governanceResponsibilities.map((g, i) => (
                  <div key={i}>• {g}</div>
                ))}
              </div>
            )}

            {/* Inline Add Task Composer */}
            {addingTask && selectedPerson && (
              <form
                onSubmit={handleCreateTask}
                className="px-6 py-4 bg-[#FBF9F5] border-b border-[#EAE4D9] space-y-3"
              >
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder={`New task for ${selectedPerson.shortName}…`}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E5DFD3] rounded-md focus:outline-none focus:border-[#1B4332]"
                />
                <input
                  type="text"
                  value={newTaskDesc}
                  onChange={(e) => setNewTaskDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-[#E5DFD3] rounded-md focus:outline-none focus:border-[#1B4332]"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={newTaskProject}
                      onChange={(e) => setNewTaskProject(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-white border border-[#E5DFD3] rounded-md"
                    >
                      {state.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={newTaskDate}
                      onChange={(e) => setNewTaskDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E5DFD3] rounded-md"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingTask(false)}
                      className="px-3 py-1.5 text-xs text-[#57534E] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-md cursor-pointer"
                    >
                      Save task
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Active Tasks */}
            <div className="divide-y divide-[#EAE4D9]">
              {openTasks.length === 0 ? (
                <div className="py-10 px-6 text-center text-xs text-[#78716C]">
                  All tasks in this list are completed.
                </div>
              ) : (
                openTasks.map((task) => renderTaskRow(task, false))
              )}
            </div>

            {/* Collapsible Completed Section (Google Tasks style) */}
            {completedTasks.length > 0 && (
              <div className="border-t border-[#E5DFD3]">
                <button
                  type="button"
                  onClick={() => setShowCompleted((v) => !v)}
                  className="w-full px-5 py-3 flex items-center gap-2 text-xs font-medium text-[#57534E] hover:bg-[#FBF9F5] transition-colors cursor-pointer"
                >
                  {showCompleted ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                  <span>Completed ({completedTasks.length})</span>
                </button>
                {showCompleted && (
                  <div className="divide-y divide-[#EAE4D9] border-t border-[#EAE4D9]">
                    {completedTasks.map((task) => renderTaskRow(task, true))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
