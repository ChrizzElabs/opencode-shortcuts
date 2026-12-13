# OpenCode Extension: Quick Instructions 1.2.0

Windows x64 release, tested on OpenCode Desktop 2.5.0 and 2.5.1. Licensed under MIT.

- **Insert only** uses the official `composer.insert(text)` on OpenCode Desktop 2.5.0 and 2.5.1. It inserts into the original draft at the cursor. It does not send a message or start a model turn.
- **Send immediately** retains its existing send, confirmation, and timeout behavior. Saved settings and German/English UI behavior carry over.
- New Windows x64 Setup EXE with a distinct icon and a German/English wizard that suggests the Windows display language. ZIP and PowerShell installation remain available.
- The native insert API has no success receipt or cancellation callback. OpenCode may finish a queued insertion in the original draft after it loads. New chats without an active session cannot use shortcuts yet.
