/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useRef, useEffect, useState, useCallback, useMemo} from "react";
import {usePersistentState, useDraggablePosition, useGlobalStorage} from "../../hooks";
import {AttachedFile, ChatBoxIds, ChatDialog, ChatMessage, CommandCall, CommandMessageData, CommandResults, CommandRun, ContextUsage, Message} from "../../utils/types";
import {DeleteModelResponse, FetchModelsResponse, LlmModel} from "../../services/ollamaService/types";
import {DEFAULT_CONTEXT_WINDOW, LLM_SETTINGS_STORAGE_KEY, LlmSettingsMap, getModelSettings, withoutModelSettings} from "../../utils/llmSettings";
import {MODEL_CONTEXT_STORAGE_KEY, ModelContextMap, resolveContextLimit} from "../../utils/modelContext";
import {AgenticSignalCommand, CommandErrorResponse, CommandJobResponse, FetchCommandsResponse} from "../../services/agenticSignalService/types";
import {
    buildCommandBody,
    chatCommandsPrompt,
    commandFailureText,
    commandInterruptedText,
    commandLostText,
    commandReplySystemPrompt,
    commandResultsLabel,
    commandResultsMessage,
    commandRunningText,
    commandUnavailableText,
    commandsNotice,
    COMMANDS_CHECKING,
    formatCommandResult,
    isEmptyCommandResult,
    parseCommandMessage
} from "../../utils/agenticSignal";
import {MESSAGE_TIME_NOTE, messageTimeStamp} from "../../utils/messageTime";
import {rewoundTo, withModelSwitch, withoutStraySwitches} from "../../utils/modelSwitch";
import {EXTENSION_NAME, MESSAGE_TYPES} from "../../../common/constants";
import {ChatInput} from "./components/ChatInput";
import {ChatLog} from "./components/ChatLog";
import {ChatHeader} from "./components/ChatHeader";
import {useChatLog} from "../../hooks/useChatLog";
import {Tools} from "./components/Tools";
import {useKeepInViewport} from "../../hooks/useKeepInViewport";
import {useContainedWheel} from "../../hooks/useContainedWheel";
import {startCapture} from "../../features/capture/captureTool";
import {CapturedTextModal} from "./components/CapturedTextModal";
import {ReferencesList} from "./components/ReferencesList";
import {prefixChatBoxId} from "../../utils/utils";
import {attachmentsFor, latestSentFiles} from "../../utils/attachedFiles";
import {useAttachedFiles} from "../../hooks/useAttachedFiles";
import PromptSvg from '../../assets/eye-solid.svg';
import CaptureTxtSvg from '../../assets/menu-scale.svg';
import CaptureImgSvg from '../../assets/media-image.svg';
import AttachSvg from '../../assets/attachment.svg';
import {useTheme} from "../../hooks/useTheme";
import {polyfillRuntimeSendMessage, polyfillGetTabStorage, polyfillRuntimeConnect, polyfillSetTabStorage} from "../../privilegedAPIs/privilegedAPIs";
import {browser} from "../../../common/browser";
import styles from "./ChatBox.scss?inline";
import {withShadowStyles} from "../../utils/withShadowStyles";
import {startCaptureImage} from "../../features/capture/captureImageTool";
import {ImageModal} from "./components/ImageModal";
import {ATTACHED_TAG, CAPTURED_IMAGE_TAG, CAPTURED_TAG} from "../../utils/constants";
import {FilesModal} from "./components/FilesModal";
import {PromptModal} from "./components/PromptModal";

// Attached files stay out of the text: the message keeps them, and the background reads them in for the model.
const formatMessage = (message: string, {capturedText, capturedImage}: {capturedText: string, capturedImage: string}) => {
    const newMessage = message.replace(
        CAPTURED_IMAGE_TAG,
        capturedImage ? (`\n![Captured Image](${capturedImage})\n`) : ""
    );

    return newMessage.replace(
        CAPTURED_TAG,
        capturedText ? ("\n```text\n" + capturedText + "\n```\n") : ""
    );
}

const ROLE = {
    USER: "user",
    SYSTEM: "system",
    ASSISTANT: "assistant"
} as const;

// One array for every render: the files modal resets its list whenever this changes.
const NO_FILES: AttachedFile[] = [];

const NO_ANSWER: CommandErrorResponse = {success: false, code: "no_answer", error: "The extension's background script didn't answer."};

