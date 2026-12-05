/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React from 'react';
import styles from "./CommandSuggestion.scss?inline";
import {withShadowStyles} from '../../../../utils/withShadowStyles';

export type SuggestionState = "open" | "ran" | "skipped" | "suggested";

const DONE_LABELS: Record<Exclude<SuggestionState, "open">, string> = {
    ran: "Ran",
    skipped: "Skipped",
    suggested: "Suggested"
};

type CommandSuggestionProps = {
    command: string;
    text: string;
    state: SuggestionState;
    disabled: boolean;
    onRun: () => void;
    onSkip: () => void;
}

export const CommandSuggestion = withShadowStyles(({command, text, state, disabled, onRun, onSkip}: CommandSuggestionProps) => {
    const what = <><b>/{command}</b>{text && `: ${text}`}</>;

    if (state !== "open") {
        return <span className="command-suggestion-done">{DONE_LABELS[state]} {what}</span>;
    }

    return (
        <span className="command-suggestion">
            <span className="command-suggestion-question">Run {what}?</span>
            <span className="command-suggestion-actions">
                <button className="command-suggestion-run" disabled={disabled} onClick={onRun}>Run</button>
                <button className="command-suggestion-skip" disabled={disabled} onClick={onSkip}>Skip</button>
            </span>
        </span>
    );
}, styles);
