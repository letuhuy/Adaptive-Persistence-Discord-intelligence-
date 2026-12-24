import React, { useEffect } from 'react';
import { X, Download } from 'lucide-react';
import { OrganizationState } from '../types/organization';
import { getTeamVisiblePreferences } from '../engine/advisorEngine';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: OrganizationState;
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function toCsvRow(values: (string | number | null | undefined)[]): string {
  return values
    .map((v) => {
      const s = v === null || v === undefined ? '' : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    })
    .join(',');
}

export const ExportModal: React.FC<ExportModalProps> = ({ isOpen, onClose, state }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const exportTasksCsv = () => {
    const header = toCsvRow([
      'ID',
      'Project',
      'Title',
      'Status',
      'Ownership Type',
      'Requester',
      'Proposed Owner',
      'Confirmed Owner',
      'Deadline',
      'Blocked Reason',
      'Source Messages',
    ]);
    const rows = state.tasks.map((t) =>
      toCsvRow([
        t.id,
        state.projects.find((p) => p.id === t.projectId)?.name ?? t.projectId,
        t.title,
        t.status,
        t.ownershipType,
        t.requesterId,
        t.proposedOwnerId,
        t.confirmedOwnerId,
        t.deadline,
        t.blockedReason,
        t.sourceMessageIds.join('; '),
      ])
    );
    downloadFile('analogue-tasks.csv', [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
  };

  const exportTasksJson = () => {
    downloadFile('analogue-tasks.json', JSON.stringify(state.tasks, null, 2), 'application/json');
  };

  const exportDecisionsJson = () => {
    downloadFile('analogue-decisions.json', JSON.stringify(state.decisions, null, 2), 'application/json');
  };

  const exportAtomsJson = () => {
    downloadFile('analogue-semantic-atoms.json', JSON.stringify(state.atoms, null, 2), 'application/json');
  };

  const exportGraphJson = () => {
    downloadFile(
      'analogue-relational-graph.json',
      JSON.stringify({ nodes: state.nodes, edges: state.edges }, null, 2),
      'application/json'
    );
  };

  const shareablePrefs = getTeamVisiblePreferences(state.preferenceAtoms);

  const exportPreferencesJson = () => {
    downloadFile(
      'analogue-preferences-shared.json',
      JSON.stringify(shareablePrefs, null, 2),
      'application/json'
    );
  };

  const shareableMediationAtoms = state.participantMediationAtoms.filter(
    (a) => a.confirmedByParticipant && a.sharingPermission === 'shared_with_alignment'
  );

  const exportConflictsJson = () => {
    downloadFile(
      'analogue-conflict-assessments-shared.json',
      JSON.stringify(
        {
          conflicts: state.conflicts,
          conflictAtoms: state.conflictAtoms,
          sharedMediationAtoms: shareableMediationAtoms,
          privacyNotice:
            'Private participant reflections and unshared reflection atoms are strictly excluded from all exports.',
        },
        null,
        2
      ),
      'application/json'
    );
  };

  const exportItems = [
    {
      title: 'Tasks & Commitments',
      count: `${state.tasks.length} items`,
      description: 'Includes requester vs owner distinction, deadline history, blockages, and source message IDs.',
      actions: [
        { label: 'Export JSON', onClick: exportTasksJson },
        { label: 'Export CSV', onClick: exportTasksCsv },
      ],
    },
    {
      title: 'Decisions & Institutional Memory',
      count: `${state.decisions.length} records`,
      description: 'Accepted decisions, unresolved proposals, governance rules, and revision history.',
      actions: [{ label: 'Export JSON', onClick: exportDecisionsJson }],
    },
    {
      title: 'Semantic Organizational Atoms',
      count: `${state.atoms.length} atoms`,
      description: 'Extracted goals, commitments, requests, dependencies, rules, resources, and problems.',
      actions: [{ label: 'Export JSON', onClick: exportAtomsJson }],
    },
    {
      title: 'Shared Preference Atoms',
      count: `${shareablePrefs.length} items`,
      description: 'Non-private Work-with-Me preferences & boundaries (strictly excludes private notes & items).',
      actions: [{ label: 'Export JSON', onClick: exportPreferencesJson }],
    },
    {
      title: 'Conflict Assessments & Atoms',
      count: `${state.conflicts.length} situations · ${state.conflictAtoms.length} atoms`,
      description: 'Situational assessments, Conflict Atoms, and explicitly shared items (strictly excludes private reflections).',
      actions: [{ label: 'Export JSON', onClick: exportConflictsJson }],
    },
    {
      title: 'Organizational Relational Graph',
      count: `${state.nodes.length} nodes · ${state.edges.length} edges`,
      description: 'Full network representation with explicit vs inferred markers and bottleneck annotations.',
      actions: [{ label: 'Export JSON', onClick: exportGraphJson }],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/25 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Export organizational data"
    >
      <div
        className="w-full max-w-xl bg-[#FBF9F5] border border-[#E5DFD3] rounded-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between pb-4 border-b border-[#E5DFD3]">
          <div>
            <h2 className="font-serif text-xl font-medium text-[#1C1917]">
              Export Organizational Intelligence
            </h2>
            <p className="text-xs text-[#57534E] mt-1">
              Download structured artifacts grounded in source Discord evidence.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#57534E] hover:text-[#1C1917] rounded-md hover:bg-[#F4EFE6] cursor-pointer"
            aria-label="Close export modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-[#E5DFD3] mt-2">
          {exportItems.map((item) => (
            <div key={item.title} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-sans text-sm font-semibold text-[#1C1917]">
                    {item.title}
                  </h3>
                  <span className="text-xs text-[#78716C] tabular-nums">· {item.count}</span>
                </div>
                <p className="text-xs text-[#57534E] mt-1">{item.description}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {item.actions.map((act) => (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.onClick}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-white border border-[#E5DFD3] hover:border-[#1B4332] hover:text-[#1B4332] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{act.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
