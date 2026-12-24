import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { TerminalConnection, TesseractClient } from "@tesseract/client";

import type { PageConnection } from "@/features/sandbox/types";

import { createEmulator, type TerminalEmulator, type TerminalSnapshot } from "../utils/emulator";

export type TerminalSize = { cols: number; rows: number };

export type TerminalStream = { client: TesseractClient | null; sessionId: string };

const RENDER_INTERVAL_MS = 80;
const EMPTY: TerminalSnapshot = { lines: [], takesWheel: false };

export function useNativeTerminal({ client, sessionId }: TerminalStream, enabled: boolean) {
  const [size, setSize] = useState<TerminalSize | null>(null);
  const [snapshot, setSnapshot] = useState<TerminalSnapshot>(EMPTY);
  const [connection, setConnection] = useState<PageConnection>("connecting");
  const emulator = useRef<TerminalEmulator | null>(null);
  const stream = useRef<TerminalConnection | null>(null);
  const latestSize = useRef<TerminalSize | null>(null);
  const measured = size !== null;

  const resize = useCallback((next: TerminalSize) => {
    const previous = latestSize.current;
    if (previous?.cols === next.cols && previous.rows === next.rows) return;
    latestSize.current = next;
    setSize(next);
  }, []);

  useEffect(() => {
    const initial = latestSize.current;
    if (!enabled || !client || !initial) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let replaying = true;
    let exited = false;
    const screen = createEmulator({ ...initial, onReply: (data) => stream.current?.send(data) });
    const render = () => {
      timer ??= setTimeout(() => {
        timer = null;
        setSnapshot(screen.snapshot());
      }, RENDER_INTERVAL_MS);
    };
    setSnapshot(EMPTY);
    setConnection("connecting");
    const socket = client.openTerminal(
      sessionId,
      {
        onStateChange: (state) => {
          if (exited) return;
          if (state === "open") {
            // Every attach replays the scrollback, so the screen starts over.
            screen.reset();
            replaying = true;
            setConnection("connected");
            const current = latestSize.current;
            if (current) stream.current?.resize(current.cols, current.rows);
          } else setConnection(state === "closed" ? "disconnected" : "connecting");
        },
        onOutput: (data) => {
          screen.write(data, render, replaying);
          replaying = false;
        },
        onExit: () => {
          exited = true;
          setConnection("exited");
        },
      },
      { reconnect: true },
    );
    socket.resize(initial.cols, initial.rows);
    emulator.current = screen;
    stream.current = socket;
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active" && !exited) socket.reconnect();
    });
    return () => {
      appState.remove();
      if (timer !== null) clearTimeout(timer);
      socket.close();
      screen.dispose();
      emulator.current = null;
      stream.current = null;
    };
  }, [enabled, client, sessionId, measured]);

  useEffect(() => {
    if (!size || !emulator.current) return;
    emulator.current.resize(size.cols, size.rows);
    stream.current?.resize(size.cols, size.rows);
    setSnapshot(emulator.current.snapshot());
  }, [size]);

  const send = useCallback((data: string) => {
    stream.current?.send(data);
  }, []);
  const submit = useCallback(
    (text: string) => send(`${text && emulator.current ? emulator.current.paste(text) : text}\r`),
    [send],
  );
  const paste = useCallback(
    (text: string) => {
      if (text && emulator.current) send(emulator.current.paste(text));
    },
    [send],
  );
  const arrow = useCallback((final: "A" | "B" | "C" | "D") => send(emulator.current?.arrow(final) ?? ""), [send]);
  const wheel = useCallback((direction: "up" | "down") => send(emulator.current?.wheel(direction) ?? ""), [send]);
  const text = useCallback(() => emulator.current?.text() ?? "", []);
  const reconnect = useCallback(() => stream.current?.reconnect(), []);

  return { snapshot, connection, resize, send, submit, paste, arrow, wheel, text, reconnect };
}

export type NativeTerminalController = ReturnType<typeof useNativeTerminal>;
