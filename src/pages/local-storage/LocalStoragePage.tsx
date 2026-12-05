import { useEffect, useState } from "react";
import { HardDrive } from "lucide-react";
import { deleteProject } from "../../core/storage";
import { Button } from "../../ui/primitives";

export default function LocalStoragePage() {
  const [storage, setStorage] = useState<StorageEstimate>();
  const [localStatus, setLocalStatus] = useState("");
  useEffect(() => {
    void navigator.storage
      ?.estimate()
      .then(setStorage, () => setStorage(undefined));
  }, []);
  return (
    <div className="settings-page">
      <div className="eyebrow">ON-DEVICE / STORAGE</div>
      <h1>Local storage</h1>
      <p>
        Projects are saved only when you choose Save. Source files are copied to
        IndexedDB. The browser may remove stored data when space is low.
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
          The production build stores the app shell and editor modules. Mirage
          downloads only after consent in the editor, separate from the app
          shell. The browser may clear cached data at any time.
        </p>
        <p>
          No physical phones have been tested. Codecs are checked for the actual
          export configuration, not inferred from the browser name.
        </p>
      </section>
    </div>
  );
}
