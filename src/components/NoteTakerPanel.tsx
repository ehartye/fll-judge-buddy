import { useEffect, useRef, useState } from 'react';
import { CORE_VALUES_PILLARS, RUBRIC_CRITERIA } from '../data/bioglowSeason';
import type { TeamNotesRecord } from '../types/judging';
import {
  buildExportFilename,
  exportTeamAsJson,
  exportTeamAsMarkdown,
  exportTeamAsText,
  triggerFileDownload,
} from '../utils/exportNotes';
import type { TeamMetaField, TeamNoteSectionKey } from '../hooks/useTeamSessions';
import type { CloudStatus } from '../hooks/useCloudSync';
import { errorCode, isArtifactRuntime, useCapability } from '../platform/claudeRuntime';
import { FeedbackDraftAssist } from './FeedbackDraftAssist';

interface NoteTakerPanelProps {
  teams: TeamNotesRecord[];
  activeTeam: TeamNotesRecord;
  activeTeamNonEmpty: boolean;
  storageWarning: string | null;
  lastSavedIso: string | null;
  cloudStatus?: CloudStatus;
  onSelectTeam: (teamId: string) => void;
  onCreateNewTeam: () => void;
  onDeleteActiveTeam: () => void;
  onUpdateMeta: (field: TeamMetaField, value: string) => void;
  onUpdateSection: (section: TeamNoteSectionKey, value: string) => void;
}

function formatTeamOptionLabel(team: TeamNotesRecord, index: number): string {
  const num = team.teamNumber.trim();
  const name = team.teamName.trim();
  if (num && name) {
    return `#${num} — ${name}`;
  }
  if (num) {
    return `#${num}`;
  }
  if (name) {
    return name;
  }
  return `Team Slot ${index + 1} (Blank)`;
}

function cloudBadge(
  cloudStatus: CloudStatus,
  storageWarning: string | null,
  lastSavedIso: string | null
): string {
  switch (cloudStatus) {
    case 'synced':
      return 'Saved to your account';
    case 'saving':
      return 'Saving…';
    case 'connecting':
      return 'Connecting to your account…';
    case 'offline':
      return 'Account unreachable · saved on this device';
    case 'error':
      return 'Account sync off · saved on this device';
    default:
      return storageWarning ? 'Unsaved to storage' : lastSavedIso ? 'Saved locally' : 'Ready';
  }
}