const systemMessage = (...parts: string[]): Message[] => {
    const prompt = parts.map((part) => part.trim()).filter(Boolean).join("\n\n");

    return prompt ? [{role: ROLE.SYSTEM, content: prompt}] : [];
};

// On a line of its own, so a message opening with a fence, a heading or a list keeps it.
const stamped = (text: string, at?: number) => at === undefined ? text : `${messageTimeStamp(at)}\n${text}`;

// A command reply's results go to the model just before that reply, as a user message. A command's files went to the workflow.
const toConversation = (messages: Omit<ChatMessage, "id">[]): Message[] => messages
    .filter((msg) => !msg.loading && !msg.modelSwitch)
    .flatMap((msg): Message[] => [
        ...(msg.commandResults ? [{role: ROLE.USER, content: stamped(msg.commandResults.content, msg.commandResults.receivedAt)}] : []),
        msg.sender === ROLE.USER
            ? {role: ROLE.USER, content: stamped(msg.text, msg.sentAt), ...(msg.attachments && !msg.command ? {files: msg.attachments} : {})}
            : {role: ROLE.ASSISTANT, content: msg.text}
    ]);

const askAgenticSignal = (payload: CommandMessageData[keyof CommandMessageData]): Promise<CommandJobResponse> =>
    polyfillRuntimeSendMessage<CommandJobResponse | undefined>(payload)
        .then((response) => response ?? NO_ANSWER)
        .catch(() => NO_ANSWER);

const cancelJob = (job: string) => {
    void polyfillRuntimeSendMessage({type: MESSAGE_TYPES.CANCEL_COMMAND, job});
};

type ChatBoxProps = ChatBoxIds & {
    onRemove: () => void;
    coordsOffset: number;
};

