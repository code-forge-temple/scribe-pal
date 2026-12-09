/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {RefObject, useEffect, useState} from "react";
import {caretPoint} from "./caret";
import {Suggestion} from "./components/ChatInputSuggestions";
import {MenuContent, menuContent} from "./suggestions";

type Menu = MenuContent & {position: {top: number; left: number}};

type MenuOptions = {
    inputRef: RefObject<HTMLTextAreaElement | null>;
    message: string;
    caret: number;
    commands: Suggestion[];
    commandsNotice?: string;
};

const STEPS = new Map([["ArrowDown", 1], ["ArrowUp", -1]]);

const spot = (caret: number, message: string) => `${caret}:${message}`;

/** The menu of references and commands that opens under the caret, and the keys it answers while open. */
export const useSuggestionMenu = ({inputRef, message, caret, commands, commandsNotice}: MenuOptions) => {
    const [menu, setMenu] = useState<Menu | null>(null);
    const [selectedIndex, setSelectedIndex] = useState(0);
    // Where Escape closed the menu. Without it, a command list arriving later reopens the menu, and Enter picks instead of sending.
    const [dismissedAt, setDismissedAt] = useState("");

    // Only until the text or caret moves: coming back to the same spot later must open the menu again.
    useEffect(() => {
        if (dismissedAt && dismissedAt !== spot(caret, message)) {
            setDismissedAt("");
        }
    }, [message, caret, dismissedAt]);

    useEffect(() => {
        const content = menuContent(message, caret, commands, commandsNotice);
        const input = inputRef.current;

        if (!content || dismissedAt === spot(caret, message) || !input) {
            setMenu(null);

            return;
        }

        const position = caretPoint(input, message.slice(0, caret));

        if (!position) return;

        setMenu({...content, position});
        setSelectedIndex(0);
    }, [inputRef, message, caret, commands, commandsNotice, dismissedAt]);

    const close = () => setMenu(null);

    /** Takes the arrows, Enter and Escape while the menu is open; true when it took the key. */
    const handleKey = (event: React.KeyboardEvent, pick: (value: string) => void) => {
        if (!menu) return false;

        const count = menu.suggestions.length;
        const step = count ? STEPS.get(event.key) : undefined;

        if (step !== undefined) {
            event.preventDefault();
            setSelectedIndex((previous) => (previous + step + count) % count);

            return true;
        }

        if (count && event.key === "Enter") {
            event.preventDefault();
            pick(menu.suggestions[selectedIndex].value);

            return true;
        }

        if (event.key !== "Escape") return false;

        event.preventDefault();
        setDismissedAt(spot(caret, message));
        close();

        return true;
    };

    return {menu, selectedIndex, setSelectedIndex, close, handleKey};
};