export function NoteTakerPanel({
  teams,
  activeTeam,
  activeTeamNonEmpty,
  storageWarning,
  lastSavedIso,
  cloudStatus = 'local',
  onSelectTeam,
  onCreateNewTeam,
  onDeleteActiveTeam,
  onUpdateMeta,
  onUpdateSection,
}: NoteTakerPanelProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const cvTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setConfirmingDelete(false);
  }, [activeTeam.id]);

  const handleDeleteClick = () => {
    if (!activeTeamNonEmpty) {
      onDeleteActiveTeam();
      return;
    }
    setConfirmingDelete(true);
  };

  const handleConfirmDelete = () => {
    setConfirmingDelete(false);
    onDeleteActiveTeam();
  };

  const handleAppendCoreValueStamp = (pillarName: string) => {
    const existing = activeTeam.sections.coreValues;
    const prefix = existing.trim().length > 0 ? `${existing.trimEnd()}\n` : '';
    onUpdateSection('coreValues', `${prefix}• [${pillarName}] `);
    cvTextareaRef.current?.focus();
  };

  const downloads = useCapability('downloads');
  const inArtifact = isArtifactRuntime();
  // Inside the artifact frame <a download> is blocked: save through the
  // downloads capability, or copy to the clipboard when it is unavailable.
  const copyOnly = inArtifact && downloads.status === 'absent';
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  useEffect(() => {
    setExportMessage(null);
  }, [activeTeam.id]);

  const saveExport = async (ext: 'md' | 'txt' | 'json', content: string, mimeType: string) => {
    const filename = buildExportFilename(activeTeam, ext);
    setExportMessage(null);

    if (downloads.status === 'ready') {
      try {
        await downloads.api.save({ filename, data: content });
        return;
      } catch (err) {
        const code = errorCode(err);
        if (code === 'declined') return;
        if (code === 'rate_limited') {
          setExportMessage('A save is already waiting for you. Finish it, then try again.');
          return;
        }
        // Otherwise fall through to the clipboard.
      }
    } else if (!inArtifact) {
      triggerFileDownload(filename, content, mimeType);
      return;
    }

    try {
      await navigator.clipboard.writeText(content);
      setExportMessage(`Copied ${ext.toUpperCase()} notes to the clipboard.`);
    } catch {
      setExportMessage('Could not save or copy here. Open this page in a browser to export.');
    }
  };

  const handleExportMarkdown = () =>
    saveExport('md', exportTeamAsMarkdown(activeTeam, RUBRIC_CRITERIA), 'text/markdown;charset=utf-8');

  const handleExportText = () =>
    saveExport('txt', exportTeamAsText(activeTeam, RUBRIC_CRITERIA), 'text/plain;charset=utf-8');

  const handleExportJson = () =>
    saveExport('json', exportTeamAsJson(activeTeam), 'application/json;charset=utf-8');

  const exportVerb = copyOnly ? 'Copy' : 'Export';

  const trimmedNumber = activeTeam.teamNumber.trim();
  const trimmedName = activeTeam.teamName.trim();
  const trimmedRoom = activeTeam.judgingRoom.trim();
  const showPitPass = Boolean(trimmedNumber || trimmedName);

  return (
    <section className="panel-card" aria-label="Judge Note Taker">
      <div className="panel-stud-rail panel-stud-rail--notes" aria-hidden="true">
        <span className="stud-dots">
          <span className="stud-dot stud-dot--gold" />
          <span className="stud-dot stud-dot--green" />
          <span className="stud-dot stud-dot--blue" />
          <span className="stud-dot stud-dot--red" />
        </span>
        <span className="panel-rail-tag">Field Clipboard · Autosave</span>
      </div>

      <header className="panel-header">
        <div>
          <h2 className="panel-title">Judge Note Taker</h2>
          <p className="panel-subtitle">
            {cloudStatus === 'local'
              ? 'Notes, rubric scores, and asked questions autosave in this browser, per team.'
              : 'Notes, rubric scores, and asked questions autosave to your Claude account (only you can read them) and in this browser.'}
          </p>
        </div>

        <span className="autosave-badge" data-testid="autosave-status">
          {cloudBadge(cloudStatus, storageWarning, lastSavedIso)}
        </span>
      </header>

      {storageWarning && (
        <div className="storage-warning" role="status">
          Local storage warning: {storageWarning}
        </div>
      )}

      {showPitPass && (
        <div className="pit-pass-banner" data-testid="team-pit-pass">
          <div className="pit-pass-banner__main">
            <span aria-hidden="true">🧱</span>
            {trimmedNumber && <span className="pit-pass-banner__num">#{trimmedNumber}</span>}
            <span>{trimmedName || 'Active Team'}</span>
          </div>
          {trimmedRoom && <span className="pit-pass-banner__room">{trimmedRoom}</span>}
        </div>
      )}

      {/* Multi-Team Switcher */}
      <div className="team-switcher-bar">
        <div className="team-switcher-select-wrap">
          <label className="field-label" htmlFor="active-team-select">
            Active Team ({teams.length})
          </label>
          <select
            id="active-team-select"
            className="select-field"
            value={activeTeam.id}
            onChange={(e) => onSelectTeam(e.target.value)}
          >
            {teams.map((team, idx) => (
              <option key={team.id} value={team.id}>
                {formatTeamOptionLabel(team, idx)}
              </option>
            ))}
          </select>
        </div>

        <button type="button" className="btn btn--primary" onClick={onCreateNewTeam}>
          + New Team
        </button>

        {!confirmingDelete ? (
          <button type="button" className="btn" onClick={handleDeleteClick}>
            Delete Team
          </button>
        ) : (
          <div
            className="inline-confirm inline-confirm--light"
            role="group"
            aria-label="Confirm delete team"
          >
            <span className="inline-confirm__label">Delete this team?</span>
            <button type="button" className="btn btn--sm btn--danger" onClick={handleConfirmDelete}>
              Confirm Delete
            </button>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => setConfirmingDelete(false)}
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Team Metadata */}
      <div className="team-meta-grid">
        <div>
          <label className="field-label" htmlFor="note-team-number">
            Team #
          </label>
          <input
            id="note-team-number"
            type="text"
            className="input-field"
            style={{ fontFamily: 'var(--font-mono)' }}
            placeholder="e.g. 42105"
            value={activeTeam.teamNumber}
            onChange={(e) => onUpdateMeta('teamNumber', e.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="note-team-name">
            Team Name
          </label>
          <input
            id="note-team-name"
            type="text"
            className="input-field"
            placeholder="e.g. Canopy Explorers"
            value={activeTeam.teamName}
            onChange={(e) => onUpdateMeta('teamName', e.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="note-judging-room">
            Judging Room
          </label>
          <input
            id="note-judging-room"
            type="text"
            className="input-field"
            placeholder="e.g. Room B"
            value={activeTeam.judgingRoom}
            onChange={(e) => onUpdateMeta('judgingRoom', e.target.value)}
          />
        </div>
      </div>

      {/* 6 Structured Note & Feedback Sections */}
      <div className="notes-fields-grid">
        <div>
          <label className="field-label" htmlFor="note-general">
            General Notes
          </label>
          <textarea
            id="note-general"
            className="textarea-field"
            placeholder="Welcome icebreakers, team context, quick observations..."
            value={activeTeam.sections.general}
            onChange={(e) => onUpdateSection('general', e.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="note-ip">
            Innovation Project Notes
          </label>
          <textarea
            id="note-ip"
            className="textarea-field"
            placeholder="Problem, biodiversity research, prototype, testing & sharing..."
            value={activeTeam.sections.innovationProject}
            onChange={(e) => onUpdateSection('innovationProject', e.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="note-rd">
            Robot Design Notes
          </label>
          <textarea
            id="note-rd"
            className="textarea-field"
            placeholder="Mission strategy, attachments, sensors, code, testing & iteration..."
            value={activeTeam.sections.robotDesign}
            onChange={(e) => onUpdateSection('robotDesign', e.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="note-cv">
            Core Values Observations
          </label>
          <div className="cv-spotter-bar" role="group" aria-label="Quick Core Values spotter stamps">
            {CORE_VALUES_PILLARS.map((pillar) => (
              <button
                key={pillar.name}
                type="button"
                className="cv-spotter-chip"
                onClick={() => handleAppendCoreValueStamp(pillar.name)}
              >
                + {pillar.name}
              </button>
            ))}
          </div>
          <textarea
            ref={cvTextareaRef}
            id="note-cv"
            className="textarea-field"
            placeholder="Tap a Core Value stamp above or jot observations..."
            value={activeTeam.sections.coreValues}
            onChange={(e) => onUpdateSection('coreValues', e.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="note-feedback-great">
            Feedback: Great job...
          </label>
          <textarea
            id="note-feedback-great"
            className="textarea-field"
            placeholder="Written feedback highlighting what the team did well..."
            value={activeTeam.sections.feedbackGreatJob}
            onChange={(e) => onUpdateSection('feedbackGreatJob', e.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="note-feedback-think">
            Feedback: Think about...
          </label>
          <textarea
            id="note-feedback-think"
            className="textarea-field"
            placeholder="Constructive next step or idea for improvement..."
            value={activeTeam.sections.feedbackThinkAbout}
            onChange={(e) => onUpdateSection('feedbackThinkAbout', e.target.value)}
          />
        </div>

        <FeedbackDraftAssist activeTeam={activeTeam} onUpdateSection={onUpdateSection} />
      </div>

      {/* Export Controls */}
      <div className="export-actions" aria-label="Export team notes">
        <button type="button" className="btn btn--primary" onClick={handleExportMarkdown}>
          {exportVerb} Markdown (.md)
        </button>
        <button type="button" className="btn" onClick={handleExportText}>
          {exportVerb} Text (.txt)
        </button>
        <button type="button" className="btn" onClick={handleExportJson}>
          {exportVerb} JSON (.json)
        </button>
      </div>
      {exportMessage && (
        <p className="export-message" role="status">
          {exportMessage}
        </p>
      )}
    </section>
  );
}