export const ChatBox = withShadowStyles(({tabId, chatBoxId, onRemove, coordsOffset}: ChatBoxProps) => {
    const boxRef = useRef<HTMLDivElement>(null);
    const [isVisible, setIsVisible] = useState(false);
    const [position, setPosition, handleDrag] = useDraggablePosition(
        {tabId, chatBoxId},
        {
            left:  `calc(100% - 600px - ${30 * coordsOffset}px)`,
            top: `calc(210px + ${30 * coordsOffset}px)`
        });
    const [message, setMessage] = usePersistentState<string>("chatBoxMessage", "", {tabId, chatBoxId});
    const {chatLog, setChatLog, editChatLog, isLoaded: isChatLogLoaded} = useChatLog({tabId, chatBoxId});
    const [selectedModel, setSelectedModel, isSelectedModelLoaded] = usePersistentState<string>("chatBoxSelectedModel", "", {tabId, chatBoxId});
    const [models, setModels] = useState<LlmModel[]>([]);
    const [commands, setCommands] = useState<AgenticSignalCommand[]>([]);
    // Until the first answer; later fetches keep showing the last one until theirs arrives.
    const [commandsNoticeText, setCommandsNoticeText] = useState<string | undefined>(COMMANDS_CHECKING);
    const [isMinimized, setIsMinimized] = usePersistentState<boolean>("chatBoxMinimized", false, {tabId, chatBoxId});
    const [isExpanded, setIsExpanded] = usePersistentState<boolean>("chatBoxExpanded", false, {tabId, chatBoxId});
    const [isLLMResponding, setIsLLMResponding] = useState<boolean>(false);
    const [capturedText, setCapturedText] = usePersistentState<string>("capturedText", "", {tabId, chatBoxId});
    const [capturedImage, setCapturedImage] = usePersistentState<string>("capturedImage", "", {tabId, chatBoxId});
    const [openDialog, setOpenDialog] = useState<ChatDialog | null>(null);
    const [captureDraft, setCaptureDraft] = useState<{text?: string; image?: string}>({});
    const [promptMessage, setPromptMessage, isPromptMessageLoaded] = usePersistentState<string>("promptMessage", "", {tabId, chatBoxId});

    // Opening or closing any dialog drops a capture that wasn't saved.
    const showDialog = (dialog: ChatDialog | null) => {
        setCaptureDraft({});
        setOpenDialog(dialog);
    };

    const {attachedFiles, attach, replaceAttachedFiles, releaseFilesOf, releaseAllFiles} = useAttachedFiles(
        {tabId, chatBoxId},
        chatLog,
        (text) => setChatLog({text: `${EXTENSION_NAME}: ${text}`, sender: EXTENSION_NAME})
    );
    const [contextUsage, setContextUsage] = usePersistentState<ContextUsage>("chatBoxContextUsage", {model: "", promptTokens: 0, replyTokens: 0}, {tabId, chatBoxId});
    const [viewedAttachment, setViewedAttachment] = useState<{files: AttachedFile[]; index: number} | null>(null);

    const [llmSettingsMap, setLlmSettingsMap] = useGlobalStorage<LlmSettingsMap>(LLM_SETTINGS_STORAGE_KEY, {});
    const [modelContextMap] = useGlobalStorage<ModelContextMap>(MODEL_CONTEXT_STORAGE_KEY, {});

    // Keyed by the reply's message id; a run is cancelled by removing it from here.
    const commandRuns = useRef(new Map<string, {job?: string; timer?: ReturnType<typeof setTimeout>}>());
    // A run's polling outlives the render that started it, so it reads the state from here.
    const latest = useRef({chatLog, selectedModel, models, llmSettingsMap, modelContextMap, promptMessage});
    const pendingReplyId = useRef<string | undefined>(undefined);
    // A command missing from the list is looked up again before it's sent: a second click meanwhile mustn't send it twice.
    const isSending = useRef(false);
    // The model the conversation was on, even once deleting it has cleared the selection.
    const lastModel = useRef(selectedModel);

    latest.current = {chatLog, selectedModel, models, llmSettingsMap, modelContextMap, promptMessage};

    if (selectedModel) {
        lastModel.current = selectedModel;
    }

    const updateTheme = useTheme(boxRef);

    const fetchModels = useCallback(() => {
        void polyfillRuntimeSendMessage<FetchModelsResponse | undefined>({type: MESSAGE_TYPES.FETCH_MODELS}).then((response) => {
            if (response?.success) {
                setModels(response.models);
            } else {
                setChatLog({
                    text: `${EXTENSION_NAME}: ${response?.error
                        ? "Error fetching models: " + response.error
                        : "No models received from service worker."
                    }`,
                    sender: EXTENSION_NAME
                });

                setModels([]);
            }
        });
    }, [setModels, setChatLog]);

    const fetchCommands = useCallback(async () => {
        const response = await polyfillRuntimeSendMessage<FetchCommandsResponse | undefined>({type: MESSAGE_TYPES.FETCH_COMMANDS})
            .catch(() => undefined);

        setCommands(response?.success ? response.commands : []);
        setCommandsNoticeText(commandsNotice(response));

        return response;
    }, [setCommands]);

    const commandSuggestions = useMemo(
        () => commands.map(({command, description}) => ({value: `/${command}`, description})),
        [commands]
    );
    const commandNames = useMemo(() => commands.map(({command}) => command), [commands]);

    const pollForNewModel = useCallback((targetModel: string) => {
        const intervalId = setInterval(() => {
            void polyfillRuntimeSendMessage<FetchModelsResponse | undefined>({type: MESSAGE_TYPES.FETCH_MODELS}).then((response) => {
                if (response?.success) {
                    setModels(response.models);

                    if (response.models.some((model) => model.name.startsWith(targetModel))) {
                        clearInterval(intervalId);
                    }
                }
            });
        }, 2000);
    }, [setModels]);

    useEffect(() => {
        fetchModels();
        void fetchCommands();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Commands come and go as workflows are switched on and off in Agentic Signal.
    const startsWithCommand = /^\s*\//.test(message);

    useEffect(() => {
        if (startsWithCommand) {
            void fetchCommands();
        }
    }, [startsWithCommand, fetchCommands]);

    useEffect(() => {
        requestAnimationFrame(() => {
            setIsVisible(true);
        });
    }, []);

    useEffect(() => {
        return handleDrag(boxRef);
    }, [handleDrag]);

    useEffect(() => {
        const listener = (message: any) => {
            if (message.type === MESSAGE_TYPES.ACTION_OLLAMA_HOST_UPDATED) {
                fetchModels();
            } else if (message.type === MESSAGE_TYPES.ACTION_AGENTIC_SIGNAL_UPDATED) {
                void fetchCommands();
            } else if (message.type === MESSAGE_TYPES.ACTION_UPDATE_THEME) {
                void updateTheme();
            }
        };

        browser.runtime.onMessage.addListener(listener);

        return () => {
            browser.runtime.onMessage.removeListener(listener);
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [updateTheme]);

    useEffect(() => {
        const listener = (event: MessageEvent<{type?: string; visible: boolean}>) => {
            const {type, visible} = event.data;

            if (type === MESSAGE_TYPES.TOGGLE_CHAT_VISIBILITY) {
                setIsVisible(visible);
            }
        };

        window.addEventListener("message", listener);

        return () => {
            window.removeEventListener("message", listener);
        };
    }, []);

    useKeepInViewport({ref: boxRef, position, setPosition, isVisible, triggerCheck: isExpanded});
    useContainedWheel(boxRef);

    const streamReply = (
        conversation: Message[],
        pendingMessageId: string,
        {clearInput, model = latest.current.selectedModel, keepModelSystem = false}: {clearInput: boolean; model?: string; keepModelSystem?: boolean}
    ) => {
        const {think, temperature, contextWindow} = getModelSettings(latest.current.llmSettingsMap, model);

        pendingReplyId.current = pendingMessageId;

        // The port closing before a final chunk is a silent failure otherwise — the service
        // worker being torn down mid-request (a slow model load will do it) looks identical
        // to the model simply never answering.
        let settled = false;

        polyfillRuntimeConnect({
            name: MESSAGE_TYPES.FETCH_AI_RESPONSE,
            data: {
                type: MESSAGE_TYPES.FETCH_AI_RESPONSE,
                messages: conversation,
                model,
                ...(think !== undefined ? {think} : {}),
                ...(temperature !== undefined ? {temperature} : {}),
                ...(contextWindow !== undefined ? {contextWindow} : {}),
                ...(keepModelSystem ? {keepModelSystem} : {}),
            },
            onMessage: (response) => {
                if ("error" in response) {
                    settled = true;

                    setChatLog({
                        text: `${EXTENSION_NAME}: Sorry, there was an error: ${response.error}`,
                        messageId: pendingMessageId,
                    });
                    setIsLLMResponding(false);
                } else {
                    setChatLog({text: response.reply, thinking: response.thinking, messageId: pendingMessageId}, response.final === true);

                    if (response.final) {
                        settled = true;

                        setIsLLMResponding(false);

                        if (response.promptEvalCount !== undefined || response.evalCount !== undefined) {
                            setContextUsage({
                                model,
                                promptTokens: response.promptEvalCount ?? 0,
                                replyTokens: response.evalCount ?? 0
                            });
                        } else {
                            setContextUsage({model: "", promptTokens: 0, replyTokens: 0});
                        }
                    }
                }

                if (clearInput) {
                    setMessage("");
                }
            },
            onDisconnect: () => {
                if (settled) return;

                setChatLog({
                    text: `${EXTENSION_NAME}: The connection closed before a response arrived.`
                        + " A slow model load can outlast the service worker — try again, or lower the model's context size.",
                    messageId: pendingMessageId,
                });
                setIsLLMResponding(false);
            },
        });
    };

    const replyToCommand = (messageId: string, run: CommandRun, commandResults: CommandResults) => {
        const {chatLog, promptMessage} = latest.current;
        const index = chatLog.findIndex((msg) => msg.id === messageId);

        streamReply([
            ...systemMessage(commandReplySystemPrompt(run), promptMessage, MESSAGE_TIME_NOTE),
            ...toConversation(index === -1 ? chatLog : chatLog.slice(0, index)),
            {role: ROLE.USER, content: stamped(commandResults.content, commandResults.receivedAt)}
        ], messageId, {clearInput: false, model: modelFor(run)});
    };

    const modelFor = (run: CommandRun) => {
        const {models, selectedModel} = latest.current;

        return run.model && (!models.length || models.some(({name}) => name === run.model)) ? run.model : selectedModel;
    };

    const answerFromResult = (messageId: string, run: CommandRun, result: unknown) => {
        const {llmSettingsMap, modelContextMap} = latest.current;
        const model = modelFor(run);
        const finishedRun: CommandRun = {command: run.command, description: run.description, request: run.request, model};

        if (isEmptyCommandResult(result) || !model) {
            setChatLog({
                text: `${EXTENSION_NAME}: ${isEmptyCommandResult(result) ? `/${run.command} finished without a result.` : formatCommandResult(result)}`,
                messageId,
                commandRun: finishedRun
            });
            setIsLLMResponding(false);

            return;
        }

        const {limit} = resolveContextLimit(model, getModelSettings(llmSettingsMap, model), modelContextMap[model]);
        const commandResults: CommandResults = {
            label: commandResultsLabel(run.command),
            content: commandResultsMessage(run.command, run.request, result, limit ?? DEFAULT_CONTEXT_WINDOW),
            receivedAt: Date.now()
        };

        setChatLog({text: `${EXTENSION_NAME}: `, messageId, loading: true, commandRun: finishedRun, commandResults});

        replyToCommand(messageId, finishedRun, commandResults);
    };

    const followCommandRun = (messageId: string, run: CommandRun, response: CommandJobResponse) => {
        const active = commandRuns.current.get(messageId);

        if (!active) {
            if (response.success && response.status === "running") {
                cancelJob(response.job);
            }

            return;
        }

        if (response.success && response.status === "running") {
            if (active.job !== response.job) {
                active.job = response.job;

                setChatLog({
                    text: `${EXTENSION_NAME}: ${commandRunningText(run.command)}`,
                    messageId,
                    loading: true,
                    commandRun: {...run, job: response.job}
                });
            }

            active.timer = setTimeout(() => {
                void askAgenticSignal({type: MESSAGE_TYPES.CHECK_COMMAND, job: response.job})
                    .then((checked) => followCommandRun(messageId, run, checked));
            }, response.retryAfter * 1000);

            return;
        }

        commandRuns.current.delete(messageId);

        if (!response.success) {
            setChatLog({
                text: `${EXTENSION_NAME}: ${response.code === "not_found" && active.job ? commandLostText(run.command) : commandFailureText(run.command, response)}`,
                messageId
            });
            setIsLLMResponding(false);

            return;
        }

        answerFromResult(messageId, run, response.result);
    };

    const startCommandRun = async ({name, description, body}: CommandCall, request: string, clearInput: boolean) => {
        const run: CommandRun = {command: name, description, request, model: selectedModel};
        const pendingMessageId = setChatLog({
            text: `${EXTENSION_NAME}: ${commandRunningText(name)}`,
            sender: EXTENSION_NAME,
            loading: true,
            commandRun: run
        });

        commandRuns.current.set(pendingMessageId, {});
        pendingReplyId.current = pendingMessageId;

        const response = await askAgenticSignal({type: MESSAGE_TYPES.START_COMMAND, command: name, body});

        if (clearInput) {
            setMessage("");
        }

        followCommandRun(pendingMessageId, run, response);
    };

    const cancelCommandRun = (messageId: string): boolean => {
        const active = commandRuns.current.get(messageId);

        if (!active) return false;

        commandRuns.current.delete(messageId);
        clearTimeout(active.timer);

        if (active.job) {
            cancelJob(active.job);
        }

        return true;
    };

    // Polling lives here, not in the service worker: Chrome stops a worker whose own timers are its only activity.
    useEffect(() => {
        if (!isChatLogLoaded || !isSelectedModelLoaded || !isPromptMessageLoaded) return;

        for (const msg of chatLog) {
            if (!msg.loading || !msg.commandRun) continue;

            setIsLLMResponding(true);

            if (msg.commandResults) {
                replyToCommand(msg.id, msg.commandRun, msg.commandResults);
            } else if (msg.commandRun.job) {
                commandRuns.current.set(msg.id, {job: msg.commandRun.job});
                pendingReplyId.current = msg.id;

                followCommandRun(msg.id, msg.commandRun, {success: true, status: "running", job: msg.commandRun.job, retryAfter: 0});
            } else {
                setChatLog({text: `${EXTENSION_NAME}: ${commandInterruptedText(msg.commandRun.command)}`, messageId: msg.id});
                setIsLLMResponding(false);
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isChatLogLoaded, isSelectedModelLoaded, isPromptMessageLoaded]);

    // Shared by send and re-send: `history` is the log before the user message.
    const respond = (
        history: ChatMessage[],
        userMessage: Pick<ChatMessage, "text" | "command" | "attachments">,
        {resendIndex, clearInput}: {resendIndex?: number; clearInput: boolean}
    ) => {
        const isResend = resendIndex !== undefined;
        const sentAt = Date.now();

        if (!isResend) {
            setChatLog({text: userMessage.text, sender: ROLE.USER, command: userMessage.command, sentAt, attachments: userMessage.attachments});
        }

        if (!userMessage.command && !selectedModel) {
            setChatLog({
                text: `${EXTENSION_NAME}: Please select a model before ${isResend ? "resending" : "sending"} a message.`,
                sender: EXTENSION_NAME
            });

            return;
        }

        if (isResend) {
            for (let i = chatLog.length - 1; i > resendIndex; i--) {
                cancelCommandRun(chatLog[i].id);
            }

            releaseFilesOf(chatLog.slice(resendIndex + 1), chatLog.slice(0, resendIndex + 1));
            editChatLog((log) => rewoundTo(log, chatLog[resendIndex].id, selectedModel, sentAt));
        }

        setIsLLMResponding(true);

        if (userMessage.command) {
            void startCommandRun(userMessage.command, parseCommandMessage(userMessage.text)?.text ?? "", clearInput);

            return;
        }

        const pendingMessageId = setChatLog({
            text: `${EXTENSION_NAME}: `,
            sender: EXTENSION_NAME,
            loading: true
        });

        // A request that brings a system message loses the model's own (its Modelfile SYSTEM). The user's Prompt has
        // always replaced it; ScribePal's notes alone mustn't.
        streamReply([
            ...systemMessage(promptMessage, commands.length ? chatCommandsPrompt(commands) : "", MESSAGE_TIME_NOTE),
            ...toConversation([...history, {sender: ROLE.USER, text: userMessage.text, sentAt, attachments: userMessage.attachments}])
        ], pendingMessageId, {clearInput, keepModelSystem: !promptMessage.trim()});
    };

    const send = async (text: string, fromInput: boolean, files: AttachedFile[] = attachedFiles) => {
        if (text.trim() === "" || isSending.current) return;

        isSending.current = true;

        try {
            await sendNow(text, fromInput, files);
        } finally {
            isSending.current = false;
        }
    };

    const sendNow = async (text: string, fromInput: boolean, files: AttachedFile[]) => {
        const commandMessage = parseCommandMessage(text);

        if (commandMessage) {
            const findListed = (list: AgenticSignalCommand[]) => list.find(({command}) => command === commandMessage.command);
            const listed = findListed(commands);
            // Refetched once: the list may predate the workflow being switched on.
            const response = listed ? undefined : await fetchCommands();
            const command = listed ?? (response?.success ? findListed(response.commands) : undefined);

            if (command) {
                respond(chatLog, {
                    text,
                    command: {
                        name: command.command,
                        description: command.description,
                        body: buildCommandBody(commandMessage.text, {capturedText, capturedImage, attachedFiles: files})
                    },
                    attachments: attachmentsFor(text, files)
                }, {clearInput: fromInput});

                return;
            }

            // Without Agentic Signal set up, "/..." is an ordinary message.
            if (response && !(response.success === false && response.code === "not_configured")) {
                setChatLog({
                    text: `${EXTENSION_NAME}: ${commandUnavailableText(commandMessage.command, response.success ? undefined : response.error)}`,
                    sender: EXTENSION_NAME
                });

                return;
            }
        }

        respond(chatLog, {
            text: formatMessage(text, {capturedText, capturedImage}),
            attachments: attachmentsFor(text, files)
        }, {clearInput: fromInput});
    };

    const handleSend = () => { void send(message, true); };

    // Its @attached-files passes on the files the conversation is about, whatever is attached now.
    const handleRunSuggestion = (suggestion: string) => {
        if (isLLMResponding) return;

        const files = latestSentFiles(chatLog);

        if (suggestion.includes(ATTACHED_TAG) && !files) {
            setChatLog({text: `${EXTENSION_NAME}: No message in this chat sent files for ${ATTACHED_TAG} to pass on to the command.`, sender: EXTENSION_NAME});

            return;
        }

        void send(suggestion, false, files);
    };

    const handleSkipSuggestion = (messageId: string) => {
        editChatLog((log) => log.map((msg) => msg.id === messageId ? {...msg, suggestionSkipped: true} : msg));
    };

    const handleResendMessage = (messageIndex: number) => {
        const msg = chatLog[messageIndex];

        if (!msg || msg.sender !== ROLE.USER || isLLMResponding) return;

        respond(chatLog.slice(0, messageIndex), msg, {resendIndex: messageIndex, clearInput: false});
    };

    // Only a switch from a model the conversation was on: the header also picks the default model while none is selected.
    const handleModelSelect = useCallback((model: string) => {
        const previousModel = lastModel.current;

        setSelectedModel(model);

        if (previousModel && model && model !== previousModel) {
            editChatLog((log) => withModelSwitch(log, model, previousModel));
        }
    }, [setSelectedModel, editChatLog]);

    const handleShareMessageHistory = (messageIndex: number) => {
        const historyToShare = chatLog
            .slice(0, messageIndex + 1)
            .filter((msg) => !msg.loading && !msg.modelSwitch)
            .map((msg) => {
                const sender = msg.sender === ROLE.USER ? "You" : EXTENSION_NAME;
                const content = msg.text.replace(`${EXTENSION_NAME}: `, "");

                return `**${sender}:**\n${content}`;
            })
            .join("\n\n---\n\n");

        navigator.clipboard.writeText(historyToShare).then(() => {
            console.log("Message history copied to clipboard");
        }).catch((err) => {
            console.error("Failed to copy message history:", err);
        });
    };

    const handleClose = () => {
        for (const messageId of [...commandRuns.current.keys()]) {
            cancelCommandRun(messageId);
        }

        releaseAllFiles();

        void (async () => {
            const tabStorage = await polyfillGetTabStorage(tabId);

            if (tabStorage.chatBoxes?.[chatBoxId]) {
                delete tabStorage.chatBoxes[chatBoxId];

                await polyfillSetTabStorage(tabId, tabStorage);
            }
        })();

        onRemove();
    };

    const handleModelDelete = (modelName: string) => {
        if (!window.confirm("Are you sure you want to delete this model?")) {
            return;
        }

        void polyfillRuntimeSendMessage<DeleteModelResponse | undefined>({type: MESSAGE_TYPES.DELETE_MODEL, model: modelName}).then((response) => {
            if (response?.success) {
                void setLlmSettingsMap((current) => withoutModelSettings(current, modelName));
                setSelectedModel("");
                fetchModels();
            } else {
                setChatLog({
                    text: `${EXTENSION_NAME}: Failed to delete model: ${response?.error ? response.error : "Unknown error"
                    }`,
                    sender: EXTENSION_NAME
                });
            }
        });
    };

    const handleDeleteMessage = (messageId: string) => {
        const isPendingReply = isLLMResponding && messageId === pendingReplyId.current;
        const cancelledRun = cancelCommandRun(messageId);

        // Ollama's abort stops every stream of the extension, other chat boxes' too: only for the reply in progress.
        if (isPendingReply && !cancelledRun) {
            void polyfillRuntimeSendMessage({type: MESSAGE_TYPES.ABORT_AI_RESPONSE});
        }

        if (isPendingReply || cancelledRun) {
            setIsLLMResponding(false);
        }

        releaseFilesOf(chatLog.filter((msg) => msg.id === messageId), chatLog.filter((msg) => msg.id !== messageId));
        editChatLog((log) => withoutStraySwitches(log.filter((msg) => msg.id !== messageId)));

        // The old count would now read high, and nothing will re-measure until the next send.
        setContextUsage({model: "", promptTokens: 0, replyTokens: 0});
    };

    const handleMinimize = () => { setIsMinimized(!isMinimized); };
    const handleExpand = () => {setIsExpanded(!isExpanded); };

    const toggleChatVisibility = (visible: boolean) => {
        window.postMessage(
            {
                type: MESSAGE_TYPES.TOGGLE_CHAT_VISIBILITY,
                visible,
            },
            "*"
        );
    };

    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = [...(event.target.files ?? [])];

        if (!files.length) return;

        void attach(files);

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    return (
        <div
            id={prefixChatBoxId(chatBoxId)}
            className="chat-box"
            ref={boxRef}
            style={{
                left: position.left,
                top: position.top,
                display: isVisible ? "flex" : "none",
                opacity: isVisible ? 1 : 0,
                transition: 'opacity 0.3s ease-in-out',
                width: isExpanded ? '800px' : '',
            }} >
            <ChatHeader
                selectedModel={selectedModel}
                models={models}
                onNewModel={pollForNewModel}
                onError={(error: string) => setChatLog({text: error, sender: EXTENSION_NAME})}
                onModelDelete={handleModelDelete}
                isMinimized={isMinimized}
                isExpanded={isExpanded}
                onModelSelect={handleModelSelect}
                onModelsRefresh={fetchModels}
                onExpand={handleExpand}
                onMinimize={handleMinimize}
                onClose={handleClose}
                openDialog={openDialog}
                onOpenDialog={showDialog}
            />
            {!isMinimized && (
                <>
                    <ChatLog
                        messages={chatLog}
                        isMinimized={isMinimized}
                        isResponding={isLLMResponding}
                        onDeleteMessage={handleDeleteMessage}
                        onCopyMessage={(msgId: string) => {
                            const foundMessage = chatLog.find((msg) => msg.id === msgId);
                            const message = (foundMessage?.text ?? '').replace(`${EXTENSION_NAME}: `, "");

                            void navigator.clipboard.writeText(message);
                        }}
                        onResendMessage={handleResendMessage}
                        onShareMessageHistory={handleShareMessageHistory}
                        commandNames={commandNames}
                        onRunSuggestion={handleRunSuggestion}
                        onSkipSuggestion={handleSkipSuggestion}
                        onViewAttachment={(files, index) => { setViewedAttachment({files, index}); showDialog("attachmentViewer"); }}
                    />
                    <input
                        ref={fileInputRef}
                        type="file"
                        name="attachments"
                        aria-label="Attach files"
                        multiple
                        style={{display: "none"}}
                        onChange={handleFileChange}
                    />
                    <Tools actions={[
                        {
                            call: () => {
                                toggleChatVisibility(false);

                                startCapture((capturedText) => {
                                    toggleChatVisibility(true);

                                    showDialog("capturedText");
                                    setCaptureDraft({text: capturedText});
                                });
                            },
                            label: <>Capture <CaptureTxtSvg className={capturedText ? "icon" : ""} /></>,
                            tooltip: "capture text",
                        },
                        {
                            call: () => {
                                toggleChatVisibility(false);

                                startCaptureImage((capturedImageBase64) => {
                                    toggleChatVisibility(true);

                                    showDialog("capturedImage");
                                    setCaptureDraft({image: capturedImageBase64});
                                });
                            },
                            label: <>Capture <CaptureImgSvg className={capturedImage ? "icon" : ""} /></>,
                            tooltip: "capture image",
                        },
                        {
                            call: () => {
                                if (fileInputRef.current) {
                                    fileInputRef.current.click();
                                }
                            },
                            label: <>Attach <AttachSvg className={attachedFiles.length ? "icon" : ""} /></>,
                            tooltip: "attach files",
                        },
                        {
                            call: () => {
                                showDialog("prompt");
                            },
                            label: "Prompt",
                            tooltip: "add prompt",
                            icon: promptMessage ? <PromptSvg className="icon" /> : undefined
                        },
                    ]} />
                    <ReferencesList list={[
                        ... (capturedText ? [
                            {
                                text: CAPTURED_TAG,
                                tooltip: "Click to view captured text",
                                onClick: () => {
                                    showDialog("capturedText");
                                },
                                onClose: () => {
                                    setCapturedText("");
                                }
                            }
                        ] : []),
                        ... (capturedImage ? [
                            {
                                text: CAPTURED_IMAGE_TAG,
                                tooltip: "Click to view captured image",
                                onClick: () => {
                                    showDialog("capturedImage");
                                },
                                onClose: () => {
                                    setCapturedImage("");
                                }
                            }
                        ] : []),
                        ... (attachedFiles.length ? [
                            {
                                text: ATTACHED_TAG,
                                tooltip: "Click to view attached files",
                                onClick: () => {
                                    showDialog("attachedFiles");
                                },
                                onClose: () => {
                                    replaceAttachedFiles([]);
                                }
                            }
                        ] : []),

                    ]} />
                    <CapturedTextModal
                        visible={openDialog === "capturedText"}
                        richText={captureDraft.text ?? capturedText}
                        savedRichText={capturedText}
                        onUpdate={(txt:string) => { setCapturedText(txt); showDialog(null); }} />
                    <FilesModal
                        visible={openDialog === "attachedFiles"}
                        files={attachedFiles}
                        onUpdate={(files: AttachedFile[]) => { replaceAttachedFiles(files); showDialog(null); }} />
                    <FilesModal
                        visible={openDialog === "attachmentViewer"}
                        files={viewedAttachment?.files ?? NO_FILES}
                        selectedIndex={viewedAttachment?.index}
                        readOnly={true}
                        onUpdate={() => showDialog(null)} />
                    <ImageModal
                        visible={openDialog === "capturedImage"}
                        imageBase64={captureDraft.image ?? capturedImage}
                        savedImageBase64={capturedImage}
                        onUpdate={(txt:string) => { setCapturedImage(txt); showDialog(null); }} />
                    <PromptModal
                        visible={openDialog === "prompt"}
                        prompt={promptMessage}
                        onUpdate={(txt:string) => { setPromptMessage(txt); showDialog(null); }} />
                    <ChatInput
                        message={message}
                        onMessageChange={setMessage}
                        onSend={handleSend}
                        commands={commandSuggestions}
                        commandsNotice={commandsNoticeText}
                        disabled={isLLMResponding}
                        modelName={selectedModel}
                        usedTokens={contextUsage.model === selectedModel ? contextUsage.promptTokens + contextUsage.replyTokens : 0}
                    />
                </>
            )}
        </div>
    );
}, styles);