"use client";

import { useRef, useState } from "react";
import { Send, MessageCircle, Trash2 } from "lucide-react";
import { api, ChatMessage } from "@/lib/api";
import { Card, FOCUS_RING } from "@/components/ui";

export function OpportunityChat({ opportunityId }: { opportunityId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  function scrollToBottom() {
    requestAnimationFrame(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
    });
  }

  async function sendMessage() {
    const question = input.trim();
    if (!question || streaming) return;

    const history = messages;
    setMessages([...history, { role: "user", content: question }, { role: "assistant", content: "" }]);
    setInput("");
    setError(null);
    setStreaming(true);
    scrollToBottom();

    try {
      for await (const chunk of api.opportunities.chat(opportunityId, question, history)) {
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = { ...next[next.length - 1], content: next[next.length - 1].content + chunk };
          return next;
        });
        scrollToBottom();
      }
    } catch (e) {
      setError((e as Error).message);
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setStreaming(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  return (
    <Card className="p-5 mb-8">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-medium text-gray-700 flex items-center gap-1.5">
          <MessageCircle size={15} /> Ask about this opportunity
        </h2>
        {messages.length > 0 && (
          <button
            onClick={() => setMessages([])}
            disabled={streaming}
            className={`flex items-center gap-1 text-xs text-gray-500 hover:text-red-600 transition-colors duration-150 cursor-pointer disabled:opacity-50 rounded ${FOCUS_RING}`}
          >
            <Trash2 size={12} /> Clear
          </button>
        )}
      </div>

      {messages.length === 0 && (
        <p className="text-xs text-gray-500 mb-3">
          Ask a follow-up question grounded in this opportunity's full record — problem, root cause,
          solution, score, and service package. Not saved anywhere; it resets if you leave the page.
        </p>
      )}

      {messages.length > 0 && (
        <div ref={listRef} className="max-h-80 overflow-y-auto mb-3 space-y-3 pr-1">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${
                  m.role === "user" ? "bg-brand-600/15 text-brand-900" : "bg-gray-50 border border-gray-200 text-gray-800"
                }`}
              >
                {m.content || (streaming && i === messages.length - 1 ? "…" : "")}
              </div>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-xs text-red-600 mb-2">{error}</p>}

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={input}
          disabled={streaming}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g. Why is competition scored the way it is?"
          className={`flex-1 bg-gray-50 border border-gray-200 rounded-md px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
        />
        <button
          onClick={sendMessage}
          disabled={streaming || !input.trim()}
          aria-label="Send"
          className={`flex items-center justify-center rounded-full w-8 h-8 shrink-0 border border-brand-600/40 bg-brand-600/15 text-brand-700 hover:bg-brand-600/25 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
        >
          <Send size={14} />
        </button>
      </div>
    </Card>
  );
}
