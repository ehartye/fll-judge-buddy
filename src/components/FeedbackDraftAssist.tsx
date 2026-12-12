import { useEffect, useRef, useState } from 'react';
import { RUBRIC_CRITERIA } from '../data/bioglowSeason';
import type { TeamNoteSectionKey } from '../hooks/useTeamSessions';
import { errorCode, useCapability } from '../platform/claudeRuntime';
import type { TeamNotesRecord } from '../types/judging';
import {
  buildFeedbackPrompt,
  hasDraftableEvidence,
  parseFeedbackDraft,
  type FeedbackDraft,
} from '../utils/feedbackDraft';

interface FeedbackDraftAssistProps {
  activeTeam: TeamNotesRecord;
  onUpdateSection: (section: TeamNoteSectionKey, value: string) => void;
}

type Phase = 'idle' | 'drafting' | 'done' | 'error';

const RATE_LIMIT_COOLDOWN_MS = 30_000;

/**
 * Drafts the "Great job" / "Think about" written feedback from the judge's
 * own notes using the artifact's `sample` capability (Claude). Renders
 * nothing outside the artifact runtime or when the capability is unavailable.
 * Nothing is written into the notes until the judge chooses "Use".
 */
export function FeedbackDraftAssist({ activeTeam, onUpdateSection }: FeedbackDraftAssistProps) {
  const sample = useCapability('sample');
  const [hidden, setHidden] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [draft, setDraft] = useState<FeedbackDraft>({ greatJob: '', thinkAbout: '' });
  const [message, setMessage] = useState<string | null>(null);
  const [coolingDown, setCoolingDown] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // A draft belongs to one team: drop it (and any request) when the team changes.
  useEffect(() => {
    abortRef.current?.abort();
    setPhase('idle');
    setDraft({ greatJob: '', thinkAbout: '' });
    setMessage(null);
  }, [activeTeam.id]);

  useEffect(() => () => abortRef.current?.abort(), []);

  if (sample.status !== 'ready' || hidden) return null;
  const ask = sample.api;

  const canDraft = hasDraftableEvidence(activeTeam);

  const handleDraft = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase('drafting');
    setMessage(null);
    setDraft({ greatJob: '', thinkAbout: '' });

    try {
      const result = await ask(buildFeedbackPrompt(activeTeam, RUBRIC_CRITERIA), {
        signal: controller.signal,
        modelTier: 'default',
        cache: false,
        onText: ({ text }) => setDraft(parseFeedbackDraft(text)),
      });
      if (controller.signal.aborted) return;
      setDraft(parseFeedbackDraft(result.text));
      setPhase('done');
      if (result.truncated) setMessage('Claude’s answer was cut short. Review it before using.');
    } catch (err) {
      if (controller.signal.aborted) return;
      const code = errorCode(err);
      if (code === 'not_granted') {
        setHidden(true);
        return;
      }
      setPhase('error');
      if (code === 'rate_limited') {
        setMessage('Claude is busy right now. Try again in about 30 seconds.');
        setCoolingDown(true);
        window.setTimeout(() => setCoolingDown(false), RATE_LIMIT_COOLDOWN_MS);
      } else {
        setMessage('Claude could not draft feedback this time. Your notes are unchanged.');
      }
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setPhase(draft.greatJob || draft.thinkAbout ? 'done' : 'idle');
  };

  const applyText = (section: 'feedbackGreatJob' | 'feedbackThinkAbout', text: string) => {
    const existing = activeTeam.sections[section].trimEnd();
    onUpdateSection(section, existing ? `${existing}\n${text}` : text);
  };

  const showDraft = phase === 'drafting' || phase === 'done';

  return (
    <div className="ai-assist" aria-label="Claude feedback drafter">
      <div className="ai-assist__head">
        <div>
          <p className="ai-assist__title">Draft written feedback with Claude</p>
          <p className="ai-assist__note">
            Sends this team’s notes and rubric levels to Claude. It only drafts: review and edit
            before you use it. Scores are never changed.
          </p>
        </div>
        {phase === 'drafting' ? (
          <button type="button" className="btn btn--sm" onClick={handleCancel}>
            Stop
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--firefly btn--sm"
            onClick={handleDraft}
            disabled={!canDraft || coolingDown}
            title={canDraft ? undefined : 'Add some notes or rubric scores first'}
          >
            {phase === 'done' ? 'Redraft' : 'Draft feedback'}
          </button>
        )}
      </div>

      {!canDraft && (
        <p className="ai-assist__note">Add some notes or rubric scores first.</p>
      )}

      {message && (
        <p className="ai-assist__message" role="status">
          {message}
        </p>
      )}

      {showDraft && (
        <div className="ai-assist__drafts" aria-live="polite">
          <DraftBlock
            label="Great job…"
            text={draft.greatJob}
            pending={phase === 'drafting'}
            onUse={() => applyText('feedbackGreatJob', draft.greatJob)}
          />
          <DraftBlock
            label="Think about…"
            text={draft.thinkAbout}
            pending={phase === 'drafting'}
            onUse={() => applyText('feedbackThinkAbout', draft.thinkAbout)}
          />
        </div>
      )}
    </div>
  );
}

function DraftBlock({
  label,
  text,
  pending,
  onUse,
}: {
  label: string;
  text: string;
  pending: boolean;
  onUse: () => void;
}) {
  return (
    <div className="ai-assist__draft">
      <p className="ai-assist__draft-label">{label}</p>
      <p className="ai-assist__draft-text">{text || (pending ? 'Thinking…' : '(empty)')}</p>
      <button
        type="button"
        className="btn btn--sm"
        onClick={onUse}
        disabled={pending || !text}
        aria-label={`Use draft for ${label.replace('…', '')}`}
      >
        Use
      </button>
    </div>
  );
}
