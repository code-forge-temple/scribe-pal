/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {byClass} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const suite = openScribePal({viewport: {width: 1400, height: 900}, chatBox: {
    chatBoxPosition: {left: "20px", top: "20px"},
    chatBoxChatLog: [
        {id: "m1", sender: "user", text: "a question that is long enough to wrap onto a second line in the chat box"},
        {id: "m2", sender: "ScribePal", text: "ScribePal: an answer"},
    ],
}}, (backend) => {
    backend.page = "<!doctype html><html dir='rtl'><body style='text-align:center;color:rgb(200,0,0);letter-spacing:5px;font-weight:bold;"
        + "text-transform:uppercase;line-height:3;font-style:italic;word-spacing:20px'><p>Hostile page</p></body></html>";
});

interface MessageStyle {
    textAlign: string;
    direction: string;
    color: string;
    letterSpacing: string;
    wordSpacing: string;
    fontWeight: string;
    textTransform: string;
    fontStyle: string;
}

test("the page's inherited styles don't reach the chat box", async () => {
    const style = await suite.app.call<MessageStyle>(await suite.app.node(byClass("chat-message")), `function () {
        const s = getComputedStyle(this);

        return {textAlign: s.textAlign, direction: s.direction, color: s.color, letterSpacing: s.letterSpacing, wordSpacing: s.wordSpacing,
            fontWeight: s.fontWeight, textTransform: s.textTransform, fontStyle: s.fontStyle};
    }`);

    expect.soft(style.textAlign, "alignment").toMatch(/^(start|left)$/);
    expect.soft(style.direction, "direction").toBe("ltr");
    expect.soft(style.color, "colour").not.toBe("rgb(200, 0, 0)");
    expect.soft([style.letterSpacing, style.wordSpacing], "letter and word spacing").toEqual(["normal", "0px"]);
    expect.soft([style.fontWeight, style.textTransform, style.fontStyle], "weight, case and style").toEqual(["400", "none", "normal"]);
});
