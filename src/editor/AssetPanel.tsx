import { FolderOpen, Upload } from "lucide-react";
import { Button } from "../ui/primitives";
import { Waveform } from "./timeline/ClipWaveform";
import type { Kind } from "../core/project";
import type { LoadedAsset } from "../media/assets";

export function AssetPanel({
  kind,
  assets,
  busy,
  onImport,
  onRestore,
}: {
  kind: Kind;
  assets: Map<string, LoadedAsset>;
  busy: boolean;
  onImport: () => void;
  onRestore: () => void;
}) {
  return (
    <aside className="assets-panel panel">
      <header className="panel-head">
        Local assets{" "}
        <span className="mono">{assets.size.toString().padStart(2, "0")}</span>
      </header>
      <div className="asset-content">
        <Button onClick={onImport} disabled={busy}>
          <Upload size={17} />
          Import {kind === "video" ? "media" : "file"}
        </Button>
        <Button variant="ghost" onClick={onRestore} disabled={busy}>
          <FolderOpen size={16} />
          Restore project
        </Button>
        {[...assets.values()].map((a) => (
          <div className="asset-row" key={a.asset.id}>
            <span className="asset-type">{a.asset.kind.toUpperCase()}</span>
            <strong>{a.asset.name}</strong>
            <small className="mono">
              {a.asset.kind === "image"
                ? `${a.asset.width} × ${a.asset.height} px`
                : `${a.asset.duration.toFixed(2)} s`}{" "}
              · {(a.asset.file.size / 1048576).toFixed(2)} MiB
            </small>
            <Waveform loaded={a} />
          </div>
        ))}
        <p className="small muted-text">
          Source files remain intact. Edits are saved as instructions and do not
          overwrite files.
        </p>
      </div>
    </aside>
  );
}
