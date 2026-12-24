import { useEffect, useMemo, useState } from "react";

import { SEARCH_MIN_OPTIONS, searchOptions, type ComposerOption } from "../utils/options";

/** Narrows a long list of options; starts over each time its sheet opens. */
export function useOptionSearch(options: readonly ComposerOption[], visible: boolean, searchable: boolean) {
  const [query, setQuery] = useState("");
  const enabled = searchable && options.length > SEARCH_MIN_OPTIONS;
  useEffect(() => {
    if (visible) setQuery("");
  }, [visible]);
  const found = useMemo(() => (enabled ? searchOptions(options, query) : options), [enabled, options, query]);
  return { enabled, query, setQuery, options: found };
}
