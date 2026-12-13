# OpenCode Extension: Quick Instructions

Create buttons for instructions you use often. A button can send its text to the open chat or insert a draft for review. Use **+** to add a button and the settings gear to edit, reorder, or remove entries. Hover over a button to read the full text. The optional **Goal** button uses OpenCode's built-in goal mode.

The interface follows the language selected in **OpenCode → Settings → Preferences → Language**. German and English are supported; other OpenCode languages use English in the extension. Changing the language does not translate saved button names, instructions, or goal text, including the original starter examples.

![Quick Instructions settings with the English interface and three example buttons](https://github.com/ChrizzElabs/opencode-shortcuts/releases/download/v1.1.0/quick-instructions-settings.png)

## Install on Windows

OpenCode Desktop 2.5.0 or 2.5.1 on Windows x64. Choose one installation method:

- **Setup EXE:** Close OpenCode Desktop before upgrading. Run `Quick-Instructions-Setup-1.2.1-x64.exe`. The wizard suggests the Windows display language and offers English and German. The default destination is `%USERPROFILE%\.config\opencode\plugins\opencode-shortcuts`. Setup can replace a verified 1.1.0 or 1.2.0 payload in this folder, reinstall its own version, or install into an unused directory. It does not edit OpenCode configuration or saved shortcuts.
- **ZIP with explicit path:** Extract the release ZIP and add the extracted plugin folder to `plugins` in your global `opencode.json(c)`. Preserve your other entries:

```jsonc
{ "plugins": ["C:/Tools/opencode-shortcuts"] }
```

- **ZIP with PowerShell:** Run `./Install-Standalone.ps1 -Activate`. Without `-Activate` it only validates the files. Use `-Language de` or `-Language en` to override the Windows default. This command refuses to overwrite an existing installation.

For an explicit-path installation, point the existing entry at the new extracted folder and keep the previous one for rollback. To remove an EXE installation, close Desktop and run `unins000.exe` in the folder selected during setup. To roll back, uninstall this version and reinstall the previous ZIP or restore the previous explicit path. Keep only one active copy. The plugin uses the same ID and storage keys, so saved shortcuts and Goal options carry over.

## Behavior and development

**Insert only** uses OpenCode's `composer.insert(text)` to insert at the last cursor position without replacing the draft or sending anything. The host can queue the edit for the original draft while it loads; its API returns no receipt and has no cancellation handle. Open an existing normal chat first. An unsaved chat without a mounted session does not get the toolbar; a session still being created is refused until ready. Shell mode is not a text composer.

**Send immediately** still uses the original session-bound send path. An unresolved send shows a notice after five seconds and attempts to abort after ten. Check the original chat before retrying an uncertain send. Logs record timing and status rather than instruction text. Send and Goal may start a model turn.

With Node.js 24: `node build.mjs`, then `node --test test/*.test.cjs`. The desktop host supplies GUI dependencies. No `npm install` is needed.

## Support

[Support ChrizzElabs on Ko-fi](https://ko-fi.com/chrizzelabs) with a voluntary contribution. Contributions do not unlock access or perks.

## License

[MIT](LICENSE). External dependencies retain their own licenses.
