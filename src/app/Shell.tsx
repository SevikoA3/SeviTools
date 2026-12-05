import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutGrid,
  Image,
  Film,
  AudioLines,
  Search,
  Sun,
  Moon,
  ShieldCheck,
  HardDrive,
  Sparkles,
  WifiOff,
  LockKeyhole,
} from "lucide-react";
import { AppSidebarNav, Button, SearchCommand } from "../ui/primitives";
import { tools } from "./tool-registry";

export default function Shell({
  title,
  active,
  navigate,
  children,
}: {
  title: string;
  active: string;
  navigate: (id: string) => void;
  children: ReactNode;
}) {
  const [command, setCommand] = useState(false);
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("sevitools-theme") === "dark";
    } catch {
      return false;
    }
  });
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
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
  const navItems = [
    { id: "home", label: "All tools", icon: <LayoutGrid size={19} /> },
    { id: "images", label: "Image", icon: <Image size={19} /> },
    { id: "videos", label: "Video", icon: <Film size={19} /> },
    { id: "audios", label: "Audio", icon: <AudioLines size={19} /> },
  ];
  return (
    <div className="app">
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
            <strong>{title}</strong>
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
          {children}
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
