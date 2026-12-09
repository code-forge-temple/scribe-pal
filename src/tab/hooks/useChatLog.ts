/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useState, useEffect, useCallback, useRef} from 'react';
import {EXTENSION_NAME} from '../../common/constants';
import {AttachedFile, ChatBoxIds, ChatMessage, CommandCall, CommandResults, CommandRun} from '../utils/types';
import {generateUniqueId} from '../utils/utils';
import {polyfillGetTabStorage} from '../privilegedAPIs/privilegedAPIs';
import {updateChatBoxStorage} from '../utils/tabStorage';
import {CHAT_LOG_STORAGE_KEY} from '../utils/constants';

export type Sender = "user" | typeof EXTENSION_NAME;

export type NewChatLogParams = {
    text: string;
    sender: Sender;
    loading?: boolean;
    command?: CommandCall;
    commandRun?: CommandRun;
    sentAt?: number;
    attachments?: AttachedFile[];
};

export type ExistingChatLogParams = {
    text: string;
    messageId: string;
    loading?: boolean;
    thinking?: string;
    commandRun?: CommandRun;
    commandResults?: CommandResults;
};

export type UpdateChatLogParams = NewChatLogParams | ExistingChatLogParams;

const isExistingChatLogParams = (params: UpdateChatLogParams): params is ExistingChatLogParams => 'messageId' in params;

export const useChatLog = ({tabId, chatBoxId}: ChatBoxIds) => {
    const [chatLog, setChatLogState] = useState<ChatMessage[]>([]);
    const [isLoaded, setIsLoaded] = useState(false);
    // Until the stored log is in, the log in memory lacks it, and writing that would replace it.
    const loaded = useRef(false);

    const persistChatLog = useCallback((log: ChatMessage[]) => {
        if (!loaded.current) return;

        void updateChatBoxStorage({tabId, chatBoxId}, (chatBoxStorage) => {
            chatBoxStorage[CHAT_LOG_STORAGE_KEY] = log;
        });
    }, [tabId, chatBoxId]);

    useEffect(() => {
        void (async () => {
            try {
                const currentTab = await polyfillGetTabStorage(tabId);
                const storedLog = currentTab.chatBoxes?.[chatBoxId]?.[CHAT_LOG_STORAGE_KEY] as ChatMessage[] | undefined;

                loaded.current = true;

                // What arrived while it loaded (a notice, say) follows the stored messages.
                setChatLogState((added) => {
                    const merged = [...(storedLog ?? []), ...added];

                    if (added.length) persistChatLog(merged);

                    return merged;
                });
            } catch {
                // Unreadable storage: start empty, and keep saving what comes.
                loaded.current = true;
            }

            setIsLoaded(true);
        })();
    }, [tabId, chatBoxId, persistChatLog]);

    function updateChatLog (params: NewChatLogParams, persist?: boolean): string;
    function updateChatLog (params: ExistingChatLogParams, persist?: boolean): undefined;
    function updateChatLog (
        params: UpdateChatLogParams,
        persist: boolean = true
    ): string | undefined {
        if (isExistingChatLogParams(params)) {
            setChatLogState((prevLog) => {
                const updated = prevLog.map((msg): ChatMessage =>
                    msg.id === params.messageId
                        ? {
                            ...msg,
                            text: params.text,
                            loading: params.loading,
                            thinking: "thinking" in params ? params.thinking : msg.thinking,
                            commandRun: "commandRun" in params ? params.commandRun : msg.commandRun,
                            commandResults: "commandResults" in params ? params.commandResults : msg.commandResults
                        }
                        : msg
                );

                if (persist) {
                    persistChatLog(updated);
                }

                return updated;
            });

            return undefined;
        }

        const newId = generateUniqueId();

        setChatLogState((prevLog) => {
            const updated = [
                ...prevLog,
                {...params, id: newId}
            ];

            if (persist) {
                persistChatLog(updated);
            }

            return updated;
        });

        return newId;
    }

    const memoizedUpdateChatLog = useCallback(updateChatLog, [tabId, chatBoxId, updateChatLog]);

    // Applied to the latest log, not a rendered one, so it can't undo an update still on its way.
    const editChatLog = useCallback((change: (log: ChatMessage[]) => ChatMessage[]) => {
        setChatLogState((prevLog) => {
            const updated = change(prevLog);

            if (updated !== prevLog) {
                persistChatLog(updated);
            }

            return updated;
        });
    }, [persistChatLog]);

    return {chatLog, setChatLog: memoizedUpdateChatLog, editChatLog, isLoaded};
};