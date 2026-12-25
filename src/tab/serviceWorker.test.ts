/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {beforeEach, describe, expect, it, Mock, vi} from "vitest";
import {EXTENSION_NAME, MESSAGE_TYPES} from "../common/constants";
import "./serviceWorker";

type Respond = (response?: unknown) => void;

type Port = {
    name: string;
    onMessage: {addListener: (listener: (data: unknown) => void) => void};
    onDisconnect: {addListener: (listener: () => void) => void};
    postMessage: (part: unknown) => void;
    disconnect: () => void;
};

type Listeners = {
    message: (request: unknown, sender: unknown, respond: Respond) => unknown;
    connect: (port: Port) => void;
    navigation: (details: {tabId: number; frameId: number}) => void;
    removed: (tabId: number) => void;
    command: (command: string) => void;
};

const mocks = vi.hoisted(() => ({
    listeners: {} as Listeners,
    ollama: {
        fetchModels: vi.fn(),
        deleteModel: vi.fn(),
        fetchModelContextLength: vi.fn(),
        fetchSeesImages: vi.fn(),
        fetchAIResponse: vi.fn(),
        pullModel: vi.fn(),
    },
    agenticSignal: {fetchCommands: vi.fn(), startCommand: vi.fn(), checkCommand: vi.fn(), cancelCommand: vi.fn()},
    reloadInstance: vi.fn(),
    tabsQuery: vi.fn(async () => [{id: 5}]),
    tabsSendMessage: vi.fn(async () => undefined),
    commandBodyWithFiles: vi.fn(),
    deleteAttachedFiles: vi.fn(),
    deleteTabAttachedFiles: vi.fn(async () => {}),
    readAttachedFileResponse: vi.fn(),
    storeAttachedFile: vi.fn(),
    getTabStorage: vi.fn(async () => ({chatBoxes: {}})),
    setTabStorage: vi.fn(async () => {}),
    captureVisibleTab: vi.fn(),
    executeScript: vi.fn(),
    downloadStructure: vi.fn(),
}));

vi.mock("../common/browser", () => ({browser: {
    runtime: {
        onMessage: {addListener: (listener: Listeners["message"]) => { mocks.listeners.message = listener; }},
        onConnect: {addListener: (listener: Listeners["connect"]) => { mocks.listeners.connect = listener; }},
        getPlatformInfo: vi.fn(),
        getURL: (file: string) => `chrome-extension://id/${file}`,
    },
    webNavigation: {onCompleted: {addListener: (listener: Listeners["navigation"]) => { mocks.listeners.navigation = listener; }}},
    tabs: {
        onRemoved: {addListener: (listener: Listeners["removed"]) => { mocks.listeners.removed = listener; }},
        query: mocks.tabsQuery,
        sendMessage: mocks.tabsSendMessage,
    },
    commands: {onCommand: {addListener: (listener: Listeners["command"]) => { mocks.listeners.command = listener; }}},
}}));

vi.mock("./services/ollamaService", () => ({OllamaService: {getInstance: () => mocks.ollama, reloadInstance: mocks.reloadInstance}}));
vi.mock("./services/agenticSignalService", () => ({AgenticSignalService: {getInstance: () => mocks.agenticSignal}}));
vi.mock("./services/structureService", () => ({downloadStructure: mocks.downloadStructure}));
vi.mock("./services/attachedFileStore", () => ({
    commandBodyWithFiles: mocks.commandBodyWithFiles,
    deleteAttachedFiles: mocks.deleteAttachedFiles,
    deleteTabAttachedFiles: mocks.deleteTabAttachedFiles,
    readAttachedFileResponse: mocks.readAttachedFileResponse,
    storeAttachedFile: mocks.storeAttachedFile,
}));
vi.mock("./utils/storageHelper", () => ({getTabStorage: mocks.getTabStorage, setTabStorage: mocks.setTabStorage}));
vi.mock("./privilegedAPIs/privilegedAPIs", () => ({polyfillCaptureVisibleTab: mocks.captureVisibleTab, polyfillScriptingExecuteScript: mocks.executeScript}));

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

