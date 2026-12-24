/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React from "react";
import {AttachedFile} from "../../../../utils/types";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import {ReferenceTag} from "../ReferencesList/components/ReferenceTag";
import styles from "./AttachmentTags.scss?inline";

export type ViewAttachment = (files: AttachedFile[], id: string) => void;

type AttachmentTagsProps = {
    files: AttachedFile[];
    onView: ViewAttachment;
};

export const AttachmentTags = withShadowStyles(({files, onView}: AttachmentTagsProps) => (
    <span className="attachment-tags">
        {files.map(({id, name}) => (
            <ReferenceTag key={id} text={name} tooltip={`Click to view ${name}`} onClick={() => onView(files, id)} />
        ))}
    </span>
), styles);
