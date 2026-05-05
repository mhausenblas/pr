# Panta Rhei: User Walkthrough

This walkthrough shows how to use Panta Rhei (PR) to explore a project's changelog interactively, using the OpenTelemetry Collector as an example.

## Step 1: Choose a repository

When you open PR, you'll see the home screen with a URL input field and a grid of popular open-source projects to get started quickly.

You can either paste any GitHub, GitLab, or Codeberg repository URL into the input field and click **Explore**, or simply click one of the project cards. In this walkthrough, we'll click the **OpenTelemetry Collector** card.

![PR home screen showing the repository picker with 9 example projects](00_pr_home.png)

## Step 2: Review the chat interface

After selecting a repository, PR fetches and parses the project's changelog automatically. You'll land on the chat interface with:

- The **πάντα ῥεῖ** title at the top (click it anytime to return home)
- A **Source of truth** button (top left) showing the current repository. Click it to switch repos.
- A **Release timeline** showing the project's release history as a visual strip of dots. Hover over any dot to see the version and date; click one to ask the LLM about that specific release.
- The **⇄ Diff** button to compare two versions side by side
- The **LLM provider** button (top right) showing which AI backend is active
- A set of **suggested prompts** to help you get started
- An **Ask** input bar at the bottom

![Chat interface after selecting OpenTelemetry Collector, showing suggested prompts](01_pr_selected_otel.png)

## Step 3: Configure your LLM provider (optional)

Click the **⚙️ bedrock** button in the top right to open the LLM Settings dialog. PR defaults to **Amazon Bedrock** using your ambient AWS credentials, so no API key is needed.

You can switch to other providers (Claude, OpenAI, Gemini, or a local LLM), change the model, or adjust the AWS region. Press **Done**, click the backdrop, or hit **ESC** to close.

![LLM Settings dialog showing Amazon Bedrock configuration with model and region](02_pr_llm_provider_settings.png)

## Step 4: Ask your first question

Click one of the suggested prompts or type your own question. Here we ask: **"What changed in the most recent release?"**

PR sends the changelog content along with your question to the LLM and returns a structured, natural-language answer. The response is organized by category (Enhancements, Bug Fixes, etc.) with:

- **Collapsible sections**: click the ▶ arrow to expand or collapse any section
- **Table of contents**: the left sidebar lets you jump directly to a section
- **Source links**: 🔗 links to the actual PRs and issues on GitHub
- **Rendered/Raw toggle**: switch between formatted and raw markdown views

![Response to "What changed in the most recent release?" showing structured output with sections, TOC, and PR links](03_pr_base_question.png)

## Step 5: Drill deeper with follow-up questions

The conversation is interactive. Ask follow-up questions to dig into specific changes. Here we ask: **"Tell me more about the Debug Exporter: Out-of-Bounds Protection"**

PR provides a detailed explanation including the technical background, why the change matters, and links to related PRs across multiple releases. Each response builds on the conversation context, so you can progressively explore the changelog.

![Follow-up response showing detailed analysis of a specific bug fix with background context and related PR links](04_pr_follow_up_question.png)

---

## Tips

- **Release timeline**: Click any dot on the timeline strip to instantly ask about that version's changes. Hover to preview the version and date.
- **Version diff**: Click the **⇄ Diff** button to compare any two versions and get a structured summary of what changed between them.
- **Filter and slice**: Ask things like "Show only networking-related changes" or "What was deprecated this year?" to narrow results.
- **Cross-version queries**: Ask "Summarize breaking changes in the last 3 releases" to get a broader view.
- **Switch repos anytime**: Click the **Source of truth** button or the **πάντα ῥεῖ** title to go back and pick a different repository.
- **Keyboard shortcuts**: Press **ESC** to close any open dialog.
