import { DEFAULT_AGENT_KIND, type AgentKind } from "@tesseract/protocol";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rectAnchor, type AnchorRect } from "../../../components/ActionMenu";
import { agentModelOptions, filterOptions } from "../../../features/agents/model";
import { useOpencodeModels } from "./use-opencode-models";

export interface UseAgentModelPickerOptions {
  agent: AgentKind;
  model: string;
  onChange(agent: AgentKind, model: string): void;
}

export function useAgentModelPicker({ agent, model, onChange }: UseAgentModelPickerOptions) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const [browsing, setBrowsing] = useState<AgentKind>(agent ?? DEFAULT_AGENT_KIND);
  const [query, setQuery] = useState("");
  const isOpen = anchor !== null;
  const opencodeModels = useOpencodeModels(agent === "opencode" || (isOpen && browsing === "opencode"));

  const current = useMemo(() => agentModelOptions(agent, opencodeModels, model), [agent, opencodeModels, model]);
  const all = useMemo(() => agentModelOptions(browsing, opencodeModels, browsing === agent ? model : ""), [browsing, opencodeModels, agent, model]);
  const browsed = useMemo(() => filterOptions(all, query), [all, query]);
  const selectedLabel = current.find((option) => option.id === model)?.label ?? current[0]?.label ?? "";

  const close = useCallback(() => setAnchor(null), []);
  const toggle = useCallback(() => {
    const trigger = triggerRef.current;
    if (anchor || !trigger) return setAnchor(null);
    setBrowsing(agent);
    setQuery("");
    setAnchor(rectAnchor(trigger.getBoundingClientRect()));
  }, [anchor, agent]);

  const browse = useCallback((next: AgentKind) => {
    setBrowsing(next);
    setQuery("");
    searchRef.current?.focus();
  }, []);

  const pick = useCallback(
    (id: string) => {
      close();
      if (browsing !== agent || id !== model) onChange(browsing, id);
    },
    [close, browsing, agent, model, onChange],
  );

  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => {
      const target = searchRef.current ?? listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]') ?? listRef.current?.querySelector<HTMLElement>("[role=option]");
      target?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  return { triggerRef, searchRef, listRef, anchor, isOpen, browsing, query, setQuery, options: browsed, total: all.length, selectedLabel, toggle, close, browse, pick };
}
