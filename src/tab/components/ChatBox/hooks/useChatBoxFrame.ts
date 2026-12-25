/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {CSSProperties, useEffect, useRef, useState} from "react";
import {MESSAGE_TYPES} from "../../../../common/constants";
import {useDraggablePosition, usePersistentState} from "../../../hooks";
import {useContainedWheel} from "../../../hooks/useContainedWheel";
import {useKeepInViewport} from "../../../hooks/useKeepInViewport";
import {useRuntimeMessage} from "../../../hooks/useRuntimeMessage";
import {useTheme} from "../../../hooks/useTheme";
import {onChatsVisibility} from "../../../utils/chatVisibility";
import {ChatBoxIds} from "../../../utils/types";
import type {Resized} from "./useBoxResize";

/** In px, as far as the user chose it. */
type ChosenSize = {width?: number; height?: number};

const inPx = (length: number | undefined) => (length === undefined ? "" : `${length}px`);

export const useChatBoxFrame = (ids: ChatBoxIds, coordsOffset: number) => {
    const boxRef = useRef<HTMLDivElement>(null);
    const [isVisible, setIsVisible] = useState(false);
    const [position, handleDrag, setPosition] = useDraggablePosition(ids, {
        left: `calc(100% - 600px - ${30 * coordsOffset}px)`,
        top: `calc(210px + ${30 * coordsOffset}px)`
    });
    const [isMinimized, setIsMinimized] = usePersistentState<boolean>("chatBoxMinimized", false, ids);
    const [size, setSize] = usePersistentState<ChosenSize>("chatBoxSize", {}, ids);
    const updateTheme = useTheme(boxRef);

    useEffect(() => {
        requestAnimationFrame(() => {
            setIsVisible(true);
        });
    }, []);

    useEffect(() => handleDrag(boxRef), [handleDrag]);

    useRuntimeMessage(MESSAGE_TYPES.ACTION_UPDATE_THEME, () => {
        void updateTheme();
    });

    useEffect(() => onChatsVisibility(setIsVisible), []);

    useKeepInViewport(boxRef);
    useContainedWheel(boxRef);

    const style: CSSProperties & Record<`--${string}`, string> = {
        "--chat-box-left": position.left,
        "--chat-box-top": position.top,
        "--chat-box-chosen-width": inPx(size.width),
        "--chat-box-chosen-height": isMinimized ? "" : inPx(size.height),
        display: isVisible ? "flex" : "none",
        opacity: isVisible ? 1 : 0,
        transition: "opacity 0.3s ease-in-out",
    };

    return {
        boxRef,
        style,
        isMinimized,
        openBox: () => { setIsMinimized(false); },
        toggleMinimized: () => { setIsMinimized(!isMinimized); },
        saveResized: ({x, y}: Resized) => {
            setPosition(({left, top}) => ({left: x ? inPx(x.start) : left, top: y ? inPx(y.start) : top}));
            setSize(({width, height}) => ({width: x ? x.length : width, height: y ? y.length : height}));
        },
    };
};
