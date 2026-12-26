/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React, {useState} from "react";
import {beforeEach, describe, expect, it, vi} from "vitest";
import {fireEvent, render, screen} from "@testing-library/react";
import {ChatInput} from "./ChatInput";
import type {MenuItems} from "./suggestions";

vi.mock("../ContextGauge", () => ({ContextGauge: () => null}));

type HarnessProps = Partial<MenuItems> & {initial?: string; disabled?: boolean; onSend?: () => void; onPasteFiles?: (files: File[]) => void};

const REFERENCES: MenuItems["references"] = ["@captured-text", "@captured-image", "@attached-files"];

const NO_COMMANDS: MenuItems["commands"] = [];

const Harness = ({initial = "", references = REFERENCES, commands = NO_COMMANDS, commandsNotice, disabled, onSend = () => {}, onPasteFiles = () => {}}: HarnessProps) => {
    const [message, setMessage] = useState(initial);

    return (
        <ChatInput
            message={message}
            onMessageChange={setMessage}
            onSend={onSend}
            onPasteFiles={onPasteFiles}
            references={references}
            commands={commands}
            commandsNotice={commandsNotice}
            disabled={disabled}
            modelName="mock"
            usedTokens={0}
        />
    );
};

const input = () => screen.getByRole("textbox", {name: "Message"}) as HTMLTextAreaElement;

// Where the user clicked or selected: the handlers read the textarea's own selection.
const select = (start: number, end = start) => input().setSelectionRange(start, end);

const press = (key: string, options: {ctrlKey?: boolean} = {}) => fireEvent.keyDown(input(), {key, ...options});

const paste = (text: string, files: File[] = []) => fireEvent.paste(input(), {clipboardData: {getData: () => text, files}});

const menuItems = () => [...document.querySelectorAll(".chat-input-suggestion-value")].map((item) => item.textContent);

describe("the chat input", () => {
    beforeEach(() => {
        // jsdom has no canvas: the menu is placed by measuring the text before the caret.
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
            font: "",
            measureText: (text: string) => ({width: text.length * 7}),
        } as unknown as CanvasRenderingContext2D);
    });

    it("types a key at the caret, or over a selection", () => {
        render(<Harness initial="helo" />);

        select(3);
        press("l");
        expect(input().value).toBe("hello");

        select(0, 5);
        press("X");
        expect(input().value).toBe("X");
    });

    it("Backspace deletes the character before the caret, or the selection, and nothing at the start", () => {
        render(<Harness initial="hello" />);

        select(5);
        press("Backspace");
        expect(input().value).toBe("hell");

        select(1, 3);
        press("Backspace");
        expect(input().value).toBe("hl");

        select(0);
        press("Backspace");
        expect(input().value).toBe("hl");
    });

    it("Delete deletes the character after the caret, or the selection", () => {
        render(<Harness initial="hello" />);

        select(0);
        press("Delete");
        expect(input().value).toBe("ello");

        select(1, 3);
        press("Delete");
        expect(input().value).toBe("eo");
    });

    it("pastes text on one line, at the caret", () => {
        render(<Harness initial="ab" />);

        select(1);
        paste("x\r\ny\nz\tw");
        expect(input().value).toBe("ax y z wb");
    });

    it("hands over pasted files and keeps the message, its selection too", () => {
        const onPasteFiles = vi.fn();
        const files = [new File(["a"], "a.txt"), new File(["b"], "b.txt")];

        render(<Harness initial="look at this" onPasteFiles={onPasteFiles} />);

        select(0, 4);
        paste("", files);
        expect(onPasteFiles).toHaveBeenCalledExactlyOnceWith(files);
        expect(input().value).toBe("look at this");
    });

    it("pastes the text when a picture of it comes along, as from Excel", () => {
        const onPasteFiles = vi.fn();

        render(<Harness onPasteFiles={onPasteFiles} />);

        paste("1\t2", [new File(["x"], "image.png", {type: "image/png"})]);
        expect(input().value).toBe("1 2");
        expect(onPasteFiles).not.toHaveBeenCalled();
    });

    it("sends on Enter, and leaves arrows, Home, End and shortcuts to the browser", () => {
        const onSend = vi.fn();

        render(<Harness initial="hi" onSend={onSend} />);

        select(2);

        for (const key of ["ArrowLeft", "Home", "End"]) press(key);

        press("a", {ctrlKey: true});
        expect(input().value).toBe("hi");
        expect(onSend).not.toHaveBeenCalled();

        press("Enter");
        expect(onSend).toHaveBeenCalledOnce();
    });

    it("ignores keys and pastes while disabled", () => {
        const onSend = vi.fn();

        render(<Harness initial="hi" disabled={true} onSend={onSend} />);

        select(2);
        press("a");
        press("Enter");
        paste("x");
        expect(input().value).toBe("hi");
        expect(onSend).not.toHaveBeenCalled();
    });

    it("keeps the caret where the browser's own edits leave it: the emoji panel, cut, undo", () => {
        render(<Harness initial="hello world" />);

        select(11);
        press("!");
        fireEvent.change(input(), {target: {value: "world!", selectionStart: 0, selectionEnd: 0}});
        expect(input().selectionStart).toBe(0);

        press("X");
        expect(input().value).toBe("Xworld!");
    });

    it("lists the references after @; the arrows choose one and Enter puts it in", () => {
        const onSend = vi.fn();

        render(<Harness onSend={onSend} />);

        select(0);
        press("@");
        expect(menuItems()).toEqual(["@captured-text", "@captured-image", "@attached-files"]);

        press("ArrowDown");
        press("ArrowDown");
        press("ArrowUp");
        press("Enter");
        expect(input().value).toBe("@captured-image ");
        expect(menuItems()).toEqual([]);
        expect(onSend).not.toHaveBeenCalled();
    });

    it("the menu after @ follows what has data: it opens when a file is attached and closes when it's removed", () => {
        const {rerender} = render(<Harness references={[]} />);

        select(0);
        press("@");
        expect(menuItems()).toEqual([]);

        rerender(<Harness references={["@attached-files"]} />);
        expect(menuItems()).toEqual(["@attached-files"]);

        rerender(<Harness references={[]} />);
        expect(menuItems()).toEqual([]);
    });

    it("closes the menu on Escape, and Enter then sends", () => {
        const onSend = vi.fn();

        render(<Harness onSend={onSend} />);

        select(0);
        press("@");
        press("Escape");
        expect(menuItems()).toEqual([]);

        press("Enter");
        expect(onSend).toHaveBeenCalledOnce();
    });

    it("lists the commands after a / at the start, or says why there are none", () => {
        const {unmount} = render(<Harness commands={[{value: "/research", description: "Researches a topic."}]} />);

        select(0);
        press("/");
        expect(menuItems()).toEqual(["/research"]);
        unmount();

        render(<Harness commands={[]} commandsNotice="No commands available: Agentic Signal isn't set up." />);
        select(0);
        press("/");
        expect(screen.getByText("No commands available: Agentic Signal isn't set up.")).toBeInTheDocument();
    });
});
