/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useRef, useState, useCallback, useMemo} from "react";
import {usePersistentState, useGlobalStorage} from "../../hooks";
import {ChatBoxIds, ContextUsage} from "../../utils/types";
import {LLM_SETTINGS_STORAGE_KEY, LlmSettingsMap, withoutModelSettings} from "../../utils/llmSettings";
import {MODEL_CONTEXT_STORAGE_KEY, ModelContextMap} from "../../utils/modelContext";
import {withModelSwitch} from "../../utils/modelSwitch";
import {referencesWithData} from "../../utils/references";
import {EXTENSION_NAME} from "../../../common/constants";
import {ChatInput} from "./components/ChatInput";
import {ChatLog} from "./components/ChatLog";
import {ChatHeader} from "./components/ChatHeader";
import {useChatLog} from "../../hooks/useChatLog";
import {prefixChatBoxId} from "../../utils/utils";
import {useAttachedFiles} from "../../hooks/useAttachedFiles";
import {useFileDrop} from "../../hooks/useFileDrop";
import {removeChatBoxStorage} from "../../utils/tabStorage";
import styles from "./ChatBox.scss?inline";
import {withShadowStyles} from "../../utils/withShadowStyles";
import {useCommandList} from "./hooks/useCommandList";
import {useModelList} from "./hooks/useModelList";
import {useCommandRuns} from "./hooks/useCommandRuns";
import {useChatBoxFrame} from "./hooks/useChatBoxFrame";
import {useChatDialogs} from "./hooks/useChatDialogs";
import {useInterruptedReplies} from "./hooks/useInterruptedReplies";
import type {ChatSession, ChatState} from "./session";
import {sendChat} from "./sendChat";
import {copyMessage, deleteMessage, MessageContext, resendMessage, runSuggestion, shareMessageHistory, skipSuggestion} from "./messageActions";
import {OpenLargeContext} from "./cards/openLarge";
import {ChatBoxDialogs} from "./components/ChatBoxDialogs";
import {ChatBoxTools} from "./components/ChatBoxTools";
import {ResizeEdges} from "./components/ResizeEdges";

type ChatBoxProps = ChatBoxIds & {
    onRemove: () => void;
    coordsOffset: number;
};

// A page can listen for pastes anywhere in it, the chat box included.
const keepFromPage = (event: React.SyntheticEvent) => event.stopPropagation();

