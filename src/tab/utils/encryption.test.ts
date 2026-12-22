/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {EXTENSION_NAME} from "../../common/constants";
import {decrypt, encrypt, generateKey, windowPostEncryptedMessage} from "./encryption";

describe("the encryption between Firefox's page and content script", () => {
    const postMessage = vi.fn();

    beforeEach(async () => {
        postMessage.mockReset();
        vi.stubGlobal("window", {[EXTENSION_NAME]: {encryption: {key: await generateKey()}}, postMessage});
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("carries a conversation with a captured image of a few megabytes", async () => {
        const conversation = [{role: "user", content: `![Captured Image](data:image/png;base64,${"iVBORw0K".repeat(400_000)})`}];
        const decrypted = await decrypt<typeof conversation>(await encrypt(conversation));

        // Not toEqual: a difference would print both.
        expect(decrypted[0].content === conversation[0].content).toBe(true);
    });

    it("posts the message with only its named part encrypted", async () => {
        windowPostEncryptedMessage({type: "get", payload: {key: "theme"}}, "payload");
        await vi.waitFor(() => expect(postMessage).toHaveBeenCalled());

        const [message] = postMessage.mock.calls[0] as [{type: string; payload: string}];

        expect(message.type).toBe("get");
        expect(await decrypt(message.payload)).toEqual({key: "theme"});
    });

    it("says when a message can't be encrypted, and posts nothing", async () => {
        const onError = vi.fn();

        vi.stubGlobal("window", {postMessage});
        windowPostEncryptedMessage({type: "get", payload: {key: "theme"}}, "payload", onError);
        await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(expect.any(Error)));

        expect(postMessage).not.toHaveBeenCalled();
    });
});
