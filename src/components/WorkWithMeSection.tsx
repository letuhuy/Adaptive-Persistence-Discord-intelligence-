import React, { useRef, useState } from 'react';
import {
  Check,
  Clock,
  Edit3,
  EyeOff,
  FileText,
  History,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  ConfirmationStatus,
  OperatingMode,
  Participant,
  PreferenceAtom,
  PreferenceImportance,
  PreferenceKind,
  PreferenceValidity,
  SharingPermission,
  WorkWithMeProfile,
  WorkWithMeSectionKey,
  WorkWithMeTemplateData,
} from '../types/organization';
import { extractPreferencesDeterministic } from '../engine/advisorEngine';

interface WorkWithMeSectionProps {
  participant: Participant;
  profile: WorkWithMeProfile;
  atoms: PreferenceAtom[];
  operatingMode: OperatingMode;
  liveAiAvailable: boolean;
  onSaveProfile: (participantId: string, updated: WorkWithMeProfile, versionNote?: string) => void;
  onRestoreVersion: (participantId: string, versionId: string) => void;
  onUpsertPreferenceAtoms: (participantId: string, newOrUpdated: PreferenceAtom[]) => void;
  onUpdateAtom: (atomId: string, patch: Partial<PreferenceAtom>) => void;
  onDeleteAtom: (atomId: string) => void;
}

const SECTION_LABELS: Record<WorkWithMeSectionKey, string> = {
  communication: 'Communication preferences',
  task_management: 'Task management',
  collaboration: 'Collaboration',
  feedback: 'Feedback & disagreement',
  working_conditions: 'Working conditions & well-being',
  strengths_development: 'Strengths & development',
};

const KIND_LABELS: Record<PreferenceKind, string> = {
  preference: 'Preference',
  firm_boundary: 'Firm boundary',
  temporary_constraint: 'Temporary constraint',
  organizational_requirement: 'Org requirement',
  unconfirmed_ai_interpretation: 'Unconfirmed AI interpretation',
};

const SHARING_LABELS: Record<SharingPermission, string> = {
  private: 'Private (Owner only)',
  team_visible: 'Team-visible only',
  advisor_permitted: 'Team + Advisor permitted',
};

