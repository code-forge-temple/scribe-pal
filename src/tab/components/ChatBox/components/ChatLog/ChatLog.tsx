/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useEffect, useMemo, useRef} from 'react';
import {AttachedFile, ChatMessage} from '../../../../utils/types';
import {MarkdownRenderer} from '../../../MarkdownRenderer';
import {EXTENSION_NAME} from '../../../../../common/constants';
import SpinnerSvg from '../../../../assets/refresh-double.svg';
import ScrollToEndSvg from '../../../../assets/download-circle-solid.svg';
import DeleteMessageSvg from '../../../../assets/bin-full.svg';
import ResendMessageSvg from '../../../../assets/undo.svg';
import ShareMessageHistorySvg from '../../../../assets/share-android.svg';
import CopyMessageSvg from '../../../../assets/copy.svg';
import {Group} from '../../../Group';
import styles from "./ChatLog.scss?inline";
import {useAutoScroll} from '../../../../hooks';
import {Tooltip} from '../Tooltip/Tooltip';
import {withShadowStyles} from '../../../../utils/withShadowStyles';
import {ThinkingAccordion} from '../ThinkingAccordion';
import {CommandSuggestion, SuggestionState} from '../CommandSuggestion';
import {CodeBlockRenderer} from '../../../MarkdownRenderer';
import {parseCommandSuggestion} from '../../../../utils/agenticSignal';
import {nextUserMessages} from '../../../../utils/modelSwitch';
import {ReferenceTag} from '../ReferencesList/components/ReferenceTag';

type ViewAttachment = (files: AttachedFile[], index: number) => void;

const AttachmentTags = ({files, onView}: {files: AttachedFile[]; onView: ViewAttachment}) => (
    <div className="message-attachments">
        {files.map((file, index) => (
            <ReferenceTag key={file.id} text={file.name} tooltip={`Click to view ${file.name}`} onClick={() => onView(files, index)} />
        ))}
    </div>
);

const replyText = (msg: ChatMessage) => msg.text.replace(`${EXTENSION_NAME}: `, "");

const noAnswerNote = (msg: ChatMessage, isStreaming: boolean): string | undefined => {
    if (msg.sender === "user" || msg.loading || isStreaming || replyText(msg).trim() !== "") return undefined;

    return msg.thinking ? "The reply ended while the model was still thinking." : "The model gave no answer.";
};

const NoAnswerNote = ({note}: {note?: string}) => (note ? <span className="no-answer">{note}</span> : null);

type ChatLogProps = {
    messages: ChatMessage[];
    isMinimized: boolean;
    isResponding: boolean;
    onDeleteMessage: (messageId: string, messageIndex: number) => void;
    onCopyMessage: (messageId: string, messageIndex: number) => void;
    onResendMessage: (messageIndex: number) => void;
    onShareMessageHistory: (messageIndex: number) => void;
    commandNames: string[];
    onRunSuggestion: (message: string) => void;
    onSkipSuggestion: (messageId: string) => void;
    onViewAttachment: ViewAttachment;
}

