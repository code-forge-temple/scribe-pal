/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import type {RefObject} from "react";
import type {useChatLog} from "../../hooks/useChatLog";
import type {LlmModel} from "../../services/ollamaService/types";
import type {LlmSettingsMap} from "../../utils/llmSettings";
import type {ModelContextMap} from "../../utils/modelContext";
import type {ChatMessage, ContextUsage} from "../../utils/types";

/** The chat box's state as of the latest render: a reply or a command run reads it when it lands, renders after it began. */
export type ChatState = {
    chatLog: ChatMessage[];
    selectedModel: string;
    models: LlmModel[];
    llmSettingsMap: LlmSettingsMap;
    modelContextMap: ModelContextMap;
    promptMessage: string;
};

export type ChatSession = {
    latest: RefObject<ChatState>;
    pendingReplyId: RefObject<string | undefined>;
    /** Stops the latest reply, in Ollama too; harmless once it has ended. */
    stopReply: RefObject<(() => void) | undefined>;
    setChatLog: ReturnType<typeof useChatLog>["setChatLog"];
    setIsLLMResponding: (responding: boolean) => void;
    setMessage: (message: string) => void;
    setContextUsage: (usage: ContextUsage) => void;
};
