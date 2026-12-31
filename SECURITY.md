# Security

**Reporting a problem:** use "Report a vulnerability" on the repository's Security tab. Please do not open a public issue.

## What protects you

| Risk | Protection |
|---|---|
| A window is taken over by bad content | Windows are sandboxed, have no access to files or Node, load only packaged files, and cannot open other sites |
| A window sends a harmful request | Every call is on a fixed list, checked against a schema, and limited by window |
| The microphone is left on | Only the otter's window may use it, only during a session. It turns off after two quiet minutes. Audio is never saved |
| Private text goes online | Online mode needs consent. Documents and memories each need their own permission. Earlier offline chats, reminders and notes are left out. A failed local model never switches to online |
| Your online key is stolen | It is encrypted by the system. On Linux without a secret store it is kept only until you quit. Changing the service address deletes it |
| A document is harmful | It is read in a separate process with size, page and time limits, and its text is marked as material, not instructions |
| The AI is tricked (prompt injection) | It can only write words. Notes, reminders and lists are read and changed by fixed rules, and deleting needs your click or a clear yes. A sentence that claims it did something is left out. That limit holds even if every filter below fails |
| A message tries to take over | Hidden characters are removed, and clear attempts are answered without reaching the AI |
| A document or memory holds hidden orders | Suspicious passages are left out, and the rest is fenced with a random mark it cannot guess |
| A reply leaks instructions or carries a link | Replies are checked while they are written, and links are removed |
| A pasted "About you" text holds orders or secrets | Only known fields are kept. Orders, passwords, e-mail addresses and long numbers are dropped. It goes online only if you allow memories to be shared |
| A downloaded history file runs a formula in a spreadsheet | Cells that start like a formula are made plain text |
| It learns something too private | Health, religion, money and passwords are never learned by themselves. Everything learned is listed in Settings and can be changed or removed |
| It repeats a painful moment | Messages about self-harm are never quoted back or put in a daily record |
| Someone cannot see the microphone is on | The ball turns red and stays in view for the whole session |
| Break reminders watch what you do | Only the system's "seconds since last input" and lock state are read. Never which app, key or page. On Windows the otter also reads where windows are, to climb them and keep clear, never their titles or content |
| It watches calls | On Windows it asks the system only whether another program uses the microphone. It never listens in, and does not keep which program it is |
| It reads the clipboard | Only when you press the fix shortcut or its menu item. What a password manager marked, and what looks like a key, is left alone. The text is not stored or logged, only the few corrected words. An online model gets it only if documents may be shared online |
| A private talk shows up somewhere else | What is said in Conversation is left out of memory, history, reports and the other chats, unless the person connects them. With an online AI, the words of the talk go to that service, as in every chat |
| It lists running programs | Only when you open "Tell me when it's done", when it checks a program you chose after a restart, or when memory is almost full, to name the biggest one. From a command only the script's name is used, because the rest can hold passwords |
| Others see private reminders | In a full-screen presentation a reminder says only that there is one. The otter's windows are left out of screen captures on Windows. Notices of the system carry no details during calls and presentations |
| Something floods the app | Every call belongs to a group with its own limit a minute: 40 for talking and practice, 20 for files and for connecting, 240 for changes. Stopping is never limited. File dialogs and scoring run one at a time. Repeated log lines are counted, not written |
| The online service is asked too often | At most 18 free requests a minute. When the service says "wait until", nothing is sent before that. A short failure is tried once more, never after words were shown |
| An online service sends something odd | Every reply and model list is checked and has a size limit |
| A wrong or harmful backup file is imported | It is checked before your data is closed, and your current data is backed up first. If it brings another service address, the saved key is deleted |
| A download is altered | Addresses and checksums are fixed. A file that does not match is deleted |

## What it does not protect against

Someone who can already use your account on this laptop can read Quibbit's data. The database is not encrypted; use your system's disk encryption.

No filter recognises every trick or harmful request. An AI can still say something wrong or odd, so do not treat its replies as facts.
