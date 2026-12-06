import {
  lazy,
  Suspense,
  useEffect,
  useState,
  useRef,
  useCallback,
} from "react";
import Shell from "./Shell";
import { projectEditors, tools } from "./tool-registry";
import { EditorBoundary } from "../ui/EditorBoundary";

const CatalogPage = lazy(() => import("../pages/catalog/CatalogPage"));
const LocalStoragePage = lazy(
  () => import("../pages/local-storage/LocalStoragePage"),
);
const AIStatus = lazy(() => import("../ui/AIStatus"));
const MediaToolLinks = lazy(() => import("../pages/MediaToolLinks"));
const titles: Record<string, string> = {
  home: "All tools",
  "media-convert": "MP4 tools",
  local: "Local storage",
  ai: "Local AI",
  images: "Image tools",
  videos: "Video tools",
  audios: "Audio tools",
};
const categories: Record<string, "image" | "video" | "audio"> = {
  images: "image",
  videos: "video",
  audios: "audio",
};
const navigate = (id: string) => {
  location.hash = id;
};
function getRoute() {
  return location.hash.slice(1) || "home";
}
export default function App() {
  const [route, setRoute] = useState(getRoute);
  const [handoff, setHandoff] = useState<{
    kind: "trim-video" | "trim-audio";
    file: File;
  }>();
  const bypassDirty = useRef(false);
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
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);

  const catalogTool = tools.find((item) => item.id === route);
  const tool = catalogTool ?? projectEditors.find((item) => item.id === route);
  const title = tool?.label ?? titles[route] ?? titles.home;
  useEffect(() => {
    document.title =
      route === "home"
        ? "SeviTools · Local media tools"
        : `${title} · SeviTools`;
  }, [route, title]);

  const Page = tool?.Page;
  const viewKey =
    route === "home" || categories[route] !== undefined ? "catalog" : route;
  return (
    <Shell
      title={title}
      route={route}
      active={catalogTool ? `${catalogTool.kind}s` : route}
      navigate={navigate}
    >
      <EditorBoundary key={viewKey}>
        <Suspense
          fallback={
            <div className="loading" role="status">
              Loading {title}…
            </div>
          }
        >
          {Page ? (
            <Page
              title={title}
              onBack={() => navigate("home")}
              onDirtyChange={setDirty}
              initialFile={handoff?.kind === route ? handoff.file : undefined}
              onInitialFileConsumed={() => setHandoff(undefined)}
              onOpenTool={(kind, file) => {
                bypassDirty.current = true;
                dirty.current = false;
                setHandoff({ kind, file });
                navigate(kind);
              }}
            />
          ) : route === "media-convert" ? (
            <MediaToolLinks />
          ) : route === "ai" ? (
            <AIStatus />
          ) : route === "local" ? (
            <LocalStoragePage />
          ) : (
            <CatalogPage category={categories[route] ?? "all"} />
          )}
        </Suspense>
      </EditorBoundary>
    </Shell>
  );
}
