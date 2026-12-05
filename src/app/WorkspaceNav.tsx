import { AudioLines, ChevronDown, Film, Image, LayoutGrid } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { tools } from "./tool-registry";

const categories = [
  { id: "images", kind: "image", label: "Image", Icon: Image },
  { id: "videos", kind: "video", label: "Video", Icon: Film },
  { id: "audios", kind: "audio", label: "Audio", Icon: AudioLines },
] as const;

export default function WorkspaceNav({
  route,
  category,
  navigate,
}: {
  route: string;
  category: string;
  navigate: (id: string) => void;
}) {
  const currentList = useRef<HTMLUListElement>(null);
  const [collapsed, setCollapsed] = useState<string>();
  useEffect(() => setCollapsed(undefined), [category]);
  useEffect(() => {
    const list = currentList.current;
    if (!list) return;
    const current = list.querySelector('[aria-current="page"]');
    if (!current) {
      list.scrollLeft = 0;
      return;
    }
    if (list.scrollWidth <= list.clientWidth) return;
    const viewport = list.getBoundingClientRect();
    const link = current.getBoundingClientRect();
    if (link.left < viewport.left) list.scrollLeft -= viewport.left - link.left;
    else if (link.right > viewport.right)
      list.scrollLeft += link.right - viewport.right;
  }, [route, collapsed]);
  return (
    <nav className="sidebar-nav workspace-nav" aria-label="Workspace">
      <button
        type="button"
        aria-label="All tools"
        aria-current={route === "home" ? "page" : undefined}
        onClick={() => navigate("home")}
      >
        <LayoutGrid size={19} aria-hidden="true" />
        <span>All tools</span>
      </button>
      {categories.map(({ id, kind, label, Icon }) => {
        const active = category === id;
        const expanded = active && collapsed !== id;
        return (
          <div className="sidebar-category" key={id}>
            <button
              type="button"
              aria-label={label}
              aria-current={route === id ? "page" : undefined}
              data-active={active || undefined}
              aria-expanded={expanded}
              aria-controls={`sidebar-${id}`}
              onClick={(event) => {
                if (!active) {
                  navigate(id);
                  return;
                }
                if (
                  expanded &&
                  currentList.current?.contains(document.activeElement)
                )
                  event.currentTarget.focus();
                setCollapsed(expanded ? id : undefined);
              }}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
              <ChevronDown
                className="sidebar-chevron"
                size={14}
                aria-hidden="true"
              />
            </button>
            <div
              className="sidebar-tool-panel"
              id={`sidebar-${id}`}
              data-open={expanded || undefined}
              inert={!expanded}
            >
              <div className="sidebar-tool-clip">
                <ul
                  className="sidebar-tools"
                  ref={expanded ? currentList : undefined}
                >
                  {tools
                    .filter((tool) => tool.kind === kind)
                    .map((tool) => (
                      <li key={tool.id}>
                        <a
                          href={`#${tool.id}`}
                          aria-current={route === tool.id ? "page" : undefined}
                        >
                          {tool.label}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          </div>
        );
      })}
    </nav>
  );
}
