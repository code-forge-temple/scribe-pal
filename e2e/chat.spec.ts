/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {CHARTS_PROMPT} from "../src/tab/components/ChatBox/cards/chart/chartsPrompt";
import type {ChatMessage} from "../src/tab/utils/types";
import {ListingAnswer} from "./support/mockBackend";
import {waitFor} from "./support/scribePal";
import {byClass, byTag} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

// eslint-disable-next-line max-len
const TIME_NOTE = "Each user message starts with when it was sent, in the user's time zone, for example [Sun 1 Nov 2026, 14:03 GMT-5]. The stamp on the latest message is the current date and time: trust it over anything you remember. Use it for dates and times such as today, tomorrow, this weekend or this year, and for how long ago something was said. Don't repeat it in your replies.";

const STAMP = /^\[(Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}, \d{2}:\d{2} GMT([+-]\d{1,2}(:\d{2})?)?\]\n/;

const MODELS = ["mock:latest", "mock2:latest", "mock3:latest"];

const suite = openScribePal({agenticSignal: true, chatBox: {promptMessage: "Answer briefly."}}, (backend) => {
    backend.models = [...MODELS];
    backend.modelSystemPrompts = {"mock3:latest": "MODEL PERSONA."};
    backend.commands = [{command: "research", description: "Researches a topic."}, {command: "echo", description: "Shouts back."}];
    backend.jobResult = "Recycling recovers lithium and cobalt.";
});

const show = (log: ChatMessage[]) => log.map(({modelSwitch, text}) => (modelSwitch ? `[${modelSwitch.previousModel}->${modelSwitch.model}]` : text.slice(0, 24)));

const systemPrompt = () => suite.backend.lastChat.messages[0];

const notices = () => suite.app.texts(byClass("chat-notice"));

const wait = (ms: number) => suite.app.page.waitForTimeout(ms);

const pressEnter = () => suite.app.page.keyboard.press("Enter");

const logHas = async (text: string) => (await suite.app.log()).some((message) => message.text === text);

const deleteMessage = async (text: string) => {
    const index = (await suite.app.log()).filter((message) => !message.modelSwitch).findIndex((message) => message.text === text);

    await suite.app.click(await suite.app.node(byClass("delete-message"), index));
    await wait(500);
};

const lastMessage = async () => (await suite.app.log()).at(-1);

const modelOptions = () => suite.app.texts(byTag("option"));

const untilRunning = () => waitFor(async () => /^ScribePal: Running/.test((await lastMessage())?.text ?? ""), "the command to be running");

// On screen: a streaming reply's thinking is stored only when something else saves the log.
const untilThinking = () => waitFor(async () => (await suite.app.nodes(byClass("chat-log-thinking"))).length > 0, "the reply to be thinking");

const untilModels = async (shown: string, present = true) => {
    await expect.poll(async () => (await modelOptions()).includes(shown), `${shown} ${present ? "listed" : "gone"}`).toBe(present);
};

const restoreModels = async () => {
    suite.backend.models = [...MODELS];
    await suite.app.toTab("actionOllamaHostUpdated");
    await untilModels("mock:latest");
};

