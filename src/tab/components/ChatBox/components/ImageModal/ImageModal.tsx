/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React from "react";
import styles from "./ImageModal.scss?inline";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import {SaveOrCloseLabel} from "../SaveOrCloseLabel";

type ImageModalProps = {
    visible: boolean;
    imageBase64: string;
    // What's stored: imageBase64 is a new capture until Save stores it.
    savedImageBase64: string;
    onUpdate: (imageBase64: string) => void;
};

export const ImageModal = withShadowStyles(({
    visible,
    imageBase64,
    savedImageBase64,
    onUpdate,
}:ImageModalProps) => {
    if (!visible) return null;

    return (
        <div className="image-modal">
            <div className="image-container">
                {imageBase64 ? <img src={imageBase64} alt="Base64 encoded" /> : false}
            </div>
            <div className="modal-buttons">
                <button onClick={() => onUpdate("")}>Clear</button>
                <button onClick={() => onUpdate(imageBase64)}><SaveOrCloseLabel isChanged={imageBase64 !== savedImageBase64} /></button>
            </div>
        </div>
    );
}, styles);