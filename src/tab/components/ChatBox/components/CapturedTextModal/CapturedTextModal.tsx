/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useState} from "react";
import styles from "./CapturedTextModal.scss?inline";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import {RichTextArea} from "../RichTextArea";
import {SaveOrCloseLabel} from "../SaveOrCloseLabel";


type CapturedTextDialogProps = {
    richText: string;
    // What's stored: richText is a new capture until Save stores it.
    savedRichText: string;
    onUpdate: (updatedText: string) => void;
};

const CapturedTextDialog = ({richText, savedRichText, onUpdate}: CapturedTextDialogProps) => {
    const [text, setText] = useState(richText);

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
                <button onClick={() => onUpdate("")}>Clear</button>
                <button onClick={() => onUpdate(text)}><SaveOrCloseLabel isChanged={text !== savedRichText} /></button>
            </div>
        </div>
    );
};

// Mounted anew on each opening and for each capture: an edit dropped by opening another dialog mustn't come back, nor the last text show first.
export const CapturedTextModal = withShadowStyles(({visible, ...dialog}: CapturedTextDialogProps & {visible: boolean}) => (
    visible ? <CapturedTextDialog key={dialog.richText} {...dialog} /> : null
), styles);
