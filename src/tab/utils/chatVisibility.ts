/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

type VisibilityListener = (visible: boolean) => void;

// Within the extension's own code, not through window messages, which any script on the page can post too.
const listeners = new Set<VisibilityListener>();

export const onChatsVisibility = (listener: VisibilityListener) => {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
};

export const setChatsVisible = (visible: boolean) => {
    for (const listener of listeners) listener(visible);
};
