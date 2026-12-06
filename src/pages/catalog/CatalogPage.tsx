import { useState } from "react";
import {
  ArrowUpRight,
  Search,
  ShieldCheck,
  ArrowRight,
  CircleCheck,
  MonitorSmartphone,
} from "lucide-react";
import { Button, SlidingTabs, fuzzyScore } from "../../ui/primitives";
import { tools } from "../../app/tool-registry";

export default function CatalogPage({
  category = "all",
}: {
  category?: string;
}) {
  const [query, setQuery] = useState("");
  const filtered = tools.filter(
    (t) =>
      (category === "all" || t.kind === category) &&
      fuzzyScore(query, `${t.label} ${t.hint}`) !== null,
  );
  return (
    <div className="catalog">
      <div className="catalog-heading">
        <div>
          <div className="eyebrow">YOUR FILES. YOUR DEVICE.</div>
          <h1>Tools for your media.</h1>
          <p>Images, video, and audio. Processed here, not on a server.</p>
        </div>
        <span className="catalog-stamp">
          <MonitorSmartphone size={18} />
          LOCAL WORKSPACE
        </span>
      </div>
      <div className="catalog-search">
        <Search size={21} />
        <input
          placeholder="Search tools…"
          aria-label="Search tools"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <kbd>/</kbd>
      </div>
      <div className="catalog-filter">
        <SlidingTabs
          label="Tool category"
          items={[
            { value: "all", label: "All tools" },
            { value: "image", label: "Image" },
            { value: "video", label: "Video" },
            { value: "audio", label: "Audio" },
          ]}
          value={category}
          onChange={(value) => {
            location.hash = value === "all" ? "home" : `${value}s`;
          }}
        />
        <span className="mono result-count">
          {filtered.length.toString().padStart(2, "0")} TOOLS
        </span>
      </div>
      <div className="tool-grid">
        {filtered.map((t) => {
          const Icon = t.icon;
          return (
            <a href={`#${t.id}`} className="tool-card" key={t.id}>
              <div className="tool-card-top">
                <span className="tool-icon">
                  <Icon size={24} strokeWidth={1.4} />
                </span>
                <span className="tool-category">{t.kind.toUpperCase()}</span>
                <ArrowUpRight className="tool-arrow" size={18} />
              </div>
              <h2>{t.label}</h2>
              <p>{t.description}</p>
              <div className="tool-card-bottom">
                <span>{t.format}</span>
                <ArrowRight size={16} />
              </div>
            </a>
          );
        })}
      </div>
      {!filtered.length && (
        <div className="no-results">
          <Search size={24} />
          <h2>No matching tools.</h2>
          <p>Try “crop”, “frame”, or “audio”.</p>
          <Button
            onClick={() => {
              setQuery("");
              location.hash = "home";
            }}
          >
            Clear filters
          </Button>
        </div>
      )}
      <section className="local-banner">
        <div className="banner-icon">
          <ShieldCheck size={23} />
        </div>
        <div>
          <h3>Your media stays on your device.</h3>
          <p>
            No uploads or cloud fallback. Formats and capacity depend on browser
            support.
          </p>
        </div>
        <span className="local-label">
          <CircleCheck size={15} />
          LOCAL BY DESIGN
        </span>
      </section>
      <footer className="catalog-footer">
        <span>Built to work, not to collect data.</span>
        <a href="#ai">
          AI status and compatibility <ArrowUpRight size={13} />
        </a>
      </footer>
    </div>
  );
}
