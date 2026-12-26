/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useRef, useState} from 'react';
import styles from "./ChatInput.scss?inline";
import {withShadowStyles} from '../../../../utils/withShadowStyles';
import {ChatInputSuggestions} from './components/ChatInputSuggestions';
import {ContextGauge} from '../ContextGauge';
import {useCaretInView} from './caret';
import {Edit, isBrowserKey, keyEdit, pasted, withSuggestion} from './textEdits';
import {MenuItems} from './suggestions';
import {useSuggestionMenu} from './useSuggestionMenu';

type ChatInputProps = MenuItems & {
    message: string;
    onMessageChange: (value: string) => void;
    onSend: () => void;
    onPasteFiles: (files: File[]) => void;
    disabled?: boolean;
    modelName: string;
    usedTokens: number;
}

export const ChatInput = withShadowStyles(({
    message,
    onMessageChange,
    onSend,
    onPasteFiles,
    references,
    commands,
    commandsNotice,
    disabled = false,
    modelName,
    usedTokens
}: ChatInputProps) => {
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const [caret, setCaret] = useState<number>(0);
    const {menu, selectedIndex, setSelectedIndex, close, handleKey} = useSuggestionMenu({inputRef, message, caret, references, commands, commandsNotice});

    useCaretInView(inputRef, message, caret);

    const apply = (edit: Edit) => {
        onMessageChange(edit.message);
        setCaret(edit.caret);
    };

    const pick = (option: string) => {
        apply(withSuggestion(message, caret, option));
        close();
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        if (disabled) return;

        e.preventDefault();

        const input = inputRef.current;
        const text = e.clipboardData.getData('text');
        const files = [...e.clipboardData.files];

        // Copied from Word or Excel, text comes with a picture of itself.
        if (files.length && !text) {
            onPasteFiles(files);

            return;
        }

        if (input) apply(pasted(message, input.selectionStart ?? 0, input.selectionEnd ?? 0, text));
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (disabled) return;

        e.stopPropagation();

        if (handleKey(e, pick) || isBrowserKey(e)) return;

        e.preventDefault();

        if (e.key === "Enter") {
            onSend();

            return;
        }

        const edit = keyEdit(e.key, message, e.currentTarget.selectionStart ?? 0, e.currentTarget.selectionEnd ?? 0);

        if (edit) apply(edit);
    };

    return (
        <div className="chat-input-container">
            <ContextGauge modelName={modelName} usedTokens={usedTokens} />
            <textarea
                ref={inputRef}
                rows={1}
                name="message"
                aria-label="Message"
                placeholder="Type your message..."
                value={message}
                disabled={disabled}
                onKeyUp={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                }}
                // Text the keys below don't type: the emoji panel, spellcheck, cut, undo.
                onChange={(e) => apply({message: e.target.value, caret: e.target.selectionStart})}
                onPaste={handlePaste}
                onKeyDown={handleKeyDown}
            />
            <button onClick={onSend} disabled={disabled}>Send</button>
            {menu && (
                <ChatInputSuggestions
                    suggestions={menu.suggestions}
                    notice={menu.notice}
                    selectedIndex={selectedIndex}
                    position={menu.position}
                    onSuggestionClick={pick}
                    onSuggestionHover={setSelectedIndex}
                />
            )}
        </div>
    );
}, styles);