const send = async (request: Record<string, unknown>, sender: unknown = {tab: {windowId: 9}}) => {
    const respond = vi.fn<Respond>();
    const keepsChannelOpen = mocks.listeners.message(request, sender, respond);

    await settle();

    return {respond, keepsChannelOpen};
};

const BODY = {type: "markdown-and-files", value: {text: "batteries", files: []}};

// The scripts run in the tab, in order: is the script there, inject it, show the chat box.
const scriptAnswers = (...results: unknown[]) => {
    for (const result of results) mocks.executeScript.mockResolvedValueOnce(result === undefined ? [] : [{result}]);
};

const shownChatBoxes = () => mocks.executeScript.mock.calls
    .map(([options]) => options as {args?: unknown[]})
    .filter((options) => options.args?.length === 4)
    .map((options) => options.args);

describe("the service worker", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        vi.spyOn(console, "log").mockImplementation(() => undefined);
    });

    it.each([
        [MESSAGE_TYPES.FETCH_MODELS, mocks.ollama.fetchModels, {}, []],
        [MESSAGE_TYPES.DELETE_MODEL, mocks.ollama.deleteModel, {model: "llama"}, ["llama"]],
        [MESSAGE_TYPES.FETCH_MODEL_CONTEXT_LENGTH, mocks.ollama.fetchModelContextLength, {model: "llama"}, ["llama"]],
        [MESSAGE_TYPES.FETCH_SEES_IMAGES, mocks.ollama.fetchSeesImages, {model: "llama"}, ["llama"]],
        [MESSAGE_TYPES.FETCH_COMMANDS, mocks.agenticSignal.fetchCommands, {}, []],
        [MESSAGE_TYPES.CHECK_COMMAND, mocks.agenticSignal.checkCommand, {job: "j1"}, ["j1"]],
        [MESSAGE_TYPES.CANCEL_COMMAND, mocks.agenticSignal.cancelCommand, {job: "j1"}, ["j1"]],
        [MESSAGE_TYPES.STORE_ATTACHED_FILE, mocks.storeAttachedFile, {base64: "QQ=="}, ["QQ=="]],
        [MESSAGE_TYPES.READ_ATTACHED_FILE, mocks.readAttachedFileResponse, {id: "f1"}, ["f1"]],
    ])("answers %s from its service, keeping the channel open", async (type, call, fields, args) => {
        call.mockResolvedValue({success: true, answer: type});

        const {respond, keepsChannelOpen} = await send({type, ...fields});

        expect(call).toHaveBeenCalledWith(...args);
        expect(respond).toHaveBeenCalledWith({success: true, answer: type});
        expect(keepsChannelOpen).toBe(true);
    });

    it("answers a call that fails with its error, a command's with a code", async () => {
        mocks.ollama.fetchModels.mockRejectedValue(new Error("Ollama is down"));
        mocks.agenticSignal.checkCommand.mockRejectedValue(new Error("lost"));

        expect((await send({type: MESSAGE_TYPES.FETCH_MODELS})).respond).toHaveBeenCalledWith({success: false, error: "Ollama is down"});
        expect((await send({type: MESSAGE_TYPES.CHECK_COMMAND, job: "j1"})).respond).toHaveBeenCalledWith({success: false, error: "lost", code: "service_worker"});
    });

    it("says what a request lacks", async () => {
        expect((await send({type: MESSAGE_TYPES.DELETE_MODEL})).respond).toHaveBeenCalledWith({error: "No model provided"});
        expect((await send({type: MESSAGE_TYPES.FETCH_MODEL_CONTEXT_LENGTH})).respond).toHaveBeenCalledWith({success: false, error: "No model provided"});
        expect((await send({type: MESSAGE_TYPES.CHECK_COMMAND})).respond).toHaveBeenCalledWith({success: false, code: "bad_request", error: "No job provided"});
        expect((await send({type: MESSAGE_TYPES.CANCEL_COMMAND})).respond).toHaveBeenCalledWith({success: false, code: "bad_request", error: "No job provided"});
        expect((await send({type: MESSAGE_TYPES.START_COMMAND})).respond).toHaveBeenCalledWith({success: false, code: "bad_request", error: "No command or body provided"});
        expect((await send({type: MESSAGE_TYPES.STORE_ATTACHED_FILE})).respond).toHaveBeenCalledWith({success: false, error: "No file provided"});
        expect((await send({type: MESSAGE_TYPES.READ_ATTACHED_FILE})).respond).toHaveBeenCalledWith({success: false, error: "No file id provided"});
        expect((await send({type: MESSAGE_TYPES.DELETE_ATTACHED_FILES})).respond).toHaveBeenCalledWith({success: false, error: "No file ids provided"});
    });

    it("starts a command with its files read in, or says a file is gone or unreadable", async () => {
        const request = {type: MESSAGE_TYPES.START_COMMAND, command: "research", body: BODY};

        mocks.commandBodyWithFiles.mockResolvedValueOnce({...BODY, read: true});
        mocks.agenticSignal.startCommand.mockResolvedValueOnce({success: true, status: "running", job: "j1", retryAfter: 1});
        expect((await send(request)).respond).toHaveBeenCalledWith({success: true, status: "running", job: "j1", retryAfter: 1});
        expect(mocks.agenticSignal.startCommand).toHaveBeenCalledWith("research", {...BODY, read: true});

        mocks.commandBodyWithFiles.mockResolvedValueOnce({missing: "pic.png"});
        expect((await send(request)).respond).toHaveBeenCalledWith({success: false, code: "file_missing", error: "pic.png is no longer stored. Attach it again, then re-send."});

        mocks.commandBodyWithFiles.mockRejectedValueOnce(new Error("storage broke"));
        expect((await send(request)).respond).toHaveBeenCalledWith({success: false, code: "file_unreadable", error: "storage broke"});
    });

    it("deletes attached files and says so, or answers the error", async () => {
        mocks.deleteAttachedFiles.mockResolvedValueOnce(undefined);
        expect((await send({type: MESSAGE_TYPES.DELETE_ATTACHED_FILES, ids: ["a"]})).respond).toHaveBeenCalledWith({success: true});
        expect(mocks.deleteAttachedFiles).toHaveBeenCalledWith(["a"]);

        mocks.deleteAttachedFiles.mockRejectedValueOnce(new Error("quota"));
        expect((await send({type: MESSAGE_TYPES.DELETE_ATTACHED_FILES, ids: ["a"]})).respond).toHaveBeenCalledWith({success: false, error: "quota"});
    });

    it("puts the 3D library into the asking tab, and downloads a structure for it", async () => {
        mocks.executeScript.mockResolvedValueOnce([]);

        const library = await send({type: MESSAGE_TYPES.LOAD_3D_LIBRARY}, {tab: {id: 8}});

        expect(library.respond).toHaveBeenCalledExactlyOnceWith({success: true});
        expect(mocks.executeScript).toHaveBeenLastCalledWith({target: {tabId: 8}, files: ["3dmol.js"]});

        mocks.downloadStructure.mockResolvedValueOnce({state: "missing"});

        const structure = await send({type: MESSAGE_TYPES.FETCH_STRUCTURE, structure: {source: "pdb", id: "4ins"}});

        expect(structure.respond).toHaveBeenCalledExactlyOnceWith({state: "missing"});
        expect(mocks.downloadStructure).toHaveBeenCalledExactlyOnceWith({source: "pdb", id: "4INS"});

        const none = await send({type: MESSAGE_TYPES.FETCH_STRUCTURE, structure: {source: "pdb", id: "../4INS"}});

        expect(none.respond).toHaveBeenCalledExactlyOnceWith({state: "failed", reason: "No structure provided"});
    });

    it("hands over the land's outline, from the extension's own file", async () => {
        const outline = {rings: [[0, 0, 1, 1]], borders: []};

        vi.stubGlobal("fetch", vi.fn(async () => Response.json(outline)));

        const {respond} = await send({type: MESSAGE_TYPES.READ_LAND_OUTLINE});

        expect(respond).toHaveBeenCalledExactlyOnceWith({success: true, outline});
        expect(fetch).toHaveBeenCalledExactlyOnceWith("chrome-extension://id/land.json");
        vi.unstubAllGlobals();
    });

    it("captures the asking tab's own window", async () => {
        mocks.captureVisibleTab.mockResolvedValueOnce({success: true, dataUrl: "data:image/png;base64,AA"});
        expect((await send({type: MESSAGE_TYPES.CAPTURE_VISIBLE_TAB})).respond).toHaveBeenCalledWith({dataUrl: "data:image/png;base64,AA"});
        expect(mocks.captureVisibleTab).toHaveBeenCalledWith(9);

        mocks.captureVisibleTab.mockResolvedValueOnce({success: false, error: "not allowed"});
        expect((await send({type: MESSAGE_TYPES.CAPTURE_VISIBLE_TAB})).respond).toHaveBeenCalledWith({dataUrl: "", error: "not allowed"});

        expect((await send({type: MESSAGE_TYPES.CAPTURE_VISIBLE_TAB}, {})).respond).toHaveBeenCalledWith({dataUrl: "", error: "No sender tab/window for capture request"});
    });

    it("passes the popup's changes on to the active tab, a new Ollama host after reloading the service", async () => {
        await send({type: MESSAGE_TYPES.ACTION_OLLAMA_HOST_UPDATED});
        expect(mocks.reloadInstance).toHaveBeenCalled();
        expect(mocks.tabsSendMessage).toHaveBeenCalledWith(5, {type: MESSAGE_TYPES.ACTION_OLLAMA_HOST_UPDATED});

        for (const type of [MESSAGE_TYPES.ACTION_UPDATE_THEME, MESSAGE_TYPES.ACTION_DEFAULT_LLM_UPDATED, MESSAGE_TYPES.ACTION_AGENTIC_SIGNAL_UPDATED]) {
            const {keepsChannelOpen} = await send({type});

            expect(mocks.tabsSendMessage).toHaveBeenCalledWith(5, {type});
            expect(keepsChannelOpen).toBeUndefined();
        }
    });

    it("answers an unknown request with an error", async () => {
        const {respond, keepsChannelOpen} = await send({type: "nothing like this"});

        expect(respond).toHaveBeenCalledWith({error: "Unknown request type."});
        expect(keepsChannelOpen).toBeUndefined();
    });

    it("shows a new chat box in the active tab, injecting the script only where it isn't yet", async () => {
        scriptAnswers(false, undefined, undefined);
        await send({type: MESSAGE_TYPES.ACTION_SHOW_CHAT});
        expect(mocks.executeScript).toHaveBeenCalledWith({target: {tabId: 5}, files: ["injectedScript.js"]});
        expect(shownChatBoxes()).toEqual([[EXTENSION_NAME, 5, expect.any(String), 0]]);

        vi.clearAllMocks();
        scriptAnswers(true, undefined);
        mocks.listeners.command("show-chat");
        await settle();
        expect(mocks.executeScript).not.toHaveBeenCalledWith(expect.objectContaining({files: ["injectedScript.js"]}));
        expect(shownChatBoxes()).toHaveLength(1);
    });

    it("restores a page's chat boxes once its main frame has loaded", async () => {
        mocks.getTabStorage.mockResolvedValue({chatBoxes: {a: {}, b: {}}});
        scriptAnswers(false, undefined, undefined, undefined);
        mocks.listeners.navigation({tabId: 7, frameId: 0});
        await settle();
        expect(shownChatBoxes()).toEqual([[EXTENSION_NAME, 7, "a", 2], [EXTENSION_NAME, 7, "b", 2]]);

        vi.clearAllMocks();
        mocks.listeners.navigation({tabId: 7, frameId: 3});
        await settle();
        expect(mocks.executeScript).not.toHaveBeenCalled();
        mocks.getTabStorage.mockResolvedValue({chatBoxes: {}});
    });

    it("draws a chat box once when two page loads finish close together", async () => {
        const page: Record<string, {showChat: Mock; shownChatBoxes: Record<string, boolean>}> = {};

        vi.stubGlobal("window", page);
        mocks.getTabStorage.mockResolvedValue({chatBoxes: {a: {}, b: {}}});
        mocks.executeScript.mockImplementation(async ({files, func, args}: {files?: string[]; func?: (...args: unknown[]) => unknown; args: unknown[]}) => {
            if (files) page[EXTENSION_NAME] ??= {showChat: vi.fn(), shownChatBoxes: {}};

            return [{result: func?.(...args)}];
        });

        mocks.listeners.navigation({tabId: 7, frameId: 0});
        mocks.listeners.navigation({tabId: 7, frameId: 0});
        await settle();
        expect(page[EXTENSION_NAME].showChat.mock.calls).toEqual([[7, "a", 2], [7, "b", 2]]);

        vi.unstubAllGlobals();
        mocks.executeScript.mockReset();
        mocks.getTabStorage.mockResolvedValue({chatBoxes: {}});
    });

    it("deletes a closed tab's files, then its storage", async () => {
        mocks.listeners.removed(4);
        await settle();

        expect(mocks.deleteTabAttachedFiles).toHaveBeenCalledWith(4);
        expect(mocks.setTabStorage).toHaveBeenCalledWith(4, undefined);
    });

    describe("streams over a port", () => {
        const openPort = (name: string) => {
            const port = {
                name,
                onMessage: {addListener: vi.fn<(listener: (data: unknown) => void) => void>()},
                onDisconnect: {addListener: vi.fn<(listener: () => void) => void>()},
                postMessage: vi.fn(),
                disconnect: vi.fn(),
            };

            mocks.listeners.connect(port);

            // Done once the port closes: the stream has sent its last part by then.
            const receive = async (data: unknown) => {
                port.onMessage.addListener.mock.calls[0][0](data);
                await vi.waitFor(() => expect(port.disconnect).toHaveBeenCalled());
            };

            return {port, receive};
        };

        const chunks = async function* (...parts: unknown[]) {
            for (const part of parts) yield part;
        };

        it("posts each part of a chat reply, then closes the port", async () => {
            const {port, receive} = openPort(MESSAGE_TYPES.FETCH_AI_RESPONSE);

            mocks.ollama.fetchAIResponse.mockReturnValue(chunks({reply: "Hel"}, {reply: "lo", final: true}));
            await receive({type: MESSAGE_TYPES.FETCH_AI_RESPONSE, model: "llama", messages: [{role: "user", content: "hi"}], think: false});

            expect(mocks.ollama.fetchAIResponse).toHaveBeenCalledWith([{role: "user", content: "hi"}], "llama", expect.objectContaining({think: false}), expect.any(AbortSignal));
            expect(port.postMessage.mock.calls).toEqual([[{reply: "Hel"}], [{reply: "lo", final: true}]]);
            expect(port.disconnect).toHaveBeenCalled();
        });

        it("posts the error when the reply fails, and still closes the port", async () => {
            const {port, receive} = openPort(MESSAGE_TYPES.FETCH_AI_RESPONSE);

            mocks.ollama.fetchAIResponse.mockImplementation(() => {
                throw new Error("model not found");
            });
            await receive({type: MESSAGE_TYPES.FETCH_AI_RESPONSE, model: "llama", messages: [{role: "user", content: "hi"}]});

            expect(port.postMessage).toHaveBeenCalledWith({error: "model not found"});
            expect(port.disconnect).toHaveBeenCalled();
        });

        it("stops the reply when its port closes, and posts nothing more to it", async () => {
            const {port, receive} = openPort(MESSAGE_TYPES.FETCH_AI_RESPONSE);

            mocks.ollama.fetchAIResponse.mockImplementation(async function* (...args: unknown[]) {
                yield {reply: "Hel"};
                port.onDisconnect.addListener.mock.calls[0][0]();
                expect((args[3] as AbortSignal).aborted).toBe(true);
                yield {reply: "Hello"};
            });
            await receive({type: MESSAGE_TYPES.FETCH_AI_RESPONSE, model: "llama", messages: [{role: "user", content: "hi"}]});

            expect(port.postMessage.mock.calls).toEqual([[{reply: "Hel"}]]);
        });

        it("posts a model download's progress, then closes the port", async () => {
            const {port, receive} = openPort(MESSAGE_TYPES.FETCH_MODEL);

            mocks.ollama.pullModel.mockReturnValue(chunks({status: "pulling"}, {status: "success"}));
            await receive({type: MESSAGE_TYPES.FETCH_MODEL, model: "llama"});

            expect(mocks.ollama.pullModel).toHaveBeenCalledWith("llama");
            expect(port.postMessage.mock.calls).toEqual([[{status: "pulling"}], [{status: "success"}]]);
            expect(port.disconnect).toHaveBeenCalled();
        });
    });
});
