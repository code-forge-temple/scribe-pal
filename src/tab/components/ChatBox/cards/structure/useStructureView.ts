/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {RefObject, useEffect, useRef, useState} from "react";
import {StructureData, StructureFile, structureReference} from "../../../../utils/structureData";
import {drawStructure, LeftView, load3dLibrary, StructureView, ViewAngle} from "./structureView";

// For a card drawn anew when its chat box opens again.
const MAX_LEFT = 16;
const leftViews = new Map<string, LeftView>();

const remember = (key: string, left: LeftView) => {
    leftViews.delete(key);
    leftViews.set(key, left);

    const [oldest] = leftViews.keys();

    if (leftViews.size > MAX_LEFT) leftViews.delete(oldest);
};

/** Whether the element is in view, or about to scroll into it. */
const useIsNear = (elementRef: RefObject<HTMLElement | null>) => {
    const [isNear, setIsNear] = useState(false);

    useEffect(() => {
        const element = elementRef.current;

        if (!element) return;

        // Its log, if it's in one: a margin around the window wouldn't count what the log hides.
        const nearby = new IntersectionObserver((entries) => setIsNear(entries.at(-1)?.isIntersecting ?? false), {
            root: element.closest(".chat-log"),
            rootMargin: "200px 0px",
        });

        nearby.observe(element);

        return () => nearby.disconnect();
    }, [elementRef]);

    return isNear;
};

type Shown = {
    containerRef: RefObject<HTMLElement | null>;
    /** Gets the view, while there is one. */
    viewRef: RefObject<StructureView | undefined>;
    structure: StructureData;
    file: StructureFile;
    /** The angle a large view starts from: how it's left stays its own. */
    startAngle?: ViewAngle;
};

/**
 * The structure drawn in the container while it's in view. A page can draw only so many 3D views at a time, and may have its own:
 * out of view, it's freed and leaves its picture.
 */
export const useStructureView = ({containerRef, viewRef, structure, file, startAngle}: Shown) => {
    const key = structureReference(structure);
    const leftRef = useRef<LeftView | undefined>(startAngle ? {angle: startAngle} : leftViews.get(key));
    const [picture, setPicture] = useState(leftRef.current?.picture);
    const [error, setError] = useState<string>();
    const isNear = useIsNear(containerRef);

    useEffect(() => {
        const container = containerRef.current;

        if (!isNear || !container) return;

        let isFreed = false;

        load3dLibrary().then((library) => {
            if (isFreed) return;

            viewRef.current = drawStructure(library, container, {source: structure.source, file, angle: leftRef.current?.angle});
            setPicture(undefined);
            setError(undefined);
        }).catch((failure: unknown) => {
            if (!isFreed) setError(failure instanceof Error ? failure.message : String(failure));
        });

        return () => {
            const left = viewRef.current?.free();

            isFreed = true;
            viewRef.current = undefined;

            if (!left) return;

            leftRef.current = left;
            setPicture(left.picture);

            if (!startAngle) remember(key, left);
        };
    }, [containerRef, viewRef, isNear, structure, file, key, startAngle]);

    return {picture, error};
};
