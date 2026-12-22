/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {CAPTURED_IMAGE_TAG, CAPTURED_TAG} from "../../utils/constants";
import {messageTimeStamp} from "../../utils/messageTime";
import {ChatMessage, Message} from "../../utils/types";

export const ROLE = {
    USER: "user",
    SYSTEM: "system",
    ASSISTANT: "assistant"
} as const;

// Attached files stay out of the text: the message keeps them, and the background reads them in for the model.
export const formatMessage = (message: string, {capturedText, capturedImage}: {capturedText: string, capturedImage: string}) => {
    const newMessage = message.replace(
        CAPTURED_IMAGE_TAG,
        capturedImage ? (`\n![Captured Image](${capturedImage})\n`) : ""
    );

    // From a function: in a replacement string, the "$$" or "$&" of captured math or code would be patterns.
    return newMessage.replaceAll(CAPTURED_TAG, () => (capturedText ? "\n```text\n" + capturedText + "\n```\n" : ""));
};

export const systemMessage = (...parts: string[]): Message[] => {
    const prompt = parts.map((part) => part.trim()).filter(Boolean).join("\n\n");

    return prompt ? [{role: ROLE.SYSTEM, content: prompt}] : [];
};

// On a line of its own, so a message opening with a fence, a heading or a list keeps it.
export const stamped = (text: string, at?: number) => at === undefined ? text : `${messageTimeStamp(at)}\n${text}`;

// A command reply's results go to the model just before that reply, as a user message. A command's files went to the workflow.
export const toConversation = (messages: Omit<ChatMessage, "id">[]): Message[] => messages
    .filter((msg) => !msg.loading && !msg.modelSwitch)
    .flatMap((msg): Message[] => [
        ...(msg.commandResults ? [{role: ROLE.USER, content: stamped(msg.commandResults.content, msg.commandResults.receivedAt)}] : []),
        msg.sender === ROLE.USER
            ? {role: ROLE.USER, content: stamped(msg.text, msg.sentAt), ...(msg.attachments && !msg.command ? {files: msg.attachments} : {})}
            : {role: ROLE.ASSISTANT, content: msg.text}
    ]);
