/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {nextUserMessages, rewoundTo, withModelSwitch, withoutStraySwitches} from "./modelSwitch";
import {ChatMessage} from "./types";

const user = (id: string): ChatMessage => ({id, sender: "user", text: id});
const reply = (id: string): ChatMessage => ({id, sender: "ScribePal", text: `ScribePal: ${id}`});
const notice = (id: string): ChatMessage => ({id, sender: "ScribePal", text: "ScribePal: Error fetching models"});
const switchLine = (id: string, previousModel: string, model: string): ChatMessage => ({id, sender: "notice", text: "", modelSwitch: {model, previousModel}});

const shape = (log: ChatMessage[]) => log.map((msg) => (msg.modelSwitch ? `${msg.modelSwitch.previousModel}->${msg.modelSwitch.model}` : msg.id));

describe("model-switch lines", () => {
    it("are added after the conversation, never into an empty one", () => {
        expect(shape(withModelSwitch([user("q"), reply("a")], "b", "a"))).toEqual(["q", "a", "a->b"]);
        expect(withModelSwitch([], "b", "a")).toEqual([]);
    });

    it("update a switch straight after, and vanish when switched straight back", () => {
        const once = withModelSwitch([user("q")], "b", "a");

        expect(shape(withModelSwitch(once, "c", "b"))).toEqual(["q", "a->c"]);
        expect(shape(withModelSwitch(once, "a", "b"))).toEqual(["q"]);
    });

    it("are merged or dropped when deleting leaves two together or one at the top", () => {
        expect(shape(withoutStraySwitches([switchLine("s1", "a", "b"), user("q")]))).toEqual(["q"]);
        expect(shape(withoutStraySwitches([user("q"), switchLine("s1", "a", "b"), switchLine("s2", "b", "c")]))).toEqual(["q", "a->c"]);
        expect(shape(withoutStraySwitches([user("q"), switchLine("s1", "a", "b"), switchLine("s2", "b", "a")]))).toEqual(["q"]);
    });

    it("keep the first switch that a re-sent message drops, before it, and stamp the message anew", () => {
        const log = [user("q1"), reply("a1"), user("q2"), switchLine("s1", "a", "b"), reply("a2")];
        const rewound = rewoundTo(log, "q2", "b", 123);

        expect(shape(rewound)).toEqual(["q1", "a1", "a->b", "q2"]);
        expect(rewound.at(-1)?.sentAt).toBe(123);
        expect(shape(rewoundTo(log, "q2", "a", 123))).toEqual(["q1", "a1", "q2"]);
        expect(rewoundTo(log, "missing", "a", 1)).toBe(log);
    });
});

describe("the next user message", () => {
    it("skips ScribePal's own notices, so they don't count as the user moving on", () => {
        const log = [user("q1"), reply("a1"), notice("n"), user("q2"), reply("a2")];

        expect(nextUserMessages(log).map((msg) => msg?.id)).toEqual(["q2", "q2", "q2", undefined, undefined]);
    });
});
