# Quick Instructions 1.1.0

Windows x64 release based on the public v1.0.0 release. Licensed under MIT.

- Quick Instructions now follows **OpenCode → Settings → Preferences → Language**. German and English cover the settings page, toolbar, dialogs, validation, notifications, and accessible control names. Other OpenCode languages use English in the extension.
- Saved names, instruction text, order, modes, and goal settings carry over. The extension does not translate saved text. The toolbar retains its two-row limit and full-text tooltips.
- The standalone Windows installer defaults to the Windows UI culture and supports `-Language de` or `-Language en`. It still verifies checksums and refuses to overwrite an existing installation.

**Verified:** 75 automated tests passed. Real clicks in separate German and English OpenCode Desktop 2.5.0 profiles each delivered one message to the intended test chat. Windows installer verification, installation, overwrite refusal, and tamper rejection passed.

**Compatibility note:** Stock OpenCode Desktop 2.5.0 does not expose the cancellable, session-bound composer transfer required by **Insert only**. The plugin reports this limitation and leaves the draft unchanged; it does not send anything. This requirement is unchanged from v1.0.0. **Send immediately** works on that host.

SHA-256 checksums for the public ZIP and screenshot are attached to the GitHub release.
