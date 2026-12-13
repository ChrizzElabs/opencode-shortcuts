# OpenCode Extension: Quick Instructions 1.2.1

Windows x64 release for OpenCode Desktop 2.5.0 and 2.5.1. Licensed under MIT.

- **Saved shortcuts:** New **Insert only** buttons now stay saved after restarting Desktop. Existing shortcuts and Goal options carry over. Re-create any button that disappeared with an older version.
- **Insert only** uses the official `composer.insert(text)` on OpenCode Desktop 2.5.0 and 2.5.1. It inserts into the original draft at the cursor. It does not send a message or start a model turn.
- **Send immediately** retains its existing send, confirmation, and timeout behavior. Saved settings and German/English UI behavior carry over.
- The Windows x64 Setup EXE upgrades verified 1.1.0 and 1.2.0 installations. It has a German/English wizard that suggests the Windows display language. ZIP and PowerShell installation remain available.
- The native insert API has no success receipt or cancellation callback. OpenCode may finish a queued insertion in the original draft after it loads. New chats without an active session cannot use shortcuts yet.