test("the system prompt holds the user's prompt, the commands and the time note; messages are stamped", async () => {
    suite.backend.replies.push("Here is what I know.\n\n```command\n/research solid-state batteries\n```");
    await suite.app.send("hello");

    const system = systemPrompt();
    const user = suite.backend.lastChat.messages.at(-1)!;

    expect.soft(system.role).toBe("system");
    expect.soft(system.content, "the user's prompt, then the commands").toMatch(/^Answer briefly\.\n\n---\n\n## Commands you can suggest/);
    expect.soft(system.content).toContain("- /research: Researches a topic.\n- /echo: Shouts back.");
    expect.soft(system.content.endsWith(`${TIME_NOTE}\n\n${CHARTS_PROMPT}`), "then the time note and the charts").toBe(true);
    expect.soft(user.content, "the user's message stamped on a line of its own").toMatch(STAMP);
    expect.soft(user.content).toMatch(/\]\nhello$/);
    expect.soft((await suite.app.texts(byClass("chat-message"))).some((text) => /\[\w{3} \d/.test(text)), "the stamp isn't shown").toBe(false);

    const cards = await suite.app.texts(byClass("command-suggestion"));

    expect.soft(cards, "the command block shows as a card").toHaveLength(1);
    expect.soft(cards[0]).toMatch(/Run \/research: solid-state batteries\?\s*Run\s*Skip/);
});

test("Skip sets a suggestion aside; Run sends it as the user's message and keeps the draft", async () => {
    await suite.app.clickButton("Skip");
    await expect.poll(async () => (await suite.app.texts(byClass("command-suggestion-done")))[0]).toBe("Skipped /research: solid-state batteries");
    expect.soft((await suite.app.log())[1].suggestionSkipped, "stored").toBe(true);

    suite.backend.replies.push("Second answer.\n\n```command\n/research battery recycling\n```");
    await suite.app.send("and recycling?");
    await suite.app.type("my draft");
    suite.backend.replies.push("Answer from results.");

    const before = (await suite.app.log()).length;

    await suite.app.clickButton("Run");

    const log = await suite.app.settle(before);

    expect.soft(log.at(-2)?.text, "sent as the user's message").toBe("/research battery recycling");
    expect.soft(suite.backend.commandBodies.at(-1)?.value.text, "Agentic Signal got the text").toBe("battery recycling");
    expect.soft(log.at(-1)?.text, "the model answered").toBe("Answer from results.");
    expect.soft((await suite.app.box()).chatBoxMessage, "the draft stays in the input").toBe("my draft");
    expect.soft(await suite.app.texts(byClass("command-suggestion-done")), "the card reads Ran").toContain("Ran /research: battery recycling");

    const system = systemPrompt();
    const result = suite.backend.lastChat.messages.at(-1)!;

    expect.soft(system.content, "the command reply has its own prompt").toMatch(/^You are ScribePal\. You ran the workflow \/research/);
    expect.soft(system.content.endsWith(`${TIME_NOTE}\n\n${CHARTS_PROMPT}`), "and the time note and the charts").toBe(true);
    expect.soft(system.content, "and no commands section").not.toContain("## Commands");
    expect.soft(result.content, "the result reaches the model stamped with when it arrived").toMatch(STAMP);
    expect.soft(result.content).toContain("Results of /research");
});

test("a model switch draws one line; switching straight back draws none", async () => {
    await suite.app.type("");
    await suite.app.selectModel("mock2:latest");
    expect.soft(await notices(), "a line").toEqual(["Model changed to mock2:latest"]);

    await suite.app.selectModel("mock:latest");
    expect.soft(await notices(), "switching straight back: no line").toEqual([]);

    await suite.app.selectModel("mock2:latest");
    await suite.app.selectModel("mock3:latest");
    expect.soft(await notices(), "two switches in a row: one line").toEqual(["Model changed to mock3:latest"]);

    suite.backend.replies.push("fine");
    await suite.app.send("after switch");
    expect.soft(suite.backend.lastChat.model, "the new model answers").toBe("mock3:latest");
    expect.soft(suite.backend.lastChat.messages.some((message) => /Model changed/.test(message.content)), "the line isn't sent").toBe(false);
});

test("re-sending a message from before a switch draws the line again before it", async () => {
    const log = await suite.app.log();
    const index = log.findIndex((message) => message.text === "and recycling?");
    const userIndexes = log.flatMap((message, i) => (message.sender === "user" ? [i] : []));

    suite.backend.replies.push("resent answer");
    await suite.app.click(await suite.app.node(byClass("resend-message"), userIndexes.indexOf(index)));
    await waitFor(async () => (await suite.app.log()).at(-1)?.text === "resent answer", "the re-sent message's answer", 24000);

    const after = await suite.app.log();

    expect.soft(show(after)).toHaveLength(index + 3);
    expect.soft(after[index]?.modelSwitch?.model, "the line first").toBe("mock3:latest");
    expect.soft(after[index + 1]?.text, "then the message").toBe("and recycling?");
    await suite.app.selectModel("mock:latest");
});

test("a fence with a space before 'command' is a card, and a notice after it leaves the card open", async () => {
    suite.backend.replies.push("Answer.\n\n``` command\n/research sodium batteries\n```");
    await suite.app.send("sodium?");
    expect.soft((await suite.app.texts(byClass("command-suggestion"))).some((text) => text.includes("Run /research: sodium batteries?"))).toBe(true);

    const before = (await suite.app.log()).length;

    await suite.app.type("/nosuchcommand hi");
    await pressEnter();
    await waitFor(async () => (await suite.app.log()).length > before, "the unknown command's notice", 6000);
    await wait(500);
    expect.soft((await suite.app.log()).at(-1)?.text, "an 'isn't available' notice").toMatch(/isn't available/);
    expect.soft((await suite.app.texts(byClass("command-suggestion"))).some((text) => text.includes("Run /research: sodium batteries?")), "the card stays open").toBe(true);
});

test("a suggestion the model wrote without its block is a card too, and the model reads it with the block", async () => {
    suite.backend.replies.push("I have no live data.\n\n/research flow batteries", "You're welcome.");
    await suite.app.type("");
    await suite.app.send("flow batteries?");
    await expect.poll(async () => (await suite.app.texts(byClass("command-suggestion"))).at(-1) ?? "").toMatch(/Run \/research: flow batteries\?\s*Run\s*Skip/);

    await suite.app.send("thanks");
    expect.soft(suite.backend.lastChat.messages.at(-2)?.content).toBe("I have no live data.\n\n```command\n/research flow batteries\n```");
});

test("a switch during a command run: the model the command was sent to answers, above the line", async () => {
    await suite.app.type("");
    suite.backend.slowJobChecks = 4;
    suite.backend.replies.push("Answer from the pinned model.");

    const before = (await suite.app.log()).length;

    await suite.app.type("/research pinned");
    await pressEnter();
    await untilRunning();
    await suite.app.selectModel("mock2:latest");
    await waitFor(() => logHas("Answer from the pinned model."), "the pinned model's answer", 16000);
    await wait(500);

    const log = (await suite.app.log()).slice(before);

    expect.soft(suite.backend.lastChat.model).toBe("mock:latest");
    expect.soft(show(log), "the answer sits above the line").toEqual(["/research pinned", "Answer from the pinned m", "[mock:latest->mock2:latest]"]);
    await suite.app.selectModel("mock:latest");
});

test("re-sending while a reply streams is ignored", async () => {
    suite.backend.nextReplyDelayMs = 2500;
    suite.backend.replies.push("slow answer");

    const before = (await suite.app.log()).length;

    await suite.app.type("slow one");
    await pressEnter();
    await waitFor(async () => Boolean((await lastMessage())?.loading), "the reply to be on its way");
    await suite.app.click(await suite.app.node(byClass("resend-message")));
    await waitFor(async () => (await suite.app.log()).at(-1)?.text === "slow answer", "the slow answer", 9000);
    await wait(800);

    const log = await suite.app.log();

    expect.soft(log).toHaveLength(before + 2);
    expect.soft(log.at(-1)?.text).toBe("slow answer");
    expect.soft(log[0].text, "the chat wasn't rewound").toBe("hello");
    expect.soft(log[1].text).toMatch(/^Here is what I know\./);
});

test("deleting what came between two switches merges their lines; no line opens the chat", async () => {
    await suite.app.selectModel("mock2:latest");
    suite.backend.replies.push("between");
    await suite.app.send("between switches");
    await suite.app.selectModel("mock3:latest");
    suite.backend.replies.push("after");
    await suite.app.send("after both");
    await deleteMessage("between switches");
    await deleteMessage("between");

    let log = await suite.app.log();

    expect.soft(log.at(-3)?.modelSwitch, "one line from the first model to the last").toEqual({previousModel: "mock:latest", model: "mock3:latest"});
    expect.soft(log.some((message, i) => message.modelSwitch && log[i - 1]?.modelSwitch), "no two lines in a row").toBe(false);

    const removable = (message: ChatMessage) => !message.modelSwitch && message.text !== "after both" && message.text !== "after";

    while ((await suite.app.log()).some(removable)) await deleteMessage((await suite.app.log()).find(removable)!.text);

    log = await suite.app.log();
    expect.soft(log[0]?.modelSwitch, "no line opens the chat").toBeUndefined();
    expect.soft(log).toHaveLength(2);
});

test("a notice landing mid-stream doesn't end the reply, nor does deleting it", async () => {
    suite.backend.replies.push({thinking: "pondering deeply", content: "Final answer.", pauseMs: 3000});

    const before = (await suite.app.log()).length;

    await suite.app.type("think then answer");
    await pressEnter();
    await untilThinking();
    suite.backend.tagsFail = true;
    await suite.app.toTab("actionOllamaHostUpdated");
    await waitFor(async () => /Error fetching models/.test((await lastMessage())?.text ?? ""), "the notice");

    let log = await suite.app.log();

    expect.soft(log.at(-1)?.text, "the notice lands").toMatch(/Error fetching models/);
    expect.soft(log.at(-2)?.thinking, "while the reply thinks").toBeTruthy();
    expect.soft(await suite.app.nodes(byClass("no-answer")), "no 'ended while thinking' note").toHaveLength(0);

    await suite.app.click(await suite.app.node(byClass("delete-message"), "last"));
    await wait(300);
    expect.soft(await suite.app.inputDisabled(), "deleting the notice doesn't stop the reply").toBe(true);

    await waitFor(async () => (await suite.app.log())[before + 1]?.text === "Final answer.", "the answer after the thinking", 9000);
    await wait(500);
    log = await suite.app.log();
    expect.soft(log[before + 1]?.text).toBe("Final answer.");
    expect.soft(await suite.app.nodes(byClass("no-answer")), "and none once it finished with an answer").toHaveLength(0);

    suite.backend.tagsFail = false;
    await suite.app.toTab("actionOllamaHostUpdated");
    await untilModels("mock:latest");
});

test("deleting a running command's message leaves the run and the lock in place", async () => {
    suite.backend.slowJobChecks = 3;
    suite.backend.replies.push("answer after its question was deleted");
    await suite.app.type("/research orphan");
    await pressEnter();
    await untilRunning();
    await deleteMessage("/research orphan");
    await wait(300);
    expect.soft(await suite.app.inputDisabled(), "the input stays locked").toBe(true);

    await waitFor(() => logHas("answer after its question was deleted"), "the orphaned run's answer", 24000);
    expect.soft(await logHas("answer after its question was deleted"), "the run still answers").toBe(true);
    expect.soft(await logHas("/research orphan")).toBe(false);
    await expect.poll(() => suite.app.inputDisabled()).toBe(false);
});

test("deleting the reply in progress stops it", async () => {
    suite.backend.replies.push({thinking: "x", content: "never shown", pauseMs: 3000});
    await suite.app.type("to be stopped");
    await pressEnter();
    await untilThinking();
    await suite.app.click(await suite.app.node(byClass("delete-message"), "last"));
    await expect.poll(() => suite.app.inputDisabled(), "the input unlocks").toBe(false);
    expect.soft((await suite.app.log()).at(-1)?.text).toBe("to be stopped");

    await wait(3200);
    expect.soft(await logHas("never shown"), "nothing more arrives").toBe(false);
});

test("a run whose model was deleted meanwhile is answered by the selected one", async () => {
    await suite.app.selectModel("mock:latest");
    suite.backend.slowJobChecks = 4;
    suite.backend.replies.push("answered by the selected model");
    await suite.app.type("/research deleted model");
    await pressEnter();
    await untilRunning();
    suite.backend.models = ["mock2:latest", "mock3:latest"];
    await suite.app.toTab("actionOllamaHostUpdated");
    await untilModels("mock:latest", false);
    await suite.app.selectModel("mock2:latest");
    await waitFor(() => logHas("answered by the selected model"), "the selected model's answer", 24000);
    expect(suite.backend.lastChat.model).toBe("mock2:latest");
    await restoreModels();
});

test("after deleting the model in use, picking another draws the line", async () => {
    suite.backend.replies.push("on mock2");
    await suite.app.send("talk on mock2");
    await suite.app.click(await suite.app.node(byClass("delete-model")));
    await untilModels("mock2:latest", false);
    await suite.app.selectModel("mock3:latest");
    expect((await suite.app.log()).at(-1)?.modelSwitch).toEqual({previousModel: "mock2:latest", model: "mock3:latest"});
    await restoreModels();
    await suite.app.selectModel("mock:latest");
});

test("Enter twice while an unlisted command is looked up sends it once", async () => {
    suite.backend.listingDelayMs = 1200;
    await suite.app.type("/nosuch2 hi");
    await wait(1500);
    await pressEnter();
    await wait(60);
    await pressEnter();
    await waitFor(async () => /nosuch2 isn't available/.test((await lastMessage())?.text ?? ""), "the unknown command's notice", 9000);
    await wait(1500);
    suite.backend.listingDelayMs = 0;
    expect((await suite.app.log()).filter((message) => /nosuch2 isn't available/.test(message.text))).toHaveLength(1);
    await suite.app.type("");
});

test("minimizing and restoring adds no style elements", async () => {
    const styleCount = async () => (await suite.app.nodes((node) => node.nodeName === "STYLE")).length;
    const before = await styleCount();

    for (let i = 0; i < 3; i++) {
        await suite.app.clickButton("−");
        await wait(300);
        await suite.app.clickButton("□");
        await wait(500);
    }

    expect(await styleCount()).toBe(before);
});

// A web page and a bare 404 read the same, so they aren't neighbours: the menu shows the last notice until the next arrives.
const LISTING_ANSWERS: [ListingAnswer, RegExp, string][] = [
    ["plain500", /^No commands available: Agentic Signal answered HTTP 500\.$/, "a bare 500: reported as HTTP 500, not a wrong address"],
    ["html", /answered, but not as Agentic Signal's workflow API: check the port \(8001\)/, "a web page: wrong address"],
    ["unauthorized", /doesn't recognize the token/, "Agentic Signal's own 401: the token message"],
    ["plain404", /answered, but not as Agentic Signal's workflow API/, "a bare 404 (Ollama's port): wrong address"],
];

for (const [answer, expected, name] of LISTING_ANSWERS) {
    test(`the command list, ${name}`, async () => {
        suite.backend.listing = answer;
        await suite.app.type("/", {escape: false});
        await expect.poll(async () => (await suite.app.texts(byClass("chat-input-suggestions-notice")))[0] ?? "").toMatch(expected);
        await suite.app.type("");
        suite.backend.listing = "commands";
    });
}

test("without Agentic Signal, the system prompt is the user's prompt, the time note and the charts", async () => {
    await suite.app.removeStorage("agenticSignalUrl");
    await suite.app.toTab("actionAgenticSignalUpdated");
    await suite.app.type("/", {escape: false});
    await expect.poll(() => suite.app.texts(byClass("chat-input-suggestion-value")), "the commands gone").toEqual([]);
    await suite.app.type("");
    suite.backend.replies.push("plain");
    await suite.app.send("plain question");
    expect(systemPrompt().content).toBe(`Answer briefly.\n\n${TIME_NOTE}\n\n${CHARTS_PROMPT}`);
});

test("the model's own system prompt: replaced by the user's Prompt, first without one", async () => {
    await suite.app.selectModel("mock3:latest");
    suite.backend.replies.push("with prompt");
    await suite.app.send("persona with prompt");
    expect.soft(systemPrompt().content, "with the user's Prompt").toMatch(/^Answer briefly\./);
    expect.soft(systemPrompt().content).not.toContain("MODEL PERSONA");

    await suite.app.clickButton("Prompt");
    await suite.app.clickButton("Clear");
    await expect.poll(async () => (await suite.app.box() as Record<string, unknown>).promptMessage, "the prompt cleared").toBe("");
    suite.backend.replies.push("no prompt");
    await suite.app.send("persona without prompt");

    const system = systemPrompt();

    expect.soft(system.role).toBe("system");
    expect.soft(system.content, "without a Prompt, the model's own comes first").toMatch(/^MODEL PERSONA\.\n\n/);
    expect.soft(system.content.endsWith(`${TIME_NOTE}\n\n${CHARTS_PROMPT}`)).toBe(true);
});
