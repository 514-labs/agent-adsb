"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { AlertTriangle, Info, MessageSquare, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatChatUiErrorMessage } from "@/lib/chat-ui-errors";
import {
  type ChatProviderStatus,
  useChatProviderStatus,
} from "../hooks/use-chat-provider-status";
import { useToolTimings } from "../hooks/use-tool-timings";
import { isToolTimingEvent } from "../types/message-parts";
import { ChatComposer } from "./composer/chat-composer";
import { SuggestedPrompts } from "./composer/suggested-prompts";
import { ChatThread } from "./transcript/chat-thread";

function ChatUnavailableMessage({
  status,
}: {
  status: ChatProviderStatus | null;
}) {
  const providerUnavailable = !!status && !status.providerReady;
  const title =
    providerUnavailable ?
      `${status?.providerLabel ?? "LLM Provider"} Configuration Missing`
    : "Moose MCP Server Unavailable";
  const description =
    providerUnavailable ?
      (status?.details ??
      "Configure the selected provider environment variables before using the chat feature.")
    : (status?.mcpDetails ??
      "Start the local stack with `pnpm dev:start`, or start just the Moose service with `pnpm dev:moose`, before using the chat feature.");

  return (
    <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background border rounded-lg p-6 max-w-md mx-4 text-center shadow-lg">
        <AlertTriangle className="w-8 h-8 text-yellow-500 mx-auto mb-4" />
        <h3 className="text-lg font-semibold mb-2">{title}</h3>
        <p className="text-muted-foreground mb-4">{description}</p>
      </div>
    </div>
  );
}

const AGENT_SYSTEM_PROMPT = `You are an ADS-B flight anomaly analyst monitoring live military aircraft data.

Key capabilities:
- Query current and historical aircraft positions, tracks, and status
- Identify anomalies: emergency squawks, rapid descents, unusual loitering
- Explain squawk codes (7500=hijack, 7600=radio failure, 7700=emergency)
- Summarize aircraft activity over time windows

Architecture:
- Data: adsb.lol military API polled every 30s into ClickHouse
- Semantic layer: defineQueryModel with typed metrics/dimensions/filters
- MCP tools: registerModelTools exposes the same metrics to this chat
- Observability: every tool call traced in Langfuse
- Dashboard: same query model powers the dashboard cards`;

function AgentInfoTooltip() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label="Agent info"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors text-xs"
      >
        <span>Agent Info</span>
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div className="absolute top-8 right-0 z-50 w-[calc(100vw-2rem)] max-w-md max-h-96 overflow-y-auto rounded-lg border bg-popover p-4 shadow-lg text-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="font-semibold text-sm">Agent System Prompt</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <pre className="whitespace-pre-wrap text-muted-foreground leading-relaxed">
            {AGENT_SYSTEM_PROMPT}
          </pre>
        </div>
      )}
    </div>
  );
}

interface ChatPanelProps {
  onClose?: () => void;
}

export function ChatPanel({ onClose }: ChatPanelProps) {
  const { data: providerStatus, isLoading: isStatusLoading } =
    useChatProviderStatus();
  const { toolTimings, handleToolTimingData, resetToolTimings } =
    useToolTimings();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { messages, sendMessage, status, setMessages, stop } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
    }),
    onData: (data) => {
      if (isToolTimingEvent(data)) {
        handleToolTimingData(data.data);
      }
    },
    onError: (error) => {
      setErrorMessage(formatChatUiErrorMessage(error.message));
    },
  });

  const handleSuggestedPromptClick = (prompt: string) => {
    setErrorMessage(null);
    sendMessage({ text: prompt });
  };

  const handleSendMessage = (text: string) => {
    setErrorMessage(null);
    sendMessage({ text });
  };

  const handleClearConversation = () => {
    setMessages([]);
    resetToolTimings();
    setErrorMessage(null);
  };

  const isEmptyState = messages.length === 0;
  const showUnavailableOverlay =
    !isStatusLoading &&
    providerStatus &&
    (!providerStatus.providerReady || !providerStatus.mcpReady);

  return (
    <div className="w-full h-full flex flex-col bg-sidebar text-foreground overflow-hidden relative">
      <div className="flex-none py-3 px-4">
        <div className="flex items-center justify-between text-sm font-medium">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-primary" />
            <span>Chat</span>
          </div>
          <div className="flex items-center gap-3">
            <AgentInfoTooltip />
            {onClose && (
              <Button
                aria-label="Close chat panel"
                variant="ghost"
                size="sm"
                onClick={onClose}
                className="h-6 w-6 p-0 hover:bg-accent"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden py-3">
        <ChatThread
          errorMessage={errorMessage}
          messages={messages}
          status={status}
          toolTimings={toolTimings}
        />
      </div>

      {isEmptyState && (
        <SuggestedPrompts onPromptClick={handleSuggestedPromptClick} />
      )}

      <div className="flex-none border-t border-border/60 bg-sidebar/95 px-4 py-4 backdrop-blur">
        <ChatComposer
          hasMessages={messages.length > 0}
          onClear={handleClearConversation}
          onStop={stop}
          onSubmit={handleSendMessage}
          status={status}
        />
      </div>

      {showUnavailableOverlay && (
        <ChatUnavailableMessage status={providerStatus} />
      )}
    </div>
  );
}
