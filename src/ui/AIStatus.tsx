import { ShieldCheck, TriangleAlert, ArrowUpRight } from "lucide-react";
import { models } from "../ai/registry";
export default function AIStatus() {
  return (
    <div className="settings-page">
      <div className="eyebrow">ON-DEVICE / AI MODULES</div>
      <h1>Local AI, with clear limits.</h1>
      <p>
        Runtimes and models are downloaded only after their purpose, size,
        artifacts, and licenses have been reviewed. Unverified modules are not
        presented as working tools.
      </p>
      <div className="ai-notice">
        <TriangleAlert size={20} />
        <span>
          Four models have local editor integrations after explicit download:
          Mirage, SelfieSegmenter, BiRefNet, and GTCRN. No model is downloaded
          automatically, and there is no cloud fallback.
        </span>
      </div>
      <div className="model-list">
        {models
          .filter((m) => m.status === "ready")
          .map((m) => (
            <article className="panel model-card" key={m.id}>
              <header>
                <h2>{m.name}</h2>
                <span className="blocked-label">READY · LIMITED</span>
              </header>
              <p>{m.purpose}</p>
              <div className="mono">{m.size}</div>
              <p className="blocker">
                <TriangleAlert size={15} />
                {m.blocker}
              </p>
              <a href={m.source} target="_blank" rel="noreferrer">
                Artifact source and documentation <ArrowUpRight size={14} />
              </a>
            </article>
          ))}
      </div>
      <p className="small muted-text">
        <ShieldCheck size={16} /> Processing stays on this device. Review model
        output before using it. Unlinking an audio clip does not separate vocals
        from music.
      </p>
    </div>
  );
}
