/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {CONTEXT_WINDOW_MIN, DEFAULT_CONTEXT_WINDOW, fromDraft, getModelSettings, toDraft, withModelSettings, withoutModelSettings} from "./llmSettings";
import {isCloudModel, resolveContextLimit} from "./modelContext";
import {formatUtcOffset, messageTimeStamp, withoutStamp} from "./messageTime";
import {withKeyedLock} from "./keyedLock";

describe("model settings", () => {
    it("keep only usable values: a known think level, a temperature within 0-2, a context window above the minimum", () => {
        expect(getModelSettings({m: {think: "high", temperature: 5, contextWindow: 10}}, "m")).toEqual({think: "high", temperature: 2, contextWindow: CONTEXT_WINDOW_MIN});
        expect(getModelSettings({m: {think: "extreme", temperature: Number.NaN}} as never, "m")).toEqual({});
        expect(getModelSettings({}, "missing")).toEqual({});
    });

    it("are removed with the model, and saving none removes them too", () => {
        expect(withoutModelSettings({a: {}, b: {think: true}}, "a")).toEqual({b: {think: true}});
        expect(withModelSettings({a: {think: true}}, "a", {})).toEqual({});
        expect(withModelSettings({}, "a", {temperature: 0.2})).toEqual({a: {temperature: 0.2}});
    });

    it("round-trip through the dialog's draft, with thinking always stated", () => {
        expect(fromDraft(toDraft({}))).toEqual({think: false});
        expect(fromDraft(toDraft({think: true, temperature: 0.3}))).toEqual({think: true, temperature: 0.3});
        expect(fromDraft(toDraft({think: "low", contextWindow: 8192}))).toEqual({think: "low", contextWindow: 8192});
        expect(toDraft({}).contextWindow).toBe(DEFAULT_CONTEXT_WINDOW);
    });
});

describe("the context limit", () => {
    it("is a cloud model's maximum, ignoring a saved window, else the saved window, else the assumed default", () => {
        expect(["gemma4:31b-cloud", "glm-5.3-flash:cloud", "cloud-writer:7b", "icloud"].map(isCloudModel)).toEqual([true, true, false, false]);
        expect(resolveContextLimit("gemma4:31b-cloud", {contextWindow: 4096}, 262144)).toEqual({limit: 262144, source: "cloudMax"});
        expect(resolveContextLimit("gemma4:31b-cloud", {}, undefined)).toEqual({limit: null, source: "cloudMax"});
        expect(resolveContextLimit("llama3", {contextWindow: 8192}, 131072)).toEqual({limit: 8192, source: "override"});
        expect(resolveContextLimit("llama3", {}, 131072)).toEqual({limit: DEFAULT_CONTEXT_WINDOW, source: "assumedDefault"});
    });
});

describe("message time stamps", () => {
    it("write the offset from GMT in hours, with minutes when there are some", () => {
        expect(formatUtcOffset(0)).toBe("GMT");
        expect(formatUtcOffset(120)).toBe("GMT+2");
        expect(formatUtcOffset(330)).toBe("GMT+5:30");
        expect(formatUtcOffset(-240)).toBe("GMT-4");
    });

    it("give the day, date, time and offset in the user's time zone", () => {
        const at = Date.UTC(2026, 10, 1, 14, 3);
        const local = new Date(at);
        const stamp = messageTimeStamp(at);

        expect(stamp).toMatch(/^\[(Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}, \d{2}:\d{2} GMT([+-]\d{1,2}(:\d{2})?)?\]$/);
        expect(stamp).toContain(`${String(local.getHours()).padStart(2, "0")}:${String(local.getMinutes()).padStart(2, "0")}`);
        expect(stamp).toContain(` ${local.getDate()} `);
    });

    it("are left out of the start of a reply, and only there", () => {
        expect(withoutStamp(`${messageTimeStamp(Date.now())} Hello`, true)).toBe("Hello");
        expect(withoutStamp("[Sun 1 Nov 2026, 14:03 GMT-5]\n\nHello", true)).toBe("Hello");
        expect(withoutStamp("[Sun 1 Nov 2026, 14:03 GMT+5:30] Hello", true)).toBe("Hello");
        expect(withoutStamp("You wrote at [Sun 1 Nov 2026, 14:03 GMT]", true)).toBe("You wrote at [Sun 1 Nov 2026, 14:03 GMT]");
        expect(withoutStamp("[The docs](https://example.com)", true)).toBe("[The docs](https://example.com)");
    });

    it("don't show while a reply that may start with one is being written", () => {
        const reply = "[Sun 1 Nov 2026, 14:03 GMT-5] Hello";

        for (let length = 1; length < reply.indexOf("]"); length++) expect(withoutStamp(reply.slice(0, length), false)).toBe("");

        expect(withoutStamp("[The", false)).toBe("[The");
        expect(withoutStamp("[Sunday", false)).toBe("[Sunday");
        expect(withoutStamp("[Sun 1", true)).toBe("[Sun 1");
    });
});

describe("the keyed lock", () => {
    it("runs tasks on one key one after another, so a read never sees a write still on its way", async () => {
        let value = 0;
        const increment = () => withKeyedLock("k", async () => {
            const read = value;

            await new Promise((resolve) => setTimeout(resolve, 5));
            value = read + 1;
        });

        await Promise.all([increment(), increment(), increment()]);

        expect(value).toBe(3);
    });

    it("goes on after a task fails", async () => {
        await expect(withKeyedLock("k2", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
        await expect(withKeyedLock("k2", async () => "after")).resolves.toBe("after");
    });
});
