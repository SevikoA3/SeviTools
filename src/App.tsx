import {
  lazy,
  Suspense,
  useEffect,
  useState,
  useRef,
  useCallback,
} from "react";
import {
  LayoutGrid,
  Image,
  Film,
  AudioLines,
  ArrowUpRight,
  Search,
  Sun,
  Moon,
  ShieldCheck,
  HardDrive,
  Command,
  Sparkles,
  ArrowLeftRight,
  Minimize2,
  ScanLine,
  ArrowRight,
  WifiOff,
  CircleCheck,
  LockKeyhole,
  MonitorSmartphone,
} from "lucide-react";
import {
  AppSidebarNav,
  Button,
  SearchCommand,
  SlidingTabs,
  fuzzyScore,
} from "./ui/primitives";
import { tools, routeKind } from "./ui/catalog";
import { deleteProject } from "./core/storage";
import { EditorBoundary } from "./ui/EditorBoundary";
const Editor = lazy(() => import("./ui/Editor"));
const ImageCompressor = lazy(() => import("./ui/ImageCompressor"));
const BatchImageConverter = lazy(() => import("./ui/BatchImageConverter"));
const MediaConverter = lazy(() => import("./ui/MediaConverter"));
const AIStatus = lazy(() => import("./ui/AIStatus"));
const icons = {
  image: Image,
  video: Film,
  audio: AudioLines,
  convert: ArrowLeftRight,
  compress: Minimize2,
  frame: ScanLine,
};
const titles: Record<string, string> = {
  home: "All tools",
  "media-convert": "Video & audio converter",
  image: "Image",
  video: "Video",
  audio: "Audio",
  local: "Local storage",
  ai: "Local AI",
};
function getRoute() {
  return location.hash.slice(1) || "home";
}
export default function App() {
  const [route, setRoute] = useState(getRoute),
    [category, setCategory] = useState("all"),
    [query, setQuery] = useState(""),
    [command, setCommand] = useState(false),
    [dark, setDark] = useState(() => {
      try {
        return localStorage.getItem("sevitools-theme") === "dark";
      } catch {
        return false;
      }
    }),
    [online, setOnline] = useState(navigator.onLine),
    [storage, setStorage] = useState<StorageEstimate>(),
    [localStatus, setLocalStatus] = useState("");
  const [handoff, setHandoff] = useState<{
    kind: "video" | "audio";
    file: File;
  }>();
  const bypassDirty = useRef(false);
  const navigate = (id: string) => {
    location.hash = id;
  };
  const currentRoute = useRef(route),
    dirty = useRef(false);
  const setDirty = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);
  useEffect(() => {
    const change = () => {
      const next = getRoute();
      if (next === "main") {
        history.replaceState(null, "", `#${currentRoute.current}`);
        document.getElementById("main")?.focus();
        return;
      }
      if (next === currentRoute.current) return;
      if (
        dirty.current &&
        !bypassDirty.current &&
        !confirm(
          "Changes are unsaved or a process is still running. Leave the editor and discard the changes?",
        )
      ) {
        history.replaceState(null, "", `#${currentRoute.current}`);
        return;
      }
      bypassDirty.current = false;
      dirty.current = false;
      currentRoute.current = next;
      setRoute(next);
      setQuery("");
    };
    const network = () => setOnline(navigator.onLine);
    window.addEventListener("hashchange", change);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      window.removeEventListener("hashchange", change);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem("sevitools-theme", dark ? "dark" : "light");
    } catch {}
  }, [dark]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommand((v) => !v);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (route === "local") void navigator.storage?.estimate().then(setStorage);
  }, [route]);
  const isEditor =
      tools.some((t) => t.id === route) && route !== "media-convert",
    active = isEditor ? routeKind(route) : route;
  const filtered = tools.filter(
    (t) =>
      (category === "all" || t.kind === category) &&
      fuzzyScore(query, `${t.label} ${t.hint}`) !== null,
  );
  const navItems = [
    { id: "home", label: "All tools", icon: <LayoutGrid size={19} /> },
    { id: "image", label: "Image", icon: <Image size={19} /> },
    { id: "video", label: "Video", icon: <Film size={19} /> },
    { id: "audio", label: "Audio", icon: <AudioLines size={19} /> },
  ];
  return (
    <div className={`app ${isEditor ? "editor-app" : ""}`}>
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      <aside className="app-sidebar">
        <a href="#home" className="brand" aria-label="SeviTools home">
          <span className="brand-mark">
            s<span>_</span>
          </span>
          <span>
            SeviTools
            <span className="brand-caption">LOCAL MEDIA WORKBENCH</span>
          </span>
        </a>
        <div className="nav-section-label">WORKSPACE</div>
        <AppSidebarNav items={navItems} active={active} onNavigate={navigate} />
        <div className="sidebar-divider" />
        <div className="nav-section-label">ON THIS DEVICE</div>
        <AppSidebarNav
          items={[
            { id: "ai", label: "Local AI", icon: <Sparkles size={19} /> },
            {
              id: "local",
              label: "Storage",
              icon: <HardDrive size={19} />,
            },
          ]}
          active={active}
          onNavigate={navigate}
        />
        <div className="sidebar-bottom">
          <div className="privacy-note">
            <ShieldCheck size={20} />
            <strong>
              Your files.
              <br />
              Stay yours.
            </strong>
            <p>
              Processed in your browser.
              <br />
              No uploads. No account.
            </p>
          </div>
          <div className="build-label">
            SEVITOOLS <span>LOCAL / 01</span>
          </div>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span>/</span>
            <strong>
              {isEditor ? routeKind(route) : (titles[route] ?? "Tools")}
            </strong>
          </div>
          <div className="topbar-actions">
            <span className="local-indicator">
              {online ? <LockKeyhole size={13} /> : <WifiOff size={13} />}
              <span>{online ? "Local & private" : "Offline"}</span>
            </span>
            <Button
              variant="ghost"
              aria-label="Open tool search"
              onClick={() => setCommand(true)}
            >
              <Search size={18} />
              <kbd>Ctrl K</kbd>
            </Button>
            <Button
              variant="ghost"
              aria-label={dark ? "Light mode" : "Dark mode"}
              onClick={() => setDark((v) => !v)}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </Button>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {isEditor ? (
            <EditorBoundary key={route}>
              <Suspense
                fallback={<div className="loading">Loading local editor…</div>}
              >
                {route === "batch-convert" ? (
                  <BatchImageConverter
                    onBack={() => navigate("home")}
                    onDirtyChange={setDirty}
                  />
                ) : route === "compress" ? (
                  <ImageCompressor
                    onBack={() => navigate("home")}
                    onDirtyChange={setDirty}
                  />
                ) : (
                  <Editor
                    key={route}
                    kind={routeKind(route)}
                    tool={route}
                    onBack={() => navigate("home")}
                    onDirtyChange={setDirty}
                    initialFile={
                      handoff?.kind === route ? handoff.file : undefined
                    }
                    onInitialFileConsumed={() => setHandoff(undefined)}
                  />
                )}
              </Suspense>
            </EditorBoundary>
          ) : route === "media-convert" ? (
            <EditorBoundary key={route}>
              <Suspense
                fallback={
                  <div className="loading">Loading local converter…</div>
                }
              >
                <MediaConverter
                  onBack={() => navigate("home")}
                  onDirtyChange={setDirty}
                  onOpenEditor={(kind, file) => {
                    bypassDirty.current = true;
                    dirty.current = false;
                    setHandoff({ kind, file });
                    navigate(kind);
                  }}
                />
              </Suspense>
            </EditorBoundary>
          ) : route === "ai" ? (
            <Suspense
              fallback={<div className="loading">Loading model status…</div>}
            >
              <AIStatus />
            </Suspense>
          ) : route === "local" ? (
            <div className="settings-page">
              <div className="eyebrow">ON-DEVICE / STORAGE</div>
              <h1>Local storage</h1>
              <p>
                Projects are saved only when you choose Save. Source files are
                copied to IndexedDB. The browser may remove stored data when
                space is low.
              </p>
              <section className="panel storage-card">
                <HardDrive size={28} />
                <h2>Data in this browser</h2>
                <p className="mono">
                  {storage
                    ? `${((storage.usage ?? 0) / 1048576).toFixed(1)} MiB used of estimated ${((storage.quota ?? 0) / 1073741824).toFixed(1)} GiB`
                    : "Storage estimate unavailable."}
                </p>
                <Button
                  variant="danger"
                  onClick={async () => {
                    if (
                      !confirm(
                        "Delete the saved project? Original files on this device will not be affected.",
                      )
                    )
                      return;
                    await deleteProject();
                    setLocalStatus(
                      "Local project deleted. Original files are unchanged.",
                    );
                  }}
                >
                  Delete saved project
                </Button>
                <Button
                  onClick={async () => {
                    if (
                      !confirm(
                        "Delete the application cache? Offline use will require an online reload.",
                      )
                    )
                      return;
                    for (const k of await caches.keys())
                      if (k.startsWith("sevitools-")) await caches.delete(k);
                    setLocalStatus(
                      "Application cache cleared. Reload while online to prepare for offline use again.",
                    );
                  }}
                >
                  Clear application cache
                </Button>
                <p role="status">{localStatus}</p>
              </section>
              <section className="panel storage-card">
                <h2>Offline, without a permanence guarantee</h2>
                <p>
                  The production build stores the app shell and editor modules.
                  Mirage downloads only after consent in the editor, separate
                  from the app shell. The browser may clear cached data at any
                  time.
                </p>
                <p>
                  No physical phones have been tested. Codecs are checked for
                  the actual export configuration, not inferred from the browser
                  name.
                </p>
              </section>
            </div>
          ) : (
            <div className="catalog">
              <div className="catalog-heading">
                <div>
                  <div className="eyebrow">YOUR FILES. YOUR DEVICE.</div>
                  <h1>Tools for your media.</h1>
                  <p>
                    Images, video, and audio. Processed here, not on a server.
                  </p>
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
                  onChange={setCategory}
                />
                <span className="mono result-count">
                  {filtered.length.toString().padStart(2, "0")} TOOLS
                </span>
              </div>
              <div className="tool-grid">
                {filtered.map((t, i) => {
                  const Icon = icons[t.icon as keyof typeof icons];
                  return (
                    <a href={`#${t.id}`} className="tool-card" key={t.id}>
                      <div className="tool-card-top">
                        <span className="tool-icon">
                          <Icon size={24} strokeWidth={1.4} />
                        </span>
                        <span className="tool-category">
                          {t.kind.toUpperCase()}
                        </span>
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
                      setCategory("all");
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
                    No uploads or cloud fallback. Formats and capacity depend on
                    browser support.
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
          )}
        </main>
        <footer className="app-statusbar">
          <span>
            <span className="status-square" />
            {online ? "Browser workspace" : "Offline mode"}
          </span>
          <span>CANVAS · WEB AUDIO · WEBCODECS</span>
          <span>NO MEDIA UPLOAD</span>
        </footer>
      </div>
      <SearchCommand
        open={command}
        onClose={() => setCommand(false)}
        items={tools}
        onSelect={navigate}
      />
    </div>
  );
}
