/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {DragEvent, useState} from "react";

// Dragged text or links are left to the browser, which puts them in the message.
const carriesFiles = ({dataTransfer}: DragEvent) => dataTransfer.types.includes("Files");

/** Spread `dropHandlers` on the element that takes the files. */
export const useFileDrop = (onFiles: (files: File[]) => void) => {
    const [isOver, setIsOver] = useState(false);

    const onDragOver = (event: DragEvent) => {
        if (!carriesFiles(event)) return;

        event.preventDefault();
        // Or a page with a drop zone of its own would take the files too.
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
        setIsOver(true);
    };

    const onDragLeave = (event: DragEvent) => {
        if (!carriesFiles(event)) return;

        event.stopPropagation();

        // Moving onto a child leaves the element too.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOver(false);
    };

    const onDrop = (event: DragEvent) => {
        if (!carriesFiles(event)) return;

        event.preventDefault();
        event.stopPropagation();
        setIsOver(false);
        onFiles([...event.dataTransfer.files]);
    };

    return {isOver, dropHandlers: {onDragEnter: onDragOver, onDragOver, onDragLeave, onDrop}};
};
