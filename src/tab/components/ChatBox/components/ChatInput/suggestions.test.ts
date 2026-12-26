/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {matchingSuggestions, menuContent, MenuItems} from "./suggestions";

const OPTIONS = [{value: "@captured-text"}, {value: "@captured-image"}, {value: "@attached-files"}];

const items = (given: Partial<MenuItems>): MenuItems => ({references: [], commands: [], ...given});

describe("the @ and / menus", () => {
    it("list the items starting with what was typed first, in any case", () => {
        expect(matchingSuggestions(OPTIONS, "@CAP").map(({value}) => value)).toEqual(["@captured-text", "@captured-image"]);
        expect(matchingSuggestions(OPTIONS, "@").map(({value}) => value)).toEqual(["@captured-text", "@captured-image", "@attached-files"]);
    });

    it("add those containing it, from two letters after the @ on", () => {
        expect(matchingSuggestions(OPTIONS, "@im").map(({value}) => value)).toEqual(["@captured-image"]);
        expect(matchingSuggestions(OPTIONS, "@i").map(({value}) => value)).toEqual([]);
        expect(matchingSuggestions(OPTIONS, "@file").map(({value}) => value)).toEqual(["@attached-files"]);
    });

    it("open on the word before the caret: references after @, commands after a / that starts the message", () => {
        const commands = [{value: "/research"}];
        const all = items({references: ["@captured-text", "@attached-files"], commands});

        expect(menuContent("see @att", 8, all)?.suggestions).toEqual([{value: "@attached-files"}]);
        expect(menuContent("/re", 3, all)?.suggestions).toEqual(commands);
        expect(menuContent("hi /re", 6, all), "a / later in the message").toBeNull();
        expect(menuContent("hello", 5, all)).toBeNull();
    });

    it("offer only the references with data, and nothing after @ when there are none", () => {
        expect(menuContent("@", 1, items({references: ["@captured-image"]}))?.suggestions).toEqual([{value: "@captured-image"}]);
        expect(menuContent("@att", 4, items({references: ["@captured-image"]}))).toBeNull();
        expect(menuContent("@", 1, items({commands: [{value: "/research"}], commandsNotice: "Agentic Signal isn't set up."}))).toBeNull();
    });

    it("say why no command is listed", () => {
        expect(menuContent("/", 1, items({commandsNotice: "Agentic Signal isn't set up."}))).toEqual({suggestions: [], notice: "Agentic Signal isn't set up."});
        expect(menuContent("/", 1, items({}))).toBeNull();
    });
});
