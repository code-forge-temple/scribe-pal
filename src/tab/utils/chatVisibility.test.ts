/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it, vi} from "vitest";
import {onChatsVisibility, setChatsVisible} from "./chatVisibility";

describe("showing and hiding the chat boxes around a capture", () => {
    it("reaches every chat box listening, and none that stopped", () => {
        const first = vi.fn();
        const second = vi.fn();
        const stopSecond = onChatsVisibility(second);

        onChatsVisibility(first);
        stopSecond();
        setChatsVisible(false);

        expect(first).toHaveBeenCalledWith(false);
        expect(second).not.toHaveBeenCalled();
    });
});
