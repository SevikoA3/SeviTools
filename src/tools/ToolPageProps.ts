export interface ToolPageProps {
  title: string;
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onOpenTool: (kind: "trim-video" | "trim-audio", file: File) => void;
  initialFile?: File;
  onInitialFileConsumed: () => void;
}
