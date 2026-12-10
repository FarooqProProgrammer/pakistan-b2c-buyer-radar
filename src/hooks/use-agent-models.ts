"use client";

import { useEffect, useState } from "react";

/** Models offered by the configured endpoint. Loaded once `active` is true. */
export function useAgentModels(active: boolean) {
  // Empty until loaded, so an early message uses the model set on the server.
  const [models, setModels] = useState<string[]>([]);
  const [selected, select] = useState("");
  // null while still checking
  const [reachable, setReachable] = useState<boolean | null>(null);

  useEffect(() => {
    if (!active) return;
    fetch("/api/agent/models")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.models?.length) return setReachable(false);
        setModels(data.models);
        select(data.defaultModel ?? data.models[0]);
        setReachable(Boolean(data.reachable));
      })
      .catch(() => setReachable(false));
  }, [active]);

  return { models, selected, select, reachable };
}
