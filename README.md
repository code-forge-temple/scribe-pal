# ScribePal

ScribePal is an Open Source intelligent browser extension that leverages AI to empower your web experience by providing contextual insights, efficient content summarization, and seamless interaction while you browse.

> ⭐️ **Love this project?** Please consider [starring the repository](https://github.com/code-forge-temple/scribe-pal) on GitHub and [supporting development](https://github.com/sponsors/code-forge-temple) to help me continue building amazing features!  

## Table of Contents

<!-- TOC -->

- [ScribePal](#scribepal)
    - [Table of Contents](#table-of-contents)
    - [Privacy](#privacy)
    - [Compatibility](#compatibility)
    - [Features](#features)
    - [Prerequisites](#prerequisites)
        - [Linux](#linux)
        - [macOS](#macos)
        - [Windows](#windows)
    - [Development](#development)
        - [Prerequisites](#prerequisites)
        - [Installation](#installation)
        - [Building](#building)
            - [I. For development](#i-for-development)
            - [II. For production](#ii-for-production)
        - [Linting](#linting)
        - [Testing](#testing)
        - [Code health](#code-health)
        - [Load in browser](#load-in-browser)
    - [Alternative Installation Options](#alternative-installation-options)
        - [A. Install via Browser Stores](#a-install-via-browser-stores)
        - [B. Download from Releases](#b-download-from-releases)
            - [Installing in the browser](#installing-in-the-browser)
    - [Usage](#usage)
    - [License](#license)
    - [✨ My Other Projects](#-my-other-projects)

<!-- /TOC -->

## Privacy

ScribePal works with [local Ollama](#prerequisites) models, ensuring that all AI processing and messaging is conducted within your local network. Your private data remains on your system and is never transmitted to external servers. This design provides you with full control over your information and guarantees that nobody outside your network has access to your data.

[Agentic Signal commands](#features) are the exception you opt into: the command runs in your own Agentic Signal, but what its workflow does (a web search, for example) is up to that workflow.

## Compatibility

It is compatible with all Chromium and Gecko-based browsers: Chrome, Vivaldi, Opera, Edge, Firefox, Brave etc.

## Features

- **AI-powered assistance:** Communicates with an AI service (using [ollama](https://www.npmjs.com/package/ollama)) to generate responses.
- **It is PRIVATE:** Because it communicates with a local (within your LAN) Ollama service and LLMs, all your information stays private.
- **Theming:** Supports light and dark themes.
- **Chat Interface:** A chat box for sending and receiving messages, which you can drag by its header and resize by its edges and corners.
- **Model Management:** Select, refresh, download, and delete models.
- **Per-Model Settings:** Fine-tune each model individually via the ⚙️ icon next to the model selector — enable **Thinking** for reasoning-capable models, override the sampling **Temperature** (0–2), and set the **Context size** (`num_ctx`), bounded by the maximum the model itself reports. Settings are saved per model and shared across every tab and chat box.
- **Reasoning Visibility:** When a model streams its reasoning, it's shown live in a collapsible "Thought process" panel above the answer. That includes models whose reasoning Ollama passes through as plain text between their own markers, such as MedGemma 1.5 (`<unused94>`…`<unused95>`) and `<think>`…`</think>`.
- **Context Usage Gauge:** A circular indicator to the right of the model selector shows how much of the context window the conversation is using, based on the exact token counts Ollama reports for the last response. It shifts from green to amber to red as the window fills.
- **Advanced Capture Tools:** Options for capturing both text and images are available. Captured content is inserted directly into your chat using special tags (`@captured-text` for text and `@captured-image` for images).
- **Prompt Customization:** Adjust and customize prompts to instruct the AI model on how to generate responses.
- **Math:** Formulas in replies, and in Markdown files you view, are drawn: LaTeX between `$…$` or `\(…\)` in a line, and between `$$…$$` or `\[…\]` on lines of its own. Chemistry (`\ce{H2O}`) works too, and prices such as $5 stay text.
- **Charts:** Ask for a chart of numbers in the conversation, such as a table you captured or a CSV file you attached, and the model's reply draws it as a line chart. Point at it to see the values; click a line's name to hide or show it, and the button at its top right to open it large. A command whose workflow returns a chart (`{"card": "chart", "data": …}`, as in Agentic Signal's AI Buddy) shows it under the reply.
- **3D Structures:** A command whose workflow returns a molecule (`{"card": "structure", "data": {"source": "alphafold", "id": "P01308"}}`), such as Agentic Signal's `/protein` and `/compound`, shows it in 3D under the reply: drag to turn it, wheel to zoom, and open it large. Its file comes from AlphaFold DB, the PDB or PubChem, which get only its ID.
- **Earthquake Maps:** Agentic Signal's `/earthquake`, or any workflow that returns its card (`{"card": "earthquake", "data": …}`), shows the quakes on a map of the world or around a place, larger for stronger ones and colored by their age, with the strongest listed and linked. They appear one after another, in the order they happened, with waves from the stronger ones (all at once if your system is set to show less motion). Point at one for its details, and open the map large.
- **Flights:** Agentic Signal's `/flight`, or any workflow that returns its card (`{"card": "flight", "data": …}`), shows the flight on a map: the shortest route, what it has flown and where the plane is, with its status, its times at both airports, its altitude and its speed.
- **File Attachments:** Attach files of any type, with the button, by dropping them on the chat box or by pasting them, and reference them in discussions using the `@attached-files` tag. A sent message lists them as tags; click one to view the file.
- **Agentic Signal Commands:** Start a message with `/` to run one of your [Agentic Signal](https://github.com/code-forge-temple/agentic-signal) workflows instead of asking the model, e.g. `/research solid-state batteries`. The `@` items you mention go along with it, and the selected model answers from the workflow's result. The model also knows your commands, and can end a reply by suggesting one, worded from the conversation, for you to run or skip.

## Prerequisites

Ensure that the Ollama host is installed (and configured) on your local machine or available on your LAN by following the next steps:

### Linux

1. [Install Ollama](https://ollama.com/download) on your host.
2. Edit the systemd service file by running:
    ```sh
    sudo nano /etc/systemd/system/ollama.service
    ```
3. Add the following environment variables in the `[Service]` section:
    ```
    Environment="OLLAMA_HOST=0.0.0.0"
    Environment="OLLAMA_ORIGINS=chrome-extension://*,moz-extension://*"
    ```
   > **Note:** The `OLLAMA_HOST=0.0.0.0` setting is optional if the Ollama server is running on localhost and you do not need the Ollama server to be accessed from LAN.

4. Save the file, then reload and restart the service:
    ```sh
    sudo systemctl daemon-reload
    sudo systemctl restart ollama.service
    ```
### macOS

1. [Install Ollama](https://ollama.com/download) on your host.
2. Set the environment variables by adding them to your shell profile:
    ```sh
    echo 'export OLLAMA_HOST=0.0.0.0' >> ~/.zshrc
    echo 'export OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*"' >> ~/.zshrc
    source ~/.zshrc
    ```
    > **Note:** Use `~/.bash_profile` if you're using bash instead of zsh  

    > **Note:** The `OLLAMA_HOST=0.0.0.0` setting is optional if the Ollama server is running on localhost and you do not need the Ollama server to be accessed from LAN.

3. Restart the Ollama application for the changes to take effect.

### Windows

1. [Install Ollama](https://ollama.com/download) on your host.
2. Set the environment variables:
    ```
    OLLAMA_HOST=0.0.0.0
    OLLAMA_ORIGINS=chrome-extension://*,moz-extension://*
    ```
   You can do this via the System Properties or using PowerShell.
    > **Note:** The `OLLAMA_HOST=0.0.0.0` setting is optional if the Ollama server is running on localhost and you do not need the Ollama server to be accessed from LAN.

3. Restart Ollama app.

## Development

### Prerequisites

Before installing ScribePal, ensure that you have Node Version Manager (nvm) installed. You can install nvm by following the instructions at [nvm-sh/nvm](https://github.com/nvm-sh/nvm#installing-and-updating). nvm helps you easily switch to the Node.js version specified in [`.nvmrc`](.nvmrc).  

### Installation

1. Clone the repository:
    ```sh
    git clone https://github.com/code-forge-temple/scribe-pal.git
    cd scribe-pal
    ```

2. Set the Node.js version:
    - For Unix-based systems:
        ```sh
        nvm use
        ```
    - For Windows:
        ```sh
        nvm use $(cat .nvmrc)
        ```

3. Install dependencies:
    ```sh
    npm install
    ```

### Building

#### I. For development

To build the project for development, run:

A. For Chromium-based browsers like Chrome, Vivaldi, Edge, Brave, Opera and others:
```sh
npm run dev:chrome
```

B. For Gecko-based browsers like Firefox, Waterfox, Pale Moon, and others:
```sh
npm run dev:firefox
```

#### II. For production

To build the project for production, run:

1. For Chromium-based browsers:
    ```sh
    npm run build:chrome
    ```

2. For Gecko-based browsers:
    ```sh
    npm run build:firefox
    ```

### Linting

To lint the project, run:
```sh
npm run lint
```

### Testing

Unit and component tests (Vitest, a few seconds):
```sh
npm test
```

Browser tests (Playwright): they build the Chrome extension, load it in a headless Chromium and drive the chat box on a test page, against a local server standing in for Ollama and Agentic Signal, so neither needs to run. The first time, install the browser:
```sh
npx playwright install chromium
npm run test:e2e
```
To run one file, build first (`npm run dev:chrome`), then for example `npx playwright test e2e/attachments.spec.ts`.

### Code health

Each TypeScript file is scored from 1 to 10 for complexity, nesting and size (the rules are in `eslint.code-health.js`). `npm run lint` fails on any new violation; the ones already there are recorded in `eslint-suppressions.json`.
```sh
npm run health                       # the whole repo: average, bands, the lowest files
npm run health -- --changed          # changed files against the last commit, before → after
npm run health -- --files <file>...  # the same for the files named
npm run health -- --hotspots         # files that change often and score low
npm run lint:prune                   # after fixing a recorded violation
```

### Load in browser

Follow these [installation intructions](#installing-in-the-browser).

## Alternative Installation Options

If you're not a developer, you can choose one of the following methods:

### A. Install via Browser Stores

  [![Chrome Store](./badges/chrome-add-on-badge.png)](https://chromewebstore.google.com/detail/godcjpkfkipmljclkgmohpookphckdfl?utm_source=github-repo)
  [![Edge Store](./badges/edge-add-on-badge.png)](https://microsoftedge.microsoft.com/addons/detail/scribepal/omffcjaihckmfdphencecfigafaoocmb)
  [![Firefox Add-on](./badges/firefox-add-on-badge.png)](https://addons.mozilla.org/en-US/firefox/addon/scribe-pal/)

> [!NOTE]
> Releases available in the browser stores might be slightly out of sync with the GitHub releases. This can be due to the review process, packaging delays, or manual submission requirements. For the most up-to-date version, please refer to the [Download from Releases](#b-download-from-releases) section.

### B. Download from Releases

Visit the [Releases](https://github.com/code-forge-temple/scribe-pal/releases) page to download the latest packages:

- For Chromium-based browsers, download `chrome.zip`.
- For Gecko-based browsers, download `firefox.zip`.

After downloading, unzip the package and [install](#installing-in-the-browser) the extension manually.

#### Installing in the browser

To install the the compiled extension, for:
- Chromium based browsers you need to go to 
    - `chrome://extensions/` (in Chrome browser)
    - `vivaldi://extensions/` (in Vivaldi browser)
    - `opera://extensions/`  (in Opera browser)
    - etc.

    and activate the `Developer Mode`, then `Load unpacked` then select `<scribe-pal folder>/dist/chrome` folder.

- For Gecko-based browsers, navigate to
    - `about:debugging#/runtime/this-firefox`
    - etc.

    and click on `Load Temporary Add-on…` then select `<scribe-pal folder>/dist/firefox` folder.

## Usage

1. **Open the Extension Popup:**
   - Once installed, click the extension icon in your browser’s toolbar.
   - The popup allows you to set your configuration options.

2. **Configure Settings:**
   - **Ollama Server URL** (on the **Ollama** tab):  
     Enter the URL for your Ollama API server in the provided text field and click “Save”.
   - **Agentic Signal URL and Token** (on the **Agentic Signal** tab; optional, for [`/` commands](#usage)):  
     In Agentic Signal, open **Settings → Workflows → Outside connections**. It shows the URL to use (by default `http://127.0.0.1:8001/workflows/`); **Add** creates a connection and copies its token (`as_…`). Paste each into its field in the popup and click “Save”. To call an Agentic Signal on another computer, switch on “Accept calls from other computers on your network” there and use `http://<that-computer's-ip>:8001/workflows/`. Saving an empty field disconnects Agentic Signal.
   - **Theme Selection:**  
     Use the toggle switch to activate the dark theme as desired.

3. **Launch the Chat Interface:**
   - Click “Show ScribePal chat” in the popup or press Ctrl+Shift+Y.
   - A chat box will open on the active webpage. Drag it by its header, and resize it by its edges and corners; a double-click on one goes back to the usual size.
   - Use the chat interface to send messages to the Ollama AI service, review conversation history, and manage models.
   - Additional features include capturing selected HTML content (that can be referenced in the discussion with `@captured-text` tag), capturing an image of an area on the page (that can be referenced in the discussion with `@captured-image` tag) for VISION LLMs (a new capture opens in its dialog, and **Save** keeps it), and customizing prompts (to instruct the loaded model on how to answer).
   - You can also attach files of any type to the chat: use the **Attach** button, drop them on the chat box (a minimized one opens), or paste them into the message field, a screenshot too. If what you copied also holds text, as from Word or Excel, the text is pasted instead. Attached files can be referenced in the discussion using the `@attached-files` tag, which appears under **References**: click it to view the files, where each one can be removed, or its × to remove them all. The model gets a text file's text, and an image as an image if it is a VISION LLM: any other model gets only an image's name, in earlier messages too, and a note under **References** says so. Other files, such as a PDF, reach the model only by name. A command gets every file whole. The message shows a tag for each file: click one to view it. The viewer shows Markdown formatted, a CSV or TSV file as a table (its first 500 rows) and code in colour; files over 100 KB show as plain text. A file stays stored as long as a message in the chat or the attachments list uses it.
   - Click the ⚙️ icon next to the model selector to open that model's settings: toggle **Thinking** on for reasoning-capable models, optionally override the **Temperature** used for sampling, and optionally set the **Context size**.

4. **Reviewing the Model's Reasoning:**
   - For models that support it, the reasoning stream appears above the answer in a collapsible "Thinking… / Thought process" panel — expand it at any time to read the full chain of thought.

5. **Tracking Context Usage:**
   - After each response, a small circular gauge appears to the right of the model selector showing how much of the context window the conversation occupies. Hover it for the exact token count and limit.
   - The figures come from Ollama itself, so they are exact rather than estimated — but they only update once a response completes.
   - **Note on the limit:** Ollama does not report the context window it actually allocated. Unless you set a **Context size** in the model's settings, it uses its own default and the gauge assumes 4096. If your server sets `OLLAMA_CONTEXT_LENGTH`, or you want the gauge to be exact, set the Context size explicitly — the slider's maximum is the model's real limit, read from Ollama.
   - When the conversation exceeds the window, the ring turns red: Ollama is silently dropping the oldest messages from that point on.

6. **Interacting with the Chat:**
   - Type your query in the chat input and press Enter or click the `Send` button.
   - The AI response is rendered below the input as markdown.
   - Each message tells the model when you sent it (date, time and time zone), so it knows today's date. The chat doesn't show it.
   - Without a Prompt of your own, a model keeps its built-in system prompt (its Modelfile `SYSTEM`); your Prompt replaces it.
   - Switching models mid-conversation leaves a “Model changed to …” line in the chat. Switching straight back removes it, and the line itself is never sent to the model.
   - You can manage (delete or refresh) available Ollama models using the available controls in the model select dropdown.
   - Typing `@` opens a menu of the items you can mention: `@captured-text`, `@captured-image` and `@attached-files`, each once you have captured or attached something for it. It narrows as you type; use the arrow keys and Enter (or a click) to pick one, and Esc to close it.

7. **Running Agentic Signal Commands:**
   - Start a message with `/` to see the commands your Agentic Signal offers, each with what it does. A command is offered while a workflow with a **Workflow Input** for it is open in one of your Agentic Signal layers with **Run** switched on. When none is offered, the menu says so, along with the reason if Agentic Signal couldn't be asked (a wrong token, for example, or an address where something other than Agentic Signal answers).
   - Send `/<command> <your request>`, e.g. `/research solid-state batteries @attached-files`. The text after the command goes to the workflow with `@captured-text` written into it; `@attached-files` and `@captured-image` go as files, whatever their type. Only the items you mention are sent.
   - While it runs, the chat shows “Running /research on Agentic Signal…”. Long runs are fine: the chat box checks on the run every few seconds, and picks it up again if the page reloads. Deleting that message, or closing the chat box, cancels the run.
   - When it finishes, the selected model answers from the result. The result itself is folded above the answer under “Results of /research”. With no model selected, the result is shown as it came.
   - **Rewind & resend** on a command message runs the command again with the same input.
   - The model is told which commands are on offer (alongside your Prompt, without showing in the chat). When a question needs more than the conversation holds, it answers what it can and ends with a suggestion such as “Run **/research**: battery recycling?”. **Run** sends it as if you had typed it, leaving whatever you were typing in the input; **Skip** sets it aside. For a command that reads files, the suggestion includes `@attached-files` and names the files that **Run** passes on: those of the latest message that sent some, whatever is attached now.
   - Without the Agentic Signal URL set, a message starting with `/` goes to the model as before.

Some short video tutorials on how to use the plugin:
1. Release 1.0.x:

[![IR7Jufc0zxo](https://img.youtube.com/vi/IR7Jufc0zxo/0.jpg)](https://www.youtube.com/watch?v=IR7Jufc0zxo)

2. Release 1.2.x:

[![m7pw6q5qgY0](https://img.youtube.com/vi/m7pw6q5qgY0/0.jpg)](https://www.youtube.com/watch?v=m7pw6q5qgY0)

## License
This project is licensed under the GNU General Public License v3.0. See the [LICENSE](LICENSE) file for more details.

## ✨ My Other Projects

✦ [**Agentic Signal**](https://github.com/code-forge-temple/agentic-signal) – Visual AI agent workflow automation platform with local LLM integration - build intelligent workflows using drag-and-drop interface, no cloud dependencies required.  

✦ [**Local LLM NPC**](https://github.com/code-forge-temple/local-llm-npc) – An interactive educational game built for the Google Gemma 3n Impact Challenge.  

✦ [**Circuit Sketcher - Obsidian Plugin**](https://github.com/code-forge-temple/circuit-sketcher-obsidian-plugin) – A plugin for Obsidian to draw circuits on a canvas.  

✦ [**Circuit Sketcher - Web App**](https://github.com/code-forge-temple/circuit-sketcher-app) – A web application to draw circuits on a canvas, based on circuit-sketcher-core.  
