import { useEffect, useState } from 'react';
import { RUBRIC_CRITERIA } from '../data/bioglowSeason';
import type { TeamNotesRecord } from '../types/judging';
import {
  buildExportFilename,
  exportTeamAsJson,
  exportTeamAsMarkdown,
  exportTeamAsText,
  triggerFileDownload,
} from '../utils/exportNotes';
import type { TeamMetaField, TeamNoteSectionKey } from '../hooks/useTeamSessions';

interface NoteTakerPanelProps {
  teams: TeamNotesRecord[];
  activeTeam: TeamNotesRecord;
  activeTeamNonEmpty: boolean;
  storageWarning: string | null;
  lastSavedIso: string | null;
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

export function NoteTakerPanel({
  teams,
  activeTeam,
  activeTeamNonEmpty,
  storageWarning,
  lastSavedIso,
  onSelectTeam,
  onCreateNewTeam,
  onDeleteActiveTeam,
  onUpdateMeta,
  onUpdateSection,
}: NoteTakerPanelProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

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

  const handleExportMarkdown = () => {
    const filename = buildExportFilename(activeTeam, 'md');
    const content = exportTeamAsMarkdown(activeTeam, RUBRIC_CRITERIA);
    triggerFileDownload(filename, content, 'text/markdown;charset=utf-8');
  };

  const handleExportText = () => {
    const filename = buildExportFilename(activeTeam, 'txt');
    const content = exportTeamAsText(activeTeam, RUBRIC_CRITERIA);
    triggerFileDownload(filename, content, 'text/plain;charset=utf-8');
  };

  const handleExportJson = () => {
    const filename = buildExportFilename(activeTeam, 'json');
    const content = exportTeamAsJson(activeTeam);
    triggerFileDownload(filename, content, 'application/json;charset=utf-8');
  };

  return (
    <section className="panel-card" aria-label="Judge Note Taker">
      <header className="panel-header">
        <div>
          <h2 className="panel-title">Judge Note Taker</h2>
          <p className="panel-subtitle">
            Notes, rubric scores, and asked questions autosave locally per team.
          </p>
        </div>

        <span className="autosave-badge" data-testid="autosave-status">
          {storageWarning
            ? 'Unsaved to storage'
            : lastSavedIso
              ? 'Saved locally'
              : 'Ready'}
        </span>
      </header>

      {storageWarning && (
        <div className="storage-warning" role="status">
          Local storage warning: {storageWarning}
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
          <textarea
            id="note-cv"
            className="textarea-field"
            placeholder="Discovery, Innovation, Impact, Inclusion, Teamwork, Fun..."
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
      </div>

      {/* Export Controls */}
      <div className="export-actions" aria-label="Export team notes">
        <button type="button" className="btn btn--primary" onClick={handleExportMarkdown}>
          Export Markdown (.md)
        </button>
        <button type="button" className="btn" onClick={handleExportText}>
          Export Text (.txt)
        </button>
        <button type="button" className="btn" onClick={handleExportJson}>
          Export JSON (.json)
        </button>
      </div>
    </section>
  );
}