export const WorkWithMeSection: React.FC<WorkWithMeSectionProps> = ({
  participant,
  profile,
  atoms,
  operatingMode,
  liveAiAvailable,
  onSaveProfile,
  onRestoreVersion,
  onUpsertPreferenceAtoms,
  onUpdateAtom,
  onDeleteAtom,
}) => {
  const [subTab, setSubTab] = useState<'document' | 'questionnaire' | 'preferences' | 'history'>(
    'preferences'
  );
  const [draftTitle, setDraftTitle] = useState(profile.documentTitle);
  const [draftRawText, setDraftRawText] = useState(profile.rawDocumentText);
  const [draftPrivateNotes, setDraftPrivateNotes] = useState(profile.privateNotesText);
  const [draftTemplate, setDraftTemplate] = useState<WorkWithMeTemplateData>(
    profile.templateData ?? {}
  );
  const [tempActive, setTempActive] = useState(profile.temporaryStatus.active);
  const [tempLabel, setTempLabel] = useState(profile.temporaryStatus.statusLabel);
  const [tempNote, setTempNote] = useState(profile.temporaryStatus.availabilityNote);
  const [tempLoad, setTempLoad] = useState(profile.temporaryStatus.workloadAdjustment);
  const [tempExpires, setTempExpires] = useState(profile.temporaryStatus.expiresAt ?? '');
  const [editingTemp, setEditingTemp] = useState(false);

  const [isExtracting, setIsExtracting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Atom editing & creation
  const [editingAtomId, setEditingAtomId] = useState<string | null>(null);
  const [atomStatementDraft, setAtomStatementDraft] = useState('');
  const [atomContextDraft, setAtomContextDraft] = useState('');
  const [atomConditionsDraft, setAtomConditionsDraft] = useState('');
  const [atomKindDraft, setAtomKindDraft] = useState<PreferenceKind>('preference');
  const [atomImportanceDraft, setAtomImportanceDraft] = useState<PreferenceImportance>('medium');

  const [addingManualAtom, setAddingManualAtom] = useState(false);
  const [newAtomCategory, setNewAtomCategory] = useState<WorkWithMeSectionKey>('communication');
  const [newAtomKind, setNewAtomKind] = useState<PreferenceKind>('preference');
  const [newAtomImportance, setNewAtomImportance] = useState<PreferenceImportance>('medium');
  const [newAtomSharing, setNewAtomSharing] = useState<SharingPermission>('advisor_permitted');
  const [newAtomStatement, setNewAtomStatement] = useState('');
  const [newAtomConditions, setNewAtomConditions] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync draft local state when switching person
  React.useEffect(() => {
    setDraftTitle(profile.documentTitle);
    setDraftRawText(profile.rawDocumentText);
    setDraftPrivateNotes(profile.privateNotesText);
    setDraftTemplate(profile.templateData ?? {});
    setTempActive(profile.temporaryStatus.active);
    setTempLabel(profile.temporaryStatus.statusLabel);
    setTempNote(profile.temporaryStatus.availabilityNote);
    setTempLoad(profile.temporaryStatus.workloadAdjustment);
    setTempExpires(profile.temporaryStatus.expiresAt ?? '');
    setEditingTemp(false);
    setEditingAtomId(null);
    setStatusMessage(null);
    setErrorMessage(null);
  }, [participant.id, profile]);

  const unconfirmedCount = atoms.filter((a) => a.confirmationStatus === 'unconfirmed').length;
  const activeAtoms = atoms.filter((a) => a.confirmationStatus !== 'rejected');

  const handleSaveDocument = (note = 'Manual edit saved', inputMethod?: WorkWithMeProfile['inputMethod']) => {
    setErrorMessage(null);
    onSaveProfile(
      participant.id,
      {
        ...profile,
        documentTitle: draftTitle.trim() || `Work-with-Me — ${participant.name}`,
        rawDocumentText: draftRawText,
        privateNotesText: draftPrivateNotes,
        templateData: draftTemplate,
        inputMethod: inputMethod ?? profile.inputMethod,
        lastUpdatedAt: new Date().toISOString(),
      },
      note
    );
    setStatusMessage('Work-with-Me document saved and archived to version history.');
  };

  const handleSaveTempStatus = () => {
    onSaveProfile(participant.id, {
      ...profile,
      temporaryStatus: {
        active: tempActive,
        statusLabel: tempLabel.trim() || 'Normal availability',
        availabilityNote: tempNote.trim(),
        workloadAdjustment: tempLoad,
        updatedAt: new Date().toISOString(),
        expiresAt: tempExpires || undefined,
      },
      lastUpdatedAt: new Date().toISOString(),
    });
    setEditingTemp(false);
    setStatusMessage('Temporary availability and workload override updated.');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setIsUploading(true);

    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.txt') || lower.endsWith('.md')) {
        const text = await file.text();
        setDraftRawText(text);
        setDraftTitle(file.name.replace(/\.[^.]+$/, ''));
        onSaveProfile(
          participant.id,
          {
            ...profile,
            inputMethod: 'uploaded',
            uploadedFileName: file.name,
            documentTitle: file.name.replace(/\.[^.]+$/, ''),
            rawDocumentText: text,
            lastUpdatedAt: new Date().toISOString(),
          },
          `Uploaded ${file.name}`
        );
        setStatusMessage(`Loaded ${file.name}. Run "Extract preferences" below to review parsed items.`);
      } else {
        const arrayBuf = await file.arrayBuffer();
        const bytes = new Uint8Array(arrayBuf);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const fileBase64 = btoa(binary);

        const res = await fetch('/api/preferences/parse-file', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type,
            fileBase64,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not parse uploaded file.');
        }

        const extractedText = String(data.extractedText || '').trim();
        setDraftRawText(extractedText);
        setDraftTitle(file.name.replace(/\.[^.]+$/, ''));
        onSaveProfile(
          participant.id,
          {
            ...profile,
            inputMethod: 'uploaded',
            uploadedFileName: file.name,
            documentTitle: file.name.replace(/\.[^.]+$/, ''),
            rawDocumentText: extractedText,
            lastUpdatedAt: new Date().toISOString(),
          },
          `Uploaded & extracted ${file.name}`
        );
        setStatusMessage(`Parsed ${file.name} (${data.method}). Review or extract preferences now.`);
      }
      setSubTab('document');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExtractPreferences = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsExtracting(true);

    try {
      const currentProfileSnapshot: WorkWithMeProfile = {
        ...profile,
        documentTitle: draftTitle.trim() || profile.documentTitle,
        rawDocumentText: draftRawText,
        templateData: draftTemplate,
      };

      if (operatingMode === 'live' && liveAiAvailable) {
        // Strictly send ONLY non-private text (never privateNotesText)
        const res = await fetch('/api/preferences/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            documentTitle: currentProfileSnapshot.documentTitle,
            documentText: currentProfileSnapshot.rawDocumentText,
            templateData: currentProfileSnapshot.templateData,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gemini extraction failed.');

        const now = new Date().toISOString();
        const existingStatements = new Set(atoms.map((a) => a.statement.toLowerCase()));
        const perm =
          profile.defaultSharingPermission === 'private'
            ? 'team_visible'
            : profile.defaultSharingPermission;
        const candidates: PreferenceAtom[] = (data.atoms || [])
          .filter((item: { statement?: string }) => item.statement && !existingStatements.has(item.statement.toLowerCase()))
          .map((item: Record<string, string>, idx: number) => ({
            id: `PREF-${participant.id.toUpperCase()}-AI-${Date.now().toString(36).slice(-4)}-${idx + 1}`,
            participantId: participant.id,
            category: (item.category as WorkWithMeSectionKey) || 'communication',
            kind: 'unconfirmed_ai_interpretation',
            statement: String(item.statement),
            context: `${String(item.context || '')} (Suggested type: ${String(item.suggestedKind || 'preference').replace(/_/g, ' ')})`,
            importance: (item.importance as PreferenceImportance) || 'medium',
            conditions: String(item.conditions || ''),
            sourceDocumentTitle: currentProfileSnapshot.documentTitle,
            sourcePassage: String(item.sourcePassage || ''),
            createdAt: now,
            lastConfirmedAt: null,
            sharingPermission: perm,
            validity: item.suggestedKind === 'temporary_constraint' ? 'temporary' : 'active',
            confirmationStatus: 'unconfirmed',
          }));

        onUpsertPreferenceAtoms(participant.id, candidates);
        onSaveProfile(participant.id, {
          ...currentProfileSnapshot,
          aiExtractionMethod: 'gemini',
          aiExtractionRunAt: now,
        });
        setStatusMessage(
          `Extracted ${candidates.length} provisional preference interpretation(s) with Gemini. Review and confirm each item before it enters Advisor analysis.`
        );
      } else {
        const extracted = extractPreferencesDeterministic(currentProfileSnapshot);
        const existingStatements = new Set(atoms.map((a) => a.statement.toLowerCase()));
        const fresh = extracted.filter((e) => !existingStatements.has(e.statement.toLowerCase()));
        onUpsertPreferenceAtoms(participant.id, fresh);
        onSaveProfile(participant.id, {
          ...currentProfileSnapshot,
          aiExtractionMethod: 'deterministic',
          aiExtractionRunAt: new Date().toISOString(),
        });
        setStatusMessage(
          fresh.length > 0
            ? `Extracted ${fresh.length} provisional preference item(s) for review. Confirm, edit, or adjust sharing permissions below.`
            : 'No additional unextracted preferences found in the current draft text.'
        );
      }
      setSubTab('preferences');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Preference extraction failed.');
    } finally {
      setIsExtracting(false);
    }
  };

  const startEditAtom = (atom: PreferenceAtom) => {
    setEditingAtomId(atom.id);
    setAtomStatementDraft(atom.statement);
    setAtomContextDraft(atom.context);
    setAtomConditionsDraft(atom.conditions);
    setAtomKindDraft(
      atom.kind === 'unconfirmed_ai_interpretation' ? 'preference' : atom.kind
    );
    setAtomImportanceDraft(atom.importance);
  };

  const saveEditAtom = (atomId: string) => {
    if (!atomStatementDraft.trim()) return;
    onUpdateAtom(atomId, {
      statement: atomStatementDraft.trim(),
      context: atomContextDraft.trim(),
      conditions: atomConditionsDraft.trim(),
      kind: atomKindDraft,
      importance: atomImportanceDraft,
      confirmationStatus: 'edited',
      lastConfirmedAt: new Date().toISOString(),
    });
    setEditingAtomId(null);
  };

  const handleConfirmAtom = (atom: PreferenceAtom) => {
    const resolvedKind: PreferenceKind =
      atom.kind === 'unconfirmed_ai_interpretation'
        ? atom.statement.toLowerCase().includes('offline') ||
          atom.statement.toLowerCase().includes('never') ||
          atom.statement.toLowerCase().includes('firm boundary')
          ? 'firm_boundary'
          : 'preference'
        : atom.kind;
    onUpdateAtom(atom.id, {
      kind: resolvedKind,
      confirmationStatus: 'confirmed',
      lastConfirmedAt: new Date().toISOString(),
    });
  };

  const handleCreateManualAtom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAtomStatement.trim()) return;
    const now = new Date().toISOString();
    const atom: PreferenceAtom = {
      id: `PREF-${participant.id.toUpperCase()}-M-${Date.now().toString(36).slice(-4)}`,
      participantId: participant.id,
      category: newAtomCategory,
      kind: newAtomKind,
      statement: newAtomStatement.trim(),
      context: 'Added directly by profile owner.',
      importance: newAtomImportance,
      conditions: newAtomConditions.trim() || 'Always applicable unless updated',
      sourceDocumentTitle: profile.documentTitle,
      sourcePassage: newAtomStatement.trim(),
      createdAt: now,
      lastConfirmedAt: now,
      sharingPermission: newAtomSharing,
      validity: newAtomKind === 'temporary_constraint' ? 'temporary' : 'active',
      confirmationStatus: 'confirmed',
    };
    onUpsertPreferenceAtoms(participant.id, [atom]);
    setNewAtomStatement('');
    setNewAtomConditions('');
    setAddingManualAtom(false);
    setStatusMessage('New confirmed Preference Atom saved.');
  };

  const updateTemplateField = (
    section: keyof WorkWithMeTemplateData,
    field: string,
    value: string
  ) => {
    setDraftTemplate((prev) => ({
      ...prev,
      [section]: {
        ...(prev[section] ?? {}),
        [field]: value,
      },
    }));
  };

  return (
    <div className="p-6 space-y-6">
      {/* Voluntary Participation & Privacy Header */}
      <div className="p-4 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1C1917]">
            <Shield className="w-3.5 h-3.5 text-[#1B4332]" />
            <span>Voluntary Working Preferences & Privacy Control</span>
          </div>
          <p className="text-xs text-[#57534E] leading-relaxed max-w-2xl">
            All fields are optional. Do not disclose medical, mental health, or personality classifications.
            You control which preferences are private, team-visible, or permitted for Advisor impact estimates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-[#1C1917]">
            <input
              type="checkbox"
              checked={profile.enabled}
              onChange={(e) =>
                onSaveProfile(participant.id, {
                  ...profile,
                  enabled: e.target.checked,
                  lastUpdatedAt: new Date().toISOString(),
                })
              }
              className="accent-[#1B4332]"
            />
            <span>Share profile ({profile.enabled ? 'Active' : 'Paused'})</span>
          </label>
          <select
            aria-label="Default sharing permission"
            value={profile.defaultSharingPermission}
            onChange={(e) =>
              onSaveProfile(participant.id, {
                ...profile,
                defaultSharingPermission: e.target.value as SharingPermission,
              })
            }
            className="px-2.5 py-1 bg-white border border-[#E5DFD3] rounded-sm text-xs text-[#1C1917]"
          >
            <option value="advisor_permitted">Default: Team + Advisor</option>
            <option value="team_visible">Default: Team-visible only</option>
            <option value="private">Default: Private</option>
          </select>
        </div>
      </div>

      {/* Temporary Availability / Workload Override */}
      <div className="p-4 bg-white border border-[#E5DFD3] rounded-md space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <Clock className="w-3.5 h-3.5 text-[#92400E]" />
            <span className="font-semibold text-[#1C1917]">Temporary Availability & Workload</span>
            {profile.temporaryStatus.active && (
              <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#92400E] rounded-sm font-medium">
                {profile.temporaryStatus.workloadAdjustment.replace('_', ' ')}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEditingTemp((v) => !v)}
            className="text-xs font-medium text-[#1B4332] hover:underline cursor-pointer"
          >
            {editingTemp ? 'Close editor' : 'Update temporary status'}
          </button>
        </div>

        {!editingTemp ? (
          <div className="text-xs text-[#57534E]">
            <strong className="text-[#1C1917]">{profile.temporaryStatus.statusLabel}</strong>
            {profile.temporaryStatus.availabilityNote && (
              <span> — {profile.temporaryStatus.availabilityNote}</span>
            )}
            {profile.temporaryStatus.expiresAt && (
              <span className="font-mono text-[#78716C] ml-2">
                (Until {profile.temporaryStatus.expiresAt})
              </span>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#EAE4D9]">
            <label className="md:col-span-2 inline-flex items-center gap-2 text-[#1C1917] cursor-pointer">
              <input
                type="checkbox"
                checked={tempActive}
                onChange={(e) => setTempActive(e.target.checked)}
                className="accent-[#1B4332]"
              />
              <span>Highlight temporary capacity/schedule override to Advisor & team</span>
            </label>
            <input
              type="text"
              value={tempLabel}
              onChange={(e) => setTempLabel(e.target.value)}
              placeholder="Short temporary status (e.g. Heavy print deadline week)"
              className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
            />
            <select
              value={tempLoad}
              onChange={(e) =>
                setTempLoad(e.target.value as WorkWithMeProfile['temporaryStatus']['workloadAdjustment'])
              }
              className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
            >
              <option value="normal">Workload: Normal</option>
              <option value="high">Workload: High / Compressed</option>
              <option value="focus_only">Workload: Deep focus blocks only</option>
              <option value="reduced">Workload: Reduced capacity</option>
            </select>
            <input
              type="text"
              value={tempNote}
              onChange={(e) => setTempNote(e.target.value)}
              placeholder="Availability note (optional)"
              className="px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
            />
            <input
              type="date"
              value={tempExpires}
              onChange={(e) => setTempExpires(e.target.value)}
              aria-label="Temporary status expiration date"
              className="px-2.5 py-1.5 font-mono bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
            />
            <div className="md:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleSaveTempStatus}
                className="px-3 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-sm cursor-pointer"
              >
                Save temporary override
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sub-navigation within Work-with-Me */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE4D9] pb-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAE4D9]/60 rounded-md">
          {[
            { id: 'preferences', label: `Preference Atoms (${activeAtoms.length})`, badge: unconfirmedCount },
            { id: 'document', label: 'Document & Upload', badge: 0 },
            { id: 'questionnaire', label: 'Guided Questionnaire', badge: 0 },
            { id: 'history', label: `Versions (${profile.versions.length})`, badge: 0 },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                setSubTab(item.id as 'document' | 'questionnaire' | 'preferences' | 'history')
              }
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                subTab === item.id
                  ? 'bg-white text-[#1C1917]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <span>{item.label}</span>
              {item.badge > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] bg-[#FEF3C7] text-[#92400E] rounded-sm">
                  {item.badge} pending
                </span>
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExtractPreferences}
          disabled={isExtracting}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
        >
          {isExtracting ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          <span>
            {isExtracting
              ? 'Extracting…'
              : operatingMode === 'live' && liveAiAvailable
              ? 'Extract preferences with Gemini'
              : 'Extract preferences from profile'}
          </span>
        </button>
      </div>

      {statusMessage && (
        <div className="p-3 bg-[#ECFDF5] border border-[#1B4332]/25 rounded-sm text-xs text-[#14532D]">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="p-3 bg-[#FEE2E2]/60 border border-[#991B1B]/30 rounded-sm text-xs text-[#991B1B]">
          {errorMessage}
        </div>
      )}

      {/* TAB 1: PREFERENCE ATOMS & REVIEW */}
      {subTab === 'preferences' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="text-[#57534E]">
              Confirmed <strong>Advisor-permitted</strong> items guide Advisor trade-off estimates. Items marked{' '}
              <strong>Private</strong> or <strong>Unconfirmed</strong> are strictly excluded from Advisor analysis.
            </p>
            <button
              type="button"
              onClick={() => setAddingManualAtom((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1B4332] bg-[#F4EFE6] hover:bg-[#EAE4D9] rounded-sm cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add preference item</span>
            </button>
          </div>

          {addingManualAtom && (
            <form
              onSubmit={handleCreateManualAtom}
              className="p-4 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md space-y-3 text-xs"
            >
              <div className="font-semibold text-[#1C1917]">Add Confirmed Preference Atom</div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <select
                  value={newAtomCategory}
                  onChange={(e) => setNewAtomCategory(e.target.value as WorkWithMeSectionKey)}
                  className="px-2 py-1.5 bg-white border border-[#E5DFD3] rounded-sm"
                >
                  {Object.entries(SECTION_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <select
                  value={newAtomKind}
                  onChange={(e) => setNewAtomKind(e.target.value as PreferenceKind)}
                  className="px-2 py-1.5 bg-white border border-[#E5DFD3] rounded-sm"
                >
                  <option value="preference">Preference</option>
                  <option value="firm_boundary">Firm boundary</option>
                  <option value="temporary_constraint">Temporary constraint</option>
                  <option value="organizational_requirement">Org requirement</option>
                </select>
                <select
                  value={newAtomImportance}
                  onChange={(e) => setNewAtomImportance(e.target.value as PreferenceImportance)}
                  className="px-2 py-1.5 bg-white border border-[#E5DFD3] rounded-sm"
                >
                  <option value="low">Importance: Low</option>
                  <option value="medium">Importance: Medium</option>
                  <option value="high">Importance: High</option>
                  <option value="essential">Importance: Essential</option>
                </select>
                <select
                  value={newAtomSharing}
                  onChange={(e) => setNewAtomSharing(e.target.value as SharingPermission)}
                  className="px-2 py-1.5 bg-white border border-[#E5DFD3] rounded-sm"
                >
                  <option value="advisor_permitted">Team + Advisor</option>
                  <option value="team_visible">Team-visible only</option>
                  <option value="private">Private (Owner only)</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={newAtomStatement}
                onChange={(e) => setNewAtomStatement(e.target.value)}
                placeholder="State working preference or boundary clearly…"
                className="w-full px-3 py-1.5 bg-white border border-[#E5DFD3] rounded-sm"
              />
              <input
                type="text"
                value={newAtomConditions}
                onChange={(e) => setNewAtomConditions(e.target.value)}
                placeholder="Conditions / scope when this applies (optional)"
                className="w-full px-3 py-1.5 bg-white border border-[#E5DFD3] rounded-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddingManualAtom(false)}
                  className="px-2.5 py-1 text-[#57534E] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 font-medium text-[#FBF9F5] bg-[#1B4332] rounded-sm cursor-pointer"
                >
                  Save preference
                </button>
              </div>
            </form>
          )}

          {activeAtoms.length === 0 ? (
            <div className="p-6 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md text-center text-xs text-[#78716C]">
              No active preference items yet. Add one manually or extract from your Work-with-Me document.
            </div>
          ) : (
            <div className="space-y-3">
              {activeAtoms
                .slice()
                .sort((a, b) =>
                  a.confirmationStatus === 'unconfirmed' && b.confirmationStatus !== 'unconfirmed'
                    ? -1
                    : 0
                )
                .map((atom) => {
                  const isUnconfirmed = atom.confirmationStatus === 'unconfirmed';
                  const isEditing = editingAtomId === atom.id;
                  const isWithdrawn = atom.validity === 'withdrawn' || atom.validity === 'expired';
                  return (
                    <div
                      key={atom.id}
                      className={`p-4 border rounded-md space-y-2.5 text-xs ${
                        isUnconfirmed
                          ? 'bg-[#FFFBEB] border-[#D97706]/40'
                          : isWithdrawn
                          ? 'bg-[#F4EFE6]/40 border-[#E5DFD3] opacity-70'
                          : 'bg-white border-[#E5DFD3]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-[#78716C]">{atom.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#1C1917]">
                            {SECTION_LABELS[atom.category]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-sm font-medium ${
                              atom.kind === 'firm_boundary'
                                ? 'bg-[#FEE2E2] text-[#991B1B]'
                                : isUnconfirmed
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : atom.kind === 'temporary_constraint'
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : 'bg-[#F4EFE6] text-[#1C1917]'
                            }`}
                          >
                            {KIND_LABELS[atom.kind]}
                          </span>
                          <span className="text-[#78716C] capitalize">
                            ({atom.importance})
                          </span>
                          {isUnconfirmed && (
                            <span className="font-semibold text-[#92400E]">
                              Pending verification
                            </span>
                          )}
                          {isWithdrawn && (
                            <span className="font-semibold text-[#78716C]">
                              {atom.validity.toUpperCase()}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Sharing permission for ${atom.id}`}
                            value={atom.sharingPermission}
                            onChange={(e) =>
                              onUpdateAtom(atom.id, {
                                sharingPermission: e.target.value as SharingPermission,
                              })
                            }
                            className={`px-2 py-0.5 border rounded-sm text-[11px] ${
                              atom.sharingPermission === 'private'
                                ? 'bg-[#EAE4D9] border-[#78716C]/40 text-[#1C1917]'
                                : atom.sharingPermission === 'advisor_permitted'
                                ? 'bg-[#ECFDF5] border-[#1B4332]/30 text-[#14532D]'
                                : 'bg-white border-[#E5DFD3] text-[#57534E]'
                            }`}
                          >
                            {Object.entries(SHARING_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {!isEditing ? (
                        <>
                          <div className="text-sm text-[#1C1917] font-medium leading-snug">
                            {atom.sharingPermission === 'private' && (
                              <Lock className="w-3.5 h-3.5 inline mr-1.5 text-[#78716C]" />
                            )}
                            {atom.statement}
                          </div>
                          {atom.context && (
                            <p className="text-[#57534E]">{atom.context}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#78716C]">
                            <span>Conditions: {atom.conditions}</span>
                            <span>Source: {atom.sourceDocumentTitle}</span>
                            <span>
                              Status: <strong className="capitalize">{atom.confirmationStatus}</strong>
                            </span>
                          </div>
                          {atom.sourcePassage && (
                            <div className="p-2 bg-[#FBF9F5] border border-[#EAE4D9] rounded-sm text-[11px] text-[#57534E] italic">
                              “{atom.sourcePassage}”
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="space-y-2 pt-1">
                          <input
                            type="text"
                            value={atomStatementDraft}
                            onChange={(e) => setAtomStatementDraft(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm text-xs"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              value={atomKindDraft}
                              onChange={(e) => setAtomKindDraft(e.target.value as PreferenceKind)}
                              className="px-2 py-1 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
                            >
                              <option value="preference">Preference</option>
                              <option value="firm_boundary">Firm boundary</option>
                              <option value="temporary_constraint">Temporary constraint</option>
                              <option value="organizational_requirement">Organizational requirement</option>
                            </select>
                            <select
                              value={atomImportanceDraft}
                              onChange={(e) =>
                                setAtomImportanceDraft(e.target.value as PreferenceImportance)
                              }
                              className="px-2 py-1 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
                            >
                              <option value="low">Low</option>
                              <option value="medium">Medium</option>
                              <option value="high">High</option>
                              <option value="essential">Essential</option>
                            </select>
                          </div>
                          <input
                            type="text"
                            value={atomConditionsDraft}
                            onChange={(e) => setAtomConditionsDraft(e.target.value)}
                            placeholder="When/conditions applicable"
                            className="w-full px-2.5 py-1 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingAtomId(null)}
                              className="px-2 py-1 text-[#57534E] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEditAtom(atom.id)}
                              className="px-2.5 py-1 font-medium text-[#FBF9F5] bg-[#1B4332] rounded-sm cursor-pointer"
                            >
                              Save & confirm
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Controls footer */}
                      <div className="flex flex-wrap items-center gap-3 pt-1.5 border-t border-[#EAE4D9] text-[11px]">
                        {isUnconfirmed && (
                          <button
                            type="button"
                            onClick={() => handleConfirmAtom(atom)}
                            className="inline-flex items-center gap-1 font-medium text-[#14532D] hover:underline cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>Confirm accuracy</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEditAtom(atom)}
                          className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateAtom(atom.id, {
                              validity: (isWithdrawn ? 'active' : 'withdrawn') as PreferenceValidity,
                            })
                          }
                          className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                        >
                          <EyeOff className="w-3 h-3" />
                          <span>{isWithdrawn ? 'Restore' : 'Withdraw'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            isUnconfirmed
                              ? onUpdateAtom(atom.id, {
                                  confirmationStatus: 'rejected' as ConfirmationStatus,
                                })
                              : onDeleteAtom(atom.id)
                          }
                          className="inline-flex items-center gap-1 text-[#991B1B] hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{isUnconfirmed ? 'Reject interpretation' : 'Delete'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DOCUMENT & FILE UPLOAD */}
      {subTab === 'document' && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-medium text-[#1C1917]">Upload or paste a Work-with-Me document</span>
              <span className="text-[#78716C] ml-2">(.pdf, .docx, .txt, .md)</span>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                onChange={handleFileUpload}
                className="hidden"
                id={`wwm-upload-${participant.id}`}
              />
              <label
                htmlFor={`wwm-upload-${participant.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-[#1C1917] bg-[#F4EFE6] hover:bg-[#EAE4D9] border border-[#E5DFD3] rounded-sm cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isUploading ? 'Parsing file…' : 'Upload PDF / Word / Text'}</span>
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-medium text-[#57534E]">Document title</label>
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="w-full px-3 py-2 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm text-sm text-[#1C1917]"
            />
          </div>

          <div className="space-y-2">
            <label className="block font-medium text-[#57534E]">
              Work-with-Me document prose (write from scratch or paste document)
            </label>
            <textarea
              rows={11}
              value={draftRawText}
              onChange={(e) => setDraftRawText(e.target.value)}
              placeholder="Write or paste your working preferences, boundaries, communication style, and ideal collaboration rhythms…"
              className="w-full p-3 bg-[#FBF9F5] border border-[#E5DFD3] rounded-sm text-xs leading-relaxed text-[#1C1917]"
            />
          </div>

          <div className="p-3.5 bg-[#EAE4D9]/40 border border-[#D6CEBE] rounded-sm space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-[#1C1917]">
              <Lock className="w-3.5 h-3.5 text-[#57534E]" />
              <span>Private Notes (Owner Only — Never sent to AI Advisor or shown to colleagues)</span>
            </div>
            <textarea
              rows={2}
              value={draftPrivateNotes}
              onChange={(e) => setDraftPrivateNotes(e.target.value)}
              placeholder="Optional personal notes kept strictly private on this profile…"
              className="w-full p-2.5 bg-white border border-[#E5DFD3] rounded-sm text-xs text-[#1C1917]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => handleSaveDocument('Saved document edit')}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-md cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Save document & create version</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: OPTIONAL GUIDED QUESTIONNAIRE (ALL 6 SECTIONS) */}
      {subTab === 'questionnaire' && (
        <div className="space-y-5 text-xs">
          <p className="text-[#57534E]">
            Optional guided prompts covering communication, task management, collaboration, feedback,
            working conditions, and development. Leave any field blank.
          </p>

          {[
            {
              key: 'communication' as const,
              title: '1. Communication preferences',
              fields: [
                ['preferredChannels', 'Preferred communication channels'],
                ['preferredFrequency', 'Preferred frequency of communication'],
                ['conciseVsDetailed', 'Concise or detailed messages'],
                ['syncVsAsync', 'Synchronous vs asynchronous communication'],
                ['responseTimeExpectations', 'Expectations regarding response times'],
                ['directnessAndTone', 'Directness and tone preferences'],
              ],
            },
            {
              key: 'taskManagement' as const,
              title: '2. Task management',
              fields: [
                ['receivingAssignments', 'Preferred ways of receiving assignments'],
                ['contextAndExplanations', 'Need for context and explanations'],
                ['autonomyPreference', 'Preferred amount of autonomy'],
                ['deadlinePreferences', 'Preferences regarding deadlines'],
                ['advanceNoticeRequirements', 'Advance notice requirements'],
                ['prioritizationMethods', 'Preferred methods of prioritizing work'],
              ],
            },
            {
              key: 'collaboration' as const,
              title: '3. Collaboration',
              fields: [
                ['independentVsCollaborative', 'Independent vs collaborative work'],
                ['meetingFormats', 'Preferred meeting formats'],
                ['brainstormingAndDecisions', 'Approaches to brainstorming & decisions'],
                ['delegationPreferences', 'Preferences regarding delegation'],
                ['preferredFeedbackMechanisms', 'Preferred collaboration feedback loops'],
              ],
            },
            {
              key: 'feedback' as const,
              title: '4. Feedback and disagreement',
              fields: [
                ['receivingConstructiveCriticism', 'Receiving constructive criticism'],
                ['publicVsPrivate', 'Public vs private feedback preference'],
                ['resolvingDisagreements', 'Approaches to resolving disagreements'],
                ['raisingConcerns', 'Preferred ways of raising concerns'],
                ['maintainingTrust', 'Practices that help maintain trust'],
              ],
            },
            {
              key: 'workingConditions' as const,
              title: '5. Working conditions and well-being',
              fields: [
                ['workingHoursAndAvailability', 'Working hours and availability'],
                ['eveningsAndWeekends', 'Boundaries around evenings & weekends'],
                ['concentrationConditions', 'Conditions that support concentration'],
                ['stressSources', 'Sources of unnecessary workplace stress'],
                ['interruptionPreferences', 'Preferences regarding interruptions'],
                ['workloadManagement', 'Workload management preferences'],
                ['motivationAndEngagement', 'Conditions supporting motivation & engagement'],
              ],
            },
            {
              key: 'strengthsDevelopment' as const,
              title: '6. Strengths and development',
              fields: [
                ['preferredWorkTypes', 'Preferred types of work'],
                ['skillsAndInterests', 'Skills and interests'],
                ['welcomedSupportAreas', 'Areas where support is welcomed'],
                ['developmentGoals', 'Professional development goals'],
                ['desiredResponsibilities', 'Responsibilities you would like to take on'],
              ],
            },
          ].map((sec) => {
            const secData = (draftTemplate[sec.key] ?? {}) as Record<string, string | undefined>;
            return (
              <div key={sec.key} className="p-4 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md space-y-3">
                <div className="font-serif text-sm font-medium text-[#1C1917]">{sec.title}</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {sec.fields.map(([fieldKey, label]) => (
                    <div key={fieldKey} className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#57534E]">{label}</label>
                      <input
                        type="text"
                        value={secData[fieldKey] ?? ''}
                        onChange={(e) => updateTemplateField(sec.key, fieldKey, e.target.value)}
                        placeholder="Optional…"
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E5DFD3] rounded-sm text-xs text-[#1C1917]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => handleSaveDocument('Updated guided questionnaire', 'questionnaire')}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-medium text-[#FBF9F5] bg-[#1B4332] hover:bg-[#14532D] rounded-md cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Save questionnaire responses</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: VERSION HISTORY */}
      {subTab === 'history' && (
        <div className="space-y-3 text-xs">
          {profile.versions.length === 0 ? (
            <div className="p-6 bg-[#FBF9F5] border border-[#E5DFD3] rounded-md text-center text-[#78716C]">
              No earlier saved versions yet. Saving edits automatically appends a restore snapshot here.
            </div>
          ) : (
            profile.versions
              .slice()
              .reverse()
              .map((ver) => (
                <div
                  key={ver.id}
                  className="p-4 bg-white border border-[#E5DFD3] rounded-md space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <History className="w-3.5 h-3.5 text-[#78716C]" />
                      <span className="font-mono text-[#1C1917]">v{ver.versionNumber}</span>
                      <span className="text-[#57534E]">{ver.note}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[11px] text-[#78716C]">
                        {ver.timestamp.slice(0, 16).replace('T', ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreVersion(participant.id, ver.id);
                          setStatusMessage(`Restored version v${ver.versionNumber}.`);
                        }}
                        className="font-medium text-[#1B4332] hover:underline cursor-pointer"
                      >
                        Restore
                      </button>
                    </div>
                  </div>
                  <p className="text-[#57534E] whitespace-pre-line line-clamp-3">
                    {ver.rawDocumentText}
                  </p>
                </div>
              ))
          )}
        </div>
      )}
    </div>
  );
};
