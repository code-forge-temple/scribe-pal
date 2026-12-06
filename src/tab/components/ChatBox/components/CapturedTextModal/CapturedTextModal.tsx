/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useState, useEffect} from "react";
import styles from "./CapturedTextModal.scss?inline";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import {RichTextArea} from "../RichTextArea";
import {SaveOrCloseLabel} from "../SaveOrCloseLabel";


type CapturedTextModalProps = {
    visible: boolean;
    richText: string;
    // What's stored: richText is a new capture until Save stores it.
    savedRichText: string;
    onUpdate: (updatedText: string) => void;
};

export const CapturedTextModal = withShadowStyles(({
    visible,
    richText,
    savedRichText,
    onUpdate,
}: CapturedTextModalProps) => {
    const [text, setText] = useState(richText);

    // Reset on each opening: an edit dropped by opening another dialog mustn't come back.
    useEffect(() => {
        if (visible) setText(richText);
    }, [visible, richText]);

    if (!visible) return null;

    return (
        <div className="captured-text-modal">
            <div className="contents">
                <RichTextArea
                    value={text}
                    onChange={setText}
                    singleLine={false}
                />
            </div>
            <div className="modal-buttons">
                <button onClick={() => { setText(""); onUpdate(""); }}>Clear</button>
                <button onClick={() => { onUpdate(text); }}><SaveOrCloseLabel isChanged={text !== savedRichText} /></button>
            </div>
        </div>
    );
}, styles);