/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {ATTACHED_TAG, CAPTURED_IMAGE_TAG, CAPTURED_TAG} from "./constants";
import {AttachedFile} from "./types";

export type Reference = typeof CAPTURED_TAG | typeof CAPTURED_IMAGE_TAG | typeof ATTACHED_TAG;

type ReferenceData = {capturedText: string; capturedImage: string; attachedFiles: AttachedFile[]};

export const referencesWithData = ({capturedText, capturedImage, attachedFiles}: ReferenceData): Reference[] => {
    const all: [Reference, boolean][] = [
        [CAPTURED_TAG, Boolean(capturedText)],
        [CAPTURED_IMAGE_TAG, Boolean(capturedImage)],
        [ATTACHED_TAG, attachedFiles.length > 0],
    ];

    return all.flatMap(([reference, hasData]) => (hasData ? [reference] : []));
};
