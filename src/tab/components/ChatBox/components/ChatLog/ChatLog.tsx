/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useEffect, useMemo, useRef} from 'react';
import {ChatMessage} from '../../../../utils/types';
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
import {latestSentFiles} from '../../../../utils/attachedFiles';
import {ATTACHED_TAG} from '../../../../utils/constants';
import {ChartBlock} from '../../cards/chart';
import {ResultCards} from '../../cards/ResultCards';
import {AttachmentTags, ViewAttachment} from '../AttachmentTags';

const replyText = (msg: ChatMessage) => msg.text.replace(`${EXTENSION_NAME}: `, "");

const noAnswerNote = (msg: ChatMessage, isStreaming: boolean): string | undefined => {
    if (msg.sender === "user" || msg.loading || isStreaming || replyText(msg).trim() !== "") return undefined;

    return msg.thinking ? "The reply ended while the model was still thinking." : "The model gave no answer.";
};

// A block that is drawn as something else than code: a suggested command or a chart.
const DRAWN_BLOCK = /(```|~~~)\s*(command|chart)\b/i;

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
    const {updateScroll, scrollToEnd, keepEndInView, userInterruptAutoScroll, wheelInterruptAutoScroll} = useAutoScroll();
    const chatLogRef = useRef<HTMLDivElement>(null);
    const nextUser = useMemo(() => nextUserMessages(messages), [messages]);
    const sentFiles = useMemo(() => latestSentFiles(messages), [messages]);
    // The chat box's handlers change with each of its renders; a kept renderer reaches the latest through here.
    const handlers = useRef({onRunSuggestion, onSkipSuggestion, onViewAttachment});
    const renderers = useRef(new Map<string, {deps: unknown[]; render: CodeBlockRenderer}>());

    handlers.current = {onRunSuggestion, onSkipSuggestion, onViewAttachment};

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

        const letGoOfEnd = keepEndInView(currentDiv);

        currentDiv.addEventListener("scroll", userInterruptAutoScroll);
        currentDiv.addEventListener("wheel", wheelInterruptAutoScroll, {passive: true});

        return () => {
            letGoOfEnd();
            currentDiv.removeEventListener("scroll", userInterruptAutoScroll);
            currentDiv.removeEventListener("wheel", wheelInterruptAutoScroll);
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [keepEndInView, userInterruptAutoScroll, wheelInterruptAutoScroll, chatLogRef.current]);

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
                files={suggestion.message.includes(ATTACHED_TAG) ? sentFiles : undefined}
                disabled={isResponding}
                onRun={() => handlers.current.onRunSuggestion(suggestion.message)}
                onSkip={() => handlers.current.onSkipSuggestion(msg.id)}
                onViewFile={(files, id) => handlers.current.onViewAttachment(files, id)}
            />
        );
    };

    const rendererFor = (msg: ChatMessage, nextUserMessage: ChatMessage | undefined): CodeBlockRenderer => {
        const deps = [msg, nextUserMessage, sentFiles, isResponding, commandNames];
        const kept = renderers.current.get(msg.id);

        if (kept && kept.deps.every((dep, i) => dep === deps[i])) return kept.render;

        const suggestion = suggestionRenderer(msg, nextUserMessage);
        const render: CodeBlockRenderer = (code, language) => (language.toLowerCase() === "chart"
            ? <ChartBlock code={code} isWriting={isResponding && !nextUserMessage} />
            : suggestion(code, language));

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
                                    codeBlockRenderer={msg.sender !== "user" && DRAWN_BLOCK.test(msg.text) ? rendererFor(msg, nextUser[index]) : undefined}
                                />
                            )
                        }
                        <ResultCards results={msg.commandResults} />
                        {msg.attachments?.length ? <AttachmentTags files={msg.attachments} onView={onViewAttachment} /> : null}
                    </div>
                ))
                }
            </Group >
            <div
                className='scroll-to-end'
                title="scroll to end"
                onClick={() => scrollToEnd(chatLogRef.current)}
            ><ScrollToEndSvg /></div>
        </>
    );
}, styles);