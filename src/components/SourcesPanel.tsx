import {
  CORE_VALUES_PILLARS,
  OFFICIAL_SOURCES,
  SEASON_OVERVIEW,
} from '../data/bioglowSeason';

const LAYER_ICONS = ['☀', '🌿', '🦋', '🍄'] as const;

export function SourcesPanel() {
  const challengeDocs = OFFICIAL_SOURCES.filter((s) => s.category === 'challenge-official');
  const seasonHubs = OFFICIAL_SOURCES.filter((s) => s.category === 'season-hub');
  const futureEditionDocs = OFFICIAL_SOURCES.filter((s) => s.category === 'future-edition-ref');

  return (
    <section className="panel-card" aria-label="2026–2027 Season and Official Sources">
      <div className="panel-stud-rail panel-stud-rail--sources" aria-hidden="true">
        <span className="stud-dots">
          <span className="stud-dot stud-dot--green" />
          <span className="stud-dot stud-dot--gold" />
          <span className="stud-dot stud-dot--blue" />
          <span className="stud-dot stud-dot--red" />
        </span>
        <span className="panel-rail-tag">Rainforest Field Guide · Official Sources</span>
      </div>

      <header className="panel-header">
        <div>
          <h2 className="panel-title">
            {SEASON_OVERVIEW.umbrellaSeason} · {SEASON_OVERVIEW.challengeName}
          </h2>
          <p className="panel-subtitle">
            Verified 2026–2027 FIRST® LEGO® League Challenge judging rules, formulas, and official
            citations.
          </p>
        </div>
      </header>

      {/* Innovation Project Prompt & 4 Project Sparks */}
      <div>
        <h3 className="panel-title" style={{ fontSize: '1.05rem', marginBottom: '8px' }}>
          Innovation Project Prompt &amp; 4 Project Sparks
        </h3>
        <div className="callout-box" style={{ marginBottom: '10px' }}>
          <strong>Official Prompt:</strong> &ldquo;{SEASON_OVERVIEW.innovationProjectPrompt}&rdquo;
        </div>
        <div className="sparks-grid sparks-grid--four">
          {SEASON_OVERVIEW.projectSparks.map((spark, idx) => (
            <div key={spark.layer} className={`spark-card spark-card--layer-${idx % 4}`}>
              <div className="spark-card__layer">
                <span aria-hidden="true">{LAYER_ICONS[idx % LAYER_ICONS.length]}</span>
                <span>{spark.layer}</span>
              </div>
              <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                {spark.focus}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Champion's Rank & Dual-Weight Core Values + Robot Game GP */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h3 className="panel-title" style={{ fontSize: '1.05rem' }}>
          Champion&apos;s Rank, Core Values &amp; Gracious Professionalism®
        </h3>
        <div className="callout-box">
          <p style={{ margin: '0 0 6px' }}>
            <strong>Champion&apos;s Rank (25% × 4):</strong>{' '}
            {SEASON_OVERVIEW.judgingFlowSummary.championsFormula}
          </p>
          <p style={{ margin: '0 0 6px' }}>
            <strong>Dual-Weight Core Values:</strong>{' '}
            {SEASON_OVERVIEW.judgingFlowSummary.coreValuesComposition}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Robot Game Gracious Professionalism®:</strong>{' '}
            {SEASON_OVERVIEW.judgingFlowSummary.robotGameGraciousProfessionalismNote}
          </p>
        </div>

        <div className="sparks-grid">
          {CORE_VALUES_PILLARS.map((pillar) => (
            <div key={pillar.name} className="spark-card spark-card--cv">
              <div className="spark-card__layer" style={{ color: 'var(--cv-red-dark)' }}>
                {pillar.name}
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                {pillar.summary}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Future Edition Informational Note */}
      <div className="callout-box callout-box--muted">
        <h3 className="panel-title" style={{ fontSize: '0.98rem', marginBottom: '4px' }}>
          Edition Scope Note: FLL Challenge vs. Future Edition (3–8)
        </h3>
        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
          {SEASON_OVERVIEW.futureEditionNote}
        </p>
      </div>

      {/* Official Cited Sources */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h3 className="panel-title" style={{ fontSize: '1.05rem' }}>
          Official FLL Challenge 2026–2027 Documents
        </h3>
        <ul className="sources-list">
          {challengeDocs.map((src) => (
            <li key={src.id} className="source-item">
              <a
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="source-item__title"
              >
                {src.title}
              </a>
              <div className="source-item__details">
                {src.documentDetails} · Verified {src.verifiedDate}
              </div>
            </li>
          ))}
        </ul>

        <h3 className="panel-title" style={{ fontSize: '1.05rem' }}>
          Official FIRST® &amp; LEGO® Season Hubs
        </h3>
        <ul className="sources-list">
          {seasonHubs.map((src) => (
            <li key={src.id} className="source-item">
              <a
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="source-item__title"
              >
                {src.title}
              </a>
              <div className="source-item__details">
                {src.documentDetails} · Verified {src.verifiedDate}
              </div>
            </li>
          ))}
        </ul>

        <h3 className="panel-title" style={{ fontSize: '1.05rem' }}>
          Future Edition (Grades 3–8) Reference Links (Informational Only)
        </h3>
        <ul className="sources-list">
          {futureEditionDocs.map((src) => (
            <li key={src.id} className="source-item">
              <a
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="source-item__title"
              >
                {src.title}
              </a>
              <div className="source-item__details">
                {src.documentDetails} · Verified {src.verifiedDate}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