export const ChatLog = withShadowStyles(({
    messages,
    isMinimized,
    isResponding,
    onShareMessageHistory,
    onDeleteMessage,
    onCopyMessage,
    onResendMessage,
    commandNames,
    onRunSuggestion,
    onSkipSuggestion,
    onViewAttachment
}:ChatLogProps) => {
    const {updateScroll, setAutoScroll, userInterruptAutoScroll} = useAutoScroll();
    const chatLogRef = useRef<HTMLDivElement>(null);
    const nextUser = useMemo(() => nextUserMessages(messages), [messages]);
    // The chat box's handlers change with each of its renders; a kept renderer reaches the latest through here.
    const handlers = useRef({onRunSuggestion, onSkipSuggestion});
    const renderers = useRef(new Map<string, {deps: unknown[]; render: CodeBlockRenderer}>());

    handlers.current = {onRunSuggestion, onSkipSuggestion};

    useEffect(() => {
        if (chatLogRef.current) {
            updateScroll(chatLogRef.current);
        }

        const ids = new Set(messages.map(({id}) => id));

        for (const id of renderers.current.keys()) {
            if (!ids.has(id)) renderers.current.delete(id);
        }
    }, [messages, updateScroll]);

    useEffect(() => {
        const currentDiv = chatLogRef.current;

        if (!currentDiv) return;

        currentDiv.addEventListener("scroll", userInterruptAutoScroll);

        return () => {
            currentDiv.removeEventListener("scroll", userInterruptAutoScroll);
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [setAutoScroll, userInterruptAutoScroll, chatLogRef.current]);

    if (isMinimized || !messages.length) {
        return null;
    }

    const isStreaming = (index: number) => isResponding && nextUser[index] === undefined;

    const suggestionRenderer = (msg: ChatMessage, nextUserMessage: ChatMessage | undefined): CodeBlockRenderer => (code, language) => {
        const suggestion = parseCommandSuggestion(code, language, commandNames);

        if (!suggestion) return undefined;

        const ran = nextUserMessage?.text.trim() === suggestion.message;
        const state: SuggestionState = msg.suggestionSkipped ? "skipped" : nextUserMessage ? (ran ? "ran" : "suggested") : "open";

        return (
            <CommandSuggestion
                command={suggestion.command}
                text={suggestion.text}
                state={state}
                disabled={isResponding}
                onRun={() => handlers.current.onRunSuggestion(suggestion.message)}
                onSkip={() => handlers.current.onSkipSuggestion(msg.id)}
            />
        );
    };

    const rendererFor = (msg: ChatMessage, nextUserMessage: ChatMessage | undefined): CodeBlockRenderer => {
        const deps = [msg, nextUserMessage, isResponding, commandNames];
        const kept = renderers.current.get(msg.id);

        if (kept && kept.deps.every((dep, i) => dep === deps[i])) return kept.render;

        const render = suggestionRenderer(msg, nextUserMessage);

        renderers.current.set(msg.id, {deps, render});

        return render;
    };

    return (
        <>
            <Group ref={chatLogRef} className='chat-log'>
                {messages.map((msg, index) => msg.modelSwitch ? (
                    <div key={msg.id || index} className="chat-notice" role="note">
                        <span>Model changed to <b>{msg.modelSwitch.model}</b></span>
                    </div>
                ) : (
                    <div key={msg.id || index} className={`chat-message ${msg.sender}`}>
                        <span className='sender'>
                            <Tooltip text='Delete message'>
                                <DeleteMessageSvg className="delete-message" onClick={() => onDeleteMessage(msg.id, index)} />
                            </Tooltip>
                            <Tooltip text='Share message history'>
                                <ShareMessageHistorySvg className="share-message" onClick={() => onShareMessageHistory(index)} />
                            </Tooltip>
                            <Tooltip text='Copy message'>
                                <CopyMessageSvg className="copy-message" onClick={() => onCopyMessage(msg.id, index)} />
                            </Tooltip>
                            {
                                msg.sender === "user" ? (
                                    <Tooltip text='Rewind & resend message'>
                                        <ResendMessageSvg
                                            className="resend-message"
                                            onClick={() => {
                                                if (msg.sender === "user") {
                                                    onResendMessage(index);
                                                }
                                            }}
                                        />
                                    </Tooltip>
                                ) : (null)
                            }
                            {msg.sender === "user" ? "You" : EXTENSION_NAME}:{" "}
                            {msg.loading && <SpinnerSvg className="spinner" />}
                        </span>
                        {
                            msg.commandResults && (
                                <ThinkingAccordion thinking={msg.commandResults.content} isStreaming={false} label={msg.commandResults.label} />
                            )
                        }
                        {
                            msg.sender !== "user" && msg.thinking && (
                                <ThinkingAccordion
                                    thinking={msg.thinking}
                                    isStreaming={isStreaming(index) && replyText(msg).trim() === ""}
                                />
                            )
                        }
                        <NoAnswerNote note={noAnswerNote(msg, isStreaming(index))} />
                        {
                            (!msg.loading || (msg.commandRun && !msg.commandResults)) && (
                                <MarkdownRenderer
                                    content={replyText(msg)}
                                    codeBlockRenderer={msg.sender !== "user" && /(```|~~~)\s*command/i.test(msg.text) ? rendererFor(msg, nextUser[index]) : undefined}
                                />
                            )
                        }
                        {msg.attachments?.length ? <AttachmentTags files={msg.attachments} onView={onViewAttachment} /> : null}
                    </div>
                ))
                }
            </Group >
            <div
                className='scroll-to-end'
                title="scroll to end"
                onClick={() => setAutoScroll(true)}
            ><ScrollToEndSvg /></div>
        </>
    );
}, styles);