export const ChatBox = withShadowStyles(({tabId, chatBoxId, onRemove, coordsOffset}: ChatBoxProps) => {
    const {boxRef, style, isMinimized, openBox, toggleMinimized, saveResized} = useChatBoxFrame({tabId, chatBoxId}, coordsOffset);
    const [message, setMessage] = usePersistentState<string>("chatBoxMessage", "", {tabId, chatBoxId});
    const {chatLog, setChatLog, editChatLog, isLoaded: isChatLogLoaded} = useChatLog({tabId, chatBoxId});
    const [selectedModel, setSelectedModel, isSelectedModelLoaded] = usePersistentState<string>("chatBoxSelectedModel", "", {tabId, chatBoxId});
    const [isLLMResponding, setIsLLMResponding] = useState<boolean>(false);
    const [capturedText, setCapturedText] = usePersistentState<string>("capturedText", "", {tabId, chatBoxId});
    const [capturedImage, setCapturedImage] = usePersistentState<string>("capturedImage", "", {tabId, chatBoxId});
    const {openDialog, captureDraft, viewedFile, largeCard, openLarge, showDialog, viewFile, selectFile} = useChatDialogs();
    const [promptMessage, setPromptMessage, isPromptMessageLoaded] = usePersistentState<string>("promptMessage", "", {tabId, chatBoxId});

    const notify = (text: string) => setChatLog({text: `${EXTENSION_NAME}: ${text}`, sender: EXTENSION_NAME});

    const {attachedFiles, attach, replaceAttachedFiles, releaseFilesOf, releaseAllFiles} = useAttachedFiles({tabId, chatBoxId}, chatLog, notify);
    const references = useMemo(() => referencesWithData({capturedText, capturedImage, attachedFiles}), [capturedText, capturedImage, attachedFiles]);
    const [contextUsage, setContextUsage] = usePersistentState<ContextUsage>("chatBoxContextUsage", {model: "", promptTokens: 0, replyTokens: 0}, {tabId, chatBoxId});
    const {isOver, dropHandlers} = useFileDrop((files) => { openBox(); attach(files); });

    const [llmSettingsMap, setLlmSettingsMap] = useGlobalStorage<LlmSettingsMap>(LLM_SETTINGS_STORAGE_KEY, {});
    const [modelContextMap] = useGlobalStorage<ModelContextMap>(MODEL_CONTEXT_STORAGE_KEY, {});
    const {models, fetchModels, pollForNewModel, deleteModel} = useModelList({
        notify,
        onDeleted: (modelName) => {
            void setLlmSettingsMap((current) => withoutModelSettings(current, modelName));
            setSelectedModel("");
        },
    });
    const {commands, notice: commandsNoticeText, suggestions: commandSuggestions, names: commandNames, fetchCommands} = useCommandList(message);

    // A reply or a run lands renders after it began, so it reads the state from here.
    const latest = useRef<ChatState>({chatLog, selectedModel, models, llmSettingsMap, modelContextMap, promptMessage});
    const pendingReplyId = useRef<string | undefined>(undefined);
    const stopReply = useRef<(() => void) | undefined>(undefined);
    const isSending = useRef(false);
    // The model the conversation was on, even once deleting it has cleared the selection.
    const lastModel = useRef(selectedModel);

    latest.current = {chatLog, selectedModel, models, llmSettingsMap, modelContextMap, promptMessage};

    if (selectedModel) {
        lastModel.current = selectedModel;
    }

    const session: ChatSession = {latest, pendingReplyId, stopReply, setChatLog, setIsLLMResponding, setMessage, setContextUsage};
    const {startCommandRun, cancelCommandRun, cancelAllCommandRuns} = useCommandRuns(
        session,
        isChatLogLoaded && isSelectedModelLoaded && isPromptMessageLoaded
    );

    useInterruptedReplies(session, isChatLogLoaded);

    const context: MessageContext = {
        ...session,
        commands,
        fetchCommands,
        capturedText,
        capturedImage,
        editChatLog,
        releaseFilesOf,
        startCommandRun,
        cancelCommandRun,
        isSending,
        attachedFiles,
        isLLMResponding,
    };

    // Only a switch from a model the conversation was on: the header also picks the default model while none is selected.
    const handleModelSelect = useCallback((model: string) => {
        const previousModel = lastModel.current;

        setSelectedModel(model);

        if (previousModel && model && model !== previousModel) {
            editChatLog((log) => withModelSwitch(log, model, previousModel));
        }
    }, [setSelectedModel, editChatLog]);

    const handleClose = () => {
        cancelAllCommandRuns();
        stopReply.current?.();
        releaseAllFiles();
        void removeChatBoxStorage({tabId, chatBoxId});
        onRemove();
    };

    return (
        <div id={prefixChatBoxId(chatBoxId)} className="chat-box" data-files-over={isOver} ref={boxRef} style={style} onPaste={keepFromPage} {...dropHandlers}>
            <ChatHeader
                selectedModel={selectedModel}
                models={models}
                onNewModel={pollForNewModel}
                onError={(error: string) => setChatLog({text: error, sender: EXTENSION_NAME})}
                onModelDelete={deleteModel}
                isMinimized={isMinimized}
                onModelSelect={handleModelSelect}
                onModelsRefresh={fetchModels}
                onMinimize={toggleMinimized}
                onClose={handleClose}
                openDialog={openDialog}
                onOpenDialog={showDialog}
            />
            {!isMinimized && (
                <>
                    <OpenLargeContext.Provider value={openLarge}>
                        <ChatLog
                            messages={chatLog}
                            isMinimized={isMinimized}
                            isResponding={isLLMResponding}
                            onDeleteMessage={(messageId: string) => deleteMessage(context, messageId)}
                            onCopyMessage={(messageId: string) => copyMessage(chatLog, messageId)}
                            onResendMessage={(messageIndex: number) => resendMessage(context, messageIndex)}
                            onShareMessageHistory={(messageIndex: number) => shareMessageHistory(chatLog, messageIndex)}
                            commandNames={commandNames}
                            onRunSuggestion={(suggestion: string) => runSuggestion(context, suggestion)}
                            onSkipSuggestion={(messageId: string) => skipSuggestion(context, messageId)}
                            onViewAttachment={(files, id) => viewFile("attachmentViewer", {files, id})}
                        />
                    </OpenLargeContext.Provider>
                    <ChatBoxTools
                        modelName={selectedModel}
                        references={references}
                        attachedFiles={attachedFiles}
                        promptMessage={promptMessage}
                        onCaptured={showDialog}
                        onAttach={attach}
                        onShowDialog={showDialog}
                        onViewAttachedFiles={() => viewFile("attachedFiles", {files: attachedFiles, id: attachedFiles[0].id})}
                        onClearCapturedText={() => setCapturedText("")}
                        onClearCapturedImage={() => setCapturedImage("")}
                        onClearAttachedFiles={() => replaceAttachedFiles([])}
                    />
                    <ChatBoxDialogs
                        openDialog={openDialog}
                        captureDraft={captureDraft}
                        capturedText={capturedText}
                        capturedImage={capturedImage}
                        attachedFiles={attachedFiles}
                        viewedFile={viewedFile}
                        largeCard={largeCard}
                        onSelectFile={selectFile}
                        promptMessage={promptMessage}
                        onCapturedTextSave={setCapturedText}
                        onCapturedImageSave={setCapturedImage}
                        onAttachedFilesSave={replaceAttachedFiles}
                        onPromptSave={setPromptMessage}
                        onClose={() => showDialog(null)}
                    />
                    <ChatInput
                        message={message}
                        onMessageChange={setMessage}
                        onSend={() => { void sendChat(context, message, true, attachedFiles); }}
                        onPasteFiles={attach}
                        references={references}
                        commands={commandSuggestions}
                        commandsNotice={commandsNoticeText}
                        disabled={isLLMResponding}
                        modelName={selectedModel}
                        usedTokens={contextUsage.model === selectedModel ? contextUsage.promptTokens + contextUsage.replyTokens : 0}
                    />
                    <ResizeEdges boxRef={boxRef} onResized={saveResized} />
                </>
            )}
        </div>
    );
}, styles);
